const mongoose = require('mongoose');
const { ORDER_STATUS } = require('../constants');
const { generateTrackId, generateToken } = require('../utils/ids');

const orderSchema = new mongoose.Schema({
  trackId: { type: String, unique: true, index: true },
  orderNumber: { type: String, required: true, unique: true, trim: true },
  freightNumber: { type: String, required: true, trim: true, index: true },
  invoiceNumber: { type: String, trim: true }, // optional
  customerName: { type: String, required: true, trim: true },
  customerPhone: { type: String, required: true, trim: true },
  customerAlternatePhone: String,
  deliveryAddress: { type: String, required: true },
  city: String, pincode: String,
  deliveryLocation: { lat: Number, lng: Number },   // optional, for map pin
  goods: [{ name: { type: String, required: true }, sku: String, quantity: { type: Number, default: 1 }, weightKg: Number }],
  totalWeightKg: Number,
  priority: { type: String, enum: ['normal', 'high', 'urgent'], default: 'normal' },
  expectedDeliveryDate: Date,
  remarks: String,

  status: { type: String, enum: Object.values(ORDER_STATUS), default: ORDER_STATUS.PENDING, index: true },
  statusHistory: [{ status: String, note: String, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, at: { type: Date, default: Date.now } }],
  cancelReason: String,
  deliveredAt: Date,
  deliveredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },

  plan: { type: mongoose.Schema.Types.ObjectId, ref: 'DeliveryPlan', index: true },
  driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle' },

  feedbackToken: { type: String, select: false },   // used in QR
  feedback: { type: mongoose.Schema.Types.ObjectId, ref: 'Feedback' },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

orderSchema.pre('validate', function (next) {
  if (!this.trackId) this.trackId = generateTrackId();
  if (!this.feedbackToken) this.feedbackToken = generateToken();
  if (!this.totalWeightKg && this.goods?.length) this.totalWeightKg = this.goods.reduce((s, g) => s + (g.weightKg || 0) * (g.quantity || 1), 0) || undefined;
  next();
});

module.exports = mongoose.model('Order', orderSchema);
