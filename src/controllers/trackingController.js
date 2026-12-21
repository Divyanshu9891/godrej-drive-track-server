const User = require('../models/User');
const Vehicle = require('../models/Vehicle');
const Order = require('../models/Order');
const LocationLog = require('../models/LocationLog');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { recordLocation } = require('../services/locationService');
const { ROLES, ORDER_STATUS } = require('../constants');

const shape = async (drivers) => {
  const ids = drivers.map((d) => d._id);
  const loads = await Order.aggregate([
    { $match: { driver: { $in: ids }, status: { $in: [ORDER_STATUS.PENDING, ORDER_STATUS.ON_THE_WAY] } } },
    { $group: { _id: { driver: '$driver', status: '$status' }, count: { $sum: 1 }, orders: { $push: { orderNumber: '$orderNumber', customerName: '$customerName', goods: '$goods', status: '$status' } } } },
  ]);
  return drivers.map((d) => {
    const mine = loads.filter((l) => String(l._id.driver) === String(d._id));
    return {
      driverId: d._id, name: d.name, phone: d.phone, alternatePhone: d.alternatePhone, profilePhoto: d.profilePhoto,
      isOnDuty: d.isOnDuty, vehicle: d.vehicle, location: d.currentLocation,
      pending: mine.find((m) => m._id.status === 'pending')?.count || 0,
      onTheWay: mine.find((m) => m._id.status === 'on_the_way')?.count || 0,
      goodsCarried: mine.flatMap((m) => m.orders),
    };
  });
};

// GET /api/tracking/live  -> all on-duty drivers with last known location (for the map)
exports.live = asyncHandler(async (req, res) => {
  const drivers = await User.find({ role: ROLES.DRIVER, isOnDuty: true, 'currentLocation.lat': { $exists: true } }).populate('vehicle', 'vehicleNumber type');
  res.json({ success: true, count: drivers.length, data: await shape(drivers) });
});

// GET /api/tracking/driver/:id
exports.byDriver = asyncHandler(async (req, res) => {
  const d = await User.findOne({ _id: req.params.id, role: ROLES.DRIVER }).populate('vehicle', 'vehicleNumber type');
  if (!d) throw new ApiError(404, 'Driver not found');
  res.json({ success: true, data: (await shape([d]))[0] });
});

// GET /api/tracking/vehicle/:vehicleNumber
exports.byVehicle = asyncHandler(async (req, res) => {
  const v = await Vehicle.findOne({ vehicleNumber: req.params.vehicleNumber.toUpperCase().replace(/\s+/g, '') });
  const vehicle = v || (await Vehicle.findOne({ vehicleNumber: req.params.vehicleNumber.toUpperCase() }));
  if (!vehicle?.driver) throw new ApiError(404, 'Vehicle or its driver not found');
  const d = await User.findById(vehicle.driver).populate('vehicle', 'vehicleNumber type');
  res.json({ success: true, data: (await shape([d]))[0] });
});

// GET /api/tracking/driver/:id/history?from=&to=  -> route replay
exports.history = asyncHandler(async (req, res) => {
  const f = { driver: req.params.id };
  const from = req.query.from ? new Date(req.query.from) : new Date(Date.now() - 24 * 3600 * 1000);
  f.createdAt = { $gte: from, ...(req.query.to && { $lte: new Date(req.query.to) }) };
  const points = await LocationLog.find(f).sort('createdAt').limit(5000).select('lat lng speed createdAt -_id');
  res.json({ success: true, count: points.length, data: points });
});

// POST /api/tracking/location  (driver REST fallback if socket is unavailable)
exports.postLocation = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await recordLocation(req.user._id, req.body, req.app.get('io')) });
});

// PUBLIC: GET /api/track/:trackId -> customer tracking page (no private data)
exports.publicTrack = asyncHandler(async (req, res) => {
  const o = await Order.findOne({ trackId: req.params.trackId.toUpperCase() }).populate('driver', 'name currentLocation').populate('vehicle', 'vehicleNumber');
  if (!o) throw new ApiError(404, 'Invalid track id');
  const live = o.status === ORDER_STATUS.ON_THE_WAY && o.driver?.currentLocation?.lat;
  res.json({
    success: true,
    data: {
      trackId: o.trackId, orderNumber: o.orderNumber, status: o.status, history: o.statusHistory.map((h) => ({ status: h.status, at: h.at })),
      driverName: o.driver?.name, vehicleNumber: o.vehicle?.vehicleNumber, deliveredAt: o.deliveredAt,
      location: live ? { lat: o.driver.currentLocation.lat, lng: o.driver.currentLocation.lng, updatedAt: o.driver.currentLocation.updatedAt } : null,
      destination: o.deliveryLocation,
    },
  });
});
