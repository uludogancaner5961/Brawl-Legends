const express = require('express');
const User = require('../models/User');
const Clan = require('../models/Clan');
const { wrap, fail, auth, notify, escapeRe, withUserLock, me, publicStyle } = require('../util');
const EMB = require('../../shared/emblem');
const chat = require('../game/clanchat');
const logic = require('../game/clanlogic');
const ctx = require('../context');
const boxes = require('../game/boxes');
const router = express.Router();
router.use(auth);

const RANK = { member: 0, elder: 1, coleader: 2, leader: 3 };
const ROLE_NAME = { member: 'Üye', elder: 'Kıdemli', coleader: 'Yardımcı Lider', leader: 'Lider' };
const MAX_MEMBERS = 30;

async function view(clan, viewerId) {
  await clan.populate('members.user', 'username avatar trophies xp style cosmetics');
  if (await logic.ensure(clan)) await clan.save();
  const members = clan.members.filter(m => m.user).map(m => ({ id: m.user._id, username: m.user.username, avatar: m.user.avatar, style: publicStyle(m.user), trophies: m.user.trophies, role: m.role, roleName: ROLE_NAME[m.role], online: ctx.presence.has(String(m.user._id)), points: m.points || 0, weekPts: m.weekPts || 0, muted: chat.isMuted(clan, m.user._id) }));
  members.sort((a, b) => RANK[b.role] - RANK[a.role] || b.trophies - a.trophies);
  const total = members.reduce((s, m) => s + m.trophies, 0);
  if (clan.trophies !== total) { clan.trophies = total; await clan.save(); }
  const mine = members.find(m => String(m.id) === String(viewerId)), myRank = mine ? RANK[mine.role] : -1;
  return { id: clan._id, name: clan.name, tag: clan.tag, description: clan.description, open: clan.open, minTrophies: clan.minTrophies, trophies: total, members, myRole: mine ? mine.role : null, maxMembers: MAX_MEMBERS,
    emblem: EMB.sanitize(clan.emblem), announcement: clan.announcement, pinned: clan.pinned, points: clan.points, season: clan.season, seasonEndsAt: logic.seasonEnd(), weekEndsAt: logic.weekEnd(),
    applications: myRank >= RANK.elder ? await Promise.all(clan.applications.map(async a => { const u = await User.findById(a.user).select('username avatar trophies'); return u ? { id: u._id, username: u.username, avatar: u.avatar, trophies: u.trophies, message: a.message, at: a.at } : null; })).then(l => l.filter(Boolean)) : [],
    online: members.filter(m => m.online).length };
}
const joinRoom = (uid, cid) => { const s = ctx.presence.get(String(uid)); if (s) s.join('clan:' + cid); };
const leaveRoom = (uid, cid) => { const s = ctx.presence.get(String(uid)); if (s) s.leave('clan:' + cid); };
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
  res.json({ clans: list.map(c => ({ id: c._id, name: c.name, tag: c.tag, description: c.description, open: c.open, minTrophies: c.minTrophies, trophies: c.trophies, count: c.members.length, emblem: EMB.sanitize(c.emblem), points: c.points })) });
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
  if (!clan.open && !invited) fail(403, 'Bu klan sadece davetle/başvuruyla katılıma açık.');
  if (req.user.trophies < clan.minTrophies && !invited) fail(403, `Gereken minimum kupa: ${clan.minTrophies}`);
  if (clan.members.length >= MAX_MEMBERS) fail(400, 'Klan dolu.');
  clan.members.push({ user: req.user._id, role: 'member' });
  clan.invites = clan.invites.filter(i => String(i.user) !== String(req.user._id));
  await clan.save(); req.user.clan = clan._id; await req.user.save();
  joinRoom(req.user._id, clan._id); chat.system(clan, `${req.user.username} klana katıldı. 👋`).catch(() => {});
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
  leaveRoom(req.user._id, clan._id); if (rest.length) chat.system(clan, `${req.user.username} klandan ayrıldı.`).catch(() => {});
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
  await clan.save(); await User.updateOne({ _id: target.user }, { clan: null }); leaveRoom(target.user, clan._id); chat.system(clan, 'Bir üye klandan çıkarıldı.').catch(() => {});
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
  const { description, open, minTrophies, name, tag, emblem } = req.body || {};
  if (name !== undefined && String(name).trim() !== clan.name) {
    if (!/^[\p{L}0-9 _-]{3,20}$/u.test(String(name).trim())) fail(400, 'Klan adı 3-20 karakter olmalı.');
    if (await Clan.findOne({ name: String(name).trim() })) fail(409, 'Bu klan adı alınmış.'); clan.name = String(name).trim();
  }
  if (tag !== undefined && String(tag).toUpperCase() !== clan.tag) {
    if (!/^[A-Za-z0-9]{2,5}$/.test(String(tag))) fail(400, 'Klan etiketi 2-5 harf/rakam olmalı.');
    if (await Clan.findOne({ tag: String(tag).toUpperCase() })) fail(409, 'Bu etiket alınmış.'); clan.tag = String(tag).toUpperCase();
  }
  if (emblem !== undefined) clan.emblem = EMB.sanitize(emblem);
  if (description !== undefined) clan.description = String(description).slice(0, 200);
  if (open !== undefined) clan.open = !!open;
  if (minTrophies !== undefined) clan.minTrophies = Math.max(0, Math.floor(Number(minTrophies) || 0));
  await clan.save(); res.json({ clan: await view(clan, req.user._id) });
}));
router.post('/invite/decline', wrap(async (req, res) => {
  await Clan.updateOne({ _id: (req.body || {}).id }, { $pull: { invites: { user: req.user._id } } });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------- duyuru, sabit mesaj, başvuru
router.post('/announce', wrap(async (req, res) => {
  const { clan } = await manage(req, RANK.coleader);
  const text = chat.clean((req.body || {}).text);
  clan.announcement = text ? { text, by: req.user.username, at: new Date() } : null; await clan.save();
  if (text) await chat.system(clan, '📢 ' + text, 'announce');
  chat.emit(clan._id, 'clan:announce', { announcement: clan.announcement });
  res.json({ ok: true, announcement: clan.announcement });
}));
router.post('/pin', wrap(async (req, res) => { const { clan } = await manage(req, RANK.coleader); res.json(await chat.pin(req.user, clan, (req.body || {}).id ? String(req.body.id) : null).catch(e => fail(400, e.message))); }));
router.post('/apply', wrap(async (req, res) => {
  if (req.user.clan) fail(400, 'Zaten bir klandasın.');
  const clan = await Clan.findById((req.body || {}).id); if (!clan) fail(404, 'Klan bulunamadı.');
  if (clan.open) fail(400, 'Bu klan herkese açık; doğrudan katılabilirsin.');
  if (req.user.trophies < clan.minTrophies) fail(403, `Gereken minimum kupa: ${clan.minTrophies}`);
  if (clan.members.length >= MAX_MEMBERS) fail(400, 'Klan dolu.');
  if (clan.applications.some(a => String(a.user) === String(req.user._id))) fail(400, 'Zaten başvurdun.');
  if (clan.applications.length >= 50) fail(400, 'Başvuru kuyruğu dolu.');
  clan.applications.push({ user: req.user._id, message: chat.clean((req.body || {}).message).slice(0, 100) }); await clan.save();
  for (const m of clan.members.filter(m => RANK[m.role] >= RANK.elder)) notify(m.user, 'clan_apply', `${req.user.username} "${clan.name}" klanına başvurdu.`, { clanId: clan._id }).catch(() => {});
  res.json({ ok: true });
}));
router.post('/applications/accept', wrap(async (req, res) => {
  const { clan } = await manage(req, RANK.elder); const uid = String((req.body || {}).userId || '');
  if (!clan.applications.some(a => String(a.user) === uid)) fail(404, 'Başvuru bulunamadı.');
  if (clan.members.length >= MAX_MEMBERS) fail(400, 'Klan dolu.');
  await withUserLock(uid, async () => {
    const u = await User.findById(uid); if (!u) fail(404, 'Oyuncu bulunamadı.'); if (u.clan) { clan.applications = clan.applications.filter(a => String(a.user) !== uid); await clan.save(); fail(400, 'Oyuncu başka bir klana katıldı.'); }
    clan.members.push({ user: u._id, role: 'member' }); clan.applications = clan.applications.filter(a => String(a.user) !== uid); await clan.save();
    u.clan = clan._id; await u.save(); joinRoom(u._id, clan._id); chat.system(clan, `${u.username} klana katıldı. 👋`).catch(() => {});
    notify(u._id, 'clan_accept', `"${clan.name}" klanına başvurun kabul edildi!`, { clanId: clan._id }).catch(() => {});
  });
  res.json({ clan: await view(clan, req.user._id) });
}));
router.post('/applications/reject', wrap(async (req, res) => {
  const { clan } = await manage(req, RANK.elder); const uid = String((req.body || {}).userId || '');
  clan.applications = clan.applications.filter(a => String(a.user) !== uid); await clan.save(); res.json({ clan: await view(clan, req.user._id) });
}));

// ---------------------------------------------------------------- sohbet (REST yedeği; gerçek zamanlı olaylar socket ile)
router.get('/chat', wrap(async (req, res) => { const clan = await myClan(req.user); res.json({ messages: await chat.history(clan._id, req.query.before), pinned: clan.pinned, announcement: clan.announcement, quick: chat.QUICK, emoji: chat.BASE_EMOJI }); }));
router.post('/chat', wrap(async (req, res) => { const clan = await myClan(req.user); res.json({ message: await chat.post(req.user, clan, req.body || {}).catch(e => fail(400, e.message)) }); }));
router.post('/chat/delete', wrap(async (req, res) => { const clan = await myClan(req.user); res.json(await chat.remove(req.user, clan, String((req.body || {}).id)).catch(e => fail(403, e.message))); }));
router.post('/chat/react', wrap(async (req, res) => { const clan = await myClan(req.user); res.json(await chat.react(req.user, clan, String((req.body || {}).id), String((req.body || {}).emoji)).catch(e => fail(400, e.message))); }));
router.post('/chat/mute', wrap(async (req, res) => { const clan = await myClan(req.user); res.json(await chat.mute(req.user, clan, String((req.body || {}).userId), (req.body || {}).minutes).catch(e => fail(403, e.message))); }));

// ---------------------------------------------------------------- etkinlikler: haftalık görevler, sıralama, sezon ödülü
router.get('/quests', wrap(async (req, res) => {
  const clan = await myClan(req.user); if (await logic.ensure(clan)) await clan.save();
  const uid = String(req.user._id); const sc = clan.seasonClaim;
  res.json({ weekEndsAt: logic.weekEnd(), quests: clan.week.quests.map(q => ({ qid: q.qid, type: q.type, desc: q.desc, target: q.target, progress: q.progress, done: q.done, reward: q.reward, claimed: q.claimed.includes(uid) })),
    season: { key: clan.season, endsAt: logic.seasonEnd(), points: clan.points, prev: clan.prevSeason, claimable: !!(sc && !(sc.claimed || []).includes(uid) && clan.prevSeason && clan.prevSeason.points > 0) }, rewards: logic.SEASON_REWARDS });
}));
router.post('/quests/claim', wrap(async (req, res) => {
  const qid = String((req.body || {}).qid || ''); let out;
  await withUserLock(req.user._id, async () => {
    const u = await User.findById(req.user._id); if (!u.clan) fail(400, 'Bir klanda değilsin.');
    const clan = await Clan.findById(u.clan); await logic.ensure(clan);
    out = logic.claimQuest(clan, u, qid); if (out.error) fail(400, out.error);
    await clan.save(); await u.save(); req.user = u;
  });
  res.json({ ok: true, rewards: out.rewards, user: await me(req.user) });
}));
router.post('/season/claim', wrap(async (req, res) => {
  let out;
  await withUserLock(req.user._id, async () => {
    const u = await User.findById(req.user._id); if (!u.clan) fail(400, 'Bir klanda değilsin.');
    const clan = await Clan.findById(u.clan); await logic.ensure(clan);
    out = await logic.claimSeason(clan, u); if (out.error) fail(400, out.error);
    await clan.save(); await u.save(); req.user = u;
  });
  res.json({ ok: true, rewards: out.rewards, rank: out.rank, user: await me(req.user) });
}));
router.get('/ranking/top', wrap(async (req, res) => {
  const type = req.query.type === 'trophies' ? 'trophies' : 'points';
  const list = await Clan.find({}).sort({ [type]: -1 }).limit(50);
  res.json({ type, clans: list.map((c, i) => ({ rank: i + 1, id: c._id, name: c.name, tag: c.tag, emblem: EMB.sanitize(c.emblem), points: c.points, trophies: c.trophies, count: c.members.length, mine: String(c._id) === String(req.user.clan) })) });
}));
router.get('/:id', wrap(async (req, res) => {
  if (!/^[a-f0-9]{24}$/.test(req.params.id)) fail(400, 'Geçersiz id.');
  const c = await Clan.findById(req.params.id); if (!c) fail(404, 'Klan bulunamadı.');
  res.json({ clan: await view(c, req.user._id) });
}));
module.exports = router;
