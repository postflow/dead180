# DEAD 180 — Chrome extension (Manifest V3)

Neon-noir zombie arena shooter. Survive **180.0 seconds**. 1 click on the toolbar icon → game tab opens → any key starts.

## Run in Chrome (Load unpacked)
1. Open `chrome://extensions`, turn on **Developer mode** (top right).
2. Click **Load unpacked** and pick this folder (the one with `manifest.json`).
3. Pin DEAD 180 in the puzzle-piece menu and click the icon. The game opens in its own window, a quarter of the screen (half width × half height), centred over the browser. Clicking the icon again brings that window to the front. The window can be resized or maximized, and the game adapts. It also opens once right after install.
4. After code changes, press ↻ on the extension card and reload the game tab.

Quick test without installing: `python3 -m http.server 8180` → http://localhost:8180/game.html
Tuning: `game.html?t=120` starts a run at 120 s (phase III).

## Controls
WASD/arrows move (inertia) · mouse aim · LMB hold to fire · RMB pulse (knockback, clears spit) · Space/Shift dash (i-frames) · E/Q ultimate (screen clear, ~50 s charge) · M mute · Esc/P pause · R retry.

## Structure
| File | Role |
|---|---|
| `manifest.json` | MV3, only permission: `storage` |
| `background.js` | service worker: icon click → open/focus the quarter-screen game window |
| `js/config.js` | **all balance**: player stats, enemy types, director keyframes, scripted events, ranks |
| `js/engine.js` | utils, seeded RNG, camera/shake/zoom, input, particles, fixed 120 Hz timestep |
| `js/render.js` | pre-rendered neon sprites, arena floor, HUD, vignettes |
| `js/ai.js` | spawn director, flanks/hordes/rings/bosses, zombie behaviours, acid & slow zones |
| `js/audio.js` | synthesized Web Audio SFX |
| `js/share.js` | 1200×630 share card, copy/download/X/link |
| `js/main.js` | players, combat, juice, run flow, co-op sync (snapshots/events), lobby UI, storage |
| `js/net.js` | WebRTC peers, compact invite/answer codes, `?fakenet` dev transport |
| `js/qr.js` | minimal QR encoder (byte mode, ECC L, v1–10) |

Enemies:
- **runner**: fast packs. **brute**: armored; only crits get through the armor. **spitter**: ranged; leaves acid pools from phase II.
- **mimic**: a fake health orb that lunges and explodes. It flickers magenta every ~2 s.
- **crawler** (from 45 s): tiny, very fast, comes in swarms of 3–6.
- **bloater** (from 60 s): slow and fat. It explodes on death, hurting you, chaining into other zombies and leaving acid. Kill it at range.
- **shielder** (from 90 s): its front shield blocks normal shots. Flank it, or use crits, the railgun, rockets or the pulse.
- **screamer** (from 90 s): stays back and screams, speeding up nearby zombies by 45% for 3 s (blue ring). Kill it first.
- **stalker** (from 120 s): almost invisible until it is within 170 units or gets hit.
- **Abomination** boss: telegraphed charge, summons, radial volleys.

New events: SWARM (52 s, 142 s), SHIELD WALL with a screamer behind it (88 s), stalker ambush (128 s).

## LAN co-op (2–4 players)
Menu → **CO-OP · LAN**. One player hosts, the others join. There are no servers: WebRTC goes directly over the local network.
1. Host: **HOST A GAME**. An invite code and its QR code appear.
2. Guest: **JOIN A GAME**. Paste the invite or press **Scan QR**, then press **Get answer code**.
3. Host: paste the guest's answer, or scan it, and press **Connect**. Repeat **+ INVITE ANOTHER PLAYER** for up to 3 guests, then press **START**.

How it works:
- The host simulates everything: zombies, bullets and damage. Guests send their input at 60 Hz and get the host's state at 30 Hz.
- State is binary and split into self-contained messages of about one UDP packet each, so a lost packet only delays some zombies by one snapshot. If a link backs up, snapshots are skipped, never queued.
- Guests draw the world one snapshot plus measured jitter in the past and interpolate. Their own player is predicted locally and corrected by the host.
- Effects and sounds are replayed from the host's event stream: cosmetic ones over the lossy channel, important ones (banners, win/death) over the reliable one.
- All players need the same game version (codes start with `D2`).
- Codes are compacted SDP (`js/net.js`): ICE ufrag/pwd + DTLS fingerprint + host candidates, about 100 characters. The QR encoder is `js/qr.js`.
- The difficulty grows with the team (`CONFIG.coop`). A downed player is revived by a teammate standing on them for 2.5 s. Co-op runs don't change the solo best or daily results. Pause is off in co-op.

Limits:
- The host's game window must stay visible: Chrome stops animation in minimized windows and hidden tabs, and that freezes the match for everyone.
- Chrome hides local IPs behind `*.local` (mDNS) names. Most home networks resolve them. Some guest/corporate Wi-Fi with client isolation, VPNs, or macOS "Local Network" permission turned off for Chrome will block the connection.
- Dev testing without a network: open `game.html?fakenet` in two tabs. The lobby then links the tabs through BroadcastChannel instead of WebRTC, and the host tab must be the visible one.

## Weapon packs
Crates drop near you every 13–20 s (the first one at 8 s), and bosses always drop one. Walk over a crate to equip it. When its ammo runs out, you're back to the infinite **Blaster**.

| Weapon | Feel | Ammo |
|---|---|---|
| Blaster | default, 10 shots/s, pierces 1 | ∞ |
| Shotgun | 8 pellets, heavy knockback + recoil | 26 |
| SMG | 20 shots/s, wide spread | 260 |
| Railgun | pierces everything, 7 dmg, big kick | 14 |
| Rockets | 120-unit splash explosion | 12 |

All stats are in `CONFIG.weapons`, drop rates in `CONFIG.crates`.

## Difficulty tuning
The numbers aim for <1–3% of players reaching 180 s, but that has **not been playtested**. Main levers in `config.js`: `director[].rate`, `events`, `hpGrowth`, `maxEnemies`, `healthOrb.chance`, `player.ult.cooldown`. Change only the late keyframes (t≥120) so the first minute stays fun.

## Before publishing
- Replace `STORE_URL` in `js/config.js` with your listing URL.
- Make store screenshots 1280×800 (play in a window of that size) and a 440×280 promo tile.
