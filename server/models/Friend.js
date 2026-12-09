const db = require('../db');
const { Schema } = db;
const FriendSchema = new Schema({
  requester: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  recipient: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  status: { type: String, enum: ['pending', 'accepted'], default: 'pending' }
}, { timestamps: true });
FriendSchema.index({ requester: 1, recipient: 1 }, { unique: true });
module.exports = db.model('Friend', FriendSchema);
