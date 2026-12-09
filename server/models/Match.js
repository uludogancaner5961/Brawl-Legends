const db = require('../db');
const { Schema } = db;
const PlayerResult = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', index: true }, username: String, team: String, brawler: String,
  kills: Number, deaths: Number, damage: Number, goals: Number, result: String, trophyDelta: Number, left: Boolean
}, { _id: false });
const MatchSchema = new Schema({
  matchId: { type: String, index: true }, mode: { type: String, index: true }, mapId: String,
  ranked: Boolean, practice: Boolean, winner: String, reason: String, score: { A: Number, B: Number },
  duration: Number, players: [PlayerResult], endedAt: { type: Date, default: Date.now, index: -1 }
});
module.exports = db.model('Match', MatchSchema);
