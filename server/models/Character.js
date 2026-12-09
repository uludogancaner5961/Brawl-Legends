const db = require('../db');
/* Karakter kataloğu (shared/characters.js kaynağından açılışta eşitlenir) */
const CharacterSchema = new db.Schema({
  charId: { type: String, unique: true, required: true }, name: String, cls: String, rarity: String, hp: Number, speed: Number,
  attack: Object, super: Object, desc: String
});
module.exports = db.model('Character', CharacterSchema);
