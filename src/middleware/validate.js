const { validationResult } = require('express-validator');
module.exports = (req, res, next) => {
  const errors = validationResult(req);
  if (errors.isEmpty()) return next();
  res.status(400).json({ success: false, message: 'Validation failed', details: errors.array().map((e) => ({ field: e.path, message: e.msg })) });
};
