'use strict';
// ============================================================
//  RENDER: neon-noir sprites, arena floor, world draw, HUD
// ============================================================
const Render = (() => {
  const E = Engine, ctx = E.ctx, C = CONFIG;
  const COL = { player: '#6fb8c2', runner: '#c25a6c', brute: '#c99a52', spitter: '#8fb56a', mimic: '#a8649a', boss: '#b8404f', crawler: '#c47a58', bloater: '#aabb66', screamer: '#6b93bf', shielder: '#c8ccd8', stalker: '#8a7ab0', orb: '#6fbf98', acid: '#9cb85a', slow: '#7c6aa8', bullet: '#e8e0b8', crit: '#d6b85c' };
  const BLOOD = { runner: '#b04a5c', brute: '#b8873e', spitter: '#8fb56a', mimic: '#a8649a', boss: '#a83a48', crawler: '#c47a58', bloater: '#aabb66', screamer: '#6b93bf', shielder: '#a9b0c8', stalker: '#8a7ab0' };

  // ---------- sprites (drawn facing +x, rim = hitbox) ----------
  function zombie(type, revealed) {
    const r = C.enemies[type].r, col = COL[type];
    return E.sprite(type + (revealed ? 'R' : ''), (r + 22) * 2, x => {
      x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.ellipse(3, r * .35, r * 1.05, r * .8, 0, 0, 6.283); x.fill();
      x.globalAlpha = .85; x.strokeStyle = col; x.lineCap = 'round'; x.lineWidth = Math.max(4, r * .3);
      x.beginPath(); x.moveTo(r * .1, -r * .62); x.lineTo(r * 1.2, -r * .45); x.moveTo(r * .1, r * .62); x.lineTo(r * 1.2, r * .52); x.stroke();
      x.globalAlpha = 1;
      const g = x.createRadialGradient(-r * .3, -r * .35, r * .1, 0, 0, r); g.addColorStop(0, '#33203a'); g.addColorStop(1, '#09040b');
      x.fillStyle = g; x.beginPath(); x.arc(0, 0, r, 0, 6.283); x.fill();
      x.shadowColor = col; x.shadowBlur = 8; x.strokeStyle = col; x.lineWidth = type === 'brute' || type === 'boss' ? 4 : 2.5;
      x.beginPath(); x.arc(0, 0, r - 1, 0, 6.283); x.stroke();
      if (type === 'brute') { x.lineWidth = 3; x.beginPath(); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; x.lineTo(Math.cos(a) * r * .68, Math.sin(a) * r * .68); } x.closePath(); x.stroke(); }
      if (type === 'spitter') { x.fillStyle = 'rgba(156,184,90,.75)'; x.beginPath(); x.arc(-r * .42, 0, r * .5, 0, 6.283); x.fill(); }
      if (type === 'boss') { x.fillStyle = col; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; x.beginPath(); x.moveTo(Math.cos(a - .14) * r, Math.sin(a - .14) * r); x.lineTo(Math.cos(a) * r * 1.32, Math.sin(a) * r * 1.32); x.lineTo(Math.cos(a + .14) * r, Math.sin(a + .14) * r); x.fill(); } }
      if (type === 'crawler') { x.lineWidth = 2; for (let i = 0; i < 3; i++) { const a = -1 + i; x.beginPath(); x.moveTo(0, 0); x.lineTo(Math.cos(a + 1.6) * r * 1.8, Math.sin(a + 1.6) * r * 1.8); x.moveTo(0, 0); x.lineTo(Math.cos(-a - 1.6) * r * 1.8, Math.sin(-a - 1.6) * r * 1.8); x.stroke(); } }
      if (type === 'bloater') { x.fillStyle = 'rgba(170,187,102,.7)'; for (const [px, py, pr] of [[-.4, -.35, .28], [.1, .45, .22], [-.2, .2, .18], [.3, -.5, .16]]) { x.beginPath(); x.arc(r * px, r * py, r * pr, 0, 6.283); x.fill(); } }
      if (type === 'screamer') { x.lineWidth = 2; for (let i = 1; i <= 2; i++) { x.beginPath(); x.arc(r * .4, 0, r * (.55 + i * .35), -.6, .6); x.stroke(); } x.fillStyle = '#000'; x.beginPath(); x.ellipse(r * .55, 0, r * .22, r * .32, 0, 0, 6.283); x.fill(); }
      if (type === 'shielder') { x.lineWidth = 6; x.shadowBlur = 10; x.beginPath(); x.arc(0, 0, r + 5, -C.enemies.shielder.shieldArc, C.enemies.shielder.shieldArc); x.stroke(); x.lineWidth = 2; x.beginPath(); x.arc(0, 0, r + 10, -.6, .6); x.stroke(); }
      if (type === 'stalker') { x.lineWidth = 2; for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(r * .9, s * (r * .45 + i * 3)); x.lineTo(r * 1.55, s * (r * .3 + i * 4)); x.stroke(); } }
      if (type === 'mimic') { x.fillStyle = '#fff'; for (let i = 0; i < 8; i++) { const a = -.9 + i / 7 * 1.8; x.beginPath(); x.moveTo(Math.cos(a) * r * .9, Math.sin(a) * r * .9); x.lineTo(Math.cos(a) * r * .45, Math.sin(a) * r * .45); x.lineTo(Math.cos(a + .12) * r * .9, Math.sin(a + .12) * r * .9); x.fill(); } }
      x.shadowBlur = 6; x.fillStyle = type === 'spitter' ? '#d8e0b0' : '#e8e2c8';
      const eyes = type === 'boss' ? [[.5, -.32], [.62, 0], [.5, .32]] : [[.5, -.3], [.5, .3]];
      for (const [ex, ey] of eyes) { x.beginPath(); x.arc(r * ex, r * ey, Math.max(2, r * .13), 0, 6.283); x.fill(); }
    });
  }
  const orbSprite = () => E.sprite('orb', 60, x => {
    x.shadowColor = COL.orb; x.shadowBlur = 10; x.fillStyle = 'rgba(111,191,152,.25)'; x.beginPath(); x.arc(0, 0, 13, 0, 6.283); x.fill();
    x.strokeStyle = COL.orb; x.lineWidth = 2.5; x.stroke(); x.fillStyle = '#eafff5'; x.fillRect(-2.5, -8, 5, 16); x.fillRect(-8, -2.5, 16, 5);
  });
  const PCOL = ['#6fb8c2', '#d6b85c', '#8fd16a', '#e07ab8'];   // P1..P4
  const playerSprite = (col = COL.player) => E.sprite('player' + col, 70, x => {
    x.fillStyle = 'rgba(0,0,0,.5)'; x.beginPath(); x.ellipse(3, 6, 16, 12, 0, 0, 6.283); x.fill();
    const g = x.createRadialGradient(-4, -5, 2, 0, 0, 15); g.addColorStop(0, '#2a4248'); g.addColorStop(1, '#051318');
    x.fillStyle = g; x.beginPath(); x.arc(0, 0, 14, 0, 6.283); x.fill();
    x.shadowColor = col; x.shadowBlur = 10; x.strokeStyle = col; x.lineWidth = 3; x.stroke();
    x.fillStyle = '#d8eef0'; x.beginPath(); x.arc(5, 0, 4, 0, 6.283); x.fill();
  });

  // ---------- arena floor (pre-rendered once) ----------
  let floor = null;
  function buildFloor() {
    const W = C.WORLD.w, H = C.WORLD.h, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    const g = x.createRadialGradient(W / 2, H / 2, 100, W / 2, H / 2, W * .7); g.addColorStop(0, '#120c1e'); g.addColorStop(1, '#06050b');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
    const rnd = Util.rng(1337);
    for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(255,255,255,${rnd() * .035})`; x.fillRect(rnd() * W, rnd() * H, 2, 2); }
    x.strokeStyle = 'rgba(124,106,168,.07)'; x.lineWidth = 1;
    for (let gx = 0; gx <= W; gx += 80) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke(); }
    for (let gy = 0; gy <= H; gy += 80) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke(); }
    x.strokeStyle = 'rgba(168,100,154,.10)'; x.lineWidth = 2;
    for (let gx = 0; gx <= W; gx += 400) { x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke(); }
    for (let gy = 0; gy <= H; gy += 400) { x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke(); }
    x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 2;
    for (let i = 0; i < 40; i++) { let px = rnd() * W, py = rnd() * H; x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 5; k++) { px += (rnd() - .5) * 70; py += (rnd() - .5) * 70; x.lineTo(px, py); } x.stroke(); }
    for (let i = 0; i < 14; i++) { const px = rnd() * W, py = rnd() * H, r = 40 + rnd() * 90, hue = rnd() < .5 ? '168,100,154' : '111,184,194'; const pg = x.createRadialGradient(px, py, 0, px, py, r); pg.addColorStop(0, `rgba(${hue},.06)`); pg.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = pg; x.fillRect(px - r, py - r, r * 2, r * 2); }
    x.shadowColor = '#a8649a'; x.shadowBlur = 13; x.strokeStyle = '#a8649a'; x.lineWidth = 6; x.strokeRect(3, 3, W - 6, H - 6);
    floor = c;
  }

  // ---------- world ----------
  function world(G) {
    if (!floor) buildFloor();
    const t = performance.now() / 1000;
    E.worldTransform();
    ctx.drawImage(floor, 0, 0);
    for (const h of G.hazards) {
      const a = Math.min(1, h.life / 1.2, (h.max - h.life) * 4);
      const col = h.type === 'acid' ? '156,184,90' : '124,106,168';
      const g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, h.r);
      g.addColorStop(0, `rgba(${col},${.32 * a})`); g.addColorStop(.8, `rgba(${col},${.18 * a})`); g.addColorStop(1, `rgba(${col},0)`);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h.x, h.y, h.r, 0, 6.283); ctx.fill();
      ctx.strokeStyle = `rgba(${col},${.6 * a})`; ctx.lineWidth = 2; ctx.setLineDash([10, 8]); ctx.lineDashOffset = t * 30;
      ctx.beginPath(); ctx.arc(h.x, h.y, h.r * (.96 + Math.sin(t * 4 + h.x) * .03), 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
    }
    E.drawParticles(true);
    const orb = orbSprite();
    for (const o of G.orbs) { const b = Math.sin(t * 4 + o.x) * 3; ctx.globalAlpha = o.life < 2 ? (Math.sin(t * 20) > 0 ? 1 : .3) : 1; ctx.drawImage(orb, o.x - 30, o.y - 30 + b); }
    ctx.globalAlpha = 1;
    for (const c of G.crates) {
      const W = C.weapons[c.kind], b = Math.sin(t * 3 + c.x) * 3;
      ctx.save(); ctx.translate(c.x, c.y + b); ctx.rotate(Math.sin(t * 2 + c.y) * .15);
      if (c.life < 3 && Math.sin(t * 22) < 0) ctx.globalAlpha = .35;
      ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillRect(-15, -11, 34, 30);
      ctx.fillStyle = '#1a1024'; ctx.fillRect(-17, -15, 34, 30);
      ctx.shadowColor = W.color; ctx.shadowBlur = 9; ctx.strokeStyle = W.color; ctx.lineWidth = 2.5; ctx.strokeRect(-17, -15, 34, 30);
      ctx.beginPath(); ctx.moveTo(-17, -5); ctx.lineTo(17, -5); ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = W.color; ctx.textAlign = 'center'; ctx.font = '900 12px Impact,"Arial Black",sans-serif'; ctx.fillText(W.icon, 0, 10);
      ctx.font = '900 11px Impact,"Arial Black",sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(W.name, 0, -24);
      ctx.restore(); ctx.globalAlpha = 1;
    }
    for (const e of G.enemies) {
      if (e.type === 'mimic' && e.state === 'hide') {
        const b = Math.sin(t * 4 + e.x) * 3; ctx.drawImage(orb, e.x - 30, e.y - 30 + b);
        if ((t + e.wob) % 1.9 < .07) { ctx.globalAlpha = .7; ctx.fillStyle = COL.mimic; ctx.beginPath(); ctx.arc(e.x, e.y + b, 13, 0, 6.283); ctx.fill(); ctx.globalAlpha = 1; } // the tell
        continue;
      }
      const spr = zombie(e.type, e.type === 'mimic'), s = spr.width;
      ctx.save(); ctx.translate(e.x, e.y);
      if (e.rise > 0) { const k = 1 - e.rise / C.spawnRise; ctx.globalAlpha = k; ctx.scale(.4 + .6 * k, .4 + .6 * k); }
      if (e.type === 'stalker') ctx.globalAlpha *= .07 + .93 * e.vis + Math.max(0, Math.sin(t * 13 + e.wob)) * .06;
      ctx.rotate(e.ang + Math.sin(e.t * (e.type === 'crawler' ? 22 : 9) + e.wob) * .08);
      ctx.drawImage(spr, -s / 2, -s / 2);
      if (e.flash > 0) { ctx.globalAlpha = e.flash * .8; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, 0, e.r, 0, 6.283); ctx.fill(); }
      ctx.restore(); ctx.globalAlpha = 1;
      if (e.buff > 0) { ctx.strokeStyle = `rgba(107,147,191,${.5 + .3 * Math.sin(t * 25)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 6, 0, 6.283); ctx.stroke(); }
      if (e.type === 'bloater') { const k = .5 + .5 * Math.sin(t * 6 + e.wob); ctx.strokeStyle = `rgba(170,187,102,${.12 + .12 * k})`; ctx.setLineDash([6, 6]); ctx.beginPath(); ctx.arc(e.x, e.y, C.enemies.bloater.blast, 0, 6.283); ctx.stroke(); ctx.setLineDash([]); }
      if (e.type === 'mimic' && e.state === 'lunge') { ctx.strokeStyle = `rgba(168,100,154,${.4 + .4 * Math.sin(t * 40)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(e.x, e.y, C.enemies.mimic.blast, 0, 6.283); ctx.stroke(); }
      if (e.type === 'boss' && e.state === 'tele') {
        ctx.strokeStyle = `rgba(184,64,79,${.35 + .35 * Math.sin(t * 30)})`; ctx.lineWidth = e.r * 1.6; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + e.cdx * 520, e.y + e.cdy * 520); ctx.stroke(); ctx.lineCap = 'butt';
      }
      if (e.type === 'brute' || e.type === 'boss' || e.type === 'bloater' || e.type === 'shielder') { if (e.hp < e.maxHp) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(e.x - e.r, e.y - e.r - 12, e.r * 2, 4); ctx.fillStyle = COL[e.type]; ctx.fillRect(e.x - e.r, e.y - e.r - 12, e.r * 2 * e.hp / e.maxHp, 4); } }
    }
    ctx.globalCompositeOperation = 'lighter';
    const acid = glow('acid', '#e4ead0', COL.acid, .4);
    for (const p of G.eproj) { const R = p.r * 2.2; ctx.drawImage(acid, p.x - R, p.y - R, R * 2, R * 2); }
    ctx.lineCap = 'round';
    for (const b of G.bullets) {
      if (b.kind === 'rocket') { ctx.drawImage(glow('f' + b.color, '#fff', b.color, .35), b.x - 16, b.y - 16, 32, 32); continue; }
      const tail = b.kind === 'rail' ? .05 : .022;
      ctx.strokeStyle = b.crit ? COL.crit : (b.color || COL.bullet); ctx.lineWidth = b.kind === 'rail' ? 6 : b.crit ? 4 : b.kind === 'smg' ? 2 : 2.6;
      ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(b.x - b.vx * tail, b.y - b.vy * tail); ctx.stroke();
      if (b.kind === 'rail') { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
    }
    ctx.lineCap = 'butt'; ctx.globalCompositeOperation = 'source-over';
    for (const p of G.players) {
      if (p.left) continue;
      const pc = PCOL[p.slot] || COL.player;
      if (p.hp <= 0) {
        if (!G.coop || !p.dead || G.state !== 'play') continue;
        ctx.globalAlpha = .55 + .2 * Math.sin(t * 5); ctx.strokeStyle = pc; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(p.x, p.y, 14, 0, 6.283); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(p.x - 7, p.y - 7); ctx.lineTo(p.x + 7, p.y + 7); ctx.moveTo(p.x + 7, p.y - 7); ctx.lineTo(p.x - 7, p.y + 7); ctx.stroke();
        ctx.globalAlpha = .35; ctx.setLineDash([5, 6]); ctx.beginPath(); ctx.arc(p.x, p.y, C.coop.revive.dist, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
        if (p.rev > 0) { ctx.globalAlpha = 1; ctx.strokeStyle = '#6fbf98'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(p.x, p.y, 24, -1.57, -1.57 + 6.283 * Math.min(1, p.rev / C.coop.revive.time)); ctx.stroke(); }
        ctx.globalAlpha = 1; ctx.fillStyle = pc; ctx.textAlign = 'center'; ctx.font = '900 11px Impact,"Arial Black",sans-serif'; ctx.fillText(`P${p.slot + 1} DOWN`, p.x, p.y - 30);
        continue;
      }
      if (G.coop) { ctx.fillStyle = pc; ctx.textAlign = 'center'; ctx.font = '900 11px Impact,"Arial Black",sans-serif'; ctx.fillText(p === G.player ? 'YOU' : `P${p.slot + 1}`, p.x, p.y - 26);
        if (p !== G.player) { ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(p.x - 16, p.y - 22, 32, 3); ctx.fillStyle = pc; ctx.fillRect(p.x - 16, p.y - 22, 32 * Math.max(0, p.hp / p.maxHp), 3); } }
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.ang);
      if (p.iframes > 0) ctx.globalAlpha = .45 + .3 * Math.sin(t * 60);
      else if (p.hurtT > 0) ctx.globalAlpha = Math.sin(t * 70) > 0 ? 1 : .4;
      const gl = { shotgun: 24, smg: 16, rail: 30, rocket: 26 }[p.weapon] || 20, gw = { shotgun: 8, rocket: 10 }[p.weapon] || 6;
      ctx.fillStyle = p.weapon === 'blaster' ? '#a8d0d6' : C.weapons[p.weapon].color; ctx.fillRect(6 - p.recoil * 5, -gw / 2, gl, gw); ctx.fillStyle = '#163038'; ctx.fillRect(8 - p.recoil * 5, -2, 16, 4);
      ctx.drawImage(playerSprite(pc), -35, -35);
      ctx.restore(); ctx.globalAlpha = 1;
    }
    E.drawParticles(false);
  }

  // ---------- HUD / screen fx ----------
  function bar(x, y, w, h, k, col, bg = 'rgba(255,255,255,.08)') { ctx.fillStyle = bg; ctx.fillRect(x, y, w, h); ctx.fillStyle = col; ctx.fillRect(x, y, w * Util.clamp(k, 0, 1), h); }
  function chip(x, y, label, key, k, col) {
    const ready = k >= 1;
    ctx.fillStyle = 'rgba(10,6,18,.7)'; ctx.fillRect(x - 46, y - 22, 92, 44);
    ctx.fillStyle = ready ? col : 'rgba(255,255,255,.15)'; ctx.fillRect(x - 46, y + 18, 92 * Util.clamp(k, 0, 1), 4);
    ctx.strokeStyle = ready ? col : 'rgba(255,255,255,.15)'; ctx.lineWidth = 1.5; ctx.strokeRect(x - 46, y - 22, 92, 44);
    ctx.textAlign = 'center'; ctx.fillStyle = ready ? '#fff' : '#777'; ctx.font = '900 14px Impact,"Arial Black",sans-serif'; ctx.fillText(label, x, y + 2);
    ctx.font = '700 10px ui-monospace,Menlo,monospace'; ctx.fillStyle = ready ? col : '#555'; ctx.fillText(key, x, y + 14);
  }
  // full-screen overlays pre-rendered at low res (smooth gradients scale fine), rebuilt only on resize
  const vgCache = {};
  function vignette(W, H, key, r0, r1, col) {
    const id = key + W + 'x' + H; if (vgCache[key] && vgCache[key].id === id) return vgCache[key].c;
    const s = .5, c = document.createElement('canvas'); c.width = Math.ceil(W * s); c.height = Math.ceil(H * s);
    const x = c.getContext('2d'); x.scale(s, s);
    const g = x.createRadialGradient(W / 2, H / 2, r0, W / 2, H / 2, r1); g.addColorStop(0, col.replace(/[\d.]+\)$/, '0)')); g.addColorStop(1, col);
    x.fillStyle = g; x.fillRect(0, 0, W, H); vgCache[key] = { id, c }; return c;
  }
  // glow blobs as cached sprites instead of a new gradient per object per frame
  function glow(key, inner, mid, midStop) {
    return E.sprite('glow' + key, 64, x => { const g = x.createRadialGradient(0, 0, 0, 0, 0, 32); g.addColorStop(0, inner); g.addColorStop(midStop, mid); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(-32, -32, 64, 64); });
  }
  function screen(G) {
    const { W, H } = E.view; const t = performance.now() / 1000; const p = G.player;
    E.screenTransform();
    // vignette + low HP
    ctx.drawImage(vignette(W, H, 'v', Math.min(W, H) * .35, Math.max(W, H) * .75, 'rgba(0,0,0,.6)'), 0, 0, W, H);
    if (p && G.state !== 'menu') {
      const low = 1 - p.hp / p.maxHp;
      const k = Math.max(0, (low - .55) / .45) * (.6 + .4 * Math.sin(t * 7)) + G.redFlash;
      if (k > 0) { ctx.globalAlpha = Math.min(.75, k * .7); ctx.drawImage(vignette(W, H, 'r', Math.min(W, H) * .25, Math.max(W, H) * .7, 'rgba(190,30,50,1)'), 0, 0, W, H); ctx.globalAlpha = 1; }
    }
    if (G.whiteFlash > 0) { ctx.fillStyle = `rgba(255,255,255,${G.whiteFlash * .8})`; ctx.fillRect(0, 0, W, H); }
    if (G.state === 'menu') return;

    const sc = Math.min(1, W / 900) * .9 + .1;
    ctx.save(); ctx.scale(sc, sc); const w = W / sc, h = H / sc;
    // progress bar across the top
    bar(0, 0, w, 5, G.t / C.RUN_LENGTH, G.t > 165 ? '#c4475e' : '#6fb8c2');
    ctx.fillStyle = '#fff'; for (const ph of C.phases) if (ph.start) ctx.fillRect(w * ph.start / C.RUN_LENGTH - 1, 0, 2, 9);
    if (!G.coop && G.best > 0 && G.best < C.RUN_LENGTH) { ctx.fillStyle = '#d6b85c'; ctx.fillRect(w * G.best / C.RUN_LENGTH - 1.5, 0, 3, 12); }
    // timer
    const final = G.t >= C.RUN_LENGTH - 15 && G.state === 'play';
    const pulse = final ? 1 + .08 * Math.max(0, 1 - (G.t % 1) * 4) : 1;
    ctx.save(); ctx.translate(w / 2, 62); ctx.scale(pulse, pulse);
    ctx.textAlign = 'center'; ctx.font = '800 56px ui-monospace,Menlo,Consolas,monospace';
    ctx.shadowColor = final ? '#c4475e' : '#6fb8c2'; ctx.shadowBlur = 10; ctx.fillStyle = final ? '#d07a8c' : '#fff';
    ctx.fillText(Util.fmt(G.t), 0, 0); ctx.restore();
    ctx.textAlign = 'center'; ctx.font = '700 12px ui-monospace,Menlo,monospace'; ctx.fillStyle = '#999';
    ctx.fillText(G.coop ? `CO-OP x${G.players.length}  ·  / 03:00.0` : G.t < G.best ? `BEST ${Util.fmt(G.best)}  ·  ${Util.secs(G.best - G.t)}s TO GO` : `/ 03:00.0`, w / 2, 82);
    // HP
    ctx.textAlign = 'left'; ctx.font = '900 14px Impact,"Arial Black",sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText('HP ' + Math.ceil(Math.max(0, p.hp)), 18, 30);
    bar(18, 38, 220, 12, p.hp / p.maxHp, p.hp < 35 ? '#c4475e' : '#6fbf98');
    ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.strokeRect(18, 38, 220, 12);
    if (G.coop) {   // teammates
      let y = 66;
      for (const q of G.players) {
        if (q === p) continue; const qc = PCOL[q.slot];
        ctx.textAlign = 'left'; ctx.font = '900 11px Impact,"Arial Black",sans-serif'; ctx.fillStyle = q.left ? '#555' : qc;
        ctx.fillText(`P${q.slot + 1}` + (q.left ? ' LEFT' : q.hp <= 0 ? ' DOWN' : ''), 18, y + 8);
        if (!q.left) bar(58, y, 120, 8, q.hp / q.maxHp, qc);
        y += 16;
      }
      if (p.hp <= 0 && G.state === 'play') { ctx.textAlign = 'center'; ctx.font = '900 20px Impact,"Arial Black",sans-serif'; ctx.fillStyle = '#c4475e'; ctx.fillText('YOU ARE DOWN · A TEAMMATE CAN REVIVE YOU', w / 2, h - 120); }
    }
    ctx.textAlign = 'right'; ctx.font = '900 22px Impact,"Arial Black",sans-serif'; ctx.fillStyle = '#c25a6c'; ctx.fillText('☠ ' + G.kills, w - 60, 34);
    ctx.font = '700 11px ui-monospace,Menlo,monospace'; ctx.fillStyle = '#777'; ctx.fillText('SEED #' + G.seed, w - 60, 52);
    // boss bar
    const boss = G.enemies.find(e => e.type === 'boss' && e.alive);
    if (boss) { ctx.textAlign = 'center'; ctx.font = '900 12px Impact,sans-serif'; ctx.fillStyle = '#b8404f'; ctx.fillText('ABOMINATION', w / 2, 104); bar(w / 2 - 160, 110, 320, 6, boss.hp / boss.maxHp, '#b8404f'); }
    // abilities
    const P = C.player;
    chip(w / 2 - 104, h - 38, 'DASH', 'SPACE', 1 - p.dashCd / P.dash.cooldown, '#6fb8c2');
    chip(w / 2, h - 38, 'PULSE', 'R-CLICK', 1 - p.pulseCd / P.pulse.cooldown, '#a8649a');
    chip(w / 2 + 104, h - 38, p.ult >= 1 ? 'ULT READY' : 'ULT', 'E / Q', p.ult, '#d6b85c');
    // weapon
    const Wp = C.weapons[p.weapon];
    ctx.textAlign = 'center'; ctx.font = '900 16px Impact,"Arial Black",sans-serif'; ctx.fillStyle = Wp.color;
    ctx.fillText(Wp.name + (p.ammo === Infinity ? '  ∞' : '  ' + p.ammo), w / 2, h - 74);
    if (p.ammo !== Infinity) bar(w / 2 - 80, h - 68, 160, 4, p.ammo / Wp.ammo, Wp.color);
    // banner
    if (G.banner && G.banner.life > 0) {
      const a = Math.min(1, G.banner.life, (2.4 - G.banner.life) * 4);
      ctx.globalAlpha = a; ctx.textAlign = 'center'; ctx.font = `900 ${G.banner.size || 44}px Impact,"Arial Black",sans-serif`;
      ctx.shadowColor = G.banner.color; ctx.shadowBlur = 13; ctx.fillStyle = G.banner.color; ctx.fillText(G.banner.text, w / 2, h * .36);
      ctx.shadowBlur = 0; ctx.globalAlpha = 1;
    }
    ctx.restore();
    // crosshair
    if (G.state === 'play' && p.hp > 0) {
      const { mx, my } = E.input, s = 9 + p.recoil * 6;
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(mx - s - 6, my); ctx.lineTo(mx - s, my); ctx.moveTo(mx + s, my); ctx.lineTo(mx + s + 6, my); ctx.moveTo(mx, my - s - 6); ctx.lineTo(mx, my - s); ctx.moveTo(mx, my + s); ctx.lineTo(mx, my + s + 6); ctx.stroke();
      ctx.fillStyle = '#a8649a'; ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
    }
  }

  function frame(G) {
    const { W, H, DPR } = E.view;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.shadowBlur = 0; ctx.fillStyle = '#030206'; ctx.fillRect(0, 0, W, H);
    world(G); screen(G);
  }
  return { frame, COL, BLOOD, PCOL };
})();
