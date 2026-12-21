const Order = require('../models/Order');
const User = require('../models/User');
const Vehicle = require('../models/Vehicle');
const Feedback = require('../models/Feedback');
const Replacement = require('../models/ReplacementPickup');
const DeliveryPlan = require('../models/DeliveryPlan');
const AuditLog = require('../models/AuditLog');
const asyncHandler = require('../utils/asyncHandler');
const { ROLES } = require('../constants');

const day = (field) => ({ $dateToString: { format: '%Y-%m-%d', date: field } });
const toMap = (arr) => Object.fromEntries(arr.map((a) => [a._id, a.count]));

// GET /api/dashboard?days=7   (admin & super admin; super admin gets extra blocks)
exports.overview = asyncHandler(async (req, res) => {
  const days = Math.min(parseInt(req.query.days) || 7, 90);
  const since = new Date(); since.setHours(0, 0, 0, 0); since.setDate(since.getDate() - (days - 1));
  const today = new Date(); today.setHours(0, 0, 0, 0);

  const [status, createdPerDay, deliveredPerDay, driverPerf, ratings, drivers, vehicles, plans, replacements, deliveredToday, recent, topCities] = await Promise.all([
    Order.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Order.aggregate([{ $match: { createdAt: { $gte: since } } }, { $group: { _id: day('$createdAt'), count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Order.aggregate([{ $match: { deliveredAt: { $gte: since } } }, { $group: { _id: day('$deliveredAt'), count: { $sum: 1 } } }, { $sort: { _id: 1 } }]),
    Order.aggregate([
      { $match: { driver: { $exists: true }, createdAt: { $gte: since } } },
      { $group: { _id: '$driver', total: { $sum: 1 }, delivered: { $sum: { $cond: [{ $eq: ['$status', 'delivered'] }, 1, 0] } }, cancelled: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } } } },
      { $sort: { delivered: -1 } }, { $limit: 10 },
      { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'd' } }, { $unwind: '$d' },
      { $lookup: { from: 'vehicles', localField: 'd.vehicle', foreignField: '_id', as: 'v' } },
      { $project: { driverId: '$_id', _id: 0, name: '$d.name', phone: '$d.phone', vehicleNumber: { $arrayElemAt: ['$v.vehicleNumber', 0] }, total: 1, delivered: 1, cancelled: 1 } },
    ]),
    Feedback.aggregate([{ $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]),
    User.aggregate([{ $match: { role: ROLES.DRIVER } }, { $group: { _id: '$isOnDuty', count: { $sum: 1 } } }]),
    Vehicle.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    DeliveryPlan.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Replacement.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Order.countDocuments({ deliveredAt: { $gte: today } }),
    Order.find().sort('-createdAt').limit(8).populate('driver', 'name').populate('vehicle', 'vehicleNumber').select('orderNumber trackId customerName status driver vehicle createdAt'),
    Order.aggregate([{ $match: { city: { $exists: true, $ne: null } } }, { $group: { _id: '$city', count: { $sum: 1 } } }, { $sort: { count: -1 } }, { $limit: 5 }]),
  ]);

  const s = toMap(status);
  const orderStatus = { pending: s.pending || 0, on_the_way: s.on_the_way || 0, cancelled: s.cancelled || 0, delivered: s.delivered || 0 };
  const totalOrders = Object.values(orderStatus).reduce((a, b) => a + b, 0);
  const closed = orderStatus.delivered + orderStatus.cancelled;
  const dm = toMap(drivers);

  const data = {
    cards: {
      totalOrders, ...orderStatus, deliveredToday,
      deliverySuccessRate: closed ? +((orderStatus.delivered / closed) * 100).toFixed(1) : 0,
      activeDriversToday: dm.true || 0, totalDrivers: (dm.true || 0) + (dm.false || 0),
      avgRating: ratings[0] ? +ratings[0].avg.toFixed(2) : null, totalFeedbacks: ratings[0]?.count || 0,
    },
    orderStatus, vehicles: toMap(vehicles), plans: toMap(plans), replacements: toMap(replacements),
    trend: { days, created: createdPerDay.map((x) => ({ date: x._id, count: x.count })), delivered: deliveredPerDay.map((x) => ({ date: x._id, count: x.count })) },
    topDrivers: driverPerf, topCities: topCities.map((c) => ({ city: c._id, count: c.count })), recentOrders: recent,
  };

  if (req.user.role === ROLES.SUPER_ADMIN) {
    const [roles, auditLogs, lowRated] = await Promise.all([
      User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
      AuditLog.find().sort('-createdAt').limit(15).populate('actor', 'name role'),
      Feedback.find({ rating: { $lte: 2 } }).sort('-createdAt').limit(5).populate('order', 'orderNumber trackId').populate('driver', 'name'),
    ]);
    data.superAdmin = { users: toMap(roles), recentActivity: auditLogs, lowRatedFeedback: lowRated };
  }
  res.json({ success: true, data });
});

// GET /api/dashboard/vehicle/:vehicleNumber  -> per-vehicle analysis
exports.vehicleReport = asyncHandler(async (req, res) => {
  const v = await Vehicle.findOne({ vehicleNumber: req.params.vehicleNumber.toUpperCase() }).populate('driver', 'name phone');
  if (!v) return res.status(404).json({ success: false, message: 'Vehicle not found' });
  const stats = await Order.aggregate([{ $match: { vehicle: v._id } }, { $group: { _id: '$status', count: { $sum: 1 }, weight: { $sum: '$totalWeightKg' } } }]);
  res.json({ success: true, data: { vehicle: v, orders: toMap(stats), totalWeightDeliveredKg: stats.find((s) => s._id === 'delivered')?.weight || 0 } });
});
