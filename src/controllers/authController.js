const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { OAuth2Client } = require('google-auth-library');
const User = require('../models/User');
const Otp = require('../models/Otp');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { signToken } = require('../utils/token');
const { sendOtp } = require('../utils/notify');

// Google sign-in works for Web, Android and iOS: list every OAuth client ID that may issue tokens (comma separated).
// Native apps that use `webClientId` send tokens issued for the WEB client ID, so that one is the important entry.
const googleAudiences = () => [...(process.env.GOOGLE_CLIENT_IDS || '').split(','), process.env.GOOGLE_CLIENT_ID || ''].map((x) => x.trim()).filter(Boolean);
const googleClient = new OAuth2Client();
const isEmail = (s) => /^\S+@\S+\.\S+$/.test(s);
const normalize = (id) => (isEmail(id) ? id.toLowerCase().trim() : String(id).replace(/\s+/g, ''));

const findUser = (identifier) => User.findOne(isEmail(identifier) ? { email: identifier } : { phone: identifier });

const loginResponse = async (res, user) => {
  user.lastLoginAt = new Date();
  await user.save();
  res.json({ success: true, token: signToken(user), user });
};

// POST /api/auth/otp/request  { identifier: email|phone, role?: 'admin'|'super_admin'|'driver' }
exports.requestOtp = asyncHandler(async (req, res) => {
  const identifier = normalize(req.body.identifier);
  const user = await findUser(identifier);
  const roleOk = !req.body.role || user?.role === req.body.role;
  // Same response whether user exists or not (prevents account enumeration)
  if (user && user.isActive && roleOk) {
    const otp = String(crypto.randomInt(100000, 999999));
    await Otp.deleteMany({ identifier });
    await Otp.create({
      identifier, otpHash: await bcrypt.hash(otp, 8),
      expiresAt: new Date(Date.now() + (+process.env.OTP_EXPIRES_MIN || 5) * 60000),
    });
    await sendOtp(isEmail(identifier) ? { email: identifier, otp } : { phone: identifier, otp });
  }
  res.json({ success: true, message: 'If this account is registered, an OTP has been sent.' });
});

// POST /api/auth/otp/verify  { identifier, otp, role? }
exports.verifyOtp = asyncHandler(async (req, res) => {
  const identifier = normalize(req.body.identifier);
  const record = await Otp.findOne({ identifier });
  if (!record) throw new ApiError(400, 'OTP expired or not requested');
  if (record.attempts >= 5) { await record.deleteOne(); throw new ApiError(429, 'Too many wrong attempts. Request a new OTP'); }
  const ok = await bcrypt.compare(String(req.body.otp), record.otpHash);
  if (!ok) { record.attempts += 1; await record.save(); throw new ApiError(400, 'Invalid OTP'); }
  await record.deleteOne();

  const user = await findUser(identifier);
  if (!user || !user.isActive) throw new ApiError(401, 'Account not found or disabled');
  if (req.body.role && user.role !== req.body.role) throw new ApiError(403, `This account is not a ${req.body.role}`);
  await loginResponse(res, user);
});

// POST /api/auth/google { idToken, role? }  -> user must be pre-registered by Admin / Super Admin
exports.googleLogin = asyncHandler(async (req, res) => {
  const audiences = googleAudiences();
  if (!audiences.length) throw new ApiError(500, 'Google sign-in is not configured on the server (set GOOGLE_CLIENT_IDS in .env)');
  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken: req.body.idToken, audience: audiences });
    payload = ticket.getPayload();
  } catch (e) {
    const hint = process.env.NODE_ENV === 'production' ? undefined : (() => {
      const t = jwt.decode(req.body.idToken) || {};
      return `Token audience: ${t.aud || 'unknown'} (azp: ${t.azp || 'unknown'}). Allowed: ${audiences.join(', ')}. Reason: ${e.message}`;
    })();
    throw new ApiError(401, hint ? `Invalid Google token. ${hint}` : 'Invalid Google token');
  }
  if (!payload.email_verified) throw new ApiError(401, 'Google email is not verified');

  const user = await User.findOne({ email: payload.email.toLowerCase() });
  if (!user || !user.isActive) throw new ApiError(403, 'This Google account is not registered. Contact your administrator');
  if (req.body.role && user.role !== req.body.role) throw new ApiError(403, `This account is not a ${req.body.role}`);
  user.googleId = payload.sub;
  if (!user.profilePhoto && payload.picture) user.profilePhoto = payload.picture;
  if (!user.name) user.name = payload.name;
  user.refreshProfileComplete();
  await loginResponse(res, user);
});

exports.me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user._id).populate('vehicle');
  res.json({ success: true, user });
});

// PUT /api/auth/profile  (multipart: name, phone, alternatePhone, gender, address, profilePhoto) - any logged-in user edits OWN profile
exports.updateMe = asyncHandler(async (req, res) => {
  const u = req.user;
  ['name', 'gender', 'address'].forEach((k) => { if (req.body[k] !== undefined) u[k] = req.body[k]; });
  if (req.body.phone) u.phone = String(req.body.phone).trim();               // empty phone is ignored (unique index)
  if (req.body.alternatePhone !== undefined) u.alternatePhone = String(req.body.alternatePhone).trim();
  if (req.files?.profilePhoto?.[0]) u.profilePhoto = `/uploads/profile/${req.files.profilePhoto[0].filename}`;
  if (!u.name) throw new ApiError(400, 'Name is required');
  u.refreshProfileComplete();
  await u.save();
  res.json({ success: true, user: u });
});





