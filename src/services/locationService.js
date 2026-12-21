const User = require('../models/User');
const LocationLog = require('../models/LocationLog');
const ApiError = require('../utils/ApiError');

// Used by both REST fallback and Socket.IO
exports.recordLocation = async (driverId, { lat, lng, speed, heading, accuracy }, io) => {
  lat = Number(lat); lng = Number(lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new ApiError(400, 'Valid lat and lng are required');
  const driver = await User.findById(driverId).populate('vehicle', 'vehicleNumber');
  if (!driver) throw new ApiError(404, 'Driver not found');
  if (!driver.isOnDuty) throw new ApiError(400, 'Mark yourself active for today before sharing location');
  if (!driver.locationPermission) throw new ApiError(403, 'Location sharing permission is not granted');

  const at = new Date();
  driver.currentLocation = { lat, lng, speed, heading, accuracy, updatedAt: at };
  await driver.save();
  await LocationLog.create({ driver: driver._id, vehicle: driver.vehicle?._id, lat, lng, speed, heading, accuracy });

  const payload = { driverId: driver._id, name: driver.name, phone: driver.phone, vehicleNumber: driver.vehicle?.vehicleNumber, lat, lng, speed, heading, updatedAt: at };
  io?.to('admins').emit('location:changed', payload);
  return payload;
};
