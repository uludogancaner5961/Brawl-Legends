/* Kutular, görevler, mağaza, kupa yolu, hoş geldin hediyesi. Fiyat/ödül/rastgelelik yalnızca sunucuda. */
const express = require('express');
const User = require('../models/User');
const C = require('../../shared/constants');
const CH = require('../../shared/characters');
const { wrap, fail, auth, me, withUserLock } = require('../util');
const { ensureQuests } = require('../game/quests');
const shop = require('../game/shop');
const boxes = require('../game/boxes');
const road = require('../game/road');
const router = express.Router();
router.use(auth);

/** Kullanıcıyı kilit altında taze okuyup işlemi uygular, kaydeder. */
async function tx(req, fn) {
  return withUserLock(req.user._id, async () => {
    const u = await User.findById(req.user._id);
    const out = await fn(u);
    await u.save(); req.user = u;
    return out;
  });
}
function pay(user, price) {
  if (price.gold && user.gold < price.gold) fail(400, 'Yetersiz altın.');
  if (price.gems && user.gems < price.gems) fail(400, 'Yetersiz elmas.');
  user.gold -= price.gold || 0; user.gems -= price.gems || 0;
}

// ---------------------------------------------------------------- kutular
router.get('/boxes', wrap(async (req, res) => res.json({ boxes: Object.keys(C.BOXES).map(id => ({ ...boxes.oddsOf(id), owned: req.user.chests[id] || 0 })) })));
router.post('/boxes/open', wrap(async (req, res) => {
  const type = (req.body || {}).type;
  if (!C.BOXES[type]) fail(400, 'Geçersiz kutu.');
  const rewards = await tx(req, async u => {
    if (!(u.chests[type] > 0)) fail(400, 'Bu kutudan yok.');
    u.chests[type]--;
    return boxes.openBox(u, type);          // rastgelelik sunucuda
  });
  res.json({ rewards, box: type, user: await me(req.user) });
}));

// ---------------------------------------------------------------- görevler
router.get('/quests', wrap(async (req, res) => {
  if (ensureQuests(req.user)) await req.user.save();
  res.json({ quests: req.user.quests });
}));

// ---------------------------------------------------------------- mağaza
router.get('/shop', wrap(async (req, res) => {
  const u = req.user;
  const mark = o => ({ ...o, owned: (o.type === 'skin' && u.ownedSkins.includes(o.skinId)) || (o.type === 'icon' && u.ownedIcons.includes(o.iconId)) });
  const nextReset = new Date(); nextReset.setUTCHours(24, 0, 0, 0);
  res.json({
    daily: shop.dailyOffers().map(mark), fixed: shop.FIXED, characters: shop.characterOffers(u), resetsAt: nextReset, giftAvailable: u.lastDailyGift !== shop.dayKey(), gift: shop.GIFT,
    gemToGold: C.GEM_TO_GOLD, icons: CH.PROFILE_ICONS.map(i => ({ id: i.id, emoji: i.emoji, price: i.price, owned: u.ownedIcons.includes(i.id) }))
  });
}));
router.post('/shop/buy', wrap(async (req, res) => {
  const offer = shop.findOffer(String((req.body || {}).sku)); // fiyat istemciden alınmaz
  if (!offer) fail(400, 'Ürün bulunamadı veya bugün satışta değil.');
  const result = {};
  await tx(req, async u => {
    if (offer.type === 'skin') {
      if (u.ownedSkins.includes(offer.skinId)) fail(400, 'Bu görünüme zaten sahipsin.');
      if (!u.brawler(offer.charId)) fail(400, 'Önce bu karakteri açmalısın.');
      pay(u, offer.price); u.ownedSkins.push(offer.skinId);
    } else if (offer.type === 'icon') {
      if (u.ownedIcons.includes(offer.iconId)) fail(400, 'Bu ikona zaten sahipsin.');
      pay(u, offer.price); u.ownedIcons.push(offer.iconId);
    } else if (offer.type === 'gold') { pay(u, offer.price); u.gold += offer.amount; }
    else if (offer.type === 'box') { pay(u, offer.price); u.chests[offer.box] = (u.chests[offer.box] || 0) + 1; }
    else if (offer.type === 'char') {
      if (u.brawler(offer.charId)) fail(400, 'Bu karaktere zaten sahipsin.');
      pay(u, offer.price); u.brawlers.push({ id: offer.charId }); result.unlocked = offer.charId;
    }
  });
  res.json({ ok: true, result, user: await me(req.user) });
}));
router.post('/shop/daily-gift', wrap(async (req, res) => {
  const k = shop.dayKey();
  await tx(req, async u => {
    if (u.lastDailyGift === k) fail(400, 'Günlük hediyeni zaten aldın.');
    u.lastDailyGift = k; u.gold += shop.GIFT.gold; u.gems += shop.GIFT.gems;
  });
  res.json({ ok: true, user: await me(req.user) });
}));
router.post('/shop/exchange', wrap(async (req, res) => {
  const n = Math.floor(Number((req.body || {}).gems));
  if (!(n >= 1 && n <= 1000)) fail(400, 'Geçersiz miktar.');
  await tx(req, async u => { if (u.gems < n) fail(400, 'Yetersiz elmas.'); u.gems -= n; u.gold += n * C.GEM_TO_GOLD; });
  res.json({ ok: true, user: await me(req.user) });
}));

// ---------------------------------------------------------------- kupa yolu
router.get('/trophy-road', wrap(async (req, res) => res.json({ road: road.view(req.user) })));
router.post('/trophy-road/claim', wrap(async (req, res) => {
  const at = Math.floor(Number((req.body || {}).at));
  const r = await tx(req, async u => { const out = road.claim(u, at); if (out.error) fail(400, out.error); return out; });
  res.json({ rewards: r.rewards, road: road.view(req.user), user: await me(req.user) });
}));
router.post('/trophy-road/claim-all', wrap(async (req, res) => {
  const all = [];
  await tx(req, async u => { for (const m of road.view(u).milestones.filter(x => x.claimable)) { const out = road.claim(u, m.at); if (out.rewards) all.push(...out.rewards); } if (!all.length) fail(400, 'Alınacak ödül yok.'); });
  res.json({ rewards: all, road: road.view(req.user), user: await me(req.user) });
}));

// ---------------------------------------------------------------- hoş geldin hediyesi
router.post('/gift/ack', wrap(async (req, res) => {
  await tx(req, async u => { if (u.welcomeGift && u.welcomeGift.granted) u.welcomeGift.seen = true; });
  res.json({ user: await me(req.user) });
}));
module.exports = router;
