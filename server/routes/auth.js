const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const User = require('../models/User');
const C = require('../../shared/constants');
const CH = require('../../shared/characters');
const { wrap, fail, sign, auth, me } = require('../util');
const { ensureQuests } = require('../game/quests');

const router = express.Router();
const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: Number(process.env.AUTH_RATE_MAX) || 40, standardHeaders: true, legacyHeaders: false, message: { error: 'Çok fazla deneme. Lütfen daha sonra tekrar dene.' } });

router.post('/register', limiter, wrap(async (req, res) => {
  const { username, email, password } = req.body || {};
  if (typeof username !== 'string' || typeof email !== 'string' || typeof password !== 'string') fail(400, 'Eksik alan.');
  if (!/^[A-Za-z0-9_]{3,16}$/.test(username)) fail(400, 'Kullanıcı adı 3-16 karakter olmalı (harf, rakam, _).');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100) fail(400, 'Geçerli bir e-posta gir.');
  if (password.length < 6 || password.length > 72) fail(400, 'Şifre 6-72 karakter olmalı.');
  const exists = await User.findOne({ $or: [{ usernameLower: username.toLowerCase() }, { email: email.toLowerCase() }] });
  if (exists) fail(409, exists.usernameLower === username.toLowerCase() ? 'Bu kullanıcı adı alınmış.' : 'Bu e-posta zaten kayıtlı.');
  const user = new User({
    username, usernameLower: username.toLowerCase(), email: email.toLowerCase(), passwordHash: await bcrypt.hash(password, 10),
    gold: C.START.gold + C.GIFT2.gold, gems: C.START.gems + C.WELCOME_GEMS + C.GIFT3.gems, gift3: { granted: true, seen: false, at: new Date(), gems: C.GIFT3.gems }, power: C.START.power + C.GIFT2.power,
    gift2: { granted: true, seen: false, at: new Date(), gold: C.GIFT2.gold, power: C.GIFT2.power },
    welcomeGift: { granted: true, seen: false, at: new Date(), gems: C.WELCOME_GEMS },
    brawlers: C.START.brawlers.map(id => ({ id })), selectedBrawler: C.START.brawlers[0], ownedIcons: CH.PROFILE_ICONS.filter(i => !i.price && !i.passOnly).map(i => i.id)
  });
  ensureQuests(user);
  await user.save();
  res.json({ token: sign(user), user: await me(user) });
}));

router.post('/login', limiter, wrap(async (req, res) => {
  const { login, password } = req.body || {};
  if (typeof login !== 'string' || typeof password !== 'string') fail(400, 'Eksik alan.');
  const l = login.trim().toLowerCase();
  const user = await User.findOne(l.includes('@') ? { email: l } : { usernameLower: l });
  // Zamanlama saldırılarına karşı kullanıcı yoksa da hash karşılaştır
  const ok = await bcrypt.compare(password, user ? user.passwordHash : '$2a$10$invalidinvalidinvalidinvalidinvalidinvalidinvalidinvali');
  if (!user || !ok) fail(401, 'Kullanıcı adı/e-posta veya şifre hatalı.');
  if (user.isBanned()) return res.status(403).json({ error: 'Hesabın yasaklandı: ' + (user.banReason || 'kural ihlali'), banned: true });
  user.lastLogin = new Date();
  if (ensureQuests(user)) { /* yeni günlük görevler */ }
  await user.save();
  res.json({ token: sign(user), user: await me(user) });
}));

router.get('/me', auth, wrap(async (req, res) => {
  if (ensureQuests(req.user)) await req.user.save();
  res.json({ user: await me(req.user) });
}));
module.exports = router;
