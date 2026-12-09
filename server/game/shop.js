'use strict';
/* Mağaza kataloğu: fiyatlar yalnızca sunucuda tanımlıdır, istemci fiyat gönderemez. */
const C = require('../../shared/constants');
const CH = require('../../shared/characters');

function dayKey(d = new Date()) { return d.toISOString().slice(0, 10); }
function seeded(str) { let h = 2166136261; for (const c of str) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
function shuffle(arr, rnd) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

const FIXED = [
  { sku: 'gold_1', type: 'gold', name: '250 Altın', amount: 250, price: { gems: 10 }, icon: '🪙' },
  { sku: 'gold_2', type: 'gold', name: '1.100 Altın', amount: 1100, price: { gems: 40 }, icon: '💰' },
  { sku: 'gold_3', type: 'gold', name: '3.000 Altın', amount: 3000, price: { gems: 100 }, icon: '🏦' },
  { sku: 'chest_small', type: 'chest', chest: 'small', name: C.CHESTS.small.name, price: C.CHESTS.small.price, icon: '📦' },
  { sku: 'chest_big', type: 'chest', chest: 'big', name: C.CHESTS.big.name, price: C.CHESTS.big.price, icon: '🎁' },
  { sku: 'chest_legend', type: 'chest', chest: 'legend', name: C.CHESTS.legend.name, price: C.CHESTS.legend.price, icon: '👑' }
];

function dailyOffers(date = new Date()) {
  const key = dayKey(date), rnd = seeded('BL' + key);
  const skins = shuffle(CH.SKINS, rnd).slice(0, 3).map(s => ({ sku: 'skin:' + s.id, type: 'skin', skinId: s.id, name: s.name + ' Görünümü', price: s.price, charId: s.charId, colors: s.colors }));
  const icons = shuffle(CH.PROFILE_ICONS.filter(i => i.price), rnd).slice(0, 2).map(i => ({ sku: i.id, type: 'icon', iconId: i.id, name: 'Profil İkonu ' + i.emoji, price: i.price, emoji: i.emoji }));
  const shardTargets = shuffle(CH.CHARACTERS.filter(c => c.rarity !== 'common'), rnd).slice(0, 2);
  const shards = shardTargets.map(c => ({ sku: 'shards:' + c.id, type: 'shards', charId: c.id, amount: 25, name: c.name + ' Parçaları ×25', price: { gems: 25 } }));
  return [...skins, ...icons, ...shards];
}
function findOffer(sku, date = new Date()) {
  return FIXED.find(o => o.sku === sku) || dailyOffers(date).find(o => o.sku === sku) || null;
}
module.exports = { FIXED, dailyOffers, findOffer, dayKey };
