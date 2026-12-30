'use strict';
// ============================================================
//  MAIN: game state, players, combat, run flow, LAN co-op sync, UI
// ============================================================
(() => {
  const C = CONFIG, E = Engine, U = Util, fx = E.fx, input = E.input, P = C.player;
  const DT = 1 / 120;
  const $ = id => document.getElementById(id);

  // ---------- local persistence (chrome.storage.local, localStorage fallback) ----------
  const Store = {
    data: { best: 0, attempts: 0, wins: 0, muted: false, daily: {} },
    hasChrome: typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local,
    async load() {
      try {
        const v = this.hasChrome ? (await chrome.storage.local.get('dead180')).dead180 : JSON.parse(localStorage.getItem('dead180') || 'null');
        if (v) Object.assign(this.data, v);
      } catch (e) { }
    },
    save() { try { this.hasChrome ? chrome.storage.local.set({ dead180: this.data }) : localStorage.setItem('dead180', JSON.stringify(this.data)); } catch (e) { } },
  };

  // ---------- state ----------
  const G = { state: 'menu', demo: true, t: 0, seed: U.dailySeed(), rng: null, player: null, players: [], enemies: [], bullets: [], eproj: [], hazards: [], orbs: [], crates: [], crateT: 0,
    kills: 0, hitstop: 0, timeScale: 1, evIdx: 0, spawnAcc: 0, phase: 0, lastTick: -1, endT: 0, overT: 0, best: 0, bestBeaten: false,
    redFlash: 0, whiteFlash: 0, banner: null, grid: new Map(), result: null, card: null,
    coop: false, diff: { n: 1, rate: 1, ev: 1, boss: 1 }, focus: null, owner: 0, runId: 0, seq: 0, tick: 0, netRun: false, evOut: [] };
  G.say = (text, color, size) => { G.banner = { text, color, size, life: 2.4 }; };
  window.DEAD180 = G; // debug handle

  // nearest living player (zombie target); random living player (spawn anchor)
  G.nearest = (x, y) => { let best = null, bd = Infinity; for (const p of G.players) { if (p.hp <= 0) continue; const d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < bd) { bd = d; best = p; } } return best || G.player; };
  G.pickPlayer = () => { const a = G.players.filter(p => p.hp > 0); return a.length > 1 ? a[Math.floor(G.rng() * a.length)] : a[0] || G.player; };
  // runs f with p as the "owner" of the effects it triggers (personal shake/banners/sounds go to that player only)
  function as(p, f) { const o = G.owner; G.owner = p ? p.id : 0; try { return f(); } finally { G.owner = o; } }

  function newPlayer(id, slot, n) {
    const a = slot / n * 6.283 - 1.57, o = n > 1 ? 70 : 0;
    return { id, slot, x: C.WORLD.w / 2 + Math.cos(a) * o, y: C.WORLD.h / 2 + Math.sin(a) * o, vx: 0, vy: 0, r: P.radius, hp: P.hp, maxHp: P.hp, ang: 0, weapon: 'blaster', ammo: Infinity, fireCd: 0, dashCd: 0, dashT: 0,
      iframes: 0, hurtT: 0, pulseCd: 0, ult: P.ult.startCharge, slow: 1, recoil: 0, dead: false, rev: 0, left: false, net: null, last: { d: 0, p: 0, u: 0 } };
  }
  function reset(demo, ids = [1], myId = 1) {
    G.demo = demo; G.seed = U.dailySeed(); G.rng = U.rng(G.seed);
    G.players = ids.map((id, i) => newPlayer(id, i, ids.length)); G.player = G.players.find(p => p.id === myId) || G.players[0];
    const n = ids.length, X = C.coop; G.coop = n > 1; G.diff = { n, rate: 1 + X.rate * (n - 1), ev: 1 + X.events * (n - 1), boss: 1 + X.bossHp * (n - 1) };
    G.enemies = []; G.bullets = []; G.eproj = []; G.hazards = []; G.orbs = []; G.crates = []; G.crateT = C.crates.firstAt; G.evOut = []; G.emap = new Map();
    G.kills = 0; G.hitstop = 0; G.timeScale = 1; G.spawnAcc = 0; G.phase = 0; G.lastTick = -1; G.endT = 0; G.redFlash = 0; G.whiteFlash = 0; G.banner = null;
    G.best = Store.data.best; G.bestBeaten = false;
    const dev = Number(new URLSearchParams(location.search).get('t')) || 0;   // ?t=120 to start mid-run when tuning
    G.t = demo ? 0 : U.clamp(dev, 0, C.RUN_LENGTH - 1);
    G.evIdx = 0; while (G.evIdx < C.events.length && C.events[G.evIdx].t < G.t) G.evIdx++;
    G.phase = C.phases.reduce((a, ph, i) => G.t >= ph.start ? i : a, 0);
    E.parts.length = 0; E.cam.x = G.player.x; E.cam.y = G.player.y; E.cam.targetZoom = 1; E.cam.zoom = 1;
  }

  // ---------- combat ----------
  G.hurtPlayer = (dmg, src, p = G.player) => {
    if (G.demo || G.state !== 'play' || p.hp <= 0 || p.iframes > 0 || p.hurtT > 0) return false;
    p.hp -= dmg; p.hurtT = P.hurtCooldown;
    if (G.god) p.hp = Math.max(p.hp, p.maxHp * G.god);   // promo renders: autopilot never dies
    if (p === G.player) G.redFlash = .9;
    if (!G.coop) G.hitstop = Math.max(G.hitstop, .045);   // in co-op a global freeze on every hit would stutter everyone
    as(p, () => { E.addShake(.45); Sfx.hurt(); fx.blood(p.x, p.y, 14, Render.PCOL[p.slot], 240); });
    const dx = p.x - src.x, dy = p.y - src.y, d = Math.hypot(dx, dy) || 1; p.vx += dx / d * 380; p.vy += dy / d * 380;
    return true;
  };
  function damageEnemy(e, dmg, crit, kx, ky, breaker) {
    if (!e.alive) return;
    if (e.type === 'mimic') AI.reveal(e);
    if (e.type === 'stalker') e.seen = 1.5;
    if (e.type === 'shielder' && !crit && !breaker) {   // frontal shield: hit arrives against facing direction
      const kl = Math.hypot(kx, ky) || 1, dot = -(kx / kl) * Math.cos(e.ang) - (ky / kl) * Math.sin(e.ang);
      if (dot > Math.cos(C.enemies.shielder.shieldArc)) {
        Sfx.clank(); fx.sparks(e.x + Math.cos(e.ang) * e.r, e.y + Math.sin(e.ang) * e.r, e.ang, 1.4, 5, '#c8ccd8', 420);
        e.kx += kx * .3; e.ky += ky * .3; e.flash = .4; return;
      }
    }
    if (!crit) dmg *= 1 - e.armor;
    e.hp -= dmg; e.flash = 1; const kb = e.type === 'boss' ? .15 : e.type === 'brute' ? .4 : 1; e.kx += kx * kb; e.ky += ky * kb;
    if (crit) { Sfx.crit(); fx.text(e.x, e.y - e.r - 6, 'CRIT', '#d6b85c', 16); G.hitstop = Math.max(G.hitstop, .02); } else Sfx.hit();
    if (e.hp <= 0) killEnemy(e);
  }
  function killEnemy(e) {
    e.alive = false; G.kills++;
    const col = Render.BLOOD[e.type], big = e.type === 'brute' || e.type === 'boss' || e.type === 'bloater';
    if (e.type === 'bloater') bloat(e);
    fx.blood(e.x, e.y, big ? 40 : 16, col, big ? 420 : 280); fx.sparks(e.x, e.y, 0, 6.283, big ? 18 : 6, col, 380); fx.stain(e.x, e.y, e.r * 1.3, col);
    if (e.type === 'boss') { Sfx.bigKill(); E.addShake(.9); G.hitstop = .14; fx.ring(e.x, e.y, 10, 260, .6, '#b8404f', 10); G.say('ABOMINATION DOWN', '#d6b85c', 36); for (let i = 0; i < 3; i++) dropOrb(e.x + (Math.random() - .5) * 80, e.y + (Math.random() - .5) * 80); if (C.crates.bossDrops) dropCrate(e.x, e.y); return; }
    if (big) { Sfx.bigKill(); E.addShake(.25); G.hitstop = Math.max(G.hitstop, .05); } else { Sfx.kill(); E.addShake(.06); }
    if (e.type === 'mimic') { fx.ring(e.x, e.y, 5, 60, .3, '#a8649a', 4); return; }
    if (!G.demo && G.rng() < C.healthOrb.chance) dropOrb(e.x, e.y);
  }
  function bloat(e) {
    const c = C.enemies.bloater;
    fx.flash(e.x, e.y, c.blast * 1.3, '#aabb66', .18); fx.ring(e.x, e.y, 10, c.blast, .35, '#aabb66', 8); fx.blood(e.x, e.y, 40, '#aabb66', 420);
    Sfx.boom(); E.addShake(.35);
    if (!G.demo && G.t >= C.phases[1].start) AI.addHazard(G, 'acid', e.x, e.y, C.hazards.acid.r * 1.3);
    for (const p of G.players) if (p.hp > 0 && Math.hypot(p.x - e.x, p.y - e.y) < c.blast + p.r) G.hurtPlayer(c.blastDmg, e, p);
    for (const o of G.enemies) {   // chain reactions
      if (!o.alive || o === e) continue; const dx = o.x - e.x, dy = o.y - e.y, d = Math.hypot(dx, dy) || 1;
      if (d < c.blast + o.r) damageEnemy(o, c.blastDmg / 4, false, dx / d * 400, dy / d * 400, true);
    }
  }
  function dropOrb(x, y) { G.orbs.push({ x, y, life: C.healthOrb.life }); }
  function pickWeapon() { const w = C.crates.weights; let s = 0; for (const k in w) s += w[k]; let r = Math.random() * s; for (const k in w) { r -= w[k]; if (r <= 0) return k; } return 'shotgun'; }
  function dropCrate(x, y, kind) {
    x = U.clamp(x, 40, C.WORLD.w - 40); y = U.clamp(y, 40, C.WORLD.h - 40);
    G.crates.push({ x, y, kind: kind || pickWeapon(), life: C.crates.life }); fx.ring(x, y, 70, 6, .4, '#fff', 3);
  }
  function spawnCrateNear(p) {
    const a = Math.random() * 6.283, d = U.lerp(C.crates.nearMin, C.crates.nearMax, Math.random());
    dropCrate(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d);
  }
  function equip(p, kind) {
    const W = C.weapons[kind]; p.weapon = kind; p.ammo = W.ammo; p.fireCd = 0;
    G.say(W.name + '!', W.color, 44); Sfx.weaponGet(); fx.ring(p.x, p.y, 10, 70, .3, W.color, 5);
  }

  function shoot(p) {
    const W = C.weapons[p.weapon], kind = p.weapon, n = W.pellets || 1;
    const mx = p.x + Math.cos(p.ang) * 24, my = p.y + Math.sin(p.ang) * 24;
    for (let i = 0; i < n; i++) {
      const crit = Math.random() < P.critChance, a = p.ang + (Math.random() - .5) * W.spread * 2, sp = W.speed * (n > 1 ? .85 + Math.random() * .3 : 1);
      G.bullets.push({ x: mx, y: my, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: W.life, crit, pierce: W.pierce, hit: [], dmg: W.dmg, kind, color: W.color, knock: W.knock || 120 });
    }
    const ca = Math.cos(p.ang), sa = Math.sin(p.ang);
    fx.flash(mx, my, W.flash, kind === 'blaster' ? '#d0a26a' : W.color); fx.sparks(mx, my, p.ang, .5, kind === 'shotgun' ? 10 : 2, '#d9c58a', 500);
    fx.shell(p.x, p.y, p.ang); if (kind === 'shotgun') fx.shell(p.x, p.y, p.ang);
    if (kind === 'rail') fx.ring(mx, my, 4, 40, .2, W.color, 4);
    p.recoil = 1; p.vx -= ca * W.kick; p.vy -= sa * W.kick; E.addShake(W.shake); Sfx.gun(kind);
    if (W.ammo !== Infinity && --p.ammo <= 0) { p.weapon = 'blaster'; p.ammo = Infinity; G.say('OUT OF AMMO', '#aaaaaa', 30); Sfx.empty(); }
  }
  function explode(b) {
    const W = C.weapons.rocket, R = W.splash;
    fx.flash(b.x, b.y, R * 1.3, '#c0704a', .18); fx.ring(b.x, b.y, 10, R, .35, '#c99a52', 8); fx.sparks(b.x, b.y, 0, 6.283, 22, '#c99a52', 520); fx.stain(b.x, b.y, R * .45, '#1a0a05');
    Sfx.boom(); E.addShake(.35); G.hitstop = Math.max(G.hitstop, .04);
    for (const e of G.enemies) {
      if (!e.alive) continue; const dx = e.x - b.x, dy = e.y - b.y, d = Math.hypot(dx, dy) || 1;
      if (d < R + e.r) { const k = 1 - d / (R + e.r) * .6; damageEnemy(e, W.splashDmg * k, b.crit, dx / d * 500 * k, dy / d * 500 * k, true); }
    }
  }
  function pulse(p) {
    const R = P.pulse.radius; p.pulseCd = P.pulse.cooldown;
    fx.ring(p.x, p.y, 10, R, .35, '#a8649a', 8); fx.flash(p.x, p.y, R * .6, '#a8649a', .12); Sfx.pulse(); E.addShake(.3); G.hitstop = .03;
    for (const e of G.enemies) {
      if (!e.alive) continue; const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
      if (d < R + e.r) { const f = P.pulse.force * (1 - d / (R + e.r) * .5); damageEnemy(e, P.pulse.dmg, false, dx / d * f, dy / d * f, true); }
    }
    G.eproj = G.eproj.filter(b => Math.hypot(b.x - p.x, b.y - p.y) > R);
  }
  function ult(p) {
    p.ult = 0; G.whiteFlash = 1; G.hitstop = .12; E.addShake(1); Sfx.ult();
    fx.ring(p.x, p.y, 20, 900, .8, '#d6b85c', 14); fx.ring(p.x, p.y, 10, 600, .6, '#fff', 8);
    for (const e of G.enemies) if (e.alive && Math.hypot(e.x - p.x, e.y - p.y) < P.ult.radius) { const a = Math.atan2(e.y - p.y, e.x - p.x); damageEnemy(e, P.ult.dmg, true, Math.cos(a) * 600, Math.sin(a) * 600, true); }
    for (const b of G.eproj) fx.sparks(b.x, b.y, 0, 6.283, 3, '#9cb85a', 200);
    G.eproj.length = 0; G.hazards = G.hazards.filter(h => h.type === 'slow');
    G.say('NUKED', '#d6b85c', 54);
  }

  // ---------- player input ----------
  const isTyping = () => { const a = document.activeElement; return a && (a.tagName === 'TEXTAREA' || a.tagName === 'INPUT'); };
  function readKeys() {
    const k = input.keys; let ax = 0, ay = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) ay -= 1; if (k.has('KeyS') || k.has('ArrowDown')) ay += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) ax -= 1; if (k.has('KeyD') || k.has('ArrowRight')) ax += 1;
    const w = E.toWorld(input.mx, input.my);
    return { ax, ay, aimX: w.x, aimY: w.y, firing: input.ldown,
      wantDash: input.pressed.has('Space') || input.pressed.has('ShiftLeft') || input.pressed.has('ShiftRight'),
      wantPulse: input.rclick, wantUlt: input.pressed.has('KeyE') || input.pressed.has('KeyQ') };
  }
  function demoInput(p) {
    const T = G.t + p.slot * 2.3, tx = C.WORLD.w / 2 + Math.cos(T * .45) * 380, ty = C.WORLD.h / 2 + Math.sin(T * .7) * 240;
    let tgt = null, bd = 520;
    for (const e of G.enemies) { if (!e.alive || e.type === 'mimic') continue; const d = Math.hypot(e.x - p.x, e.y - p.y); if (d < bd) { bd = d; tgt = e; } }
    return { ax: tx - p.x, ay: ty - p.y, firing: !!tgt, aimX: tgt ? tgt.x : p.x + 1, aimY: tgt ? tgt.y : p.y, wantDash: bd < 60 && Math.random() < .05, wantPulse: bd < 90 && Math.random() < .02, wantUlt: false };
  }
  // remote player: [ax, ay, aimX, aimY, fire, dashCount, pulseCount, ultCount]; counters survive lost packets
  function netInput(p) {
    const n = p.net; if (!n) return { ax: 0, ay: 0, aimX: p.x + Math.cos(p.ang), aimY: p.y + Math.sin(p.ang) };
    const r = { ax: n[0], ay: n[1], aimX: n[2], aimY: n[3], firing: !!n[4], wantDash: n[5] !== p.last.d, wantPulse: n[6] !== p.last.p, wantUlt: n[7] !== p.last.u };
    p.last.d = n[5]; p.last.p = n[6]; p.last.u = n[7]; return r;
  }
  const inputFor = p => G.demo || G.auto ? demoInput(p) : p === G.player ? readKeys() : netInput(p);

  // ---------- player ----------
  const near = [];
  function updatePlayer(p, dt, inp) {
    let { ax, ay } = inp;
    const al = Math.hypot(ax, ay); if (al > 0) { ax /= al; ay /= al; }
    p.ang = Math.atan2(inp.aimY - p.y, inp.aimX - p.x);
    p.fireCd -= dt; p.dashCd = Math.max(0, p.dashCd - dt); p.pulseCd = Math.max(0, p.pulseCd - dt);
    p.iframes = Math.max(0, p.iframes - dt); p.hurtT = Math.max(0, p.hurtT - dt); p.recoil = Math.max(0, p.recoil - dt * 12);
    p.ult = Math.min(1, p.ult + dt / P.ult.cooldown);
    if (inp.wantDash && p.dashCd <= 0) {
      const dx = al > 0 ? ax : Math.cos(p.ang), dy = al > 0 ? ay : Math.sin(p.ang);
      p.vx = dx * P.dash.speed; p.vy = dy * P.dash.speed; p.dashT = P.dash.time; p.iframes = P.dash.iframes; p.dashCd = P.dash.cooldown;
      Sfx.dash(); fx.ring(p.x, p.y, 4, 34, .2, Render.PCOL[p.slot], 3);
    }
    if (p.dashT > 0) { p.dashT -= dt; fx.ghost(p.x, p.y, p.ang); }
    else {
      p.vx += ax * P.accel * dt; p.vy += ay * P.accel * dt;
      const f = Math.exp(-P.friction * (al > 0 ? .35 : 1) * dt); p.vx *= f; p.vy *= f;
      const max = P.maxSpeed * p.slow, sp = Math.hypot(p.vx, p.vy); if (sp > max) { const s = U.lerp(sp, max, Math.min(1, dt * 14)) / sp; p.vx *= s; p.vy *= s; }
    }
    p.x = U.clamp(p.x + p.vx * dt, p.r, C.WORLD.w - p.r); p.y = U.clamp(p.y + p.vy * dt, p.r, C.WORLD.h - p.r);
    if (inp.firing && p.fireCd <= 0) { p.fireCd = 1 / C.weapons[p.weapon].fireRate; shoot(p); }
    if (inp.wantPulse && p.pulseCd <= 0) pulse(p);
    if (inp.wantUlt && p.ult >= 1) ult(p);
  }
  function updatePickups(dt) {
    let j = 0;
    for (const o of G.orbs) {
      o.life -= dt; if (o.life <= 0) continue;
      const p = G.players.find(q => q.hp > 0 && Math.hypot(o.x - q.x, o.y - q.y) < q.r + 16);
      if (p) { as(p, () => { p.hp = Math.min(p.maxHp, p.hp + C.healthOrb.heal); Sfx.pickup(); fx.ring(o.x, o.y, 5, 40, .3, '#6fbf98', 4); fx.text(o.x, o.y - 16, '+' + C.healthOrb.heal, '#6fbf98'); }); continue; }
      G.orbs[j++] = o;
    }
    G.orbs.length = j;
    j = 0;
    for (const c of G.crates) {
      c.life -= dt; if (c.life <= 0) continue;
      const p = G.players.find(q => q.hp > 0 && Math.hypot(c.x - q.x, c.y - q.y) < q.r + 20);
      if (p) { as(p, () => equip(p, c.kind)); continue; }
      G.crates[j++] = c;
    }
    G.crates.length = j;
  }
  // co-op: a downed player is revived by a teammate standing on them
  function updateRevives(dt) {
    const R = C.coop.revive;
    for (const p of G.players) {
      if (!p.dead || p.left) continue;
      const helper = G.players.some(q => q.hp > 0 && Math.hypot(q.x - p.x, q.y - p.y) < R.dist);
      p.rev = helper ? p.rev + dt : Math.max(0, p.rev - dt * .5);
      if (p.rev >= R.time) {
        p.dead = false; p.rev = 0; p.hp = R.hp; p.iframes = 1.5; p.hurtT = 0;
        fx.ring(p.x, p.y, 10, 120, .5, '#6fbf98', 6); Sfx.pickup(); G.say(`P${p.slot + 1} REVIVED`, '#6fbf98', 34);
      }
    }
  }

  function updateBullets(dt) {
    let j = 0;
    for (const b of G.bullets) {
      b.life -= dt;
      const sub = Math.max(1, Math.ceil(Math.hypot(b.vx, b.vy) * dt / 12)), sdt = dt / sub; // sub-steps so fast rail shots can't tunnel
      let dead = false;
      for (let s = 0; s < sub && !dead; s++) {
        b.x += b.vx * sdt; b.y += b.vy * sdt;
        if (b.life <= 0 || b.x < 0 || b.y < 0 || b.x > C.WORLD.w || b.y > C.WORLD.h) {
          if (b.kind === 'rocket') explode(b); else if (b.life > 0) fx.sparks(b.x, b.y, Math.atan2(-b.vy, -b.vx), 1.2, 3, '#a8649a', 250);
          dead = true; break;
        }
        for (const e of AI.near(G, b.x, b.y, near)) {
          if (!e.alive || b.hit.includes(e.id) || e.rise > 0) continue;
          const rr = e.r + (b.kind === 'rocket' ? 6 : 3); if ((e.x - b.x) ** 2 + (e.y - b.y) ** 2 > rr * rr) continue;
          b.hit.push(e.id);
          const n = Math.hypot(b.vx, b.vy); damageEnemy(e, b.dmg * (b.crit ? P.critMult : 1), b.crit, b.vx / n * b.knock, b.vy / n * b.knock, b.kind === 'rail');
          fx.sparks(b.x, b.y, Math.atan2(-b.vy, -b.vx), 1.4, b.crit ? 8 : 4, b.crit ? '#d6b85c' : b.color, 380);
          if (b.kind === 'rocket') { explode(b); dead = true; break; }
          if (--b.pierce < 0) { dead = true; break; }
        }
      }
      if (b.kind === 'rocket' && !dead && Math.random() < .7) fx.blood(b.x, b.y, 1, '#c08050', 40);
      if (!dead) G.bullets[j++] = b;
    }
    G.bullets.length = j;
  }

  // ---------- run flow ----------
  function playerDown(p) {
    p.dead = true; p.hp = 0; p.rev = 0; p.dashT = 0;
    as(p, () => { Sfx.death(); E.addShake(1); fx.blood(p.x, p.y, 60, Render.PCOL[p.slot], 520); fx.ring(p.x, p.y, 10, 200, .8, '#c4475e', 8); });
    if (G.players.every(q => q.hp <= 0)) die();
    else G.say(`P${p.slot + 1} DOWN · STAND ON THEM TO REVIVE`, '#c4475e', 28);
  }
  function die() {
    G.state = 'dying'; G.endT = 0; G.timeScale = .25; G.hitstop = .18; E.cam.targetZoom = 1.35;
  }
  function win() {
    G.state = 'won'; G.endT = 0; G.t = C.RUN_LENGTH; Sfx.win(); G.whiteFlash = 1; E.addShake(1); E.cam.targetZoom = 1;
    for (const e of G.enemies) if (e.alive) { e.alive = false; fx.blood(e.x, e.y, 10, Render.BLOOD[e.type], 300); }
    G.eproj.length = 0; G.say('180s CLUB', '#d6b85c', 72);
    for (const p of G.players) if (p.hp > 0) for (let i = 0; i < 6; i++) fx.ring(p.x, p.y, 10, 200 + i * 120, .6 + i * .15, i % 2 ? '#d6b85c' : Render.PCOL[p.slot], 6);
  }
  function finish() {
    const win = G.state === 'won', time = win ? C.RUN_LENGTH : G.t, d = Store.data, n = G.players.length;
    const prevBest = d.best; let isBest = false;
    if (!G.coop) {   // co-op runs don't touch the solo best / daily results
      isBest = time > prevBest; if (isBest) d.best = time; if (win) d.wins++;
      d.daily[G.seed] = Math.max(d.daily[G.seed] || 0, time);
      const keys = Object.keys(d.daily).sort(); while (keys.length > 30) delete d.daily[keys.shift()];
      Store.save();
    }
    let status = win ? 'SURVIVED 180.0s' : (C.RUN_LENGTH - time <= 30 ? `DIED AT ${U.secs(time)}s — SO CLOSE` : `DIED AT ${U.secs(time)}s`);
    if (G.coop) status = (win ? 'SURVIVED 180.0s' : `TEAM DIED AT ${U.secs(time)}s`) + ` · CO-OP x${n}`;
    G.result = { win, time, kills: G.kills, rank: U.rankFor(time), seed: G.seed, status, attempt: d.attempts, prevBest, isBest, coop: G.coop ? n : 0 };
    G.state = 'over'; G.overT = 0; G.timeScale = 1; E.cam.targetZoom = 1;
    showOver(G.result);
    if (Net.role === 'host') Net.send({ t: 'result', run: G.runId, r: G.result });
  }
  function hideOverlays() { ['menu', 'over', 'pause', 'lobby'].forEach(id => $(id).classList.add('hidden')); document.body.classList.add('playing'); }
  function startRun() {
    if (Net.role === 'guest') { toast('Waiting for the host to start'); return; }
    const ids = Net.role === 'host' ? [1, ...Net.guests.map(g => g.id)] : [1];
    Sfx.init(); reset(false, ids, 1); G.runId++; G.state = 'play'; Store.data.attempts++; Store.save(); Sfx.start();
    hideOverlays();
    G.say(G.coop ? `CO-OP x${ids.length} · ` + C.phases[G.phase].name : C.phases[G.phase].name, '#6fb8c2', G.coop ? 32 : 40);
    input.pressed.clear(); input.ldown = false;
    if (Net.role === 'host') Net.send({ t: 'start', run: G.runId, ids });
  }

  function step(dt) {
    if (G.state === 'paused') return;
    G.redFlash = Math.max(0, G.redFlash - dt * 2.5); G.whiteFlash = Math.max(0, G.whiteFlash - dt * 2);
    if (G.banner) G.banner.life -= dt;
    if (G.hitstop > 0) { G.hitstop -= dt; E.updateCamera(E.cam.x, E.cam.y, dt); return; }
    const sdt = dt * G.timeScale;
    if (G.state === 'play') {
      G.t += sdt;
      const ph = C.phases.reduce((a, q, i) => G.t >= q.start ? i : a, 0);
      if (ph !== G.phase) { G.phase = ph; G.say(C.phases[ph].name, ph === 2 ? '#b8404f' : '#c99a52', 46); Sfx.phase(); E.addShake(.4); }
      const left = C.RUN_LENGTH - G.t;
      if (left <= 15) { E.cam.targetZoom = C.FINAL_ZOOM; const s = Math.ceil(left); if (s !== G.lastTick && s > 0) { G.lastTick = s; Sfx.tick(15 - s); } }
      if (!G.coop && !G.bestBeaten && G.best > 0 && G.t > G.best) { G.bestBeaten = true; G.say('NEW BEST!', '#d6b85c', 50); Sfx.newBest(); }
      G.crateT -= sdt; if (G.crateT <= 0) { G.crateT = U.lerp(C.crates.every[0], C.crates.every[1], Math.random()); for (const p of G.players) if (p.hp > 0) spawnCrateNear(p); }
      if (G.t >= C.RUN_LENGTH) win();
      if (G.state === 'play') for (const p of G.players) if (p.hp <= 0 && !p.dead) { playerDown(p); if (G.state !== 'play') break; }
      if (G.state === 'play' && G.coop) updateRevives(sdt);
    } else if (G.state === 'menu') G.t += sdt;
    else if (G.state === 'dying' || G.state === 'won') { G.endT += dt; if (G.endT > (G.state === 'won' ? 1.6 : 1.2)) finish(); }
    else if (G.state === 'over') G.overT += dt;

    if (G.state === 'play' || G.state === 'menu') {
      for (const p of G.players) if (p.hp > 0) as(p, () => updatePlayer(p, sdt, inputFor(p)));
      updatePickups(sdt); AI.director(G, sdt);
    }
    if (G.state !== 'over') {
      AI.buildGrid(G); AI.updateEnemies(G, sdt); updateBullets(sdt); AI.updateProjectiles(G, sdt); AI.updateHazards(G, sdt);
      G.enemies = G.enemies.filter(e => e.alive);
    }
    E.updateParticles(sdt);
    const cp = camTarget(); E.updateCamera(cp.x, cp.y, dt);
    input.pressed.clear(); input.rclick = false;
  }
  // follow yourself; once down, follow a living teammate
  function camTarget() { const p = G.player; return p.hp > 0 || !G.coop ? p : G.players.find(q => q.hp > 0 && !q.left) || p; }

  // ============================================================
  //  LAN CO-OP SYNC. The host simulates everything; guests send
  //  input and render the host's snapshots + replayed effects.
  // ============================================================
  const ETYPES = Object.keys(C.enemies), WEAP = Object.keys(C.weapons), ESTATE = ['chase', 'hide', 'lunge', 'tele', 'charge'];
  const R1 = v => Math.round(v * 10) / 10, R2 = v => Math.round(v * 100) / 100;
  const SNAP_EVERY = 4;   // host ticks per snapshot (120 Hz / 4 = 30 Hz)
  // effects are recorded on the host and replayed on guests; personal ones only reach their owner
  const PERSONAL = new Set(['s:hurt', 's:weaponGet', 's:empty', 'shake', 'say']);
  const SFX_SYNC = ['gun', 'weaponGet', 'empty', 'scream', 'clank', 'hit', 'crit', 'kill', 'bigKill', 'dash', 'pulse', 'ult', 'hurt', 'pickup', 'spit', 'boom', 'tick', 'phase', 'bossRoar', 'death', 'win'];
  function hook(obj, name, key) {
    const f = obj[name];
    obj[name] = function (...a) {
      if (Net.role === 'host' && G.coop && !G.demo) {
        G.evOut.push([G.owner, key, ...a.map(v => typeof v === 'number' ? R2(v) : v)]);
        if (G.owner && G.owner !== Net.myId && PERSONAL.has(key)) return;
      }
      return f.apply(obj, a);
    };
  }
  for (const n of ['sparks', 'blood', 'stain', 'shell', 'flash', 'ring', 'text', 'ghost']) hook(E.fx, n, 'f:' + n);
  for (const n of SFX_SYNC) hook(Sfx, n, 's:' + n);
  hook(E, 'addShake', 'shake'); hook(G, 'say', 'say');

  function playEvents(list) {
    for (const [owner, key, ...a] of list) {
      if (owner && owner !== Net.myId && PERSONAL.has(key)) continue;
      if (key === 'shake') E.addShake(...a);
      else if (key === 'say') G.say(...a);
      else if (key[0] === 'f') E.fx[key.slice(2)](...a);
      else if (key[0] === 's') Sfx[key.slice(2)](...a);
    }
  }

  function snapshot() {
    return { t: 's', r: G.runId, q: ++G.seq, tm: R2(G.t), st: G.state, k: G.kills, ph: G.phase,
      P: G.players.map(p => [p.id, R1(p.x), R1(p.y), R2(p.ang), R1(p.hp), WEAP.indexOf(p.weapon), p.ammo === Infinity ? -1 : p.ammo, R2(p.dashCd), R2(p.pulseCd), R2(p.ult), R2(p.iframes), R2(p.hurtT), R2(p.recoil), p.dead ? 1 : 0, R2(p.rev), p.left ? 1 : 0]),
      E: G.enemies.filter(e => e.alive).map(e => [e.id, ETYPES.indexOf(e.type), R1(e.x), R1(e.y), R2(e.ang), R1(e.hp), R1(e.maxHp), R2(e.flash), R2(e.rise), R2(e.vis), R2(e.buff), ESTATE.indexOf(e.state), R2(e.cdx), R2(e.cdy), R2(e.t), R2(e.wob)]),
      B: G.bullets.map(b => [R1(b.x), R1(b.y), Math.round(b.vx), Math.round(b.vy), WEAP.indexOf(b.kind), b.crit ? 1 : 0]),
      X: G.eproj.map(b => [R1(b.x), R1(b.y), Math.round(b.vx), Math.round(b.vy), b.r]),
      H: G.hazards.map(h => [h.type === 'acid' ? 0 : 1, R1(h.x), R1(h.y), R1(h.r), R2(h.life), h.max]),
      O: G.orbs.map(o => [R1(o.x), R1(o.y), R2(o.life)]),
      K: G.crates.map(c => [R1(c.x), R1(c.y), WEAP.indexOf(c.kind), R2(c.life)]) };
  }
  function hostNet() {
    if (Net.role !== 'host' || !G.coop || G.demo) return;
    if (++G.tick % SNAP_EVERY) return;
    if (G.evOut.length) { Net.send({ t: 'ev', run: G.runId, e: G.evOut }); G.evOut = []; }
    if (G.state !== 'over') Net.send(snapshot(), true);
  }

  function applySnap(s) {
    if (s.r !== G.runId || s.q <= G.seq) return;   // stale or from a previous run
    G.seq = s.q; G.t = s.tm; G.kills = s.k; G.phase = s.ph; G.lastSnap = performance.now();
    if (G.state !== 'over' && (s.st === 'play' || s.st === 'dying' || s.st === 'won')) G.state = s.st;
    for (const a of s.P) {
      const p = G.players.find(q => q.id === a[0]); if (!p) continue;
      if (p === G.player && a[4] < p.hp - .5 && a[13] === 0) G.redFlash = .9;
      p.tx = a[1]; p.ty = a[2]; if (p !== G.player) p.ang = a[3]; p.hp = a[4]; p.weapon = WEAP[a[5]]; p.ammo = a[6] < 0 ? Infinity : a[6];
      p.dashCd = a[7]; p.pulseCd = a[8]; p.ult = a[9]; p.iframes = a[10]; p.hurtT = a[11]; p.recoil = a[12]; p.dead = !!a[13]; p.rev = a[14]; p.left = !!a[15];
      if (p.fresh) { p.x = p.tx; p.y = p.ty; p.fresh = false; }
    }
    const map = G.emap, next = new Map(), list = [];
    for (const a of s.E) {
      let e = map.get(a[0]);
      const type = ETYPES[a[1]];
      if (!e) e = { id: a[0], type, x: a[2], y: a[3], r: C.enemies[type].r, alive: true, kx: 0, ky: 0 };
      e.tx = a[2]; e.ty = a[3]; e.ang = a[4]; e.hp = a[5]; e.maxHp = a[6]; e.flash = Math.max(e.flash || 0, a[7]); e.rise = a[8]; e.vis = a[9]; e.buff = a[10];
      e.state = ESTATE[a[11]]; e.cdx = a[12]; e.cdy = a[13]; e.t = a[14]; e.wob = a[15];
      next.set(e.id, e); list.push(e);
    }
    G.emap = next; G.enemies = list;
    G.bullets = s.B.map(a => ({ x: a[0], y: a[1], vx: a[2], vy: a[3], kind: WEAP[a[4]], crit: !!a[5], color: C.weapons[WEAP[a[4]]].color }));
    G.eproj = s.X.map(a => ({ x: a[0], y: a[1], vx: a[2], vy: a[3], r: a[4] }));
    G.hazards = s.H.map(a => ({ type: a[0] ? 'slow' : 'acid', x: a[1], y: a[2], r: a[3], life: a[4], max: a[5] }));
    G.orbs = s.O.map(a => ({ x: a[0], y: a[1], life: a[2] }));
    G.crates = s.K.map(a => ({ x: a[0], y: a[1], kind: WEAP[a[2]], life: a[3] }));
  }

  const guestCount = { d: 0, p: 0, u: 0 };
  function guestStep(dt) {
    G.redFlash = Math.max(0, G.redFlash - dt * 2.5); G.whiteFlash = Math.max(0, G.whiteFlash - dt * 2);
    if (G.banner) G.banner.life -= dt;
    const k = 1 - Math.exp(-dt * 22);
    for (const e of G.enemies) { e.x += (e.tx - e.x) * k; e.y += (e.ty - e.y) * k; e.flash = Math.max(0, e.flash - dt * 7); e.t += dt; }
    for (const p of G.players) if (p.tx !== undefined) { p.x += (p.tx - p.x) * k; p.y += (p.ty - p.y) * k; }
    for (const b of G.bullets) { b.x += b.vx * dt; b.y += b.vy * dt; }
    for (const b of G.eproj) { b.x += b.vx * dt; b.y += b.vy * dt; }
    for (const o of G.orbs) o.life -= dt;
    for (const c of G.crates) c.life -= dt;
    for (const h of G.hazards) h.life -= dt;
    if (G.state === 'over') G.overT += dt;
    const me = G.player, live = G.state === 'play' && me.hp > 0;
    if (live) {
      const i = readKeys();
      if (i.wantDash) guestCount.d++; if (i.wantPulse) guestCount.p++; if (i.wantUlt) guestCount.u++;
      me.ang = Math.atan2(i.aimY - me.y, i.aimX - me.x);   // aim is drawn locally for zero-lag feel
      if (++G.tick % 2 === 0) Net.send({ t: 'in', i: [i.ax, i.ay, R1(i.aimX), R1(i.aimY), i.firing ? 1 : 0, guestCount.d, guestCount.p, guestCount.u] }, true);
    } else if (++G.tick % 30 === 0) Net.send({ t: 'in', i: [0, 0, me.x + 1, me.y, 0, guestCount.d, guestCount.p, guestCount.u] }, true);
    E.updateParticles(dt);
    if (G.state === 'play') { const left = C.RUN_LENGTH - G.t; E.cam.targetZoom = left <= 15 ? C.FINAL_ZOOM : 1; }
    else if (G.state === 'dying') E.cam.targetZoom = 1.35; else E.cam.targetZoom = 1;
    const cp = camTarget(); E.updateCamera(cp.x, cp.y, dt);
    input.pressed.clear(); input.rclick = false;
  }
  function guestStart(m) {
    Sfx.init(); reset(false, m.ids, Net.myId); G.runId = m.run; G.seq = 0; G.tick = 0; G.state = 'play'; G.netRun = true;
    for (const p of G.players) p.fresh = true;
    hideOverlays(); Sfx.start(); input.pressed.clear(); input.ldown = false;
    G.say(`CO-OP x${m.ids.length} · P${G.player.slot + 1}`, Render.PCOL[G.player.slot], 32);
  }
  function backToMenu(msg) {
    G.netRun = false; reset(true); G.state = 'menu'; document.body.classList.remove('playing');
    ['over', 'pause'].forEach(id => $(id).classList.add('hidden')); $('menu').classList.remove('hidden'); refreshMenu();
    if (msg) toast(msg, true);
  }

  Net.onmsg = (m, peer) => {
    if (Net.role === 'host') {
      if (m.t === 'in') { const p = G.players.find(q => q.id === peer.id); if (p && !G.demo) p.net = m.i; }
      return;
    }
    switch (m.t) {
      case 'hello': Net.myId = m.id; Lobby.render(); break;
      case 'lobby': Lobby.ids = m.ids; Lobby.render(); break;
      case 'start': guestStart(m); break;
      case 'ev': if (m.run === G.runId && G.netRun) playEvents(m.e); break;
      case 'result': if (m.run === G.runId && G.netRun) { G.result = m.r; G.state = 'over'; G.overT = 0; showOver(m.r); } break;
      case 's': if (G.netRun) applySnap(m); break;
    }
  };
  Net.onchange = () => {
    if (Net.role === 'host') {
      const ids = [1, ...Net.guests.map(g => g.id)];
      Net.send({ t: 'lobby', ids });
      if (G.coop && !G.demo) for (const p of G.players) if (p.id !== 1 && !ids.includes(p.id) && !p.left) { p.left = true; p.hp = 0; p.dead = true; G.say(`P${p.slot + 1} LEFT`, '#999', 28); }
    }
    Lobby.render(); refreshMenu();
  };
  Net.onlost = () => { const inRun = G.netRun; Lobby.reset(); if (inRun || G.state !== 'menu') backToMenu('Host disconnected'); else toast('Host disconnected', true); };

  // ============================================================
  //  LOBBY UI (invite / answer codes, QR show + camera scan)
  // ============================================================
  const Lobby = {
    ids: [], pending: null, scanning: null,
    open() { $('menu').classList.add('hidden'); $('lobby').classList.remove('hidden'); this.render(); },
    close() { this.stopScan(); $('lobby').classList.add('hidden'); if (G.state === 'menu') $('menu').classList.remove('hidden'); refreshMenu(); },
    reset() { this.stopScan(); this.pending = null; this.ids = []; $('lbInv').value = ''; $('lbAns').value = ''; $('lbAnswer').classList.add('hidden'); this.msg(''); this.render(); },
    msg(t, bad) { const m = $('lbMsg'); m.textContent = t; m.classList.toggle('bad', !!bad); },
    render() {
      const role = Net.role;
      $('lbChoose').classList.toggle('hidden', !!role);
      $('lbHostView').classList.toggle('hidden', role !== 'host');
      $('lbJoinView').classList.toggle('hidden', role !== 'guest' && !this.joining);
      if (!role && this.joining) $('lbChoose').classList.add('hidden');
      $('lbLeave').classList.toggle('hidden', !role && !this.joining);
      if (role === 'host') {
        const g = Net.guests;
        $('lbPlayers').innerHTML = [1, ...g.map(x => x.id)].map((id, i) => `<span class="pl" style="--c:${Render.PCOL[i]}">P${i + 1}${i === 0 ? ' (you)' : ''}</span>`).join('');
        $('lbInvite').classList.toggle('hidden', !this.pending || this.pending.open);
        $('lbAdd').classList.toggle('hidden', !Net.canInvite || (this.pending && !this.pending.open));
        $('lbStart').textContent = g.length ? `START CO-OP x${g.length + 1}` : 'START';
      }
      if (role === 'guest' || this.joining) {
        const p = Net.peers[0], on = p && p.open;
        $('lbWait').textContent = on ? `Connected as P${(this.ids.indexOf(Net.myId) + 1) || '?'} · ${this.ids.length || 1} player(s) in lobby · waiting for the host to press START` : $('lbAnswer').classList.contains('hidden') ? '' : 'Waiting for the host to paste your answer…';
        $('lbWait').classList.toggle('ok', !!on);
        $('lbInvBox').classList.toggle('hidden', !!on);
        if (on) $('lbAnswer').classList.add('hidden');
      }
    },
    async host() {
      Net.host(); this.joining = false; this.render(); await this.invite();
    },
    async invite() {
      try {
        this.msg('Preparing invite…');
        const p = await Net.invite(); this.pending = p;
        $('lbCode1').value = p.code; QR.toCanvas(p.code, $('lbQr1'), 5); $('lbAns').value = '';
        this.msg(''); this.render();
      } catch (e) { this.msg('Could not create an invite: ' + e.message, true); }
    },
    async connect() {
      const v = $('lbAns').value.trim(); if (!v || !this.pending) return;
      try {
        this.msg('Connecting…'); await Net.accept(this.pending, v);
        const p = this.pending;
        setTimeout(() => { if (!p.open && !p.closed && this.pending === p) this.msg('Still connecting… Both devices must be on the same Wi-Fi/LAN.', true); }, 8000);
        const wait = setInterval(() => { if (p.open) { clearInterval(wait); this.pending = null; this.msg(`P${Net.guests.length + 1} joined!`); this.render(); } else if (p.closed) { clearInterval(wait); this.msg('Connection failed. Make a new invite and try again.', true); this.pending = null; this.render(); } }, 200);
      } catch (e) { this.msg(e.message, true); }
    },
    async makeAnswer() {
      const v = $('lbInv').value.trim(); if (!v) return;
      try {
        this.msg('Preparing answer…');
        const code = await Net.join(v); this.joining = false; this.ids = [];
        $('lbCode2').value = code; QR.toCanvas(code, $('lbQr2'), 5); $('lbAnswer').classList.remove('hidden');
        this.msg(''); this.render();
      } catch (e) { this.msg(e.message, true); }
    },
    leave() { Net.leave(); this.joining = false; this.reset(); refreshMenu(); },
    async scan(target, then) {
      if (!('BarcodeDetector' in window)) { this.msg('QR scanning is not supported here: paste the code instead.', true); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        const v = $('lbCam'); v.srcObject = stream; v.classList.remove('hidden'); await v.play();
        const det = new BarcodeDetector({ formats: ['qr_code'] });
        this.scanning = { stream, timer: setInterval(async () => {
          try { const r = await det.detect(v); if (r[0] && /^(D1|FAKE)\|/.test(r[0].rawValue)) { $(target).value = r[0].rawValue; this.stopScan(); then(); } } catch (_) { }
        }, 250) };
        this.msg('Point the camera at the QR code on the other screen');
      } catch (e) { this.msg('Camera unavailable: ' + e.message, true); }
    },
    stopScan() { const s = this.scanning; if (!s) return; clearInterval(s.timer); s.stream.getTracks().forEach(t => t.stop()); $('lbCam').classList.add('hidden'); this.scanning = null; },
  };
  async function copyField(id) { const t = $(id); try { await navigator.clipboard.writeText(t.value); Lobby.msg('Copied'); } catch (_) { t.select(); document.execCommand('copy'); Lobby.msg('Copied'); } }

  // ---------- UI ----------
  function toast(msg, menu) { const t = $(menu ? 'mToast' : 'toast'); t.textContent = msg; clearTimeout(t.h); t.h = setTimeout(() => t.textContent = '', 3000); }
  function refreshMenu() {
    $('mBest').textContent = Store.data.best ? U.fmt(Store.data.best) : '--:--.-'; $('mAtt').textContent = Store.data.attempts; $('mSeed').textContent = '#' + G.seed;
    const n = Net.role === 'host' ? Net.guests.length + 1 : Net.role === 'guest' && Net.peers[0] && Net.peers[0].open ? Math.max(2, Lobby.ids.length) : 0;
    $('mCoop').textContent = n ? `CO-OP LOBBY · ${n}` : 'CO-OP · LAN';
    $('play').textContent = Net.role === 'guest' ? 'WAITING FOR HOST' : n > 1 ? `PLAY CO-OP x${n}` : 'PLAY';
  }
  function showOver(r) {
    document.body.classList.remove('playing');
    $('ovTitle').textContent = r.win ? '180s CLUB' : r.coop ? 'TEAM WIPED' : 'YOU DIED'; $('ovTitle').classList.toggle('win', r.win);
    $('ovTime').textContent = U.fmt(r.time); $('ovStatus').textContent = `${r.status} · ${r.rank} · ${r.kills} kills`;
    $('ovDelta').textContent = r.coop ? 'Co-op runs don\u2019t count toward your solo best.' : r.win ? 'You are among the very few. Flex it.' : r.isBest ? (r.prevBest ? `NEW BEST! +${U.secs(r.time - r.prevBest)}s` : 'First blood. Now beat it.') : `${U.secs(r.prevBest - r.time)}s short of your best (${U.fmt(r.prevBest)})`;
    G.card = ShareCard.render(r); $('ovCard').src = G.card.toDataURL('image/png');
    const guest = Net.role === 'guest';
    $('bRetry').disabled = guest; $('bRetry').innerHTML = guest ? 'WAITING FOR HOST…' : 'ONE MORE TRY <kbd>R</kbd>';
    $('bLobby').classList.toggle('hidden', !Net.active);
    $('over').classList.remove('hidden');
  }
  function setMute(m) { Sfx.setMuted(m); Store.data.muted = m; Store.save(); $('mute').textContent = m ? '🔇' : '🔊'; }

  $('play').addEventListener('click', e => { e.stopPropagation(); startRun(); });
  $('menu').addEventListener('mousedown', e => { if (e.button === 0 && G.state === 'menu' && !e.target.closest('button')) startRun(); });
  $('mCoop').addEventListener('click', e => { e.stopPropagation(); Lobby.open(); });
  $('pause').addEventListener('mousedown', () => resume());
  $('mute').addEventListener('click', e => { e.stopPropagation(); Sfx.init(); setMute(!Sfx.muted); e.currentTarget.blur(); });
  $('mute').addEventListener('mousedown', e => e.stopPropagation());
  $('bRetry').addEventListener('click', startRun);
  $('bLobby').addEventListener('click', () => { $('over').classList.add('hidden'); if (Net.role === 'guest') G.netRun = false; reset(true); G.state = 'menu'; Lobby.open(); });
  $('bCopy').addEventListener('click', async () => toast(await ShareCard.copy(G.card, G.result)));
  $('bDl').addEventListener('click', () => { ShareCard.download(G.card, G.result); toast('PNG saved'); });
  $('bX').addEventListener('click', () => ShareCard.shareX(G.result));
  $('bLink').addEventListener('click', async () => { const m = await ShareCard.shareLink(G.result); if (m) toast(m); });
  // lobby
  $('lbHost').addEventListener('click', () => Lobby.host());
  $('lbJoin').addEventListener('click', () => { Lobby.joining = true; Lobby.render(); $('lbInv').focus(); });
  $('lbAdd').addEventListener('click', () => Lobby.invite());
  $('lbCopy1').addEventListener('click', () => copyField('lbCode1'));
  $('lbCopy2').addEventListener('click', () => copyField('lbCode2'));
  $('lbConnect').addEventListener('click', () => Lobby.connect());
  $('lbMake').addEventListener('click', () => Lobby.makeAnswer());
  $('lbScan1').addEventListener('click', () => Lobby.scan('lbInv', () => Lobby.makeAnswer()));
  $('lbScan2').addEventListener('click', () => Lobby.scan('lbAns', () => Lobby.connect()));
  $('lbStart').addEventListener('click', () => { Lobby.stopScan(); startRun(); });
  $('lbBack').addEventListener('click', () => Lobby.close());
  $('lbLeave').addEventListener('click', () => Lobby.leave());
  if (!('BarcodeDetector' in window)) for (const id of ['lbScan1', 'lbScan2']) $(id).classList.add('hidden');

  const netGame = () => G.coop || Net.active;
  function pause() { if (G.state !== 'play' || netGame()) return; G.state = 'paused'; $('pause').classList.remove('hidden'); document.body.classList.remove('playing'); input.ldown = false; }
  function resume() { if (G.state !== 'paused') return; G.state = 'play'; $('pause').classList.add('hidden'); document.body.classList.add('playing'); input.pressed.clear(); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
  window.addEventListener('blur', pause);
  window.addEventListener('keydown', e => {
    if (isTyping() || !$('lobby').classList.contains('hidden')) return;
    if (e.code === 'KeyM') { Sfx.init(); setMute(!Sfx.muted); return; }
    if (G.state === 'menu') startRun();
    else if (G.state === 'paused') resume();
    else if (G.state === 'play' && (e.code === 'Escape' || e.code === 'KeyP')) pause();
    else if (G.state === 'over' && G.overT > .35 && (e.code === 'KeyR' || e.code === 'Enter')) startRun();
  });

  // ---------- boot ----------
  Store.load().then(() => { Sfx.setMuted(Store.data.muted); $('mute').textContent = Store.data.muted ? '🔇' : '🔊'; refreshMenu(); });
  reset(true);
  // ?promo: no real-time loop; tools/promo drives step/render frame by frame
  G.dev = { reset, step, startRun, finish, playerDown };
  if (new URLSearchParams(location.search).has('promo')) return;
  E.run(dt => { if (Net.role === 'guest' && G.netRun) guestStep(dt); else { step(dt); hostNet(); } }, () => Render.frame(G), DT);
})();
