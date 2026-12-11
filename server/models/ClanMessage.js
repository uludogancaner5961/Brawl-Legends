const db = require('../db');
const { Schema } = db;
const ClanMessageSchema = new Schema({
  clan: { type: Schema.Types.ObjectId, ref: 'Clan', index: true, required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', default: null },
  name: { type: String, default: '' }, avatar: { type: String, default: '' }, role: { type: String, default: 'member' },
  fx: { type: String, default: '' },
  kind: { type: String, default: 'text' },            // text | quick | sys | announce
  text: { type: String, default: '' },
  reactions: { type: Object, default: {} },           // { '👍': [userId, ...] }
  deleted: { type: Boolean, default: false }, deletedBy: { type: String, default: '' }
}, { timestamps: true });
module.exports = db.model('ClanMessage', ClanMessageSchema);
