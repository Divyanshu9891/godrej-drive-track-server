require('dotenv').config();
const http = require('http');
const { Server } = require('socket.io');
const connectDB = require('./src/config/db');
const app = require('./src/app');
const initSockets = require('./src/sockets/tracking');

const PORT = process.env.PORT || 5000;

(async () => {
  await connectDB();
  const server = http.createServer(app);
  const io = new Server(server, { cors: { origin: process.env.CLIENT_URL?.split(',') || '*', credentials: true } });
  app.set('io', io);
  initSockets(io);
  server.listen(PORT, () => console.log(`🚚 Godrej Drive Track API running on port ${PORT}`));
})();
