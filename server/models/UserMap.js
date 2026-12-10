const db = require('../db');
const { Schema } = db;
const UserMapSchema = new Schema({
  name: { type: String, required: true, minlength: 3, maxlength: 24 },
  description: { type: String, default: '', maxlength: 120 },
  author: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: 1 },
  authorName: { type: String, default: '' },
  kind: { type: String, enum: ['arena', 'ball'], default: 'arena' },
  mirror: { type: String, enum: ['x', 'rot'], default: 'x' },
  theme: { type: String, default: 'meadow' },
  rows: { type: [String], default: [] },                        // sol yarı ızgara (her satır bir string)
  status: { type: String, enum: ['draft', 'published', 'flagged', 'removed'], default: 'draft', index: 1 },
  approved: { type: Boolean, default: false },                  // admin onay rozeti
  valid: { type: Boolean, default: false },
  likes: { type: [String], default: [] },
  likeCount: { type: Number, default: 0 },
  reports: { type: [String], default: [] },                      // raporlayan kullanıcı idleri (tekil)
  reportReasons: { type: [String], default: [] },
  plays: { type: Number, default: 0 },
  publishedAt: { type: Date, default: null }
}, { timestamps: true });
module.exports = db.model('UserMap', UserMapSchema);
