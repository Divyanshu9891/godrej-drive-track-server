// Handles Admin (super_admin only) and Driver (admin + super_admin) management. Target role is set by the route.
const fs = require('fs');
const path = require('path');
const User = require('../models/User');
const Vehicle = require('../models/Vehicle');
const Order = require('../models/Order');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const paginate = require('../utils/paginate');
const audit = require('../utils/audit');
const { escape } = require('../utils/regex');
const { ROLES, ORDER_STATUS } = require('../constants');
const { ROOT } = require('../middleware/upload');

exports.setRole = (role) => (req, res, next) => { req.targetRole = role; next(); };

const applyBody = (user, b, files) => {
  ['name', 'email', 'phone', 'alternatePhone', 'gender', 'address', 'licenseNumber'].forEach((k) => { if (b[k] !== undefined) user[k] = b[k]; });
  if (b.isActive !== undefined) user.isActive = b.isActive === true || b.isActive === 'true';
  if (b.idProofType !== undefined || b.idProofNumber !== undefined) {
    user.idProof = { ...(user.idProof?.toObject?.() || {}), type: b.idProofType ?? user.idProof?.type, number: b.idProofNumber ?? user.idProof?.number };
  }
  if (files?.profilePhoto?.[0]) user.profilePhoto = `/uploads/profile/${files.profilePhoto[0].filename}`;
  if (files?.idProofFile?.[0]) user.idProof = { ...(user.idProof?.toObject?.() || {}), documentFile: files.idProofFile[0].filename };
  user.refreshProfileComplete();
};

exports.create = asyncHandler(async (req, res) => {
  if (!req.body.email && !req.body.phone) throw new ApiError(400, 'email or phone is required');
  if (req.targetRole === ROLES.DRIVER && !req.body.phone) throw new ApiError(400, 'Driver phone number is required');
  const user = new User({ role: req.targetRole, createdBy: req.user._id });
  applyBody(user, req.body, req.files);
  await user.save();
  audit(req, `create_${req.targetRole}`, 'User', user._id);
  res.status(201).json({ success: true, data: user });
});

exports.list = asyncHandler(async (req, res) => {
  const filter = { role: req.targetRole };
  if (req.query.isOnDuty) filter.isOnDuty = req.query.isOnDuty === 'true';
  if (req.query.isActive) filter.isActive = req.query.isActive === 'true';
  if (req.query.search) {
    const r = new RegExp(escape(req.query.search), 'i');
    filter.$or = [{ name: r }, { email: r }, { phone: r }];
  }
  res.json(await paginate(User, filter, req, { populate: ['vehicle'] }));
});

exports.getOne = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, role: req.targetRole }).populate('vehicle');
  if (!user) throw new ApiError(404, 'Not found');
  const extra = {};
  if (req.targetRole === ROLES.DRIVER) {
    const stats = await Order.aggregate([{ $match: { driver: user._id } }, { $group: { _id: '$status', count: { $sum: 1 } } }]);
    extra.orderStats = Object.fromEntries(stats.map((s) => [s._id, s.count]));
  }
  res.json({ success: true, data: user, ...extra });
});

exports.update = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, role: req.targetRole });
  if (!user) throw new ApiError(404, 'Not found');
  applyBody(user, req.body, req.files);
  await user.save();
  audit(req, `update_${req.targetRole}`, 'User', user._id);
  res.json({ success: true, data: user });
});

exports.remove = asyncHandler(async (req, res) => {
  const user = await User.findOne({ _id: req.params.id, role: req.targetRole });
  if (!user) throw new ApiError(404, 'Not found');
  if (req.targetRole === ROLES.DRIVER) {
    const active = await Order.countDocuments({ driver: user._id, status: { $in: [ORDER_STATUS.PENDING, ORDER_STATUS.ON_THE_WAY] } });
    if (active) throw new ApiError(400, `Driver has ${active} open order(s). Reassign or close them first`);
    await Vehicle.updateMany({ driver: user._id }, { $unset: { driver: 1 } });
  }
  await user.deleteOne();
  audit(req, `delete_${req.targetRole}`, 'User', user._id);
  res.json({ success: true, message: 'Deleted' });
});

// Admin/Super Admin can view a driver's private ID proof
exports.idProof = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  const file = user?.idProof?.documentFile;
  if (!file) throw new ApiError(404, 'No ID proof uploaded');
  res.sendFile(path.join(ROOT, 'private', 'idproof', path.basename(file)));
});
