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
  const skins = shuffle(CH.SKINS, rnd).slice(0, 3).map(s => ({ sku: 'skin:' + s.id, type: 'skin', skinId: s.id, name: s.name + ' Görünümü', price: s.price, charId: s.charId, colors: s.colors }));
  const icons = shuffle(CH.PROFILE_ICONS.filter(i => i.price), rnd).slice(0, 2).map(i => ({ sku: i.id, type: 'icon', iconId: i.id, name: 'Profil İkonu ' + i.emoji, price: i.price, emoji: i.emoji }));
  return [...skins, ...icons];
}
/** Karakter vitrini: sahip olunmayan her karakter, nadirliğe göre sabit (ucuz) fiyatla doğrudan satın alınabilir. */
function characterOffers(user) {
  return CH.CHARACTERS.filter(c => !user.brawler(c.id)).map(c => ({ sku: 'char:' + c.id, type: 'char', charId: c.id, name: c.name, rarity: c.rarity, price: C.UNLOCK_PRICE[c.rarity] }));
}
function findOffer(sku, date = new Date()) {
  const m = /^char:(.+)$/.exec(sku);
  if (m && CH.byId[m[1]]) { const c = CH.byId[m[1]]; return { sku, type: 'char', charId: c.id, name: c.name, rarity: c.rarity, price: C.UNLOCK_PRICE[c.rarity] }; }
  const i = CH.PROFILE_ICONS.find(x => x.id === sku && x.price);
  if (i) return { sku, type: 'icon', iconId: i.id, name: 'Profil İkonu ' + i.emoji, price: i.price, emoji: i.emoji };
  return FIXED.find(o => o.sku === sku) || dailyOffers(date).find(o => o.sku === sku) || null;
}
module.exports = { FIXED, GIFT, dailyOffers, characterOffers, findOffer, dayKey };
