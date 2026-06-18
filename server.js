const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { v4: uuidv4 } = require('uuid');
const path = require('path');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(express.static(path.join(__dirname, 'public')));

const PHASE = { LOBBY: 'lobby', PAINT: 'paint', HIDE: 'hide', SEEK: 'seek', RESULTS: 'results' };
const PAINT_TIME = 40;
const HIDE_TIME = 15;
const SEEK_TIME = 90;
const RESULTS_TIME = 8;
const MIN_PLAYERS = 2;

const rooms = {};

function createRoom(roomCode) {
  return {
    code: roomCode,
    phase: PHASE.LOBBY,
    players: {},
    timer: null,
    timeLeft: 0,
    round: 0,
    seekerCount: 0
  };
}

function getRoomState(room) {
  return {
    code: room.code,
    phase: room.phase,
    timeLeft: room.timeLeft,
    round: room.round,
    players: Object.values(room.players).map(p => ({
      id: p.id,
      name: p.name,
      x: p.x,
      y: p.y,
      role: p.role,
      color: p.color,
      paintLayers: p.paintLayers,
      caught: p.caught,
      score: p.score,
      ready: p.ready,
      pose: p.pose
    }))
  };
}

function assignRoles(room) {
  const ids = Object.keys(room.players);
  ids.forEach(id => { room.players[id].role = 'hider'; room.players[id].caught = false; });
  const seekerCount = Math.max(1, Math.floor(ids.length / 3));
  room.seekerCount = seekerCount;
  const shuffled = ids.sort(() => Math.random() - 0.5);
  for (let i = 0; i < seekerCount; i++) {
    room.players[shuffled[i]].role = 'seeker';
  }
}

function spawnPlayers(room) {
  const ids = Object.keys(room.players);
  ids.forEach((id, i) => {
    const angle = (i / ids.length) * Math.PI * 2;
    room.players[id].x = 600 + Math.cos(angle) * 200;
    room.players[id].y = 400 + Math.sin(angle) * 150;
    room.players[id].paintLayers = [];
    room.players[id].pose = 0;
  });
}

function startTimer(room, duration, onEnd) {
  clearInterval(room.timer);
  room.timeLeft = duration;
  room.timer = setInterval(() => {
    room.timeLeft--;
    io.to(room.code).emit('timerTick', room.timeLeft);
    if (room.timeLeft <= 0) {
      clearInterval(room.timer);
      onEnd();
    }
  }, 1000);
}

function startPaintPhase(room) {
  room.phase = PHASE.PAINT;
  room.round++;
  assignRoles(room);
  spawnPlayers(room);
  io.to(room.code).emit('phaseChange', getRoomState(room));
  startTimer(room, PAINT_TIME, () => startHidePhase(room));
}

function startHidePhase(room) {
  room.phase = PHASE.HIDE;
  io.to(room.code).emit('phaseChange', getRoomState(room));
  startTimer(room, HIDE_TIME, () => startSeekPhase(room));
}

function startSeekPhase(room) {
  room.phase = PHASE.SEEK;
  io.to(room.code).emit('phaseChange', getRoomState(room));
  startTimer(room, SEEK_TIME, () => endRound(room));
}

function checkWin(room) {
  const hiders = Object.values(room.players).filter(p => p.role === 'hider');
  const allCaught = hiders.every(p => p.caught);
  if (allCaught) { endRound(room); return true; }
  return false;
}

function endRound(room) {
  clearInterval(room.timer);
  room.phase = PHASE.RESULTS;
  const hiders = Object.values(room.players).filter(p => p.role === 'hider');
  const survivors = hiders.filter(p => !p.caught);
  survivors.forEach(p => { p.score = (p.score || 0) + 3; });
  const seekers = Object.values(room.players).filter(p => p.role === 'seeker');
  const caughtCount = hiders.length - survivors.length;
  seekers.forEach(p => { p.score = (p.score || 0) + caughtCount; });
  io.to(room.code).emit('phaseChange', getRoomState(room));
  startTimer(room, RESULTS_TIME, () => {
    const playerCount = Object.keys(room.players).length;
    if (playerCount >= MIN_PLAYERS) startPaintPhase(room);
    else { room.phase = PHASE.LOBBY; io.to(room.code).emit('phaseChange', getRoomState(room)); }
  });
}

