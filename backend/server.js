const http = require('http');
const socketIo = require('socket.io');
require('dotenv').config();

const createApp = require('./app');
const sequelize = require('./config/database');
const { mongoose, connectMongoDB } = require('./config/mongodb');
const socketHandler = require('./sockets/socketHandler');
const { getAllowedOrigins } = require('./config/security');

const PORT = process.env.PORT || 3001;
const app = createApp();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: getAllowedOrigins(),
    methods: ['GET', 'POST'],
    credentials: true,
  },
});
app.set('io', io);
socketHandler(io);

function validateConfiguration() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET must be set before starting the server');
  }
  const minimumLength = process.env.NODE_ENV === 'production' ? 32 : 16;
  if (secret.length < minimumLength) {
    throw new Error(`JWT_SECRET must be at least ${minimumLength} characters long`);
  }
}

async function startServer() {
  try {
    validateConfiguration();
    await sequelize.authenticate();
    console.log('PostgreSQL connection established successfully.');
    // sync() creates missing tables only; it never alters existing ones.
    await sequelize.sync();
    console.log('Database models synchronized.');
    await connectMongoDB();
    server.listen(PORT, () => {
      console.log(`Server is running on port ${PORT}`);
      console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
      if (process.env.NODE_ENV !== 'production') {
        console.log(`API Documentation: http://localhost:${PORT}/api-docs`);
      }
    });
  } catch (error) {
    console.error('Unable to start server:', error.message || error);
    process.exit(1);
  }
}

process.on('SIGTERM', () => {
  console.log('SIGTERM received. Shutting down gracefully...');
  io.close();
  server.close(() => {
    console.log('HTTP server closed.');
    sequelize.close();
    mongoose.connection.close();
    process.exit(0);
  });
});

startServer();

module.exports = app;
module.exports.startServer = startServer;
module.exports.validateConfiguration = validateConfiguration;
