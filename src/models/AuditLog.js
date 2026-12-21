const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  actorRole: String, action: String, entity: String, entityId: String, meta: Object, ip: String,
}, { timestamps: true });
module.exports = mongoose.model('AuditLog', schema);
