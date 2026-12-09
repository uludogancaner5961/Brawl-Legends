const express = require('express');
const User = require('../models/User');
const Clan = require('../models/Clan');
const { wrap, fail, auth, notify, escapeRe } = require('../util');
const router = express.Router();
router.use(auth);

const RANK = { member: 0, elder: 1, coleader: 2, leader: 3 };
const ROLE_NAME = { member: 'Üye', elder: 'Kıdemli', coleader: 'Yardımcı Lider', leader: 'Lider' };
const MAX_MEMBERS = 30;

async function view(clan, viewerId) {
  await clan.populate('members.user', 'username avatar trophies xp');
  const members = clan.members.filter(m => m.user).map(m => ({ id: m.user._id, username: m.user.username, avatar: m.user.avatar, trophies: m.user.trophies, role: m.role, roleName: ROLE_NAME[m.role] }));
  members.sort((a, b) => RANK[b.role] - RANK[a.role] || b.trophies - a.trophies);
  const total = members.reduce((s, m) => s + m.trophies, 0);
  if (clan.trophies !== total) { clan.trophies = total; await clan.save(); }
  const mine = members.find(m => String(m.id) === String(viewerId));
  return { id: clan._id, name: clan.name, tag: clan.tag, description: clan.description, open: clan.open, minTrophies: clan.minTrophies, trophies: total, members, myRole: mine ? mine.role : null, maxMembers: MAX_MEMBERS };
}
const myClan = async user => { if (!user.clan) fail(400, 'Bir klanda değilsin.'); const c = await Clan.findById(user.clan); if (!c) { user.clan = null; await user.save(); fail(400, 'Klan bulunamadı.'); } return c; };
const roleOf = (clan, uid) => (clan.members.find(m => String(m.user) === String(uid)) || {}).role;

router.get('/mine', wrap(async (req, res) => {
  if (!req.user.clan) {
    const inv = await Clan.find({ 'invites.user': req.user._id }).select('name tag');
    return res.json({ clan: null, invites: inv.map(c => ({ id: c._id, name: c.name, tag: c.tag })) });
  }
  const c = await Clan.findById(req.user.clan);
  if (!c) { req.user.clan = null; await req.user.save(); return res.json({ clan: null, invites: [] }); }
  res.json({ clan: await view(c, req.user._id) });
}));
router.get('/search', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  const filter = q ? { $or: [{ name: new RegExp(escapeRe(q), 'i') }, { tag: new RegExp('^' + escapeRe(q), 'i') }] } : {};
  const list = await Clan.find(filter).sort({ trophies: -1 }).limit(20);
  res.json({ clans: list.map(c => ({ id: c._id, name: c.name, tag: c.tag, description: c.description, open: c.open, minTrophies: c.minTrophies, trophies: c.trophies, count: c.members.length })) });
}));
router.get('/:id', wrap(async (req, res) => {
  if (!/^[a-f0-9]{24}$/.test(req.params.id)) fail(400, 'Geçersiz id.');
  const c = await Clan.findById(req.params.id); if (!c) fail(404, 'Klan bulunamadı.');
  res.json({ clan: await view(c, req.user._id) });
}));

router.post('/create', wrap(async (req, res) => {
  if (req.user.clan) fail(400, 'Zaten bir klandasın.');
  const { name, tag, description, open, minTrophies } = req.body || {};
  if (typeof name !== 'string' || !/^[\p{L}0-9 _-]{3,20}$/u.test(name.trim())) fail(400, 'Klan adı 3-20 karakter olmalı.');
  if (typeof tag !== 'string' || !/^[A-Za-z0-9]{2,5}$/.test(tag)) fail(400, 'Klan etiketi 2-5 harf/rakam olmalı.');
  if (req.user.gold < 100) fail(400, 'Klan kurmak için 100 altın gerekir.');
  const clan = await Clan.create({ name: name.trim(), tag, description: String(description || '').slice(0, 200), open: open !== false, minTrophies: Math.max(0, Math.floor(Number(minTrophies) || 0)), members: [{ user: req.user._id, role: 'leader' }], trophies: req.user.trophies });
  req.user.gold -= 100; req.user.clan = clan._id; await req.user.save();
  res.json({ clan: await view(clan, req.user._id) });
}));

router.post('/join', wrap(async (req, res) => {
  if (req.user.clan) fail(400, 'Zaten bir klandasın.');
  const clan = await Clan.findById((req.body || {}).id); if (!clan) fail(404, 'Klan bulunamadı.');
  const invited = clan.invites.some(i => String(i.user) === String(req.user._id));
  if (!clan.open && !invited) fail(403, 'Bu klan sadece davetle katılıma açık.');
  if (req.user.trophies < clan.minTrophies && !invited) fail(403, `Gereken minimum kupa: ${clan.minTrophies}`);
  if (clan.members.length >= MAX_MEMBERS) fail(400, 'Klan dolu.');
  clan.members.push({ user: req.user._id, role: 'member' });
  clan.invites = clan.invites.filter(i => String(i.user) !== String(req.user._id));
  await clan.save(); req.user.clan = clan._id; await req.user.save();
  res.json({ clan: await view(clan, req.user._id) });
}));

