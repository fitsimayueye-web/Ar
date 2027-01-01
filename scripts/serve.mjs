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
      players: new Map([[socket.id, { id: socket.id, name: String(payload.name || 'ผู้เล่น').slice(0, 32), ready: false }]])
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
    room.players.set(socket.id, { id: socket.id, name: String(payload.name || 'ผู้เล่น').slice(0, 32), ready: false });
    socket.join(code);
    io.to(code).emit('room:update', { code, mode: room.mode, players: [...room.players.values()] });
    acknowledge({ ok: true, code, mode: room.mode, players: [...room.players.values()] });
  });

  socket.on('room:ready', (payload = {}, acknowledge = () => {}) => {
    const code = String(payload.code || '').toUpperCase();
    const room = rooms.get(code);
    const player = room?.players.get(socket.id);
    if (!room || !player) return acknowledge({ ok: false, error: 'คุณไม่ได้อยู่ในห้องนี้' });
    player.ready = Boolean(payload.ready);
    io.to(code).emit('room:update', { code, mode: room.mode, players: [...room.players.values()] });
    acknowledge({ ok: true });
  });

  socket.on('room:leave', (payload = {}) => leaveRoom(socket, payload.code));

  socket.on('game:state', (payload = {}) => {
    const code = String(payload.code || '').toUpperCase();
    const room = rooms.get(code);
    if (!room?.players.has(socket.id)) return;
    socket.to(code).emit('game:state', payload.state);
  });

  socket.on('game:shot', (payload = {}) => {
    const code = String(payload.code || '').toUpperCase();
    const room = rooms.get(code);
    if (!room?.players.has(socket.id)) return;
    socket.to(code).emit('game:shot', payload.shot);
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
