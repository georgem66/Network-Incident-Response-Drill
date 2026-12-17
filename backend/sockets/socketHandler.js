const { ACCESS_COOKIE, parseCookieHeader, verifyAccessToken } = require('../services/tokens');

// Socket.IO requires a valid access cookie at handshake.
// Clients can only join the shared leaderboard room; no client-driven broadcasts exist.
function socketHandler(io) {
  io.use((socket, next) => {
    try {
      const cookies = parseCookieHeader(socket.handshake.headers && socket.handshake.headers.cookie);
      const token = cookies[ACCESS_COOKIE];
      if (!token) return next(new Error('Authentication required'));
      const payload = verifyAccessToken(token);
      socket.data.user = { userId: payload.userId, role: payload.role };
      return next();
    } catch (error) {
      return next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    const { userId } = socket.data.user || {};
    if (userId) {
      socket.join(`user:${userId}`);
    }
    socket.on('leaderboard:join', () => {
      socket.join('leaderboard');
    });
    socket.on('leaderboard:leave', () => {
      socket.leave('leaderboard');
    });
  });
}

function emitLeaderboardUpdate(io, payload) {
  if (!io) return;
  io.to('leaderboard').emit('leaderboard:updated', {
    scenarioId: payload && payload.scenarioId,
    at: new Date().toISOString(),
  });
}

module.exports = socketHandler;
module.exports.emitLeaderboardUpdate = emitLeaderboardUpdate;
