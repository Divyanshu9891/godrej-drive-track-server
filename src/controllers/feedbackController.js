const Order = require('../models/Order');
const Feedback = require('../models/Feedback');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const paginate = require('../utils/paginate');
const { ORDER_STATUS } = require('../constants');

const loadOrder = async (token) => {
  const o = await Order.findOne({ feedbackToken: token }).select('+feedbackToken').populate('driver', 'name');
  if (!o) throw new ApiError(404, 'Invalid or expired feedback link');
  if (o.status !== ORDER_STATUS.DELIVERED) throw new ApiError(400, 'Order is not delivered yet');
  return o;
};

// PUBLIC GET /api/feedback/:token (page opened after scanning the QR)
exports.getForm = asyncHandler(async (req, res) => {
  const o = await loadOrder(req.params.token);
  res.json({ success: true, data: { orderNumber: o.orderNumber, trackId: o.trackId, customerName: o.customerName, driverName: o.driver?.name, deliveredAt: o.deliveredAt, alreadySubmitted: !!o.feedback } });
});

// PUBLIC POST /api/feedback/:token  multipart: rating, message, photos[]
exports.submit = asyncHandler(async (req, res) => {
  const o = await loadOrder(req.params.token);
  if (o.feedback) throw new ApiError(409, 'Feedback already submitted. Thank you!');
  const rating = Number(req.body.rating);
  if (!(rating >= 1 && rating <= 5)) throw new ApiError(400, 'rating must be between 1 and 5');
  const fb = await Feedback.create({
    order: o._id, driver: o.driver?._id, customerName: o.customerName, rating, message: req.body.message,
    photos: (req.files?.photos || []).map((f) => `/uploads/feedback/${f.filename}`),
  });
  o.feedback = fb._id;
  await o.save();
  res.status(201).json({ success: true, message: 'Thank you for your feedback!', data: fb });
});

// Admin: list feedback
exports.list = asyncHandler(async (req, res) => {
  const f = {};
  if (req.query.driver) f.driver = req.query.driver;
  if (req.query.rating) f.rating = Number(req.query.rating);
  res.json(await paginate(Feedback, f, req, { populate: [{ path: 'order', select: 'orderNumber trackId customerName' }, { path: 'driver', select: 'name' }] }));
});
