const Vehicle = require('../models/Vehicle');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const paginate = require('../utils/paginate');
const audit = require('../utils/audit');
const { escape } = require('../utils/regex');

const FIELDS = ['vehicleNumber', 'type', 'make', 'model', 'capacityKg', 'status', 'insuranceExpiry', 'pucExpiry', 'fitnessExpiry', 'notes'];

// keep User.vehicle and Vehicle.driver consistent
const linkDriver = async (vehicle, driverId, prevDriverId) => {
  if (prevDriverId && String(prevDriverId) !== String(driverId)) await User.updateOne({ _id: prevDriverId, vehicle: vehicle._id }, { $unset: { vehicle: 1 } });
  if (driverId) {
    await Vehicle.updateMany({ driver: driverId, _id: { $ne: vehicle._id } }, { $unset: { driver: 1 } });
    await User.findByIdAndUpdate(driverId, { vehicle: vehicle._id });
  }
};

exports.create = asyncHandler(async (req, res) => {
  const v = new Vehicle({ createdBy: req.user._id });
  FIELDS.forEach((k) => { if (req.body[k] !== undefined) v[k] = req.body[k]; });
  if (req.body.driver) {
    if (!(await User.exists({ _id: req.body.driver, role: 'driver' }))) throw new ApiError(400, 'Invalid driver');
    v.driver = req.body.driver;
  }
  await v.save();
  await linkDriver(v, v.driver);
  audit(req, 'create_vehicle', 'Vehicle', v._id);
  res.status(201).json({ success: true, data: v });
});

exports.list = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.search) filter.vehicleNumber = new RegExp(escape(req.query.search), 'i');
  res.json(await paginate(Vehicle, filter, req, { populate: [{ path: 'driver', select: 'name phone alternatePhone isOnDuty' }] }));
});

exports.getOne = asyncHandler(async (req, res) => {
  const v = await Vehicle.findById(req.params.id).populate('driver', 'name phone alternatePhone');
  if (!v) throw new ApiError(404, 'Vehicle not found');
  res.json({ success: true, data: v });
});

exports.update = asyncHandler(async (req, res) => {
  const v = await Vehicle.findById(req.params.id);
  if (!v) throw new ApiError(404, 'Vehicle not found');
  const prev = v.driver;
  FIELDS.forEach((k) => { if (req.body[k] !== undefined) v[k] = req.body[k]; });
  if (req.body.driver !== undefined) {
    if (req.body.driver && !(await User.exists({ _id: req.body.driver, role: 'driver' }))) throw new ApiError(400, 'Invalid driver');
    v.driver = req.body.driver || undefined;
  }
  await v.save();
  await linkDriver(v, v.driver, prev);
  audit(req, 'update_vehicle', 'Vehicle', v._id);
  res.json({ success: true, data: v });
});

exports.remove = asyncHandler(async (req, res) => {
  const v = await Vehicle.findById(req.params.id);
  if (!v) throw new ApiError(404, 'Vehicle not found');
  await User.updateMany({ vehicle: v._id }, { $unset: { vehicle: 1 } });
  await v.deleteOne();
  audit(req, 'delete_vehicle', 'Vehicle', v._id);
  res.json({ success: true, message: 'Deleted' });
});
