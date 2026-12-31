// S500 V38 Online serveri.  package.json: npm i ws
const http = require('http'), { WebSocketServer } = require('ws');
const srv = http.createServer((q, r) => r.end('ok'));
const wss = new WebSocketServer({ server: srv, maxPayload: 4096 });
const rooms = new Map();
let nextId = 1;
const send = (w, m) => w.readyState === 1 && w.send(JSON.stringify(m));
const all = (r, m, skip) => r.players.forEach(p => p !== skip && send(p, m));
const sync = r => all(r, { t: 'room', code: r.code, pub: r.pub, host: r.host, players: r.players.map(p => p.info) });
const style = (p, m) => Object.assign(p.info, {
  car: Number(m.car) || 0, col: Number(m.col) || 0, plate: String(m.plate || '').slice(0, 12) });
function leave(w) {
  const r = w.room; if (!r) return;
  w.room = null;
  r.players = r.players.filter(p => p !== w);
  if (!r.players.length) return rooms.delete(r.code);
  if (r.host === w.info.id) r.host = r.players[0].info.id;
  all(r, { t: 'left', id: w.info.id }); sync(r);
}
function enter(w, r, m) {
  w.room = r; w.info.name = String(m.name || 'Oyunçu').slice(0, 14); w.info.ready = false; style(w, m);
  r.players.push(w); send(w, { t: 'joined', id: w.info.id }); sync(r);
}
wss.on('connection', w => {
  w.info = { id: nextId++, name: '', ready: false, ping: 0 };
  w.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m) return;
    const r = w.room;
    if (m.t === 'ping') { w.info.ping = Number(m.ms) || 0; send(w, { t: 'pong', at: m.at, now: Date.now() }); if (r) sync(r); }
    else if (m.t === 'create') {
      leave(w);
      let code; do code = Math.random().toString(36).slice(2, 7).toUpperCase(); while (rooms.has(code));
      const room = { code, pub: !!m.pub, host: w.info.id, players: [] };
      rooms.set(code, room); enter(w, room, m);
    } else if (m.t === 'join') {
      const room = rooms.get(String(m.code).toUpperCase());
      if (!room || room.players.length >= 6) return send(w, { t: 'err', msg: room ? 'Otaq doludur' : 'Otaq tapılmadı' });
      if (room !== r) { leave(w); enter(w, room, m); }
    } else if (m.t === 'list') {
      send(w, { t: 'list', rooms: [...rooms.values()].filter(x => x.pub && x.players.length < 6)
        .map(x => ({ code: x.code, n: x.players.length, host: x.players[0].info.name })) });
    } else if (m.t === 'leave') leave(w);
    else if (!r) return;
    else if (m.t === 'ready') { w.info.ready = !!m.v; style(w, m); sync(r); }
    else if (m.t === 'start' && r.host === w.info.id) {
      if (r.players.some(p => p !== w && !p.info.ready)) return;
      all(r, { t: 'start', len: Number(m.len) || 5000, seed: 1 + Math.floor(Math.random() * 1e9), startAt: Date.now() + 5000 });
    } else if (m.t === 's' && Array.isArray(m.d)) all(r, { t: 's', id: w.info.id, d: m.d }, w);
    else if (m.t === 'end') { w.info.ready = false; sync(r); }
  });
  w.on('close', () => leave(w));
});
srv.listen(process.env.PORT || 8080);
