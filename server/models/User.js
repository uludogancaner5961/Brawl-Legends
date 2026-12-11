const db = require('../db');
const { Schema } = db;
const C = require('../../shared/constants');

const BrawlerSchema = new Schema({
  id: { type: String, required: true }, level: { type: Number, default: 1, min: 1, max: C.MAX_LEVEL },
  trophies: { type: Number, default: 0, min: 0 }, highest: { type: Number, default: 0 }, wins: { type: Number, default: 0 }
}, { _id: false });

const QuestSchema = new Schema({
  qid: String, period: { type: String, enum: ['daily', 'weekly'] }, type: String, cls: String, target: Number, desc: String,
  reward: { gold: Number, gems: Number, power: Number, chest: String }, progress: { type: Number, default: 0 }, done: { type: Boolean, default: false }, expiresAt: Date
}, { _id: false });

const UserSchema = new Schema({
  username: { type: String, required: true, trim: true, minlength: 3, maxlength: 16 },
  usernameLower: { type: String, required: true },   // indeksi aşağıda TEK yerde (UserSchema.index) tanımlı
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin'], default: 'user' },
  avatar: { type: String, default: 'icon:⭐' },
  gold: { type: Number, default: C.START.gold, min: 0 },
  gems: { type: Number, default: C.START.gems, min: 0 },
  power: { type: Number, default: C.START.power, min: 0 },
  xp: { type: Number, default: 0 },
  level: { type: Number, default: 1 },
  trophies: { type: Number, default: 0, index: -1 },
  wins: { type: Number, default: 0, index: -1 },
  losses: { type: Number, default: 0 },
  draws: { type: Number, default: 0 },
  stats: { kills: { type: Number, default: 0 }, damage: { type: Number, default: 0 }, goals: { type: Number, default: 0 }, matches: { type: Number, default: 0 } },
  brawlers: [BrawlerSchema],
  selectedBrawler: { type: String, default: 'granit' },
  ownedSkins: { type: [String], default: [] },
  selectedSkins: { type: Object, default: {} },
  ownedIcons: { type: [String], default: [] },
  chests: { small: { type: Number, default: 1 }, big: { type: Number, default: 0 }, legend: { type: Number, default: 0 } },
  quests: [QuestSchema],
  lastDailyGift: { type: String, default: '' },
  clan: { type: Schema.Types.ObjectId, ref: 'Clan', default: null },
  // Tek seferlik hoş geldin hediyesi (1000 elmas): durum veritabanında tutulur, tekrar verilemez
  welcomeGift: { granted: { type: Boolean, default: false }, seen: { type: Boolean, default: false }, at: { type: Date, default: null }, gems: { type: Number, default: 0 } },
  // 2. tek seferlik hediye (10.000 altın + 15.000 geliştirme puanı)
  gift2: { granted: { type: Boolean, default: false }, seen: { type: Boolean, default: false }, at: { type: Date, default: null }, gold: { type: Number, default: 0 }, power: { type: Number, default: 0 } },
  gift3: { granted: { type: Boolean, default: false }, seen: { type: Boolean, default: false }, at: { type: Date, default: null }, gems: { type: Number, default: 0 } },
  // Mağaza durumu: bu 2 saatlik dilimde satın alınan teklifler, günlük ücretsiz ödüller
  shopState: { bought: { type: [String], default: [] } },
  dailyFree: { day: { type: String, default: '' }, claimed: { type: [String], default: [] } },
  // Efsane Geçişi (sezonluk): level 0 ücretsiz, 1 Efsane, 2 Efsane Plus; alınan ödüller kademe dizileri
  pass: {
    season: { type: Number, default: 0 }, xp: { type: Number, default: 0 }, level: { type: Number, default: 0 }, autoTo: { type: Number, default: 0 },
    claimed: { free: { type: [Number], default: [] }, legend: { type: [Number], default: [] }, plus: { type: [Number], default: [] } }
  },
  passHistory: { type: [Object], default: [] },
  cosmetics: { type: [String], default: [] },
  style: { frame: { type: String, default: '' }, card: { type: String, default: 'card:basic' }, fx: { type: String, default: '' }, badge: { type: String, default: '' } },
  // Karakter görevleri (maç olaylarından sunucuda ilerler)
  cquests: { type: [Object], default: [] },
  cquestDone: { type: Object, default: {} },
  // Kupa Yolu: ulaşılan en yüksek toplam kupa ve alınan ödüller (her ödül yalnızca bir kez alınır)
  peakTrophies: { type: Number, default: 0 },
  trophyRoad: { claimed: { type: [Number], default: [] } },
  bannedUntil: { type: Date, default: null },
  banReason: { type: String, default: '' },
  lastLogin: { type: Date, default: Date.now }
}, { timestamps: true, minimize: false, autoIndex: false });   // indeksleri server/db-indexes.js güvenle yönetir

UserSchema.index({ usernameLower: 1 }, { unique: true, name: 'usernameLower_1' });
UserSchema.index({ level: -1 });
UserSchema.methods.brawler = function (id) { return this.brawlers.find(b => b.id === id); };
UserSchema.methods.recalcTrophies = function () { this.trophies = this.brawlers.reduce((s, b) => s + b.trophies, 0); this.peakTrophies = Math.max(this.peakTrophies || 0, this.trophies); };
UserSchema.methods.isBanned = function () { return !!(this.bannedUntil && this.bannedUntil > new Date()); };
UserSchema.methods.publicView = function () {
  return { id: this._id, username: this.username, avatar: this.avatar, level: this.level, trophies: this.trophies, wins: this.wins, losses: this.losses, clan: this.clan };
};
module.exports = db.model('User', UserSchema);
