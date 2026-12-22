'use strict';
// ============================================================
//  AI: spawn director, scripted events, zombie behaviours,
//      enemy projectiles, hazards, spatial grid
// ============================================================
const AI = (() => {
  const C = CONFIG, E = Engine, U = Util, fx = E.fx;
  let nextId = 1;
  const CELL = 64;

  // ---------- spatial grid ----------
  function buildGrid(G) {
    const g = G.grid = new Map();
    for (const e of G.enemies) { if (!e.alive) continue; const k = ((e.x / CELL) | 0) * 4096 + ((e.y / CELL) | 0); let a = g.get(k); if (!a) g.set(k, a = []); a.push(e); }
  }
  function near(G, x, y, out) {
    out.length = 0; const cx = (x / CELL) | 0, cy = (y / CELL) | 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const a = G.grid.get((cx + i) * 4096 + cy + j); if (a) for (const e of a) out.push(e); }
    return out;
  }

  // ---------- spawning ----------
  function spawn(G, type, x, y) {
    if (G.enemies.length >= (G.demo ? 45 : C.maxEnemies + C.coop.maxEnemiesPer * (G.diff.n - 1)) && type !== 'boss') return null;
    const c = C.enemies[type], k = U.clamp((G.t - 60) / 120, 0, 1);
    const hp = c.hp * (type === 'boss' ? G.diff.boss : 1 + C.hpGrowth * k);
    x = U.clamp(x, c.r + 8, C.WORLD.w - c.r - 8); y = U.clamp(y, c.r + 8, C.WORLD.h - c.r - 8);
    const e = { id: nextId++, type, x, y, vx: 0, vy: 0, kx: 0, ky: 0, r: c.r, hp, maxHp: hp,
      speed: c.speed * (.9 + G.rng() * .2) * (1 + C.speedGrowth * G.t / C.RUN_LENGTH), dmg: c.dmg, armor: c.armor || 0,
      flash: 0, t: 0, ang: 0, alive: true, buff: 0, vis: 0, wob: G.rng() * 6.283, rise: type === 'mimic' ? 0 : C.spawnRise,
      state: type === 'mimic' ? 'hide' : 'chase', cd: (c.fireCd || 0) * G.rng(), cd2: c.summonCd || 0, cd3: c.volleyCd || 0, fuse: 0, cdx: 0, cdy: 0 };
    if (type === 'boss') { e.cd = c.chargeCd; fx.ring(x, y, 10, 160, .7, '#b8404f', 8); Sfx.bossRoar(); E.addShake(.5); G.say('⚠ ABOMINATION ⚠', '#b8404f', 40); }
    else if (type !== 'mimic') fx.ring(x, y, c.r * 2.2, 4, .35, Render.COL[type], 2);
    G.enemies.push(e); return e;
  }
  function ringPoint(G, ang, rad) { const p = G.focus || G.player; return { x: p.x + Math.cos(ang) * rad, y: p.y + Math.sin(ang) * rad }; }
  function edgePoint(G) {
    const p = G.focus || G.player; let best = null;
    for (let i = 0; i < 8; i++) {
      const pt = ringPoint(G, G.rng() * 6.283, 520 + G.rng() * 220);
      pt.x = U.clamp(pt.x, 30, C.WORLD.w - 30); pt.y = U.clamp(pt.y, 30, C.WORLD.h - 30);
      if (Math.hypot(pt.x - p.x, pt.y - p.y) > 400) return pt; best = pt;
    }
    return best;
  }
  function flankPoint(G) { const p = G.focus || G.player; return ringPoint(G, p.ang + Math.PI + (G.rng() - .5) * 1.2, 380 + G.rng() * 140); }
  function pick(G, w) { let s = 0; for (const k in w) s += w[k]; let r = G.rng() * s; for (const k in w) { r -= w[k]; if (r <= 0) return k; } return 'runner'; }

  function directorKey(t) {
    const D = C.director; let i = 0; while (i < D.length - 2 && D[i + 1].t <= t) i++;
    const a = D[i], b = D[i + 1], k = U.clamp((t - a.t) / (b.t - a.t), 0, 1), w = {};
    for (const n of new Set([...Object.keys(a.w), ...Object.keys(b.w)])) w[n] = U.lerp(a.w[n] || 0, b.w[n] || 0, k);
    return { rate: U.lerp(a.rate, b.rate, k), flank: U.lerp(a.flank, b.flank, k), w };
  }

  function runEvent(G, ev) {
    G.focus = G.pickPlayer(); const p = G.focus, n = Math.round((ev.count || 0) * G.diff.ev);
    if (ev.type === 'flank') { G.say('FLANKED!', '#c25a6c', 34); for (let i = 0; i < n; i++) { const q = ringPoint(G, p.ang + Math.PI + (i / n - .5) * 1.6, 420); spawn(G, 'runner', q.x, q.y); } }
    if (ev.type === 'horde') { G.say('HORDE INCOMING', '#c99a52', 40); const a = G.rng() * 6.283; for (let i = 0; i < n; i++) { const q = ringPoint(G, a + (G.rng() - .5) * .9, 560 + G.rng() * 200); spawn(G, i % 7 === 0 ? 'brute' : 'runner', q.x, q.y); } }
    if (ev.type === 'ring') { G.say('SURROUNDED', '#b8404f', 44); for (let i = 0; i < n; i++) { const q = ringPoint(G, i / n * 6.283, 470); spawn(G, i % 9 === 0 ? 'brute' : i % 5 === 0 ? 'spitter' : 'runner', q.x, q.y); } }
    if (ev.type === 'slowzone') for (let i = 0; i < n; i++) { const q = ringPoint(G, G.rng() * 6.283, 150 + G.rng() * 320); addHazard(G, 'slow', U.clamp(q.x, 80, C.WORLD.w - 80), U.clamp(q.y, 80, C.WORLD.h - 80)); }
    if (ev.type === 'swarm') { G.say('SWARM!', '#c47a58', 40); const a = G.rng() * 6.283; for (let i = 0; i < n; i++) { const q = ringPoint(G, a + (G.rng() - .5) * 1.4, 480 + G.rng() * 160); spawn(G, 'crawler', q.x, q.y); } }
    if (ev.type === 'phalanx') { G.say('SHIELD WALL', '#c8ccd8', 40); const a = G.rng() * 6.283; for (let i = 0; i < n; i++) { const q = ringPoint(G, a + (i / (n - 1) - .5) * .8, 520); spawn(G, 'shielder', q.x, q.y); } const q = ringPoint(G, a, 640); spawn(G, 'screamer', q.x, q.y); }
    if (ev.type === 'stalkers') { G.say('SOMETHING IS WATCHING', '#8a7ab0', 34); for (let i = 0; i < n; i++) { const q = ringPoint(G, G.rng() * 6.283, 420 + G.rng() * 200); spawn(G, 'stalker', q.x, q.y); } }
    if (ev.type === 'boss') { const q = edgePoint(G); spawn(G, 'boss', q.x, q.y); }
  }

  function director(G, dt) {
    const t = G.demo ? 25 : G.t, k = directorKey(t);
    if (G.demo) k.w = { runner: 1, spitter: .2, brute: .1 };
    G.spawnAcc += k.rate * G.diff.rate * dt;
    while (G.spawnAcc >= 1) {
      G.spawnAcc -= 1; G.focus = G.pickPlayer();
      const type = pick(G, k.w);
      if (type === 'mimic') { const q = ringPoint(G, G.rng() * 6.283, 200 + G.rng() * 260); spawn(G, 'mimic', q.x, q.y); continue; }
      const pt = G.rng() < k.flank ? flankPoint(G) : edgePoint(G);
      const grp = type === 'runner' ? C.runnerGroup : type === 'crawler' ? C.crawlerGroup : null;
      const n = grp ? grp[0] + Math.floor(G.rng() * (grp[1] - grp[0] + 1)) : 1;
      for (let i = 0; i < n; i++) spawn(G, type, pt.x + (G.rng() - .5) * 60, pt.y + (G.rng() - .5) * 60);
    }
    if (!G.demo) while (G.evIdx < C.events.length && C.events[G.evIdx].t <= G.t) runEvent(G, C.events[G.evIdx++]);
  }

  // ---------- hazards & projectiles ----------
  function addHazard(G, type, x, y, r) { const h = C.hazards[type]; G.hazards.push({ type, x, y, r: r || h.r, life: h.life, max: h.life }); }
  function fire(G, e, ang, speed) { G.eproj.push({ x: e.x + Math.cos(ang) * e.r, y: e.y + Math.sin(ang) * e.r, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, r: 7, life: 2.2, dmg: C.enemies.spitter.dmg }); }

  function updateProjectiles(G, dt) {
    let j = 0;
    for (const b of G.eproj) {
      b.life -= dt; b.x += b.vx * dt; b.y += b.vy * dt;
      let dead = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > C.WORLD.w || b.y > C.WORLD.h;
      if (!dead) for (const p of G.players) if (p.hp > 0 && Math.hypot(b.x - p.x, b.y - p.y) < b.r + p.r && G.hurtPlayer(b.dmg, b, p)) { dead = true; break; }
      if (dead) { if (G.t >= C.phases[C.hazards.acid.fromPhase].start && !G.demo && G.rng() < .6) addHazard(G, 'acid', b.x, b.y); fx.blood(b.x, b.y, 6, '#9cb85a', 120); continue; }
      G.eproj[j++] = b;
    }
    G.eproj.length = j;
  }

  function updateHazards(G, dt) {
    for (const p of G.players) p.slow = 1;
    let j = 0;
    for (const h of G.hazards) {
      h.life -= dt; if (h.life <= 0) continue;
      for (const p of G.players) {
        if (p.hp <= 0 || Math.hypot(h.x - p.x, h.y - p.y) >= h.r + p.r * .3) continue;
        if (h.type === 'slow') p.slow = Math.min(p.slow, C.hazards.slow.mult);
        else if (p.iframes <= 0 && G.state === 'play') { p.hp -= C.hazards.acid.dps * dt; if (p === G.player) G.redFlash = Math.max(G.redFlash, .25); if (Math.random() < .2) fx.blood(p.x, p.y, 1, '#9cb85a', 80); }
      }
      G.hazards[j++] = h;
    }
    G.hazards.length = j;
  }

  // ---------- zombies ----------
  const tmp = [];
  function explodeMimic(G, e) {
    const c = C.enemies.mimic; e.alive = false; Sfx.boom(); E.addShake(.35);
    fx.flash(e.x, e.y, c.blast * 1.4, '#a8649a', .15); fx.ring(e.x, e.y, 10, c.blast, .3, '#a8649a', 6); fx.blood(e.x, e.y, 26, '#a8649a', 380);
    for (const p of G.players) if (p.hp > 0 && Math.hypot(p.x - e.x, p.y - e.y) < c.blast + p.r) G.hurtPlayer(c.dmg, e, p);
  }
  function updateEnemies(G, dt) {
    for (const e of G.enemies) {
      if (!e.alive) continue;
      const p = G.nearest(e.x, e.y);
      e.t += dt; e.flash = Math.max(0, e.flash - dt * 7);
      const kd = Math.exp(-7 * dt); e.kx *= kd; e.ky *= kd;
      if (e.rise > 0) { e.rise -= dt; e.x += e.kx * dt; e.y += e.ky * dt; continue; }
      const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
      if (e.buff > 0) e.buff -= dt;
      let tx = ux, ty = uy, sp = e.speed * (e.buff > 0 ? C.enemies.screamer.buff : 1), steer = 6;
      switch (e.type) {
        case 'runner': {
          const lx = p.x + p.vx * .25 - e.x, ly = p.y + p.vy * .25 - e.y, ld = Math.hypot(lx, ly) || 1, wz = Math.sin(e.t * 4 + e.wob) * .35;
          tx = lx / ld - uy * wz; ty = ly / ld + ux * wz; break;
        }
        case 'spitter': {
          const c = C.enemies.spitter, side = Math.sin(e.wob) > 0 ? 1 : -1;
          if (d > c.range + 40) { } else if (d < c.range - 70) { tx = -ux; ty = -uy; } else { tx = -uy * side; ty = ux * side; sp *= .6; }
          e.cd -= dt;
          if (e.cd <= 0 && d < c.range + 140) { e.cd = c.fireCd * (.8 + G.rng() * .4); const tt = d / c.projSpeed; fire(G, e, Math.atan2(p.y + p.vy * tt * .6 - e.y, p.x + p.vx * tt * .6 - e.x), c.projSpeed); Sfx.spit(); }
          break;
        }
        case 'mimic': {
          const c = C.enemies.mimic;
          if (e.state === 'hide') { tx = ty = 0; if (d < c.triggerDist) reveal(e); }
          else { sp = c.speed; steer = 10; e.fuse -= dt; if (d < e.r + p.r + 6 || e.fuse <= 0) { explodeMimic(G, e); continue; } }
          break;
        }
        case 'crawler': { const wz = Math.sin(e.t * 9 + e.wob) * .6; tx = ux - uy * wz; ty = uy + ux * wz; steer = 9; break; }
        case 'bloater': break;
        case 'screamer': {
          const c = C.enemies.screamer;
          if (d < c.range - 80) { tx = -ux; ty = -uy; } else if (d < c.range + 40) { tx = -uy; ty = ux; sp *= .5; }
          e.cd -= dt;
          if (e.cd <= 0 && d < c.range + 220) {
            e.cd = c.screamCd; Sfx.scream(); fx.ring(e.x, e.y, 10, c.screamR, .6, '#6b93bf', 6); fx.ring(e.x, e.y, 10, c.screamR * .6, .4, '#b8c8d8', 3);
            for (const o of G.enemies) if (o.alive && o !== e && Math.hypot(o.x - e.x, o.y - e.y) < c.screamR) o.buff = c.buffTime;
          }
          break;
        }
        case 'shielder': break;
        case 'stalker': {
          const seen = d < C.enemies.stalker.revealDist || e.flash > 0 || e.seen > 0;
          if (e.seen > 0) e.seen -= dt;
          e.vis += ((seen ? 1 : 0) - e.vis) * Math.min(1, dt * 8);
          const wz = Math.sin(e.t * 2 + e.wob) * .5; tx = ux - uy * wz; ty = uy + ux * wz; steer = 8; break;
        }
        case 'boss': {
          const c = C.enemies.boss;
          if (e.state === 'chase') {
            e.cd -= dt; e.cd2 -= dt; e.cd3 -= dt;
            if (e.cd <= 0 && d < 700) { e.state = 'tele'; e.st = .65; e.cdx = ux; e.cdy = uy; }
            if (e.cd2 <= 0) { e.cd2 = c.summonCd; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; spawn(G, 'runner', e.x + Math.cos(a) * 70, e.y + Math.sin(a) * 70); } }
            if (e.cd3 <= 0) { e.cd3 = c.volleyCd; const n = 12, o = G.rng() * 6.283; for (let i = 0; i < n; i++) fire(G, e, o + i / n * 6.283, 240); Sfx.spit(); }
          } else if (e.state === 'tele') { tx = ty = 0; e.st -= dt; e.ang = Math.atan2(e.cdy, e.cdx); if (e.st <= 0) { e.state = 'charge'; e.st = .75; E.addShake(.2); } }
          else if (e.state === 'charge') { tx = e.cdx; ty = e.cdy; sp = c.chargeSpeed; steer = 20; e.st -= dt; if (Math.random() < .5) fx.sparks(e.x, e.y, Math.atan2(-e.cdy, -e.cdx), 1, 1, '#b8404f', 200); if (e.st <= 0) { e.state = 'chase'; e.cd = c.chargeCd; } }
          break;
        }
      }
      const k = Math.min(1, dt * steer);
      e.vx += (tx * sp - e.vx) * k; e.vy += (ty * sp - e.vy) * k;
      if (e.state !== 'tele' && (e.vx || e.vy)) { const ta = Math.atan2(e.vy, e.vx); let da = ta - e.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); e.ang += da * Math.min(1, dt * (C.enemies[e.type].turn || 10)); }
      e.x += (e.vx + e.kx) * dt; e.y += (e.vy + e.ky) * dt;
      // separation
      if (!(e.type === 'mimic' && e.state === 'hide')) for (const o of near(G, e.x, e.y, tmp)) {
        if (o === e || !o.alive || (o.type === 'mimic' && o.state === 'hide')) continue;
        const sx = e.x - o.x, sy = e.y - o.y, rr = e.r + o.r, d2 = sx * sx + sy * sy;
        if (d2 < rr * rr && d2 > .01) { const dd = Math.sqrt(d2), push = (rr - dd) * .5, wE = o.r / rr; e.x += sx / dd * push * wE * 2; e.y += sy / dd * push * wE * 2; }
      }
      e.x = U.clamp(e.x, e.r, C.WORLD.w - e.r); e.y = U.clamp(e.y, e.r, C.WORLD.h - e.r);
      if (e.type !== 'mimic') for (const q of G.players) if (q.hp > 0 && Math.hypot(q.x - e.x, q.y - e.y) < e.r + q.r) G.hurtPlayer(e.dmg, e, q);
    }
  }
  function reveal(e) { if (e.state !== 'hide') return; e.state = 'lunge'; e.fuse = C.enemies.mimic.fuse; e.rise = 0; fx.ring(e.x, e.y, 5, 50, .25, '#a8649a', 4); Sfx.spit(); }

  return { buildGrid, near, spawn, director, updateEnemies, updateProjectiles, updateHazards, addHazard, reveal };
})();
