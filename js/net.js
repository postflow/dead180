'use strict';
// ============================================================
//  NET: LAN co-op over WebRTC with manual signalling.
//  No servers: the host's "invite code" and the guest's
//  "answer code" are compacted SDP (ICE creds + DTLS fingerprint
//  + host candidates), exchanged by copy/paste or QR.
// ============================================================
const Net = (() => {
  const MAX_GUESTS = 3;
  const PC_CFG = { iceServers: [] };   // LAN only: host candidates are enough

  // ---------- compact codes ----------
  const b64u = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return Uint8Array.from(atob(s), c => c.charCodeAt(0)); };
  const UUID_LOCAL = /^([0-9a-f]{8})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{4})-([0-9a-f]{12})\.local$/i;
  function packAddr(a) {
    const m = a.match(UUID_LOCAL); if (!m) return a;
    const hex = m.slice(1).join(''); return '~' + b64u(hex.match(/../g).map(h => parseInt(h, 16)));
  }
  function unpackAddr(a) {
    if (a[0] !== '~') return a;
    const h = Array.from(unb64u(a.slice(1)), b => b.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}.local`;
  }
  function compact(sdp, role) {
    const get = k => { const l = sdp.split(/\r?\n/).find(x => x.startsWith('a=' + k + ':')); return l ? l.slice(k.length + 3).trim() : ''; };
    const ufrag = get('ice-ufrag'), pwd = get('ice-pwd'), fp = get('fingerprint').split(' ')[1] || '';
    const cands = [];
    for (const l of sdp.split(/\r?\n/)) {
      if (!l.startsWith('a=candidate:')) continue;
      const f = l.slice(12).split(' ');   // foundation comp proto prio addr port typ type
      if (f[1] !== '1' || f[2].toLowerCase() !== 'udp' || f[7] !== 'host') continue;
      const c = packAddr(f[4]) + '/' + f[5]; if (!cands.includes(c)) cands.push(c);
    }
    if (!ufrag || !pwd || !fp || !cands.length) throw new Error('no LAN address found');
    const fpb = b64u(fp.split(':').map(h => parseInt(h, 16)));
    return ['D2', role, ufrag, pwd, fpb, cands.slice(0, 4).join(',')].join('|');
  }
  function expand(code, wantRole) {
    const f = String(code).trim().replace(/\s+/g, '').split('|');
    if (f[0] === 'D1') throw new Error('the other player has an older game version, update DEAD 180 on both computers');
    if (f.length !== 6 || f[0] !== 'D2') throw new Error('this is not a DEAD 180 code');
    if (f[1] !== wantRole) throw new Error(wantRole === 'O' ? 'this is an answer code, paste the host\u2019s invite code' : 'this is an invite code, paste the guest\u2019s answer code');
    const fp = Array.from(unb64u(f[4]), b => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
    const lines = ['v=0', 'o=- 4611731400430051336 2 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=msid-semantic: WMS',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0'];
    f[5].split(',').forEach((c, i) => { const k = c.lastIndexOf('/'); lines.push(`a=candidate:${i + 1} 1 udp ${2122260223 - i * 256} ${unpackAddr(c.slice(0, k))} ${c.slice(k + 1)} typ host generation 0`); });
    lines.push('a=ice-ufrag:' + f[2], 'a=ice-pwd:' + f[3], 'a=fingerprint:sha-256 ' + fp, 'a=setup:' + (wantRole === 'O' ? 'actpass' : 'active'),
      'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144');
    return { type: wantRole === 'O' ? 'offer' : 'answer', sdp: lines.join('\r\n') + '\r\n' };
  }

  function gathered(pc) {
    return new Promise(res => {
      if (pc.iceGatheringState === 'complete') return res();
      let t = setTimeout(res, 3000);
      pc.addEventListener('icecandidate', e => { if (!e.candidate) { clearTimeout(t); res(); } else { clearTimeout(t); t = setTimeout(res, 800); } });
    });
  }

  // ---------- peer ----------
  // two pre-negotiated channels: 's' = state/input (unordered, lossy), 'c' = control/events (reliable)
  function makePeer() {
    const pc = new RTCPeerConnection(PC_CFG);
    const s = pc.createDataChannel('s', { negotiated: true, id: 0, ordered: false, maxRetransmits: 0 });
    const c = pc.createDataChannel('c', { negotiated: true, id: 1 });
    const peer = { pc, s, c, open: false, id: 0, onmsg: null, onopen: null, onclose: null, closed: false };
    let n = 0; const up = () => { if (++n === 2) { peer.open = true; peer.onopen && peer.onopen(peer); } };
    s.onopen = up; c.onopen = up; s.binaryType = 'arraybuffer';
    const msg = e => { let d; try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch (_) { return; } peer.onmsg && peer.onmsg(d, peer); };
    s.onmessage = msg; c.onmessage = msg;
    const down = () => { if (peer.closed) return; peer.closed = true; peer.open = false; peer.onclose && peer.onclose(peer); };
    c.onclose = down;
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed' || pc.connectionState === 'closed') down(); };
    peer.send = (o, lossy) => { const ch = lossy ? s : c; if (ch.readyState === 'open') try { ch.send(o instanceof ArrayBuffer ? o : JSON.stringify(o)); } catch (_) { } };
    // SCTP queues even "lossy" messages while the link is congested; queued state is stale state, so callers skip instead
    Object.defineProperty(peer, 'busy', { get: () => s.bufferedAmount > 4096 });
    peer.close = () => { try { pc.close(); } catch (_) { } down(); };
    return peer;
  }

  // ---------- dev transport: ?fakenet links tabs of one browser via BroadcastChannel ----------
  const FAKE = new URLSearchParams(location.search).has('fakenet');
  function makeFakePeer(key, side) {
    const bc = new BroadcastChannel('d180fake'), other = side === 'h' ? 'g' : 'h';
    const peer = { open: false, id: 0, closed: false, onmsg: null, onopen: null, onclose: null, key, pc: null };
    const up = () => { if (peer.open) return; peer.open = true; peer.onopen && peer.onopen(peer); };
    bc.onmessage = e => {
      const m = e.data; if (m.k !== peer.key || m.from !== other) return;
      if (m.syn) { if (side === 'g') bc.postMessage({ k: key, from: side, syn: 1 }); up(); }
      else if (m.bye) { if (!peer.closed) { peer.closed = true; peer.open = false; peer.onclose && peer.onclose(peer); } }
      else if (peer.open && peer.onmsg) peer.onmsg(typeof m.d === 'string' ? JSON.parse(m.d) : m.d, peer);
    };
    peer.send = o => { if (peer.open) bc.postMessage({ k: key, from: side, d: o instanceof ArrayBuffer ? o : JSON.stringify(o) }); };
    peer.syn = () => bc.postMessage({ k: key, from: side, syn: 1 });
    peer.close = () => { if (peer.closed) return; bc.postMessage({ k: key, from: side, bye: 1 }); peer.closed = true; peer.open = false; bc.close(); peer.onclose && peer.onclose(peer); };
    return peer;
  }

  // ---------- public API ----------
  const N = {
    fake: FAKE,
    role: null,          // null | 'host' | 'guest'
    peers: [],           // host: guests (open or pending); guest: [host]
    myId: 1,
    onmsg: null,         // (msg, peer)
    onchange: null,      // lobby list changed
    onlost: null,        // guest: host gone
    get active() { return this.role !== null; },
    get guests() { return this.peers.filter(p => p.open); },
    get canInvite() { return this.role === 'host' && this.peers.length < MAX_GUESTS; },

    host() { this.leave(); this.role = 'host'; this.myId = 1; },
    // host: new pending slot → returns { peer, code }
    async invite() {
      if (FAKE) { const k = Math.random().toString(36).slice(2, 8), p = makeFakePeer(k, 'h'); p.code = 'FAKE|O|' + k; this.peers.push(p); this._wire(p); return p; }
      const p = makePeer(); this.peers.push(p); this._wire(p);
      await p.pc.setLocalDescription(await p.pc.createOffer());
      await gathered(p.pc);
      p.code = compact(p.pc.localDescription.sdp, 'O');
      return p;
    },
    async accept(p, answer) {
      if (FAKE) { if (!/^FAKE\|A\|/.test(answer.trim())) throw new Error('not a fakenet answer'); p.syn(); return; }
      await p.pc.setRemoteDescription(expand(answer, 'A'));
    },
    // guest: paste invite → returns answer code
    async join(invite) {
      if (FAKE) {
        const k = String(invite).trim().split('|')[2]; if (!k) throw new Error('not a fakenet invite');
        this.leave(); this.role = 'guest'; this.myId = 0; const p = makeFakePeer(k, 'g'); this.peers = [p]; this._wire(p); return 'FAKE|A|' + k;
      }
      this.leave(); const desc = expand(invite, 'O');
      this.role = 'guest'; this.myId = 0;
      const p = makePeer(); this.peers = [p]; this._wire(p);
      await p.pc.setRemoteDescription(desc);
      await p.pc.setLocalDescription(await p.pc.createAnswer());
      await gathered(p.pc);
      return compact(p.pc.localDescription.sdp, 'A');
    },
    _wire(p) {
      p.onmsg = (m, peer) => this.onmsg && this.onmsg(m, peer);
      p.onopen = peer => {
        if (this.role === 'host') { const used = new Set(this.peers.map(q => q.id)); let id = 2; while (used.has(id)) id++; peer.id = id; peer.send({ t: 'hello', id }); }
        else peer.id = 1;
        this.onchange && this.onchange();
      };
      p.onclose = peer => {
        this.peers = this.peers.filter(q => q !== peer);
        if (this.role === 'guest') { this.role = null; this.onlost && this.onlost(); }
        this.onchange && this.onchange();
      };
    },
    drop(p) { p.close(); this.peers = this.peers.filter(q => q !== p); this.onchange && this.onchange(); },
    send(o, lossy) { for (const p of this.peers) if (p.open) p.send(o, lossy); },
    // state for the current moment: peers whose link is backed up skip this round and get the next one
    sendState(list) { for (const p of this.peers) if (p.open && !p.busy) for (const o of list) p.send(o, true); },
    leave() { const ps = this.peers; this.peers = []; this.role = null; this.myId = 1; for (const p of ps) { p.onclose = null; p.close(); } },
  };
  N._t = { compact, expand };
  window.addEventListener('beforeunload', () => N.leave());
  return N;
})();
