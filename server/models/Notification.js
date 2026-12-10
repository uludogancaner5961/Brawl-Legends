const db = require('../db');
const { Schema } = db;
const NotificationSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', index: true, required: true },
  type: { type: String, required: true }, text: String, data: Object, read: { type: Boolean, default: false }
}, { timestamps: true });
module.exports = db.model('Notification', NotificationSchema);
