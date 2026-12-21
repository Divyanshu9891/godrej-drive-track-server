const mongoose = require('mongoose');
const feedbackSchema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, unique: true },
  driver: { type: mongoose.Schema.Types.ObjectId, ref: 'User', index: true },
  customerName: String,
  rating: { type: Number, min: 1, max: 5, required: true },
  message: { type: String, maxlength: 1000 },
  photos: [String],
}, { timestamps: true });
module.exports = mongoose.model('Feedback', feedbackSchema);
