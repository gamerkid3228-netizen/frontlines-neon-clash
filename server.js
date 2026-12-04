// FRONTLINES: NEON CLASH online room relay (Node.js + ws)
// Run: npm install && npm start
const WebSocket = require('ws');
const server = new WebSocket.Server({ port: process.env.PORT || 3000 });
const rooms = new Map();
const code = () => Math.random().toString(36).slice(2, 6).toUpperCase();
function send(ws, data) { if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(data)); }
function leave(ws) {
  const room = ws.room && rooms.get(ws.room);
  if (!room) return;
  room.delete(ws);
  for (const peer of room) send(peer, { type: 'peer_left' });
  if (!room.size) rooms.delete(ws.room);
  ws.room = null;
}
server.on('connection', ws => {
  ws.on('message', raw => {
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    if (msg.type === 'host') {
      let id; do { id = code(); } while (rooms.has(id));
      rooms.set(id, new Set([ws])); ws.room = id; ws.role = 'host';
      send(ws, { type: 'room_created', code: id }); return;
    }
    if (msg.type === 'join') {
      const id = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 4);
      const room = rooms.get(id);
      if (!room || room.size !== 1) { send(ws, { type: 'error', message: 'Room not found or already full.' }); return; }
      ws.room = id; ws.role = 'guest'; room.add(ws);
      send(ws, { type: 'joined', code: id });
      for (const peer of room) if (peer !== ws) send(peer, { type: 'peer_joined' });
      return;
    }
    const room = ws.room && rooms.get(ws.room);
    if (!room) return;
    // Only the host may authoritatively start and broadcast game snapshots.
    if (msg.type === 'start' && ws.role === 'host') {
      for (const peer of room) if (peer !== ws) send(peer, msg);
      return;
    }
    if (msg.type === 'ready' && ws.role === 'guest') {
      for (const peer of room) if (peer !== ws) send(peer, msg);
      return;
    }
    if (msg.type === 'end' && ws.role === 'host') {
      for (const peer of room) if (peer !== ws) send(peer, msg);
      return;
    }
    if (msg.type === 'input' && ws.role === 'guest') {
      for (const peer of room) if (peer !== ws) send(peer, msg);
      return;
    }
    if (msg.type === 'snapshot' && ws.role === 'host') {
      for (const peer of room) if (peer !== ws) send(peer, msg);
      return;
    }
    if (msg.type === 'rematch' && ws.role === 'guest') {
      for (const peer of room) if (peer !== ws) send(peer, msg);
    }
  });
  ws.on('close', () => leave(ws));
});
console.log(`FRONTLINES room server listening on :${process.env.PORT || 3000}`);
