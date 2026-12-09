const jwt = require('jsonwebtoken');
const Message = require('../models/Message');
const User = require('../models/User');
const logger = require('../utils/logger');

function parseCookies(cookieHeader = '') {
  return cookieHeader.split(';').reduce((acc, part) => {
    const [key, ...rest] = part.trim().split('=');
    if (key) acc[key] = decodeURIComponent(rest.join('='));
    return acc;
  }, {});
}

function initSocket(io) {
  const onlineUsers = new Map(); // userId -> Set<socketId>

  io.use(async (socket, next) => {
    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const token = cookies.token;
      if (!token) {
        return next(new Error('Authentication required'));
      }
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id);
      if (!user || user.isActive === false) {
        return next(new Error('Unauthorized'));
      }
      socket.user = user;
      return next();
    } catch (err) {
      return next(new Error('Invalid or expired token'));
    }
  });

  const emitOnlineUsers = () => {
    io.emit('users:online', Array.from(onlineUsers.keys()));
  };

  io.on('connection', (socket) => {
    const userId = socket.user._id.toString();
    socket.join(userId);

    if (!onlineUsers.has(userId)) {
      onlineUsers.set(userId, new Set());
    }
    onlineUsers.get(userId).add(socket.id);
    emitOnlineUsers();

    socket.on('chat:message', async ({ recipientId, content }) => {
      try {
        if (!recipientId || !content || !content.trim()) return;
        const saved = await Message.create({
          senderId: userId,
          recipientId,
          content: content.trim(),
        });

        io.to(recipientId).emit('chat:message', saved);
      } catch (err) {
        logger.error('Socket chat error', { error: err.message, user: userId });
      }
    });

    socket.on('disconnect', () => {
      const sockets = onlineUsers.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          onlineUsers.delete(userId);
        }
      }
      emitOnlineUsers();
    });
  });
}

module.exports = initSocket;