// const bcrypt = require('bcryptjs');
// const crypto = require('crypto');
// const { OAuth2Client } = require('google-auth-library');
// const User = require('../models/User');
// const Otp = require('../models/Otp');
// const ApiError = require('../utils/ApiError');
// const asyncHandler = require('../utils/asyncHandler');
// const { signToken } = require('../utils/token');
// const { sendOtp } = require('../utils/notify');

// const googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
// const isEmail = (s) => /^\S+@\S+\.\S+$/.test(s);
// const normalize = (id) => (isEmail(id) ? id.toLowerCase().trim() : String(id).replace(/\s+/g, ''));

// const findUser = (identifier) => User.findOne(isEmail(identifier) ? { email: identifier } : { phone: identifier });

// const loginResponse = async (res, user) => {
//   user.lastLoginAt = new Date();
//   await user.save();
//   res.json({ success: true, token: signToken(user), user });
// };

// // POST /api/auth/otp/request  { identifier: email|phone, role?: 'admin'|'super_admin'|'driver' }
// exports.requestOtp = asyncHandler(async (req, res) => {
//   const identifier = normalize(req.body.identifier);
//   const user = await findUser(identifier);
//   const roleOk = !req.body.role || user?.role === req.body.role;
//   // Same response whether user exists or not (prevents account enumeration)
//   if (user && user.isActive && roleOk) {
//     const otp = String(crypto.randomInt(100000, 999999));
//     await Otp.deleteMany({ identifier });
//     await Otp.create({
//       identifier, otpHash: await bcrypt.hash(otp, 8),
//       expiresAt: new Date(Date.now() + (+process.env.OTP_EXPIRES_MIN || 5) * 60000),
//     });
//     await sendOtp(isEmail(identifier) ? { email: identifier, otp } : { phone: identifier, otp });
//   }
//   res.json({ success: true, message: 'If this account is registered, an OTP has been sent.' });
// });

// // POST /api/auth/otp/verify  { identifier, otp, role? }
// exports.verifyOtp = asyncHandler(async (req, res) => {
//   const identifier = normalize(req.body.identifier);
//   const record = await Otp.findOne({ identifier });
//   if (!record) throw new ApiError(400, 'OTP expired or not requested');
//   if (record.attempts >= 5) { await record.deleteOne(); throw new ApiError(429, 'Too many wrong attempts. Request a new OTP'); }
//   const ok = await bcrypt.compare(String(req.body.otp), record.otpHash);
//   if (!ok) { record.attempts += 1; await record.save(); throw new ApiError(400, 'Invalid OTP'); }
//   await record.deleteOne();

//   const user = await findUser(identifier);
//   if (!user || !user.isActive) throw new ApiError(401, 'Account not found or disabled');
//   if (req.body.role && user.role !== req.body.role) throw new ApiError(403, `This account is not a ${req.body.role}`);
//   await loginResponse(res, user);
// });

// // POST /api/auth/google { idToken, role? }  -> user must be pre-registered by Admin / Super Admin
// exports.googleLogin = asyncHandler(async (req, res) => {
//   let payload;
//   try {
//     const ticket = await googleClient.verifyIdToken({ idToken: req.body.idToken, audience: process.env.GOOGLE_CLIENT_ID });
//     payload = ticket.getPayload();
//   } catch { throw new ApiError(401, 'Invalid Google token'); }
//   if (!payload.email_verified) throw new ApiError(401, 'Google email is not verified');

//   const user = await User.findOne({ email: payload.email.toLowerCase() });
//   if (!user || !user.isActive) throw new ApiError(403, 'This Google account is not registered. Contact your administrator');
//   if (req.body.role && user.role !== req.body.role) throw new ApiError(403, `This account is not a ${req.body.role}`);
//   user.googleId = payload.sub;
//   if (!user.profilePhoto && payload.picture) user.profilePhoto = payload.picture;
//   if (!user.name) user.name = payload.name;
//   user.refreshProfileComplete();
//   await loginResponse(res, user);
// });

// exports.me = asyncHandler(async (req, res) => {
//   const user = await User.findById(req.user._id).populate('vehicle');
//   res.json({ success: true, user });
// });

// // PUT /api/auth/profile  (multipart: name, phone, alternatePhone, gender, address, profilePhoto) - any logged-in user edits OWN profile
// exports.updateMe = asyncHandler(async (req, res) => {
//   const u = req.user;
//   ['name', 'gender', 'address'].forEach((k) => { if (req.body[k] !== undefined) u[k] = req.body[k]; });
//   if (req.body.phone) u.phone = String(req.body.phone).trim();               // empty phone is ignored (unique index)
//   if (req.body.alternatePhone !== undefined) u.alternatePhone = String(req.body.alternatePhone).trim();
//   if (req.files?.profilePhoto?.[0]) u.profilePhoto = `/uploads/profile/${req.files.profilePhoto[0].filename}`;
//   if (!u.name) throw new ApiError(400, 'Name is required');
//   u.refreshProfileComplete();
//   await u.save();
//   res.json({ success: true, user: u });
// });
