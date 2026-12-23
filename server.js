require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const connectDB = require('./src/config/db');
const app = require('./src/app');
const initSockets = require('./src/sockets/tracking');

const PORT = process.env.PORT || 5002;
const allowedOrigins = process.env.CLIENT_URL
  ? process.env.CLIENT_URL.split(',').map((origin) => origin.trim()).filter(Boolean)
  : true;

(async () => {
  await connectDB();
  const server = http.createServer(app);
  const io = new Server(server, {
    cors: { origin: allowedOrigins, credentials: true },
    pingInterval: 25000,
    pingTimeout: 20000,
  });
  app.set('io', io);
  initSockets(io);
  server.listen(PORT, () => console.log(`🚚 Godrej Drive Track API running on port ${PORT}`));
})();
