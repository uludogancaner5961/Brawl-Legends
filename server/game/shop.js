'use strict';
/* Mağaza kataloğu: fiyatlar yalnızca sunucuda tanımlıdır, istemci fiyat gönderemez. */
const C = require('../../shared/constants');
const CH = require('../../shared/characters');

function dayKey(d = new Date()) { return d.toISOString().slice(0, 10); }
function seeded(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
function shuffle(arr, rnd) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

const FIXED = [
  { sku: 'gold_1', type: 'gold', name: '500 Altın', amount: 500, price: { gems: 10 }, icon: '🪙' },
  { sku: 'gold_2', type: 'gold', name: '2.500 Altın', amount: 2500, price: { gems: 40 }, icon: '💰' },
  { sku: 'gold_3', type: 'gold', name: '7.000 Altın', amount: 7000, price: { gems: 100 }, icon: '🏦' },
  { sku: 'box_small', type: 'box', box: 'small', name: C.BOXES.small.name, price: C.BOXES.small.price, icon: C.BOXES.small.icon },
  { sku: 'box_big', type: 'box', box: 'big', name: C.BOXES.big.name, price: C.BOXES.big.price, icon: C.BOXES.big.icon },
  { sku: 'box_legend', type: 'box', box: 'legend', name: C.BOXES.legend.name, price: C.BOXES.legend.price, icon: C.BOXES.legend.icon }
];
const GIFT = { gold: 250, gems: 5 };   // günlük hediye

function dailyOffers(date = new Date()) {
  const key = dayKey(date), rnd = seeded('BL' + key);
  const skins = shuffle(CH.SKINS.filter(x => !x.passOnly), rnd).slice(0, 3).map(s => ({ sku: 'skin:' + s.id, type: 'skin', skinId: s.id, name: s.name + ' Görünümü', price: s.price, charId: s.charId, colors: s.colors }));
  const icons = shuffle(CH.PROFILE_ICONS.filter(i => i.price), rnd).slice(0, 2).map(i => ({ sku: i.id, type: 'icon', iconId: i.id, name: 'Profil İkonu ' + i.emoji, price: i.price, emoji: i.emoji }));
  return [...skins, ...icons];
}
/** Karakter vitrini: sahip olunmayan her karakter, nadirliğe göre sabit (ucuz) fiyatla doğrudan satın alınabilir. */
function characterOffers(user) {
  return CH.CHARACTERS.filter(c => !c.season && !user.brawler(c.id)).map(c => ({ sku: 'char:' + c.id, type: 'char', charId: c.id, name: c.name, rarity: c.rarity, price: C.UNLOCK_PRICE[c.rarity] }));
}
function findOffer(sku, date = new Date()) {
  const m = /^char:(.+)$/.exec(sku);
  if (m && CH.byId[m[1]] && !CH.byId[m[1]].season) { const c = CH.byId[m[1]]; return { sku, type: 'char', charId: c.id, name: c.name, rarity: c.rarity, price: C.UNLOCK_PRICE[c.rarity] }; }
  const i = CH.PROFILE_ICONS.find(x => x.id === sku && x.price);
  if (i) return { sku, type: 'icon', iconId: i.id, name: 'Profil İkonu ' + i.emoji, price: i.price, emoji: i.emoji };
  return FIXED.find(o => o.sku === sku) || dailyOffers(date).find(o => o.sku === sku) || null;
}

/* ------------------------------------------------------------------ 2 saatlik dönen teklifler (oyuncuya özel) */
const SLOT_MS = 2 * 3600 * 1000;
const slotOf = (now = Date.now()) => Math.floor(now / SLOT_MS);
const slotEnd = (slot) => (slot + 1) * SLOT_MS;
const pickOf = (arr, rnd) => arr[Math.floor(rnd() * arr.length) % arr.length];
const pct = (price, list) => (price && list && list > price) ? Math.round((1 - price / list) * 100) : 0;
const gemsOf = pr => pr.gems || 0;

/** Bu oyuncu için bu 2 saatlik dilimin teklifleri. Aynı (oyuncu, dilim) her zaman aynı sonucu verir; fiyatlar yalnızca sunucudadır. */
function slotOffers(user, slot = slotOf()) {
  const rnd = seeded('S' + slot + ':' + String(user._id));
  const out = []; const add = (section, id, name, icon, rewards, price, list, extra = {}) => out.push({ sku: `s${slot}:${id}`, section, name, icon, rewards, price, listPrice: list, discount: pct(price.gems || price.gold, list.gems || list.gold), ...extra });
  const mk = pickOf([{ n: 1, g: 80, l: 100 }, { n: 3, g: 210, l: 270 }, { n: 5, g: 330, l: 450 }], rnd);
  add('mega', 'mega', `${mk.n} Mega Kutu`, '🎁', [{ t: 'box', v: 'big', n: mk.n }], { gems: mk.g }, { gems: mk.l });
  const gk = pickOf([{ a: 5000, g: 30, l: 40 }, { a: 12000, g: 65, l: 90 }, { a: 25000, g: 120, l: 170 }], rnd);
  add('gold', 'gold', `${gk.a.toLocaleString('tr-TR')} Altın`, '💰', [{ t: 'gold', v: gk.a }], { gems: gk.g }, { gems: gk.l });
  const pk = pickOf([{ a: 7500, g: 40, l: 55 }, { a: 15000, g: 75, l: 105 }, { a: 30000, g: 140, l: 200 }], rnd);
  add('power', 'power', `${pk.a.toLocaleString('tr-TR')} Geliştirme Puanı`, '⚡', [{ t: 'power', v: pk.a }], { gems: pk.g }, { gems: pk.l });
  const bun = pickOf([{ gold: 8000, power: 5000, g: 70, l: 110 }, { gold: 15000, power: 10000, g: 130, l: 210 }], rnd);
  add('special', 'bundle', 'Karma Paket', '🧰', [{ t: 'gold', v: bun.gold }, { t: 'power', v: bun.power }, { t: 'box', v: 'big', n: 1 }], { gems: bun.g }, { gems: bun.l }, { tag: 'ÖZEL' });
  const unowned = CH.CHARACTERS.filter(c => !c.season && !user.brawler(c.id) && (C.UNLOCK_PRICE[c.rarity].gems || C.UNLOCK_PRICE[c.rarity].gold));
  if (unowned.length) {
    const c = pickOf(unowned, rnd), up = C.UNLOCK_PRICE[c.rarity], k = pickOf([.7, .75, .8], rnd), cur = up.gems ? 'gems' : 'gold';
    add('char', 'char', c.name, '🦸', [{ t: 'char', v: c.id }], { [cur]: Math.round(up[cur] * k) }, { [cur]: up[cur] }, { charId: c.id, rarity: c.rarity });
  }
  const skins = CH.SKINS.filter(sk => !sk.passOnly && user.brawler(sk.charId) && !user.ownedSkins.includes(sk.id) && sk.price && (sk.price.gems || sk.price.gold));
  if (skins.length) {
    const sk = pickOf(skins, rnd), cur = sk.price.gems ? 'gems' : 'gold', k = pickOf([.6, .7, .8], rnd);
    add('skin', 'skin', sk.name, '🎭', [{ t: 'skin', v: sk.id }], { [cur]: Math.round(sk.price[cur] * k) }, { [cur]: sk.price[cur] }, { charId: sk.charId, colors: sk.colors, tag: 'ÖZEL' });
  }
  return out;
}
const boughtKey = sku => sku;
function slotView(user, now = Date.now()) {
  const slot = slotOf(now), bought = user.shopState && user.shopState.bought || [];
  return { slot, endsAt: slotEnd(slot), offers: slotOffers(user, slot).map(o => ({ ...o, bought: bought.includes(o.sku) })) };
}

/* ------------------------------------------------------------------ günlük ücretsiz ödüller (oyuncuya özel, her gün 00:00 UTC'de yenilenir) */
function dailyFreeList(user, date = new Date()) {
  const key = dayKey(date), rnd = seeded('F' + key + ':' + String(user._id));
  const rand = pickOf([
    { name: 'Sürpriz: Altın', icon: '🎲', rewards: [{ t: 'gold', v: 1500 }] }, { name: 'Sürpriz: Elmas', icon: '🎲', rewards: [{ t: 'gems', v: 10 }] },
    { name: 'Sürpriz: Mega Kutu', icon: '🎲', rewards: [{ t: 'box', v: 'big', n: 1 }] }, { name: 'Sürpriz: Güç', icon: '🎲', rewards: [{ t: 'power', v: 1200 }] }], rnd);
  const list = [
    { id: 'f_gold', name: '500 Altın', icon: '🪙', rewards: [{ t: 'gold', v: 500 }] },
    { id: 'f_power', name: '300 Geliştirme Puanı', icon: '⚡', rewards: [{ t: 'power', v: 300 }] },
    { id: 'f_gems', name: '5 Elmas', icon: '💎', rewards: [{ t: 'gems', v: 5 }] },
    { id: 'f_box', name: 'Küçük Kutu', icon: '📦', rewards: [{ t: 'box', v: 'small', n: 1 }] },
    { id: 'f_rand', ...rand }
  ];
  const cheap = CH.SKINS.filter(sk => !sk.passOnly && user.brawler(sk.charId) && !user.ownedSkins.includes(sk.id) && sk.price && (sk.price.gold || 0) > 0 && !sk.price.gems).sort((a, b) => a.price.gold - b.price.gold);
  if (cheap.length && rnd() < .15) list.push({ id: 'f_skin', name: cheap[0].name, icon: '🎭', rewards: [{ t: 'skin', v: cheap[0].id }], charId: cheap[0].charId, colors: cheap[0].colors });
  return list;
}
function dailyFreeView(user, date = new Date()) {
  const key = dayKey(date), claimed = user.dailyFree && user.dailyFree.day === key ? user.dailyFree.claimed : [];
  const next = new Date(date); next.setUTCHours(24, 0, 0, 0);
  return { day: key, endsAt: next.getTime(), items: dailyFreeList(user, date).map(i => ({ ...i, claimed: claimed.includes(i.id) })) };
}
function findSlotOffer(user, sku, now = Date.now()) { return slotOffers(user, slotOf(now)).find(o => o.sku === sku) || null; }
module.exports = { FIXED, GIFT, SLOT_MS, dailyOffers, characterOffers, findOffer, dayKey, slotOf, slotOffers, slotView, findSlotOffer, dailyFreeList, dailyFreeView, boughtKey };
