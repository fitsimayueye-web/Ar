import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { Server as SocketIOServer } from 'socket.io';

const host = process.env.HOST || '0.0.0.0';
const port = Number.parseInt(process.env.PORT || '3000', 10);
const root = resolve(import.meta.dirname, '..');

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8'
};

const rooms = new Map();
const chatWindows = new Map();

function roomCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i += 1) code += alphabet[Math.floor(Math.random() * alphabet.length)];
  if (rooms.has(code)) return roomCode();
  return code;
}

const server = createServer(async (request, response) => {
  const requestPath = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`).pathname;

  if (requestPath === '/health') {
    response.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ status: 'ok', service: 'ar-snooker-world-3d' }));
    return;
  }

  const relativePath = requestPath === '/' ? 'index.html' : requestPath.replace(/^\/+/, '');
  const distPath = resolve(root, 'dist', relativePath);
  const sourcePath = resolve(root, relativePath);
  let filePath = sourcePath;
  try {
    const distStat = await stat(distPath);
    if (distStat.isFile()) filePath = distPath;
  } catch {
    // Development/source fallback
  }
  if (filePath !== root && !filePath.startsWith(`${root}${sep}`)) {
    response.writeHead(403);
    response.end('Forbidden');
    return;
  }

  try {
    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) throw new Error('Not a file');
    const body = await readFile(filePath);
    response.writeHead(200, {
      'content-type': contentTypes[extname(filePath)] || 'application/octet-stream',
      'cache-control': 'no-cache'
    });
    response.end(body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not Found');
  }
});

const io = new SocketIOServer(server, {
  cors: { origin: true, methods: ['GET', 'POST'] },
  transports: ['websocket', 'polling']
});

io.on('connection', (socket) => {
  socket.on('room:create', (payload = {}, acknowledge = () => {}) => {
    const code = roomCode();
    const mode = payload.mode === '9ball' ? '9ball' : '8ball';
    const room = {
      code,
      mode,
      turn: socket.id,
      shotSeq: 0,
      matchStarted: false,
      state: null,
      players: new Map([[socket.id, { id: socket.id, name: String(payload.name || 'ผู้เล่น').slice(0, 32), ready: true }]])
    };
    rooms.set(code, room);
    socket.join(code);
    acknowledge({ ok: true, code, mode, players: [...room.players.values()] });
  });

  socket.on('room:join', (payload = {}, acknowledge = () => {}) => {
    const code = String(payload.code || '').trim().toUpperCase();
    const room = rooms.get(code);
    if (!room) return acknowledge({ ok: false, error: 'ไม่พบรหัสห้องนี้' });
    if (room.players.size >= 2) return acknowledge({ ok: false, error: 'ห้องเต็มแล้ว' });
    room.players.set(socket.id, { id: socket.id, name: String(payload.name || 'ผู้เล่น').slice(0, 32), ready: true });
    socket.join(code);
    const players = [...room.players.values()];
    room.matchStarted = players.length === 2 && players.every((item) => item.ready);
    if (room.matchStarted) room.turn = players[0].id;
    io.to(code).emit('room:update', { code, mode: room.mode, players: [...room.players.values()] });
    acknowledge({ ok: true, code, mode: room.mode, players: [...room.players.values()] });
  });

  socket.on('room:ready', (payload = {}, acknowledge = () => {}) => {
    const code = String(payload.code || '').toUpperCase();
    const room = rooms.get(code);
    const player = room?.players.get(socket.id);
    if (!room || !player) return acknowledge({ ok: false, error: 'คุณไม่ได้อยู่ในห้องนี้' });
    player.ready = Boolean(payload.ready);
    const players = [...room.players.values()];
    room.matchStarted = players.length === 2 && players.every((item) => item.ready);
    if (room.matchStarted) room.turn = players[0].id;
    io.to(code).emit('room:update', { code, mode: room.mode, players: [...room.players.values()] });
    acknowledge({ ok: true });
  });

  socket.on('room:leave', (payload = {}) => leaveRoom(socket, payload.code));

  socket.on('aim:update', (payload = {}) => {
    const code = String(payload.code || '').toUpperCase();
    const room = rooms.get(code);
    if (!room?.players.has(socket.id) || room.turn !== socket.id) return;
    const aim = payload.aim;
    if (!aim || typeof aim !== 'object') return;
    socket.to(code).volatile.emit('aim:update', {
      playerId: socket.id,
      aimYaw: Number(aim.aimYaw) || 0,
      power01: Math.max(0, Math.min(1, Number(aim.power01) || 0)),
      spinX: Math.max(-0.72, Math.min(0.72, Number(aim.spinX) || 0)),
      spinY: Math.max(-0.72, Math.min(0.72, Number(aim.spinY) || 0))
    });
  });

  socket.on('chat:send', (payload = {}, acknowledge = () => {}) => {
    const code = String(payload.code || '').toUpperCase();
    const room = rooms.get(code);
    if (!room?.players.has(socket.id)) return acknowledge({ ok: false, error: 'คุณไม่ได้อยู่ในห้องนี้' });
    const now = Date.now();
    const key = `${code}:${socket.id}`;
    const windowState = chatWindows.get(key) || { count: 0, resetAt: now + 10_000 };
    if (now > windowState.resetAt) {
      windowState.count = 0;
      windowState.resetAt = now + 10_000;
    }
    if (windowState.count >= 8) return acknowledge({ ok: false, error: 'ส่งข้อความถี่เกินไป กรุณารอสักครู่' });
    windowState.count += 1;
    chatWindows.set(key, windowState);
    const text = String(payload.text || '').replace(/https?:\/\/\S+/gi, '[ลิงก์]').replace(/[^\p{L}\p{N}\s!?.,():_-]/gu, '').trim().slice(0, 240);
    if (!text) return acknowledge({ ok: false, error: 'ข้อความไม่ถูกต้อง' });
    io.to(code).emit('chat:message', { playerId: socket.id, text, sentAt: now });
    acknowledge({ ok: true });
  });

  socket.on('room:list', (payload = {}, acknowledge = () => {}) => {
    const openRooms = [...rooms.values()]
      .filter((room) => room.players.size > 0)
      .map((room) => ({ code: room.code, mode: room.mode, playerCount: room.players.size, matchStarted: room.matchStarted }))
      .slice(0, 20);
    acknowledge({ ok: true, rooms: openRooms });
  });

  socket.on('game:state', (payload = {}) => {
    const code = String(payload.code || '').toUpperCase();
    const room = rooms.get(code);
    if (!room?.players.has(socket.id)) return;
    if (payload.state && typeof payload.state === 'object') {
      room.state = payload.state;
      socket.to(code).emit('game:state', payload.state);
    }
  });

  socket.on('game:shot', (payload = {}) => {
    const code = String(payload.code || '').toUpperCase();
    const room = rooms.get(code);
    if (!room?.players.has(socket.id)) return;
    if (!room.matchStarted) return;
    if (room.turn !== socket.id) return;
    const shotSeq = Number(payload.shot?.shotSeq);
    if (!Number.isInteger(shotSeq) || shotSeq !== room.shotSeq + 1) return;
    if (!payload.shot || typeof payload.shot.dirX !== 'number' || typeof payload.shot.dirZ !== 'number') return;
    room.shotSeq = shotSeq;
    const playerIds = [...room.players.keys()];
    room.turn = playerIds.find((id) => id !== socket.id) || socket.id;
    io.to(code).emit('game:shot', { ...payload.shot, shotSeq, acceptedBy: socket.id, turn: room.turn });
  });

  socket.on('disconnect', () => {
    for (const [code, room] of rooms) {
      if (room.players.has(socket.id)) leaveRoom(socket, code);
    }
  });
});

function leaveRoom(socket, codeValue) {
  const code = String(codeValue || '').toUpperCase();
  const room = rooms.get(code);
  if (!room) return;
  room.players.delete(socket.id);
  socket.leave(code);
  if (room.players.size === 0) rooms.delete(code);
  else io.to(code).emit('room:update', { code, mode: room.mode, players: [...room.players.values()] });
}

server.listen(port, host, () => {
  console.log(`AR Pool/Snooker server listening on http://${host}:${port}`);
});
