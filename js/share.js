'use strict';
// ============================================================
//  SHARE: 1200x630 promo card + clipboard/download/X/link
// ============================================================
const ShareCard = (() => {
  const FONT_D = 'Impact,"Arial Black",sans-serif', FONT_M = 'ui-monospace,Menlo,Consolas,monospace';
  function render(res) {
    const c = document.createElement('canvas'); c.width = 1200; c.height = 630; const x = c.getContext('2d');
    const win = res.win, accent = win ? '#d6b85c' : '#c4475e';
    let g = x.createLinearGradient(0, 0, 1200, 630); g.addColorStop(0, '#0b0614'); g.addColorStop(1, win ? '#1a1204' : '#1c0410');
    x.fillStyle = g; x.fillRect(0, 0, 1200, 630);
    x.strokeStyle = 'rgba(124,106,168,.12)'; x.lineWidth = 1;
    for (let i = 0; i <= 1200; i += 60) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 630); x.stroke(); }
    for (let i = 0; i <= 630; i += 60) { x.beginPath(); x.moveTo(0, i); x.lineTo(1200, i); x.stroke(); }
    g = x.createRadialGradient(930, 330, 20, 930, 330, 420); g.addColorStop(0, win ? 'rgba(190,150,60,.35)' : 'rgba(180,60,80,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 1200, 630);
    // horde silhouettes
    const rnd = Util.rng(res.seed + Math.floor(res.time * 10));
    for (let i = 0; i < 26; i++) {
      const zx = 840 + rnd() * 330, zy = 140 + rnd() * 380, r = 14 + rnd() * 26, col = ['#c25a6c', '#c99a52', '#8fb56a', '#a8649a'][i % 4];
      x.fillStyle = '#0a050c'; x.beginPath(); x.arc(zx, zy, r, 0, 6.283); x.fill();
      x.shadowColor = col; x.shadowBlur = 9; x.strokeStyle = col; x.lineWidth = 3; x.stroke();
      x.fillStyle = '#e8e2c8'; x.beginPath(); x.arc(zx - r * .35, zy - r * .2, r * .13, 0, 6.283); x.arc(zx + r * .35, zy - r * .2, r * .13, 0, 6.283); x.fill(); x.shadowBlur = 4;
    }
    // brand
    x.font = `900 54px ${FONT_D}`; x.textAlign = 'left'; x.shadowColor = '#c4475e'; x.shadowBlur = 11; x.fillStyle = '#fff'; x.fillText('DEAD', 60, 92);
    x.fillStyle = '#c4475e'; x.fillText('180', 60 + x.measureText('DEAD ').width, 92); x.shadowBlur = 4;
    x.font = `700 20px ${FONT_M}`; x.fillStyle = '#9a8aa8'; x.textAlign = 'right'; x.fillText('DAILY SEED #' + res.seed, 1140, 86);
    // big time
    x.textAlign = 'left'; x.font = `800 172px ${FONT_M}`; x.shadowColor = accent; x.shadowBlur = 22; x.fillStyle = '#fff'; x.fillText(Util.fmt(res.time), 50, 290); x.shadowBlur = 4;
    x.font = `900 46px ${FONT_D}`; x.fillStyle = accent; x.fillText(res.status, 60, 356);
    // stats
    const stats = [['KILLS', res.kills], ['RANK', res.rank], ['ATTEMPT', '#' + res.attempt]];
    let sx = 60; for (const [k, v] of stats) { x.font = `700 18px ${FONT_M}`; x.fillStyle = '#8f7f9c'; x.fillText(k, sx, 410); x.font = `900 36px ${FONT_D}`; x.fillStyle = '#fff'; x.fillText(String(v), sx, 450); sx += Math.max(180, x.measureText(String(v)).width + 50); }
    // timeline
    const bx = 60, by = 500, bw = 1080, k = Math.min(1, res.time / CONFIG.RUN_LENGTH);
    x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(bx, by, bw, 14);
    g = x.createLinearGradient(bx, 0, bx + bw, 0); g.addColorStop(0, '#6fb8c2'); g.addColorStop(.66, '#a8649a'); g.addColorStop(1, accent); x.fillStyle = g; x.fillRect(bx, by, bw * k, 14);
    x.font = `700 14px ${FONT_M}`; x.fillStyle = '#887'; x.textAlign = 'center';
    for (const t of [0, 60, 120, 180]) { x.fillRect(bx + bw * t / 180 - 1, by - 4, 2, 22); x.fillText(t + 's', bx + bw * t / 180, by + 38); }
    x.font = `900 30px ${FONT_D}`; x.fillStyle = accent; x.fillText(win ? '★' : '✖', bx + bw * k, by - 10);
    // CTA
    x.textAlign = 'left'; x.font = `900 28px ${FONT_D}`; x.fillStyle = '#fff'; x.fillText(win ? 'I MADE THE 180s CLUB. YOUR MOVE.' : 'CAN YOU SURVIVE 180 SECONDS?', 60, 600);
    x.textAlign = 'right'; x.font = `700 16px ${FONT_M}`; x.fillStyle = '#8f7f9c'; x.fillText('Free on Chrome Web Store', 1140, 600);
    return c;
  }
  function text(res) {
    if (res.win) return `I SURVIVED 180.0s in DEAD 180 🧟‍♂️🔥 180s CLUB · ${res.kills} kills. Almost nobody makes it. Your turn 👇`;
    const left = Util.secs(CONFIG.RUN_LENGTH - res.time);
    return `I lasted ${Util.fmt(res.time)} in DEAD 180 — died ${left}s from the end 💀 Rank: ${res.rank}, ${res.kills} kills. Daily seed #${res.seed}. Beat my seconds 👇`;
  }
  const fileName = res => `dead180-${Util.secs(res.time)}s.png`;
  function download(c, res) { const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = fileName(res); document.body.appendChild(a); a.click(); a.remove(); }
  async function copy(c, res) {
    try {
      const blob = await new Promise(r => c.toBlob(r, 'image/png'));
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      return 'Card copied — paste it anywhere (Ctrl/Cmd+V)';
    } catch (e) { download(c, res); return 'Clipboard blocked — card downloaded instead'; }
  }
  function shareX(res) { const u = 'https://x.com/intent/post?text=' + encodeURIComponent(text(res)) + '&url=' + encodeURIComponent(CONFIG.STORE_URL); window.open(u, '_blank', 'noopener'); }
  async function shareLink(res) {
    const t = text(res) + ' ' + CONFIG.STORE_URL;
    if (navigator.share) { try { await navigator.share({ title: 'DEAD 180', text: text(res), url: CONFIG.STORE_URL }); return 'Shared!'; } catch (e) { if (e.name === 'AbortError') return ''; } }
    try { await navigator.clipboard.writeText(t); return 'Brag text + link copied'; } catch (e) { return 'Could not copy link'; }
  }
  return { render, text, copy, download, shareX, shareLink };
})();
