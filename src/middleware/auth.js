const jwt = require('jsonwebtoken');
const User = require('../models/User');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');

exports.protect = asyncHandler(async (req, res, next) => {
  const h = req.headers.authorization;
  const token = h && h.startsWith('Bearer ') ? h.split(' ')[1] : null;
  if (!token) throw new ApiError(401, 'Not authenticated');
  let decoded;
  try { decoded = jwt.verify(token, process.env.JWT_SECRET); } catch { throw new ApiError(401, 'Invalid or expired token'); }
  const user = await User.findById(decoded.id);
  if (!user || !user.isActive) throw new ApiError(401, 'Account not found or disabled');
  req.user = user;
  next();
});

exports.authorize = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : next(new ApiError(403, 'You do not have permission to perform this action'));
