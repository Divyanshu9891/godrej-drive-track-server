const mongoose = require('mongoose');
const { REPLACEMENT_STATUS } = require('../constants');
const schema = new mongoose.Schema({
  customerName: { type: String, required: true },
  phone: { type: String, required: true },
  orderNumber: { type: String, required: true, index: true },
  freightNumber: { type: String, required: true },
  invoiceNumber: String,
  pickupAddress: String,
  reason: String,
  scheduledDate: Date,
  driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle' },
  status: { type: String, enum: Object.values(REPLACEMENT_STATUS), default: REPLACEMENT_STATUS.REQUESTED, index: true },
  pickedUpAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
module.exports = mongoose.model('ReplacementPickup', schema);
