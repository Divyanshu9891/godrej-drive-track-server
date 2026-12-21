const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { recordLocation } = require('../services/locationService');
const { ROLES } = require('../constants');

/**
 * Client usage:
 *  const socket = io(API_URL, { auth: { token } });
 *  Driver  : socket.emit('location:update', { lat, lng, speed, heading, accuracy })  (every 5-10 s via navigator.geolocation.watchPosition)
 *  Admin   : socket.on('location:changed', payload)  -> move the marker on the map
 *            socket.on('order:status', ...), socket.on('driver:duty', ...)
 */
module.exports = (io) => {
  io.use(async (socket, next) => {
    try {
      const decoded = jwt.verify(socket.handshake.auth?.token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select('role isActive');
      if (!user?.isActive) return next(new Error('Unauthorized'));
      socket.user = user;
      next();
    } catch { next(new Error('Unauthorized')); }
  });

  io.on('connection', (socket) => {
    const { role, _id } = socket.user;
    if (role === ROLES.ADMIN || role === ROLES.SUPER_ADMIN) socket.join('admins');
    if (role === ROLES.DRIVER) {
      socket.join(`driver:${_id}`);
      socket.on('location:update', async (data, ack) => {
        try { const p = await recordLocation(_id, data || {}, io); ack?.({ ok: true, at: p.updatedAt }); }
        catch (e) { ack?.({ ok: false, message: e.message }); }
      });
    }
  });
};
