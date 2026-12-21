const mongoose = require('mongoose');
const { VEHICLE_STATUS } = require('../constants');
const vehicleSchema = new mongoose.Schema({
  vehicleNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
  type: { type: String, enum: ['bike', 'van', 'mini_truck', 'truck', 'container'], default: 'mini_truck' },
  make: String, model: String,
  capacityKg: Number,
  driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  status: { type: String, enum: Object.values(VEHICLE_STATUS), default: VEHICLE_STATUS.AVAILABLE },
  insuranceExpiry: Date, pucExpiry: Date, fitnessExpiry: Date,
  notes: String,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
module.exports = mongoose.model('Vehicle', vehicleSchema);