router.post('/leave', wrap(async (req, res) => {
  const clan = await myClan(req.user);
  const rest = clan.members.filter(m => String(m.user) !== String(req.user._id));
  if (!rest.length) await clan.deleteOne();
  else {
    if (roleOf(clan, req.user._id) === 'leader') {
      rest.sort((a, b) => RANK[b.role] - RANK[a.role] || a.joinedAt - b.joinedAt); rest[0].role = 'leader';
    }
    clan.members = rest; await clan.save();
  }
  req.user.clan = null; await req.user.save();
  res.json({ ok: true });
}));

router.post('/invite', wrap(async (req, res) => {
  const clan = await myClan(req.user);
  if (RANK[roleOf(clan, req.user._id)] < RANK.elder) fail(403, 'Davet için Kıdemli veya üstü olmalısın.');
  const target = await User.findOne({ usernameLower: String((req.body || {}).username || '').toLowerCase() });
  if (!target) fail(404, 'Oyuncu bulunamadı.');
  if (target.clan) fail(400, 'Oyuncu zaten bir klanda.');
  if (!clan.invites.some(i => String(i.user) === String(target._id))) { clan.invites.push({ user: target._id, by: req.user._id }); await clan.save(); }
  await notify(target._id, 'clan_invite', `${req.user.username} seni "${clan.name}" klanına davet etti.`, { clanId: clan._id });
  res.json({ ok: true });
}));

async function manage(req, needRank) {
  const clan = await myClan(req.user);
  const myRank = RANK[roleOf(clan, req.user._id)];
  if (myRank < needRank) fail(403, 'Bu işlem için yetkin yok.');
  const target = (req.body || {}).userId ? clan.members.find(m => String(m.user) === String((req.body || {}).userId)) : null;
  return { clan, myRank, target };
}
router.post('/promote', wrap(async (req, res) => {
  const { clan, myRank, target } = await manage(req, RANK.coleader);
  if (!target) fail(404, 'Üye bulunamadı.');
  const next = { member: 'elder', elder: 'coleader' }[target.role];
  if (!next) fail(400, 'Bu üye daha fazla terfi ettirilemez.');
  if (RANK[next] >= myRank) fail(403, 'Kendi rütbenle aynı veya üstüne terfi ettiremezsin.');
  target.role = next; await clan.save(); res.json({ clan: await view(clan, req.user._id) });
}));
router.post('/demote', wrap(async (req, res) => {
  const { clan, myRank, target } = await manage(req, RANK.leader);
  if (!target) fail(404, 'Üye bulunamadı.');
  const next = { coleader: 'elder', elder: 'member' }[target.role];
  if (!next) fail(400, 'Bu üye daha fazla düşürülemez.');
  target.role = next; await clan.save(); res.json({ clan: await view(clan, req.user._id) });
}));
router.post('/kick', wrap(async (req, res) => {
  const { clan, myRank, target } = await manage(req, RANK.coleader);
  if (!target) fail(404, 'Üye bulunamadı.');
  if (RANK[target.role] >= myRank) fail(403, 'Eşit veya üst rütbeli üyeyi atamazsın.');
  clan.members = clan.members.filter(m => m !== target);
  await clan.save(); await User.updateOne({ _id: target.user }, { clan: null });
  await notify(target.user, 'clan_kick', `"${clan.name}" klanından çıkarıldın.`, {});
  res.json({ clan: await view(clan, req.user._id) });
}));
router.post('/transfer', wrap(async (req, res) => {
  const { clan, target } = await manage(req, RANK.leader);
  if (!target || String(target.user) === String(req.user._id)) fail(400, 'Geçerli bir üye seç.');
  target.role = 'leader'; clan.members.find(m => String(m.user) === String(req.user._id)).role = 'coleader';
  await clan.save(); res.json({ clan: await view(clan, req.user._id) });
}));
router.post('/update', wrap(async (req, res) => {
  const { clan } = await manage(req, RANK.coleader);
  const { description, open, minTrophies } = req.body || {};
  if (description !== undefined) clan.description = String(description).slice(0, 200);
  if (open !== undefined) clan.open = !!open;
  if (minTrophies !== undefined) clan.minTrophies = Math.max(0, Math.floor(Number(minTrophies) || 0));
  await clan.save(); res.json({ clan: await view(clan, req.user._id) });
}));
router.post('/invite/decline', wrap(async (req, res) => {
  await Clan.updateOne({ _id: (req.body || {}).id }, { $pull: { invites: { user: req.user._id } } });
  res.json({ ok: true });
}));
module.exports = router;
