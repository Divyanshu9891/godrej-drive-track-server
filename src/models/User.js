const mongoose = require('mongoose');
const { ROLES } = require('../constants');

const userSchema = new mongoose.Schema({
  name: { type: String, trim: true },
  email: { type: String, lowercase: true, trim: true, unique: true, sparse: true },
  phone: { type: String, trim: true, unique: true, sparse: true },
  alternatePhone: { type: String, trim: true },
  role: { type: String, enum: Object.values(ROLES), required: true },
  gender: { type: String, enum: ['male', 'female', 'other'] },
  address: String,
  profilePhoto: String,
  googleId: String,
  licenseNumber: String,
  idProof: { type: { type: String }, number: String, documentFile: String }, // documentFile is private
  vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle' },

  isActive: { type: Boolean, default: true },            // account enabled by admin
  isOnDuty: { type: Boolean, default: false },           // driver marks "active today"
  dutyUpdatedAt: Date,
  locationPermission: { type: Boolean, default: false }, // driver allowed location sharing
  currentLocation: {
    lat: Number, lng: Number, speed: Number, heading: Number, accuracy: Number, updatedAt: Date,
  },
  isProfileComplete: { type: Boolean, default: false },
  lastLoginAt: Date,
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });

userSchema.index({ role: 1, isOnDuty: 1 });

userSchema.methods.refreshProfileComplete = function () {
  if (this.role !== ROLES.DRIVER) { this.isProfileComplete = true; return; }
  this.isProfileComplete = !!(this.name && this.phone && this.gender && this.profilePhoto);
};

module.exports = mongoose.model('User', userSchema);
