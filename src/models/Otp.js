const mongoose = require('mongoose');
const otpSchema = new mongoose.Schema({
  identifier: { type: String, index: true },   // email or phone
  otpHash: String,
  attempts: { type: Number, default: 0 },
  expiresAt: { type: Date, index: { expires: 0 } }, // TTL: auto-delete
}, { timestamps: true });
module.exports = mongoose.model('Otp', otpSchema);
