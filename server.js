// Bulvar10 multiplayer server.  Quraşdırma: npm i ws   İşə salma: node server.js
const { WebSocketServer } = require('ws');
const PORT = process.env.PORT || 8080, MAX = 6;
// HTTP cavabı: brauzerdə ünvanı açanda serverin işlədiyi görünür
const http = require('http').createServer((q, res) => res.end('Bulvar10 server isleyir'));
const wss = new WebSocketServer({ server: http, maxPayload: 2048 });
http.listen(PORT);
const rooms = new Map(); let nextId = 1;
const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
const newCode = () => { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let c;
  do c = Array.from({ length: 6 }, () => A[require('crypto').randomInt(A.length)]).join(''); while (rooms.has(c)); return c; };
const roster = r => { const m = { t: 'room', code: r.code, pub: r.pub, host: r.host, started: r.started,
  players: [...r.p.values()].map(w => ({ id: w.id, name: w.name, car: w.car, ready: w.ready, ping: w.lag })) };
  r.p.forEach(w => send(w, m)); };
function leave(ws) {
  const r = rooms.get(ws.room); if (!r) return; ws.room = null; r.p.delete(ws.id);
  if (!r.p.size) return rooms.delete(r.code);
  if (r.host === ws.id) r.host = r.p.keys().next().value;   // host köçürülür
  r.p.forEach(w => send(w, { t: 'left', id: ws.id })); roster(r);
}
function join(ws, r) {
  if (!r) return send(ws, { t: 'err', msg: 'Otaq tapılmadı' });
  if (r.started) return send(ws, { t: 'err', msg: 'Yarış artıq başlayıb' });
  if (r.p.size >= MAX) return send(ws, { t: 'err', msg: 'Otaq doludur (6/6)' });
  leave(ws); ws.room = r.code; ws.ready = false; r.p.set(ws.id, ws);
  send(ws, { t: 'joined', id: ws.id }); roster(r);
}
wss.on('connection', ws => {
  ws.id = nextId++; ws.alive = true; ws.n = 0; ws.lag = 0;
  ws.on('pong', () => (ws.alive = true));
  ws.on('message', raw => {
    if (++ws.n > 60) return;                                 // saniyədə limit
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    if (m.name !== undefined) ws.name = String(m.name).replace(/[<>&"]/g, '').slice(0, 14) || 'Oyunçu';
    if (m.car !== undefined) ws.car = m.car | 0;
    const r = rooms.get(ws.room);
    switch (m.t) {
      case 'create': { const code = newCode(), n = { code, pub: !!m.pub, host: ws.id, p: new Map(), started: false };
        rooms.set(code, n); join(ws, n); break; }
      case 'join': join(ws, rooms.get(String(m.code || '').toUpperCase())); break;
      case 'list': send(ws, { t: 'list', rooms: [...rooms.values()].filter(x => x.pub && !x.started && x.p.size < MAX)
        .slice(0, 20).map(x => ({ code: x.code, n: x.p.size, host: x.p.get(x.host).name })) }); break;
      case 'ping': ws.lag = m.ms | 0; send(ws, { t: 'pong', at: m.at }); break;
      case 'ready': if (r) { ws.ready = !!m.v; roster(r); } break;
      case 'start': if (r && r.host === ws.id && [...r.p.values()].every(w => w.id === ws.id || w.ready)) {
        r.started = true; r.p.forEach(w => send(w, { t: 'start', len: Math.min(8000, Math.max(2000, m.len | 0)) })); } break;
      case 'end': if (r && r.started) { r.started = false; r.p.forEach(w => (w.ready = false)); roster(r); } break;
      case 's': if (r && Array.isArray(m.d) && m.d.length === 8 && m.d.every(Number.isFinite))
        r.p.forEach(w => { if (w !== ws && w.bufferedAmount < 8192) send(w, { t: 's', id: ws.id, d: m.d }); }); break;
      case 'leave': leave(ws); break;
    }
  });
  ws.on('close', () => leave(ws)); ws.on('error', () => {});
});
setInterval(() => wss.clients.forEach(w => (w.n = 0)), 1000);
setInterval(() => wss.clients.forEach(w => { if (!w.alive) return w.terminate(); w.alive = false; w.ping(); }), 15000);
console.log('Bulvar10 server: ws://0.0.0.0:' + PORT);
