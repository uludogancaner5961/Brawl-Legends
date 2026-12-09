const express = require('express');
const os = require('os');
const User = require('../models/User');
const Match = require('../models/Match');
const Ban = require('../models/Ban');
const Announcement = require('../models/Announcement');
const Clan = require('../models/Clan');
const C = require('../../shared/constants');
const { wrap, fail, auth, requireAdmin, escapeRe, me } = require('../util');
const ctx = require('../context');
const router = express.Router();
router.use(auth, requireAdmin);   // her admin isteğinde rol veritabanından doğrulanır

router.get('/me', wrap(async (req, res) => res.json({ admin: true, username: req.user.username })));

router.get('/stats', wrap(async (req, res) => {
  const since = new Date(Date.now() - 86400000);
  const [users, matches, matches24, banned] = await Promise.all([
    User.countDocuments(), Match.countDocuments({ practice: false }), Match.countDocuments({ practice: false, endedAt: { $gte: since } }),
    User.countDocuments({ bannedUntil: { $gt: new Date() } })
  ]);
  const byMode = await Match.aggregate([{ $match: { practice: false } }, { $group: { _id: '$mode', n: { $sum: 1 }, avg: { $avg: '$duration' } } }]);
  res.json({
    server: { uptimeSec: Math.round(process.uptime()), memoryMB: Math.round(process.memoryUsage().rss / 1048576), load: os.loadavg()[0], node: process.version },
    live: ctx.manager ? ctx.manager.stats() : {}, online: ctx.presence.size, queues: ctx.matchmaking ? ctx.matchmaking.sizes() : {},
    totals: { users, matches, matches24, banned }, byMode
  });
}));

router.get('/players', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const page = Math.max(0, parseInt(req.query.page) || 0), limit = 20;
  const filter = q ? { $or: [{ usernameLower: new RegExp(escapeRe(q.toLowerCase())) }, { email: new RegExp(escapeRe(q.toLowerCase())) }] } : {};
  const [list, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(page * limit).limit(limit).select('username email role trophies level wins losses bannedUntil banReason createdAt lastLogin'), User.countDocuments(filter)
  ]);
  res.json({ total, page, players: list.map(u => ({ id: u._id, username: u.username, email: u.email, role: u.role, trophies: u.trophies, wins: u.wins, losses: u.losses, banned: u.isBanned(), banReason: u.banReason, bannedUntil: u.bannedUntil, online: ctx.presence.has(String(u._id)), createdAt: u.createdAt, lastLogin: u.lastLogin })) });
}));
router.get('/player/:id', wrap(async (req, res) => {
  if (!/^[a-f0-9]{24}$/.test(req.params.id)) fail(400, 'Geçersiz id.');
  const u = await User.findById(req.params.id); if (!u) fail(404, 'Oyuncu yok.');
  const matches = await Match.find({ 'players.user': u._id }).sort({ endedAt: -1 }).limit(10).select('mode mapId winner score endedAt practice').lean();
  const bans = await Ban.find({ user: u._id }).sort({ createdAt: -1 }).limit(5).lean();
  res.json({ user: await me(u), banned: u.isBanned(), bannedUntil: u.bannedUntil, banReason: u.banReason, matches, bans });
}));

router.post('/ban', wrap(async (req, res) => {
  const { userId, reason, hours } = req.body || {};
  const u = await User.findById(userId); if (!u) fail(404, 'Oyuncu yok.');
  if (u.role === 'admin') fail(400, 'Yöneticiler banlanamaz.');
  const permanent = !hours || Number(hours) <= 0;
  const until = permanent ? new Date('2999-01-01') : new Date(Date.now() + Number(hours) * 3600000);
  u.bannedUntil = until; u.banReason = String(reason || 'Kural ihlali').slice(0, 200); await u.save();
  await Ban.create({ user: u._id, by: req.user._id, reason: u.banReason, until, permanent });
  const s = ctx.presence.get(String(u._id));
  if (s) { s.emit('banned', { reason: u.banReason }); s.disconnect(true); }
  if (ctx.matchmaking) ctx.matchmaking.remove(String(u._id));
  res.json({ ok: true });
}));
router.post('/unban', wrap(async (req, res) => {
  const u = await User.findById((req.body || {}).userId); if (!u) fail(404, 'Oyuncu yok.');
  u.bannedUntil = null; u.banReason = ''; await u.save();
  await Ban.updateMany({ user: u._id, liftedAt: null }, { liftedAt: new Date(), liftedBy: req.user._id });
  res.json({ ok: true });
}));
router.post('/announce', wrap(async (req, res) => {
  const text = String((req.body || {}).text || '').trim().slice(0, 200);
  if (!text) fail(400, 'Duyuru metni boş.');
  await Announcement.create({ text, by: req.user._id });
  ctx.io.emit('announcement', { text, from: req.user.username, at: Date.now() });
  res.json({ ok: true, delivered: ctx.presence.size });
}));
router.get('/matches', wrap(async (req, res) => {
  const list = await Match.find({ practice: false }).sort({ endedAt: -1 }).limit(30).select('mode mapId winner score duration ranked endedAt players.username players.team players.result').lean();
  res.json({ matches: list });
}));
module.exports = router;
