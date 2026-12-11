const jwt = require('jsonwebtoken');
const User = require('./models/User');
const Notification = require('./models/Notification');
const Clan = require('./models/Clan');
const C = require('../shared/constants');
const { levelFromXp } = require('./game/rewards');
const ctx = require('./context');

const SECRET = () => process.env.JWT_SECRET;
const wrap = fn => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(err => {
  if (err && err.status) return res.status(err.status).json({ error: err.message });
  if (err && err.code === 11000) return res.status(409).json({ error: 'Bu kayıt zaten mevcut.' });
  if (err && err.name === 'VersionError') return res.status(409).json({ error: 'Kayıt aynı anda başka bir işlemle değiştirildi, tekrar dene.' });
  if (err && err.name === 'ValidationError') return res.status(400).json({ error: Object.values(err.errors)[0].message });
  console.error('[api]', err);
  res.status(500).json({ error: 'Sunucu hatası.' });
});
const fail = (status, message) => { const e = new Error(message); e.status = status; throw e; };
const sign = user => jwt.sign({ id: String(user._id) }, SECRET(), { expiresIn: '7d' });
const verify = token => jwt.verify(token, SECRET());

async function auth(req, res, next) {
  try {
    const h = req.headers.authorization || '';
    const token = h.startsWith('Bearer ') ? h.slice(7) : null;
    if (!token) return res.status(401).json({ error: 'Giriş gerekli.' });
    let payload;
    try { payload = verify(token); } catch (e) { return res.status(401).json({ error: 'Oturum geçersiz.' }); }
    const user = await User.findById(payload.id);
    if (!user) return res.status(401).json({ error: 'Kullanıcı bulunamadı.' });
    if (user.isBanned()) return res.status(403).json({ error: 'Hesabın yasaklandı: ' + (user.banReason || 'kural ihlali'), banned: true });
    req.user = user; next();
  } catch (e) { next(e); }
}
// Rol kontrolü her zaman veritabanındaki güncel kullanıcıdan yapılır (JWT içeriğine güvenilmez)
function requireAdmin(req, res, next) {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Yetkisiz.' });
  next();
}

/** Başkalarına gösterilen görünüm bilgisi (isim efekti, çerçeve, kart, rozet). Sahiplik dışı değer sızmaz. */
function publicStyle(user) { const s = user.style || {}; const ok = id => id && (user.cosmetics || []).includes(id) ? id : ''; return { fx: ok(s.fx), frame: ok(s.frame), card: (s.card === 'card:basic' || ok(s.card)) ? s.card : 'card:basic', badge: ok(s.badge) }; }
async function me(user) {
  const lv = levelFromXp(user.xp);
  let clan = null;
  if (user.clan) { const c = await Clan.findById(user.clan).select('name tag'); if (c) clan = { id: c._id, name: c.name, tag: c.tag }; }
  return {
    id: user._id, username: user.username, email: user.email, role: user.role, avatar: user.avatar,
    gold: user.gold, gems: user.gems, power: user.power, xp: lv.into, xpNeed: lv.need, level: lv.level,
    trophies: user.trophies, league: C.leagueFor(user.trophies), wins: user.wins, losses: user.losses, draws: user.draws, stats: user.stats,
    brawlers: user.brawlers.map(b => ({ id: b.id, level: b.level, trophies: b.trophies, highest: b.highest, wins: b.wins })),
    selectedBrawler: user.selectedBrawler, ownedSkins: user.ownedSkins, selectedSkins: user.selectedSkins || {},
    ownedIcons: user.ownedIcons, chests: user.chests, clan, createdAt: user.createdAt,
    welcomeGift: { granted: !!(user.welcomeGift && user.welcomeGift.granted), seen: !!(user.welcomeGift && user.welcomeGift.seen), gems: (user.welcomeGift && user.welcomeGift.gems) || 0 },
    style: user.style || { frame: '', card: 'card:basic', fx: '', badge: '' }, cosmetics: user.cosmetics || [], passLevel: (user.pass && user.pass.level) || 0,
    passClaimable: (() => { try { const P = require('./game/pass'); const t = P.tierOf(user); let n = 0; for (let i = 1; i <= t; i++) for (const tr of ['free', 'legend', 'plus']) if (!P.claimable(user, tr, i)) n++; return user.pass && user.pass.season === require('../shared/pass').seasonAt().n ? n : 0; } catch (e) { return 0; } })(),
    gift3: { granted: !!(user.gift3 && user.gift3.granted), seen: !!(user.gift3 && user.gift3.seen), gems: (user.gift3 && user.gift3.gems) || 0 },
    gift2: { granted: !!(user.gift2 && user.gift2.granted), seen: !!(user.gift2 && user.gift2.seen), gold: (user.gift2 && user.gift2.gold) || 0, power: (user.gift2 && user.gift2.power) || 0 },
    road: { peak: Math.max(user.peakTrophies || 0, user.trophies || 0), claimable: require('./game/road').view(user).claimable }
  };
}
async function notify(userId, type, text, data) {
  const n = await Notification.create({ user: userId, type, text, data });
  const s = ctx.presence.get(String(userId));
  if (s) s.emit('notify', { id: n._id, type, text, data });
  return n;
}
/** Aynı kullanıcı için ekonomi işlemlerini sıraya sokar (çift tıklama / paralel istek ile çift ödül alınmasın). */
const locks = new Map();
async function withUserLock(userId, fn) {
  const k = String(userId); const prev = locks.get(k) || Promise.resolve();
  let release; const mine = new Promise(r => { release = r; });
  const chain = prev.then(() => mine); locks.set(k, chain);
  await prev;
  try { return await fn(); } finally { release(); if (locks.get(k) === chain) locks.delete(k); }
}
const escapeRe = s => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
module.exports = { publicStyle, wrap, fail, sign, verify, auth, requireAdmin, me, notify, escapeRe, withUserLock };
