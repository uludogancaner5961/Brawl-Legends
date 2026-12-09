/* Sandıklar, görevler, mağaza */
const express = require('express');
const C = require('../../shared/constants');
const CH = require('../../shared/characters');
const { wrap, fail, auth, me } = require('../util');
const { ensureQuests } = require('../game/quests');
const shop = require('../game/shop');
const router = express.Router();
router.use(auth);

const ri = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

/** Sandık içeriğini sunucuda hesaplar ve kullanıcıya uygular. */
function openChest(user, type) {
  const def = C.CHESTS[type];
  const rewards = [];
  const gold = ri(...def.gold); user.gold += gold; rewards.push({ kind: 'gold', amount: gold });
  const power = ri(...def.power); user.power += power; rewards.push({ kind: 'power', amount: power });
  if (type === 'big' && Math.random() < 0.25) { const g = ri(2, 6); user.gems += g; rewards.push({ kind: 'gems', amount: g }); }
  if (type === 'legend') { const g = ri(6, 18); user.gems += g; rewards.push({ kind: 'gems', amount: g }); }
  if (Math.random() < def.shardChance) {
    const locked = CH.CHARACTERS.filter(c => !user.brawler(c.id));
    const w = locked.map(c => ({ c, w: { rare: 4, epic: 2.5, mythic: 1.2, legendary: type === 'legend' ? 2 : 0.4, common: 5 }[c.rarity] }));
    const total = w.reduce((s, x) => s + x.w, 0);
    let amount = ri(...def.shards);
    if (!locked.length || total === 0) { user.gold += amount * 2; rewards.push({ kind: 'gold', amount: amount * 2, note: 'Tüm karakterlere sahipsin: parçalar altına çevrildi' }); }
    else {
      let r = Math.random() * total, pick = w[0].c;
      for (const x of w) { r -= x.w; if (r <= 0) { pick = x.c; break; } }
      user.shards[pick.id] = (user.shards[pick.id] || 0) + amount; user.markModified('shards');
      const need = C.SHARDS_TO_UNLOCK[pick.rarity];
      rewards.push({ kind: 'shards', charId: pick.id, amount, total: user.shards[pick.id], need });
      if (user.shards[pick.id] >= need) {
        user.shards[pick.id] -= need; user.brawlers.push({ id: pick.id });
        rewards.push({ kind: 'unlock', charId: pick.id });
      }
    }
  }
  return rewards;
}

router.get('/chests', wrap(async (req, res) => res.json({ chests: req.user.chests, defs: C.CHESTS })));
router.post('/chests/open', wrap(async (req, res) => {
  const type = (req.body || {}).type;
  if (!C.CHESTS[type]) fail(400, 'Geçersiz sandık.');
  if (!(req.user.chests[type] > 0)) fail(400, 'Bu sandıktan yok.');
  req.user.chests[type]--;
  const rewards = openChest(req.user, type);
  req.user.markModified('brawlers'); await req.user.save();
  res.json({ rewards, user: await me(req.user) });
}));

router.get('/quests', wrap(async (req, res) => {
  if (ensureQuests(req.user)) await req.user.save();
  res.json({ quests: req.user.quests });
}));

router.get('/shop', wrap(async (req, res) => {
  const u = req.user;
  const mark = o => ({ ...o, owned: (o.type === 'skin' && u.ownedSkins.includes(o.skinId)) || (o.type === 'icon' && u.ownedIcons.includes(o.iconId)) });
  const nextReset = new Date(); nextReset.setUTCHours(24, 0, 0, 0);
  res.json({
    daily: shop.dailyOffers().map(mark), fixed: shop.FIXED, resetsAt: nextReset, giftAvailable: u.lastDailyGift !== shop.dayKey(),
    icons: CH.PROFILE_ICONS.map(i => ({ id: i.id, emoji: i.emoji, price: i.price, owned: u.ownedIcons.includes(i.id) }))
  });
}));

function pay(user, price) {
  if (price.gold) { if (user.gold < price.gold) fail(400, 'Yetersiz altın.'); user.gold -= price.gold; }
  if (price.gems) { if (user.gems < price.gems) fail(400, 'Yetersiz elmas.'); user.gems -= price.gems; }
}
router.post('/shop/buy', wrap(async (req, res) => {
  const u = req.user;
  const offer = shop.findOffer(String((req.body || {}).sku)); // fiyat istemciden alınmaz
  if (!offer) fail(400, 'Ürün bulunamadı veya bugün satışta değil.');
  let result = {};
  if (offer.type === 'skin') {
    if (u.ownedSkins.includes(offer.skinId)) fail(400, 'Bu görünüme zaten sahipsin.');
    if (!u.brawler(offer.charId)) fail(400, 'Önce bu karakteri açmalısın.');
    pay(u, offer.price); u.ownedSkins.push(offer.skinId);
  } else if (offer.type === 'icon') {
    if (u.ownedIcons.includes(offer.iconId)) fail(400, 'Bu ikona zaten sahipsin.');
    pay(u, offer.price); u.ownedIcons.push(offer.iconId);
  } else if (offer.type === 'gold') { pay(u, offer.price); u.gold += offer.amount; }
  else if (offer.type === 'chest') { pay(u, offer.price); u.chests[offer.chest]++; }
  else if (offer.type === 'shards') {
    if (u.brawler(offer.charId)) fail(400, 'Bu karaktere zaten sahipsin.');
    pay(u, offer.price);
    u.shards[offer.charId] = (u.shards[offer.charId] || 0) + offer.amount; u.markModified('shards');
    const need = C.SHARDS_TO_UNLOCK[CH.byId[offer.charId].rarity];
    if (u.shards[offer.charId] >= need) { u.shards[offer.charId] -= need; u.brawlers.push({ id: offer.charId }); result.unlocked = offer.charId; }
  }
  await u.save();
  res.json({ ok: true, result, user: await me(u) });
}));
router.post('/shop/daily-gift', wrap(async (req, res) => {
  const k = shop.dayKey();
  if (req.user.lastDailyGift === k) fail(400, 'Günlük hediyeni zaten aldın.');
  req.user.lastDailyGift = k; req.user.gold += 100; req.user.gems += 3;
  await req.user.save();
  res.json({ ok: true, user: await me(req.user) });
}));
router.post('/shop/exchange', wrap(async (req, res) => {
  const n = Math.floor(Number((req.body || {}).gems));
  if (!(n >= 1 && n <= 1000)) fail(400, 'Geçersiz miktar.');
  if (req.user.gems < n) fail(400, 'Yetersiz elmas.');
  req.user.gems -= n; req.user.gold += n * C.GEM_TO_GOLD;
  await req.user.save();
  res.json({ ok: true, user: await me(req.user) });
}));
module.exports = router;
module.exports.openChest = openChest;
