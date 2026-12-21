const QRCode = require('qrcode');
const Order = require('../models/Order');
const DeliveryPlan = require('../models/DeliveryPlan');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const paginate = require('../utils/paginate');
const audit = require('../utils/audit');
const { escape } = require('../utils/regex');
const { changeStatus, syncPlan } = require('../services/orderService');
const { ORDER_STATUS, ROLES } = require('../constants');

const FIELDS = ['orderNumber', 'freightNumber', 'invoiceNumber', 'customerName', 'customerPhone', 'customerAlternatePhone', 'deliveryAddress', 'city', 'pincode', 'deliveryLocation', 'goods', 'priority', 'expectedDeliveryDate', 'remarks'];
const POP = [{ path: 'driver', select: 'name phone alternatePhone profilePhoto' }, { path: 'vehicle', select: 'vehicleNumber type' }, { path: 'plan', select: 'planNumber name' }, 'feedback'];

const buildFilter = (q) => {
  const f = {};
  if (q.status) f.status = { $in: q.status.split(',') };
  if (q.driver) f.driver = q.driver;
  if (q.plan) f.plan = q.plan;
  if (q.unassigned === 'true') f.plan = { $exists: false };
  if (q.from || q.to) f.createdAt = { ...(q.from && { $gte: new Date(q.from) }), ...(q.to && { $lte: new Date(q.to) }) };
  if (q.search) {
    const r = new RegExp(escape(q.search), 'i');
    f.$or = [{ orderNumber: r }, { freightNumber: r }, { invoiceNumber: r }, { customerName: r }, { customerPhone: r }, { trackId: r }];
  }
  return f;
};

exports.create = asyncHandler(async (req, res) => {
  const o = new Order({ createdBy: req.user._id, statusHistory: [{ status: ORDER_STATUS.PENDING, note: 'Order created', by: req.user._id }] });
  FIELDS.forEach((k) => { if (req.body[k] !== undefined) o[k] = req.body[k]; });
  await o.save();
  audit(req, 'create_order', 'Order', o._id);
  res.status(201).json({ success: true, data: o });
});

exports.list = asyncHandler(async (req, res) => res.json(await paginate(Order, buildFilter(req.query), req, { populate: POP })));

// "Delivered" section: all details + track id + feedback
exports.delivered = asyncHandler(async (req, res) => {
  const f = buildFilter({ ...req.query, status: ORDER_STATUS.DELIVERED });
  res.json(await paginate(Order, f, req, { populate: POP, defaultSort: '-deliveredAt' }));
});

exports.getOne = asyncHandler(async (req, res) => {
  const o = await Order.findById(req.params.id).populate(POP).populate('statusHistory.by', 'name role');
  if (!o) throw new ApiError(404, 'Order not found');
  res.json({ success: true, data: o });
});

exports.update = asyncHandler(async (req, res) => {
  const o = await Order.findById(req.params.id);
  if (!o) throw new ApiError(404, 'Order not found');
  if (o.status === ORDER_STATUS.DELIVERED && req.user.role !== ROLES.SUPER_ADMIN) throw new ApiError(403, 'Only Super Admin can edit delivered orders');
  FIELDS.forEach((k) => { if (req.body[k] !== undefined) o[k] = req.body[k]; });
  await o.save();
  audit(req, 'update_order', 'Order', o._id);
  res.json({ success: true, data: o });
});

// Admin / Super Admin can also change status (e.g. cancel)
exports.updateStatus = asyncHandler(async (req, res) => {
  const o = await Order.findById(req.params.id);
  if (!o) throw new ApiError(404, 'Order not found');
  await changeStatus(o, req.body.status, req.user, req.body, req.app.get('io'));
  audit(req, 'order_status', 'Order', o._id, { status: req.body.status });
  res.json({ success: true, data: o });
});

exports.remove = asyncHandler(async (req, res) => {
  const o = await Order.findById(req.params.id);
  if (!o) throw new ApiError(404, 'Order not found');
  if (o.plan) await DeliveryPlan.updateOne({ _id: o.plan }, { $pull: { orders: o._id } });
  await o.deleteOne();
  await syncPlan(o.plan);
  audit(req, 'delete_order', 'Order', o._id);
  res.json({ success: true, message: 'Deleted' });
});

// QR for a delivered order (customer scans -> feedback page)
exports.qr = asyncHandler(async (req, res) => {
  const o = await Order.findById(req.params.id).select('+feedbackToken');
  if (!o) throw new ApiError(404, 'Order not found');
  if (o.status !== ORDER_STATUS.DELIVERED) throw new ApiError(400, 'QR is available only after delivery');
  res.json({ success: true, ...(await exports.buildQr(o)) });
});

exports.buildQr = async (order) => {
  const feedbackUrl = `${process.env.FRONTEND_URL}/feedback/${order.feedbackToken}`;
  return { feedbackUrl, qrCode: await QRCode.toDataURL(feedbackUrl, { width: 400, margin: 2 }) };
};