io.on('connection', (socket) => {

  socket.on('createRoom', ({ name }) => {
    const code = Math.random().toString(36).substring(2, 7).toUpperCase();
    rooms[code] = createRoom(code);
    rooms[code].players[socket.id] = {
      id: socket.id, name: name || 'Player', x: 600, y: 400,
      role: 'hider', color: '#ffffff', paintLayers: [], caught: false,
      score: 0, ready: false, pose: 0, isHost: true
    };
    socket.join(code);
    socket.roomCode = code;
    socket.emit('roomCreated', { code, state: getRoomState(rooms[code]) });
  });

  socket.on('joinRoom', ({ name, code }) => {
    const room = rooms[code];
    if (!room) { socket.emit('error', 'Room not found'); return; }
    if (room.phase !== PHASE.LOBBY) { socket.emit('error', 'Game already started'); return; }
    if (Object.keys(room.players).length >= 10) { socket.emit('error', 'Room is full'); return; }
    room.players[socket.id] = {
      id: socket.id, name: name || 'Player', x: 600, y: 400,
      role: 'hider', color: '#ffffff', paintLayers: [], caught: false,
      score: 0, ready: false, pose: 0, isHost: false
    };
    socket.join(code);
    socket.roomCode = code;
    socket.emit('roomJoined', { code, state: getRoomState(room) });
    socket.to(code).emit('playerJoined', getRoomState(room));
  });

  socket.on('startGame', () => {
    const room = rooms[socket.roomCode];
    if (!room) return;
    if (Object.keys(room.players).length < MIN_PLAYERS) {
      socket.emit('error', `Need at least ${MIN_PLAYERS} players`); return;
    }
    startPaintPhase(room);
  });

  socket.on('move', ({ x, y }) => {
    const room = rooms[socket.roomCode];
    if (!room || !room.players[socket.id]) return;
    if (room.phase === PHASE.SEEK && room.players[socket.id].role === 'seeker') {
      room.players[socket.id].x = x;
      room.players[socket.id].y = y;
      socket.to(socket.roomCode).emit('playerMoved', { id: socket.id, x, y });
    } else if (room.phase === PHASE.PAINT || room.phase === PHASE.HIDE) {
      room.players[socket.id].x = x;
      room.players[socket.id].y = y;
      socket.to(socket.roomCode).emit('playerMoved', { id: socket.id, x, y });
    }
  });

  socket.on('applyPaint', ({ layers }) => {
    const room = rooms[socket.roomCode];
    if (!room || !room.players[socket.id]) return;
    if (room.phase !== PHASE.PAINT) return;
    room.players[socket.id].paintLayers = layers;
    socket.to(socket.roomCode).emit('paintUpdated', { id: socket.id, layers });
  });

  socket.on('setPose', ({ pose }) => {
    const room = rooms[socket.roomCode];
    if (!room || !room.players[socket.id]) return;
    room.players[socket.id].pose = pose;
    socket.to(socket.roomCode).emit('poseUpdated', { id: socket.id, pose });
  });

  socket.on('tagPlayer', ({ targetId }) => {
    const room = rooms[socket.roomCode];
    if (!room) return;
    if (room.phase !== PHASE.SEEK) return;
    const tagger = room.players[socket.id];
    const target = room.players[targetId];
    if (!tagger || !target) return;
    if (tagger.role !== 'seeker') return;
    if (target.role !== 'hider' || target.caught) return;
    const dx = tagger.x - target.x, dy = tagger.y - target.y;
    if (Math.sqrt(dx*dx + dy*dy) > 80) return;
    target.caught = true;
    tagger.score = (tagger.score || 0) + 1;
    io.to(socket.roomCode).emit('playerCaught', { targetId, catcherId: socket.id, state: getRoomState(room) });
    checkWin(room);
  });

  socket.on('chatMessage', ({ text }) => {
    const room = rooms[socket.roomCode];
    if (!room || !room.players[socket.id]) return;
    io.to(socket.roomCode).emit('chatMessage', {
      name: room.players[socket.id].name,
      text: text.substring(0, 120)
    });
  });

  socket.on('disconnect', () => {
    const code = socket.roomCode;
    if (!code || !rooms[code]) return;
    delete rooms[code].players[socket.id];
    const remaining = Object.keys(rooms[code].players);
    if (remaining.length === 0) {
      clearInterval(rooms[code].timer);
      delete rooms[code];
    } else {
      if (!Object.values(rooms[code].players).find(p => p.isHost)) {
        rooms[code].players[remaining[0]].isHost = true;
      }
      io.to(code).emit('playerLeft', getRoomState(rooms[code]));
      if (rooms[code].phase === PHASE.SEEK) checkWin(rooms[code]);
    }
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Chameleon game running at http://localhost:${PORT}`));
