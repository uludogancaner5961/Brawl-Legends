const express = require('express');
const User = require('../models/User');
const Clan = require('../models/Clan');
const C = require('../../shared/constants');
const { wrap, fail, auth } = require('../util');
const { levelFromXp } = require('../game/rewards');
const router = express.Router();
router.use(auth);

router.get('/', wrap(async (req, res) => {
  const type = String(req.query.type || 'trophies');
  const row = (u, i, v) => ({ rank: i + 1, username: u.username, avatar: u.avatar, style: require('../util').publicStyle(u), value: v, level: levelFromXp(u.xp).level, me: String(u._id) === String(req.user._id) });
  if (type === 'trophies') {
    const l = await User.find().sort({ trophies: -1, _id: 1 }).limit(100).select('username avatar trophies xp style cosmetics');
    return res.json({ type, rows: l.map((u, i) => row(u, i, u.trophies)) });
  }
  if (type === 'level') {
    const l = await User.find().sort({ xp: -1 }).limit(100).select('username avatar xp style cosmetics');
    return res.json({ type, rows: l.map((u, i) => row(u, i, levelFromXp(u.xp).level)) });
  }
  if (type === 'wins') {
    const l = await User.find().sort({ wins: -1 }).limit(100).select('username avatar wins xp style cosmetics');
    return res.json({ type, rows: l.map((u, i) => row(u, i, u.wins)) });
  }
  if (type === 'brawlers') {
    const agg = await User.aggregate([{ $unwind: '$brawlers' }, { $sort: { 'brawlers.trophies': -1 } }, { $limit: 100 },
      { $project: { username: 1, avatar: 1, xp: 1, brawler: '$brawlers.id', value: '$brawlers.trophies' } }]);
    return res.json({ type, rows: agg.map((u, i) => ({ ...row(u, i, u.value), brawler: u.brawler })) });
  }
  if (type === 'clans') {
    const l = await Clan.find().sort({ trophies: -1 }).limit(100).select('name tag trophies members');
    return res.json({ type, rows: l.map((c, i) => ({ rank: i + 1, username: `${c.name} [${c.tag}]`, avatar: 'icon:🛡️', value: c.trophies, level: c.members.length, clanId: c._id, me: false })) });
  }
  fail(400, 'Geçersiz liste.');
}));
module.exports = router;
