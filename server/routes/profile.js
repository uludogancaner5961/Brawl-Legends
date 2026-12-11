const express = require('express');
const User = require('../models/User');
const Match = require('../models/Match');
const C = require('../../shared/constants');
const CH = require('../../shared/characters');
const { wrap, fail, auth, me, escapeRe, withUserLock } = require('../util');
const { levelFromXp } = require('../game/rewards');
const Clan = require('../models/Clan');
const router = express.Router();
router.use(auth);

router.get('/brawlers', wrap(async (req, res) => {
  res.json({
    brawlers: CH.CHARACTERS.map(c => {
      const own = req.user.brawler(c.id);
      return { id: c.id, owned: !!own, level: own ? own.level : 0, trophies: own ? own.trophies : 0, price: own ? null : C.UNLOCK_PRICE[c.rarity] };
    }),
    upgrade: { gold: C.UPGRADE_GOLD, power: C.UPGRADE_POWER }
  });
}));

router.post('/brawlers/select', wrap(async (req, res) => {
  const { id } = req.body || {};
  if (!req.user.brawler(id)) fail(400, 'Bu karaktere sahip değilsin.');
  req.user.selectedBrawler = id; await req.user.save();
  res.json({ user: await me(req.user) });
}));

router.post('/brawlers/upgrade', wrap(async (req, res) => {
  const b = req.user.brawler((req.body || {}).id);
  if (!b) fail(400, 'Bu karaktere sahip değilsin.');
  if (b.level >= C.MAX_LEVEL) fail(400, 'Karakter zaten maksimum seviyede.');
  const gold = C.UPGRADE_GOLD[b.level - 1], power = C.UPGRADE_POWER[b.level - 1];
  if (req.user.gold < gold) fail(400, 'Yetersiz altın.');
  if (req.user.power < power) fail(400, 'Yetersiz geliştirme puanı.');
  req.user.gold -= gold; req.user.power -= power; b.level++;
  req.user.markModified('brawlers');
  await req.user.save();
  res.json({ user: await me(req.user) });
}));

router.post('/brawlers/unlock', wrap(async (req, res) => {
  const { id } = req.body || {};
  const c = CH.byId[id];
  if (!c) fail(400, 'Geçersiz karakter.');
  await withUserLock(req.user._id, async () => {
    const u = await User.findById(req.user._id);
    if (u.brawler(id)) fail(400, 'Bu karaktere zaten sahipsin.');
    const price = C.UNLOCK_PRICE[c.rarity];   // fiyat yalnızca sunucuda
    if (price.gold && u.gold < price.gold) fail(400, 'Yetersiz altın.');
    if (price.gems && u.gems < price.gems) fail(400, 'Yetersiz elmas.');
    u.gold -= price.gold || 0; u.gems -= price.gems || 0;
    u.brawlers.push({ id });
    await u.save();
    req.user = u;
  });
  res.json({ user: await me(req.user) });
}));

router.post('/avatar', wrap(async (req, res) => {
  const { avatar } = req.body || {};
  if (typeof avatar !== 'string') fail(400, 'Geçersiz.');
  if (avatar.startsWith('icon:')) { if (!req.user.ownedIcons.includes(avatar)) fail(400, 'Bu ikona sahip değilsin.'); }
  else if (avatar.startsWith('char:')) { if (!req.user.brawler(avatar.slice(5))) fail(400, 'Bu karaktere sahip değilsin.'); }
  else fail(400, 'Geçersiz.');
  req.user.avatar = avatar; await req.user.save();
  res.json({ user: await me(req.user) });
}));

router.post('/skin', wrap(async (req, res) => {
  const { charId, skinId } = req.body || {};
  if (!req.user.brawler(charId)) fail(400, 'Bu karaktere sahip değilsin.');
  if (skinId) {
    const s = CH.skinById[skinId];
    if (!s || s.charId !== charId) fail(400, 'Geçersiz görünüm.');
    if (!req.user.ownedSkins.includes(skinId)) fail(400, 'Bu görünüme sahip değilsin.');
    req.user.selectedSkins[charId] = skinId;
  } else delete req.user.selectedSkins[charId];
  req.user.markModified('selectedSkins');
  await req.user.save();
  res.json({ user: await me(req.user) });
}));

router.get('/matches', wrap(async (req, res) => {
  const list = await Match.find({ 'players.user': req.user._id, practice: false }).sort({ endedAt: -1 }).limit(15).lean();
  res.json({
    matches: list.map(m => {
      const mine = m.players.find(p => String(p.user) === String(req.user._id)) || {};
      return { mode: m.mode, mapId: m.mapId, result: mine.result, trophyDelta: mine.trophyDelta, brawler: mine.brawler, kills: mine.kills, goals: mine.goals, score: m.score, endedAt: m.endedAt };
    })
  });
}));

router.get('/user/:username', wrap(async (req, res) => {
  const u = await User.findOne({ usernameLower: String(req.params.username).toLowerCase() });
  if (!u) fail(404, 'Oyuncu bulunamadı.');
  const lv = levelFromXp(u.xp);
  let clan = null; if (u.clan) { const c = await Clan.findById(u.clan).select('name tag'); if (c) clan = { id: c._id, name: c.name, tag: c.tag }; }
  res.json({ user: { id: u._id, username: u.username, avatar: u.avatar, style: require('../util').publicStyle(u), level: lv.level, trophies: u.trophies, league: C.leagueFor(u.trophies), wins: u.wins, losses: u.losses, clan, brawlers: u.brawlers.map(b => ({ id: b.id, level: b.level, trophies: b.trophies })), selectedBrawler: u.selectedBrawler } });
}));

router.get('/notifications', wrap(async (req, res) => {
  const Notification = require('../models/Notification');
  const list = await Notification.find({ user: req.user._id }).sort({ createdAt: -1 }).limit(30).lean();
  res.json({ notifications: list });
}));
router.post('/notifications/read', wrap(async (req, res) => {
  const Notification = require('../models/Notification');
  await Notification.updateMany({ user: req.user._id, read: false }, { read: true });
  res.json({ ok: true });
}));
module.exports = router;
