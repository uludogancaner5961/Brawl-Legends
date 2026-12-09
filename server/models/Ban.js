const db = require('../db');
const { Schema } = db;
const BanSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', index: true }, by: { type: Schema.Types.ObjectId, ref: 'User' },
  reason: String, until: Date, permanent: Boolean, liftedAt: Date, liftedBy: { type: Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
module.exports = db.model('Ban', BanSchema);
