const express = require('express');
const User = require('../models/User');
const Friend = require('../models/Friend');
const { wrap, fail, auth, notify, escapeRe } = require('../util');
const { levelFromXp } = require('../game/rewards');
const ctx = require('../context');
const router = express.Router();
router.use(auth);

const brief = u => ({ id: u._id, username: u.username, avatar: u.avatar, style: require('../util').publicStyle(u), trophies: u.trophies, level: levelFromXp(u.xp).level });

router.get('/', wrap(async (req, res) => {
  const me = req.user._id;
  const rows = await Friend.find({ $or: [{ requester: me }, { recipient: me }] }).populate('requester recipient', 'username avatar trophies xp style cosmetics');
  const friends = [], incoming = [], outgoing = [];
  for (const f of rows) {
    if (!f.requester || !f.recipient) continue;
    const other = String(f.requester._id) === String(me) ? f.recipient : f.requester;
    if (f.status === 'accepted') {
      const uid = String(other._id);
      friends.push({ fid: f._id, ...brief(other), online: ctx.presence.has(uid), inMatch: !!(ctx.manager && ctx.manager.byUser.has(uid)) });
    } else if (String(f.recipient._id) === String(me)) incoming.push({ fid: f._id, ...brief(f.requester) });
    else outgoing.push({ fid: f._id, ...brief(f.recipient) });
  }
  friends.sort((a, b) => (b.online - a.online) || a.username.localeCompare(b.username));
  res.json({ friends, incoming, outgoing });
}));

router.get('/search', wrap(async (req, res) => {
  const q = String(req.query.q || '').trim();
  if (q.length < 2) return res.json({ users: [] });
  const list = await User.find({ usernameLower: new RegExp('^' + escapeRe(q.toLowerCase())) }).limit(10).select('username avatar trophies xp style cosmetics');
  res.json({ users: list.filter(u => String(u._id) !== String(req.user._id)).map(brief) });
}));

router.post('/request', wrap(async (req, res) => {
  const name = String((req.body || {}).username || '').toLowerCase();
  const target = await User.findOne({ usernameLower: name });
  if (!target) fail(404, 'Oyuncu bulunamadı.');
  if (String(target._id) === String(req.user._id)) fail(400, 'Kendine istek gönderemezsin.');
  const existing = await Friend.findOne({ $or: [{ requester: req.user._id, recipient: target._id }, { requester: target._id, recipient: req.user._id }] });
  if (existing) {
    if (existing.status === 'accepted') fail(400, 'Zaten arkadaşsınız.');
    if (String(existing.requester) === String(target._id)) { existing.status = 'accepted'; await existing.save(); return res.json({ ok: true, accepted: true }); }
    fail(400, 'İstek zaten gönderildi.');
  }
  await Friend.create({ requester: req.user._id, recipient: target._id });
  await notify(target._id, 'friend_request', `${req.user.username} sana arkadaşlık isteği gönderdi.`, { from: req.user.username });
  res.json({ ok: true });
}));

async function mine(req, status) {
  const f = await Friend.findById((req.body || {}).fid);
  if (!f) fail(404, 'İstek bulunamadı.');
  return f;
}
router.post('/accept', wrap(async (req, res) => {
  const f = await mine(req);
  if (String(f.recipient) !== String(req.user._id) || f.status !== 'pending') fail(403, 'Bu isteği kabul edemezsin.');
  f.status = 'accepted'; await f.save();
  await notify(f.requester, 'friend_accept', `${req.user.username} arkadaşlık isteğini kabul etti.`, {});
  res.json({ ok: true });
}));
router.post('/reject', wrap(async (req, res) => {
  const f = await mine(req);
  if (String(f.recipient) !== String(req.user._id) || f.status !== 'pending') fail(403, 'Bu isteği reddedemezsin.');
  await f.deleteOne(); res.json({ ok: true });
}));
router.post('/remove', wrap(async (req, res) => {
  const f = await mine(req);
  if (![String(f.recipient), String(f.requester)].includes(String(req.user._id))) fail(403, 'Yetkisiz.');
  await f.deleteOne(); res.json({ ok: true });
}));
module.exports = router;
