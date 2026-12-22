'use strict';
// ============================================================
//  ENGINE: utils, canvas/camera, input, particles, sprite cache
// ============================================================
const Util = {
  rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
  clamp: (v, a, b) => v < a ? a : v > b ? b : v,
  lerp: (a, b, t) => a + (b - a) * t,
  fmt(t) { const tt = Math.floor(Math.max(0, t) * 10 + 1e-6); const m = Math.floor(tt / 600), s = Math.floor(tt / 10) % 60, d = tt % 10; return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + d; },
  secs: t => (Math.floor(t * 10 + 1e-6) / 10).toFixed(1),
  dailySeed() { const d = new Date(); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); },
  rankFor(t) { let r = CONFIG.ranks[0].name; for (const k of CONFIG.ranks) if (t >= k.t) r = k.name; return r; },
};

const Engine = (() => {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d', { alpha: false });
  const view = { W: 0, H: 0, DPR: 1 };
  const cam = { x: 0, y: 0, zoom: 1, targetZoom: 1, base: 1, shake: 0, ox: 0, oy: 0 };

  function resize() {
    view.DPR = Math.min(window.devicePixelRatio || 1, 1.5); // full Retina doubles GPU fill cost for little visual gain
    view.W = window.innerWidth; view.H = window.innerHeight;
    canvas.width = Math.round(view.W * view.DPR); canvas.height = Math.round(view.H * view.DPR);
    cam.base = Math.max(0.42, Math.min(view.W / CONFIG.VIEW.w, view.H / CONFIG.VIEW.h));
  }
  window.addEventListener('resize', resize); resize();

  const scale = () => cam.base * cam.zoom;
  function updateCamera(tx, ty, dt) {
    cam.zoom += (cam.targetZoom - cam.zoom) * Math.min(1, dt * 2.5);
    cam.x += (tx - cam.x) * Math.min(1, dt * 7); cam.y += (ty - cam.y) * Math.min(1, dt * 7);
    const s = scale(), hw = view.W / 2 / s, hh = view.H / 2 / s, Wd = CONFIG.WORLD.w, Hd = CONFIG.WORLD.h;
    cam.x = hw * 2 >= Wd ? Wd / 2 : Util.clamp(cam.x, hw, Wd - hw);
    cam.y = hh * 2 >= Hd ? Hd / 2 : Util.clamp(cam.y, hh, Hd - hh);
    cam.shake = Math.max(0, cam.shake - dt * 2.4);
    const amt = cam.shake * cam.shake * 26;
    cam.ox = (Math.random() * 2 - 1) * amt; cam.oy = (Math.random() * 2 - 1) * amt;
  }
  const addShake = a => { cam.shake = Math.min(1, cam.shake + a); };
  function worldTransform() { const s = scale(), D = view.DPR; ctx.setTransform(D * s, 0, 0, D * s, D * (view.W / 2 - (cam.x + cam.ox) * s), D * (view.H / 2 - (cam.y + cam.oy) * s)); }
  function screenTransform() { ctx.setTransform(view.DPR, 0, 0, view.DPR, 0, 0); }
  function toWorld(sx, sy) { const s = scale(); return { x: (sx - view.W / 2) / s + cam.x + cam.ox, y: (sy - view.H / 2) / s + cam.y + cam.oy }; }

  // ---------- input ----------
  const input = { keys: new Set(), pressed: new Set(), mx: 0, my: 0, ldown: false, rclick: false };
  const BLOCK = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];
  const typing = e => e.target && (e.target.tagName === 'TEXTAREA' || e.target.tagName === 'INPUT');
  window.addEventListener('keydown', e => { if (typing(e)) return; if (BLOCK.includes(e.code)) e.preventDefault(); if (!e.repeat) input.pressed.add(e.code); input.keys.add(e.code); });
  window.addEventListener('keyup', e => input.keys.delete(e.code));
  window.addEventListener('blur', () => { input.keys.clear(); input.ldown = false; });
  window.addEventListener('mousemove', e => { input.mx = e.clientX; input.my = e.clientY; });
  canvas.addEventListener('mousedown', e => { if (e.button === 0) input.ldown = true; if (e.button === 2) input.rclick = true; });
  window.addEventListener('mouseup', e => { if (e.button === 0) input.ldown = false; });
  window.addEventListener('contextmenu', e => { if (!typing(e)) e.preventDefault(); });

  // ---------- particles ----------
  const parts = [];   // fx (additive) + floor decals
  const emit = p => { if (parts.length < 2600) parts.push(p); };
  const R = Math.random;
  const fx = {
    sparks(x, y, ang, spread, n, color, sp = 420) { for (let i = 0; i < n; i++) { const a = ang + (R() - .5) * spread, v = sp * (.4 + R()); emit({ k: 'spark', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .18 + R() * .2, max: .38, color, fr: 6 }); } },
    blood(x, y, n, color, sp = 260) { for (let i = 0; i < n; i++) { const a = R() * 6.283, v = sp * R(); emit({ k: 'blood', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: .3 + R() * .4, max: .7, size: 2 + R() * 4, color, fr: 5 }); } },
    stain(x, y, r, color) { emit({ k: 'stain', x, y, vx: 0, vy: 0, life: 9, max: 9, size: r, color, rot: R() * 6.3, floor: 1 }); },
    shell(x, y, ang) { const a = ang + Math.PI / 2 + (R() - .5) * .6, v = 120 + R() * 120; emit({ k: 'shell', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 2.2, max: 2.2, rot: R() * 6, vr: (R() - .5) * 30, fr: 7, floor: 1 }); },
    flash(x, y, r, color, life = .06) { emit({ k: 'flash', x, y, vx: 0, vy: 0, life, max: life, size: r, color }); },
    ring(x, y, r0, r1, life, color, w = 4) { emit({ k: 'ring', x, y, vx: 0, vy: 0, life, max: life, r0, r1, color, w }); },
    text(x, y, str, color, size = 18) { emit({ k: 'text', x, y, vx: 0, vy: -60, life: .7, max: .7, str, color, size, fr: 2 }); },
    ghost(x, y, ang) { emit({ k: 'ghost', x, y, vx: 0, vy: 0, life: .22, max: .22, rot: ang }); },
  };
  function updateParticles(dt) {
    let j = 0;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i]; p.life -= dt; if (p.life <= 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.fr) { const f = Math.exp(-p.fr * dt); p.vx *= f; p.vy *= f; }
      if (p.vr) p.rot += p.vr * dt * Math.min(1, Math.hypot(p.vx, p.vy) / 60);
      parts[j++] = p;
    }
    parts.length = j;
  }
  function drawParticles(floor) {
    for (const p of parts) {
      if (!!p.floor !== floor) continue;
      const a = p.life / p.max;
      switch (p.k) {
        case 'stain': ctx.globalAlpha = Math.min(1, a * 2) * .35; ctx.fillStyle = p.color; ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size, p.size * .7, p.rot, 0, 6.283); ctx.fill(); break;
        case 'shell': ctx.globalAlpha = Math.min(1, a * 3); ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = '#c8ac6a'; ctx.fillRect(-3, -1.3, 6, 2.6); ctx.restore(); break;
      }
    }
    if (floor) { ctx.globalAlpha = 1; return; }
    ctx.globalCompositeOperation = 'lighter';
    for (const p of parts) {
      if (p.floor) continue;
      const a = p.life / p.max;
      ctx.globalAlpha = a;
      switch (p.k) {
        case 'spark': ctx.strokeStyle = p.color; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * .035, p.y - p.vy * .035); ctx.stroke(); break;
        case 'blood': ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * a + .5, 0, 6.283); ctx.fill(); break;
        case 'flash': { const img = sprite('glowf' + p.color, 64, x => { const g = x.createRadialGradient(0, 0, 0, 0, 0, 32); g.addColorStop(0, '#fff'); g.addColorStop(.35, p.color); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(-32, -32, 64, 64); }); ctx.drawImage(img, p.x - p.size, p.y - p.size, p.size * 2, p.size * 2); break; }
        case 'ring': ctx.strokeStyle = p.color; ctx.lineWidth = p.w * a + 1; ctx.beginPath(); ctx.arc(p.x, p.y, Util.lerp(p.r1, p.r0, a * a), 0, 6.283); ctx.stroke(); break;
        case 'ghost': ctx.globalAlpha = a * .5; ctx.fillStyle = '#6fb8c2'; ctx.beginPath(); ctx.arc(p.x, p.y, 13, 0, 6.283); ctx.fill(); break;
        case 'text': ctx.globalCompositeOperation = 'source-over'; ctx.fillStyle = p.color; ctx.font = `900 ${p.size}px Impact,"Arial Black",sans-serif`; ctx.textAlign = 'center'; ctx.fillText(p.str, p.x, p.y); ctx.globalCompositeOperation = 'lighter'; break;
      }
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  // ---------- sprite cache ----------
  const cache = {};
  function sprite(key, size, draw) {
    if (cache[key]) return cache[key];
    const c = document.createElement('canvas'); c.width = c.height = Math.ceil(size);
    const x = c.getContext('2d'); x.translate(size / 2, size / 2); draw(x);
    return (cache[key] = c);
  }

  // ---------- fixed-timestep loop ----------
  function run(step, render, DT) {
    let last = performance.now(), acc = 0;
    function frame(now) {
      let ft = (now - last) / 1000; last = now; if (ft > 0.25) ft = 0.25;
      acc += ft; let n = 0;
      while (acc >= DT && n < 40) { step(DT); acc -= DT; n++; }
      render(ft);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  return { canvas, ctx, view, cam, input, updateCamera, addShake, worldTransform, screenTransform, toWorld, parts, fx, updateParticles, drawParticles, sprite, run };
})();
