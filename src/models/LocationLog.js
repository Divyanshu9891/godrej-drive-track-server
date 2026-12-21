const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle' },
  lat: Number, lng: Number, speed: Number, heading: Number, accuracy: Number,
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 }, // keep 30 days
});
schema.index({ driver: 1, createdAt: -1 });
module.exports = mongoose.model('LocationLog', schema);
