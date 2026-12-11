const db = require('../db');
const { Schema } = db;
const MemberSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  role: { type: String, enum: ['leader', 'coleader', 'elder', 'member'], default: 'member' }, joinedAt: { type: Date, default: Date.now },
  points: { type: Number, default: 0 }, weekPts: { type: Number, default: 0 }, weekKey: { type: String, default: '' }
}, { _id: false });
const ClanSchema = new Schema({
  name: { type: String, required: true, unique: true, minlength: 3, maxlength: 20 },
  tag: { type: String, required: true, unique: true, uppercase: true, minlength: 2, maxlength: 5 },
  description: { type: String, default: '', maxlength: 200 },
  open: { type: Boolean, default: true },
  minTrophies: { type: Number, default: 0 },
  trophies: { type: Number, default: 0, index: -1 },
  members: [MemberSchema],
  emblem: { type: Object, default: {} },
  announcement: { type: Object, default: null },      // {text, by, at}
  pinned: { type: Object, default: null },            // {id, text, name, by, at}
  applications: [{ user: { type: Schema.Types.ObjectId, ref: 'User' }, message: { type: String, default: '' }, at: { type: Date, default: Date.now }, _id: false }],
  mutes: [{ user: { type: Schema.Types.ObjectId, ref: 'User' }, until: { type: Date }, _id: false }],
  points: { type: Number, default: 0 },               // sezon klan puanı
  season: { type: String, default: '' }, prevSeason: { type: Object, default: null }, seasonClaim: { type: Object, default: null },
  week: { type: Object, default: null },              // {key, quests:[{qid,type,target,progress,done,doneAt,reward,claimed:[]}]}
  invites: [{ user: { type: Schema.Types.ObjectId, ref: 'User' }, by: { type: Schema.Types.ObjectId, ref: 'User' }, at: { type: Date, default: Date.now }, _id: false }]
}, { timestamps: true });
module.exports = db.model('Clan', ClanSchema);
