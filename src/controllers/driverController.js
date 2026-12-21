// Endpoints used by the Delivery Agent (driver) app
const User = require('../models/User');
const Order = require('../models/Order');
const DeliveryPlan = require('../models/DeliveryPlan');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { changeStatus } = require('../services/orderService');
const { buildQr } = require('./orderController');
const { ORDER_STATUS } = require('../constants');

exports.getMe = asyncHandler(async (req, res) => {
  res.json({ success: true, data: await User.findById(req.user._id).populate('vehicle') });
});

// PUT /api/driver/profile (multipart: profilePhoto)
exports.updateProfile = asyncHandler(async (req, res) => {
  const u = req.user;
  ['name', 'gender', 'phone', 'alternatePhone', 'address', 'licenseNumber'].forEach((k) => { if (req.body[k] !== undefined) u[k] = req.body[k]; });
  if (req.body.email && !u.email) u.email = req.body.email;
  if (req.files?.profilePhoto?.[0]) u.profilePhoto = `/uploads/profile/${req.files.profilePhoto[0].filename}`;
  u.refreshProfileComplete();
  await u.save();
  res.json({ success: true, data: u });
});

// PATCH /api/driver/duty { isOnDuty: true|false }
exports.setDuty = asyncHandler(async (req, res) => {
  const on = req.body.isOnDuty === true || req.body.isOnDuty === 'true';
  if (on && !req.user.isProfileComplete) throw new ApiError(400, 'Complete your profile before going active');
  if (!on && (await Order.exists({ driver: req.user._id, status: ORDER_STATUS.ON_THE_WAY }))) throw new ApiError(400, 'You have orders on the way. Finish them before going offline');
  req.user.isOnDuty = on;
  req.user.dutyUpdatedAt = new Date();
  await req.user.save();
  req.app.get('io')?.to('admins').emit('driver:duty', { driverId: req.user._id, name: req.user.name, isOnDuty: on });
  res.json({ success: true, isOnDuty: on });
});

// PATCH /api/driver/location-permission { granted: true|false }
exports.setLocationPermission = asyncHandler(async (req, res) => {
  req.user.locationPermission = req.body.granted === true || req.body.granted === 'true';
  await req.user.save();
  res.json({ success: true, locationPermission: req.user.locationPermission });
});

// GET /api/driver/orders?status=pending,on_the_way&date=YYYY-MM-DD
exports.myOrders = asyncHandler(async (req, res) => {
  const f = { driver: req.user._id };
  if (req.query.status) f.status = { $in: req.query.status.split(',') };
  const orders = await Order.find(f).sort('-createdAt').populate('plan', 'planNumber name route').populate('vehicle', 'vehicleNumber');
  res.json({ success: true, count: orders.length, data: orders });
});

exports.myOrder = asyncHandler(async (req, res) => {
  const o = await Order.findOne({ _id: req.params.id, driver: req.user._id }).populate('plan', 'planNumber name route').populate('vehicle', 'vehicleNumber');
  if (!o) throw new ApiError(404, 'Order not found');
  res.json({ success: true, data: o });
});

// GET /api/driver/plans/today  -> the plan(s) with all order & customer details
exports.myPlans = asyncHandler(async (req, res) => {
  const f = { driver: req.user._id };
  if (req.query.all !== 'true') {
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const end = new Date(start); end.setDate(end.getDate() + 1);
    f.plannedDate = { $gte: start, $lt: end };
  }
  const plans = await DeliveryPlan.find(f).sort('-plannedDate').populate('vehicle', 'vehicleNumber type')
    .populate('orders', 'orderNumber freightNumber invoiceNumber customerName customerPhone customerAlternatePhone deliveryAddress deliveryLocation goods status trackId priority');
  res.json({ success: true, data: plans });
});

// PATCH /api/driver/orders/:id/status { status, note, cancelReason }
exports.updateOrderStatus = asyncHandler(async (req, res) => {
  const o = await Order.findOne({ _id: req.params.id, driver: req.user._id }).select('+feedbackToken');
  if (!o) throw new ApiError(404, 'Order not found or not assigned to you');
  if (!req.user.isOnDuty) throw new ApiError(400, 'Mark yourself active before updating orders');
  await changeStatus(o, req.body.status, req.user, req.body, req.app.get('io'));
  const out = { success: true, data: o };
  if (o.status === ORDER_STATUS.DELIVERED) Object.assign(out, await buildQr(o)); // QR shown on driver's screen
  res.json(out);
});
