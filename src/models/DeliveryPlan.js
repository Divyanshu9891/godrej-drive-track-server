const mongoose = require('mongoose');
const { PLAN_STATUS } = require('../constants');
const { generatePlanNumber } = require('../utils/ids');
const planSchema = new mongoose.Schema({
  planNumber: { type: String, unique: true },
  name: String,                                    // e.g. "Ghaziabad - Noida Route"
  route: { from: String, to: String, notes: String },
  plannedDate: { type: Date, required: true },
  driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true },
  orders: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Order' }],
  status: { type: String, enum: Object.values(PLAN_STATUS), default: PLAN_STATUS.PLANNED, index: true },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
planSchema.pre('validate', function (next) { if (!this.planNumber) this.planNumber = generatePlanNumber(); next(); });
module.exports = mongoose.model('DeliveryPlan', planSchema);
