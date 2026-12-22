// DEAD 180 — MV3 service worker.
// Icon click opens the game in its own window sized to a quarter of the screen
// (half width x half height), centred over the current browser window.
// Uses only chrome.windows / chrome.tabs on our own page: no extra permissions.
const GAME_URL = chrome.runtime.getURL('game.html');

async function openGame() {
  // Already open? Just bring that window to the front.
  const [tab] = await chrome.tabs.query({ url: GAME_URL });
  if (tab) { await chrome.windows.update(tab.windowId, { focused: true, drawAttention: true }); return; }

  let ref = null;
  try { ref = await chrome.windows.getLastFocused(); } catch (e) { }
  const W = (ref && ref.width) || 1440, H = (ref && ref.height) || 900;
  const L = (ref && ref.left) || 0, T = (ref && ref.top) || 0;
  const width = Math.max(640, Math.round(W / 2));
  const height = Math.max(420, Math.round(H / 2));
  await chrome.windows.create({
    url: GAME_URL, type: 'popup', focused: true,
    width, height,
    left: Math.round(L + (W - width) / 2), top: Math.round(T + (H - height) / 2),
  });
}

chrome.action.onClicked.addListener(openGame);
chrome.runtime.onInstalled.addListener(d => { if (d.reason === 'install') openGame(); });
