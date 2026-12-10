const db = require('../db');
const { Schema } = db;
module.exports = db.model('Announcement', new Schema({ text: String, by: { type: Schema.Types.ObjectId, ref: 'User' } }, { timestamps: true }));
