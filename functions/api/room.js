// Cloudflare Pages Function: a tiny WebSocket relay for DEAR DEER sessions.
// Rooms are intentionally ephemeral. A room lives as long as at least one
// browser is connected, which keeps the game free and requires no account or
// database. The client still falls back to a solo trail when running locally.

const rooms = globalThis.__DEAR_DEER_ROOMS || (globalThis.__DEAR_DEER_ROOMS = new Map());

function safeRoom(value) {
  return String(value || 'FIELD-OFFICE').toUpperCase().replace(/[^A-Z0-9-]/g, '-').slice(0, 32) || 'FIELD-OFFICE';
}

function safeName(value) {
  return String(value || 'Ridge Runner').replace(/[^a-zA-Z0-9 _-]/g, '').slice(0, 18) || 'Ridge Runner';
}

function roomList() {
  return [...rooms.entries()]
    .map(([room, members]) => ({ room, name: members.name || room, count: members.sockets.size, private: members.private === true }))
    .filter((room) => room.count > 0 && !room.private)
    .slice(0, 24);
}

function send(socket, payload) {
  try { socket.send(JSON.stringify(payload)); } catch { /* closed socket */ }
}

function broadcast(room, payload, except = null) {
  for (const socket of room.sockets) if (socket !== except) send(socket, payload);
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  if (url.searchParams.get('list') === '1') {
    return new Response(JSON.stringify({ rooms: roomList() }), {
      headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
    });
  }

  if (context.request.headers.get('Upgrade') !== 'websocket') {
    return new Response(JSON.stringify({ ok: true, service: 'DEAR DEER field radio', rooms: roomList().length }), {
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  }

  const roomCode = safeRoom(url.searchParams.get('room'));
  const name = safeName(url.searchParams.get('name'));
  const isPrivate = url.searchParams.get('private') === '1';
  const pair = new WebSocketPair();
  const client = pair[0];
  const socket = pair[1];
  const peerId = crypto.randomUUID ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  let room = rooms.get(roomCode);
  if (!room) {
    room = { sockets: new Set(), names: new Map(), name, private: isPrivate };
    rooms.set(roomCode, room);
  }
  if (room.sockets.size >= 8) {
    socket.accept();
    send(socket, { type: 'error', message: 'This trail is full.' });
    socket.close(1008, 'Trail full');
    return new Response(null, { status: 101, webSocket: client });
  }

  socket.accept();
  room.sockets.add(socket);
  room.names.set(socket, { peerId, name });

  send(socket, { type: 'welcome', peerId, room: roomCode, count: room.sockets.size });
  for (const [otherSocket, member] of room.names) {
    if (otherSocket !== socket) send(socket, { type: 'peer_state', peerId: member.peerId, state: { name: member.name, x: 0, y: 0, z: 0, rotation: 0, inVehicle: false } });
  }
  broadcast(room, { type: 'party', count: room.sockets.size }, socket);

  socket.addEventListener('message', (event) => {
    let message;
    try { message = JSON.parse(event.data); } catch { return; }
    const member = room.names.get(socket);
    if (!member) return;
    if (message.type === 'hello') {
      member.name = safeName(message.name || member.name);
      if (room.sockets.size === 1) room.name = member.name + "'s Trail";
      return;
    }
    if (message.type === 'state') {
      const state = message.state || {};
      state.name = member.name;
      state.x = Number(state.x) || 0; state.y = Number(state.y) || 0; state.z = Number(state.z) || 0;
      state.rotation = Number(state.rotation) || 0;
      broadcast(room, { type: 'peer_state', peerId: member.peerId, state }, socket);
      return;
    }
    if (message.type === 'event') broadcast(room, { type: 'event', peerId: member.peerId, event: message.event || {} }, socket);
  });

  const close = () => {
    if (!room.sockets.has(socket)) return;
    room.sockets.delete(socket);
    room.names.delete(socket);
    broadcast(room, { type: 'peer_left', peerId });
    if (!room.sockets.size) rooms.delete(roomCode);
  };
  socket.addEventListener('close', close);
  socket.addEventListener('error', close);

  return new Response(null, { status: 101, webSocket: client });
}
