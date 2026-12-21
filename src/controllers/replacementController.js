const Replacement = require('../models/ReplacementPickup');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const paginate = require('../utils/paginate');
const audit = require('../utils/audit');
const { escape } = require('../utils/regex');
const { ROLES, REPLACEMENT_STATUS } = require('../constants');

const FIELDS = ['customerName', 'phone', 'orderNumber', 'freightNumber', 'invoiceNumber', 'pickupAddress', 'reason', 'scheduledDate', 'status'];
const POP = [{ path: 'driver', select: 'name phone' }, { path: 'vehicle', select: 'vehicleNumber' }];

exports.create = asyncHandler(async (req, res) => {
  const r = new Replacement({ createdBy: req.user._id });
  FIELDS.forEach((k) => { if (req.body[k] !== undefined && k !== 'status') r[k] = req.body[k]; });
  await r.save();
  audit(req, 'create_replacement', 'ReplacementPickup', r._id);
  res.status(201).json({ success: true, data: r });
});

exports.list = asyncHandler(async (req, res) => {
  const f = {};
  if (req.query.status) f.status = req.query.status;
  if (req.query.search) { const q = new RegExp(escape(req.query.search), 'i'); f.$or = [{ customerName: q }, { orderNumber: q }, { freightNumber: q }, { phone: q }]; }
  res.json(await paginate(Replacement, f, req, { populate: POP }));
});

exports.myPickups = asyncHandler(async (req, res) => {
  const data = await Replacement.find({ driver: req.user._id, status: { $in: [REPLACEMENT_STATUS.SCHEDULED, REPLACEMENT_STATUS.REQUESTED] } }).sort('scheduledDate');
  res.json({ success: true, data });
});

exports.getOne = asyncHandler(async (req, res) => {
  const r = await Replacement.findById(req.params.id).populate(POP);
  if (!r) throw new ApiError(404, 'Not found');
  res.json({ success: true, data: r });
});

exports.update = asyncHandler(async (req, res) => {
  const r = await Replacement.findById(req.params.id);
  if (!r) throw new ApiError(404, 'Not found');
  FIELDS.forEach((k) => { if (req.body[k] !== undefined) r[k] = req.body[k]; });
  if (req.body.driver) {
    const d = await User.findOne({ _id: req.body.driver, role: ROLES.DRIVER });
    if (!d) throw new ApiError(400, 'Invalid driver');
    r.driver = d._id; r.vehicle = d.vehicle;
    if (r.status === REPLACEMENT_STATUS.REQUESTED) r.status = REPLACEMENT_STATUS.SCHEDULED;
  }
  if (r.status === REPLACEMENT_STATUS.PICKED_UP && !r.pickedUpAt) r.pickedUpAt = new Date();
  await r.save();
  audit(req, 'update_replacement', 'ReplacementPickup', r._id);
  res.json({ success: true, data: r });
});

// Driver marks pickup done
exports.driverMarkPicked = asyncHandler(async (req, res) => {
  const r = await Replacement.findOne({ _id: req.params.id, driver: req.user._id });
  if (!r) throw new ApiError(404, 'Not found');
  r.status = REPLACEMENT_STATUS.PICKED_UP; r.pickedUpAt = new Date();
  await r.save();
  res.json({ success: true, data: r });
});

exports.remove = asyncHandler(async (req, res) => {
  const r = await Replacement.findByIdAndDelete(req.params.id);
  if (!r) throw new ApiError(404, 'Not found');
  audit(req, 'delete_replacement', 'ReplacementPickup', r._id);
  res.json({ success: true, message: 'Deleted' });
});
