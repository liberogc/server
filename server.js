const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const JWT_SECRET = process.env.JWT_SECRET || 'SUPER_SECRET_KEY';

// Health check
app.get('/', (req, res) => res.send('Signaling server running!'));

// HTTP server necessario per Render
const server = http.createServer(app);

// Socket.IO
const io = new Server(server, {
  cors: {
    origin: '*', // puoi mettere il dominio Angular
    methods: ['GET', 'POST']
  }
});

// JWT middleware
io.use((socket, next) => {
  const token = socket.handshake.auth?.token;
  if (!token) return next(new Error('Unauthorized'));
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    socket.user = payload;
    next();
  } catch (err) {
    next(new Error('Invalid token'));
  }
});

// Rooms / Signaling
const rooms = {}; // { roomId: [socketId, ...] }

io.on('connection', socket => {
  console.log(`User connected: ${socket.user.id}`);

  // join room
  socket.on('join-room', roomId => {
    if (!rooms[roomId]) rooms[roomId] = [];
    rooms[roomId].push(socket.id);
    socket.join(roomId);
    socket.to(roomId).emit('user-joined', { id: socket.user.id });
    console.log(`User ${socket.user.id} joined room ${roomId}`);
  });

  // signaling message (offer / answer / ice)
  socket.on('signal', ({ roomId, data }) => {
    socket.to(roomId).emit('signal', {
      from: socket.user.id,
      data
    });
  });

  // leave room / disconnect
  socket.on('disconnect', () => {
    console.log(`User disconnected: ${socket.user.id}`);
    for (const roomId in rooms) {
      rooms[roomId] = rooms[roomId].filter(id => id !== socket.id);
      socket.to(roomId).emit('user-left', { id: socket.user.id });
      if (rooms[roomId].length === 0) delete rooms[roomId];
    }
  });
});

// Porta dinamica Render
const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
