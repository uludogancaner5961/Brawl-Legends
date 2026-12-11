'use strict';
/* Kutu çekilişi + ödül verme. Tüm rastgelelik SUNUCUDA yapılır; istemci yalnızca sonucu gösterir.
   Saf fonksiyonlar (user nesnesini değiştirir) -> rng enjekte edilebilir, istatistik testi yapılabilir. */
const C = require('../../shared/constants');
const CH = require('../../shared/characters');

const ri = (rng, a, b) => a + Math.floor(rng() * (b - a + 1));
function weighted(rng, items, wf) {
  const total = items.reduce((s, x) => s + wf(x), 0);
  if (total <= 0) return null;
  let r = rng() * total;
  for (const x of items) { r -= wf(x); if (r < 0) return x; }
  return items[items.length - 1];
}

/** Oyuncuya karakter verir. Zaten varsa alternatif ödül (altın) verir. */
function grantCharacter(user, charId) {
  const ch = CH.byId[charId];
  if (!ch) throw new Error('Geçersiz karakter: ' + charId);
  if (user.brawler(charId)) {
    const gold = C.DUPE_GOLD[ch.rarity] || 100; user.gold += gold;
    return { kind: 'dupe', id: charId, rarity: ch.rarity, amount: gold, note: `${ch.name} zaten sende: ${gold} altına çevrildi` };
  }
  user.brawlers.push({ id: charId });
  return { kind: 'char', id: charId, rarity: ch.rarity };
}
function grantSkin(user, skinId) {
  const sk = CH.skinById[skinId]; if (!sk) throw new Error('Geçersiz görünüm: ' + skinId);
  if (user.ownedSkins.includes(skinId)) { user.gold += 200; return { kind: 'gold', amount: 200, note: 'Bu görünüm zaten sende: 200 altına çevrildi' }; }
  user.ownedSkins.push(skinId); return { kind: 'skin', id: skinId, charId: sk.charId };
}

/** Tek çekiliş. */
function rollOne(user, box, rng) {
  const cat = weighted(rng, box.table, x => x.w);
  switch (cat.kind) {
    case 'gold': { const n = ri(rng, cat.min, cat.max); user.gold += n; return { kind: 'gold', amount: n }; }
    case 'power': { const n = ri(rng, cat.min, cat.max); user.power += n; return { kind: 'power', amount: n }; }
    case 'gems': { const n = ri(rng, cat.min, cat.max); user.gems += n; return { kind: 'gems', amount: n }; }
    case 'skin': {
      const pool = CH.SKINS.filter(s => !s.passOnly && user.brawler(s.charId) && !user.ownedSkins.includes(s.id));
      if (!pool.length) { const n = ri(rng, 150, 300); user.gold += n; return { kind: 'gold', amount: n, note: 'Alınabilecek görünüm kalmadı: altına çevrildi' }; }
      return grantSkin(user, pool[Math.floor(rng() * pool.length)].id);
    }
    case 'char': {
      const rar = weighted(rng, C.RARITY_ORDER.filter(r => CH.CHARACTERS.some(c => c.rarity === r && !c.season)), r => box.rarity[r] || 0);
      const list = CH.CHARACTERS.filter(c => c.rarity === rar.valueOf() && !c.season);
      return grantCharacter(user, list[Math.floor(rng() * list.length)].id);
    }
  }
  throw new Error('Bilinmeyen ödül türü');
}
function openBox(user, boxId, rng = Math.random) {
  const box = C.BOXES[boxId]; if (!box) throw new Error('Geçersiz kutu');
  const out = []; for (let i = 0; i < box.rolls; i++) out.push(rollOne(user, box, rng));
  return out;
}
/** Oyunculara gösterilecek ödül tablosu ve yüzdeler. */
function oddsOf(boxId) {
  const box = C.BOXES[boxId]; const tw = box.table.reduce((s, x) => s + x.w, 0); const rw = Object.values(box.rarity).reduce((s, x) => s + x, 0);
  const label = { gold: 'Altın', power: 'Geliştirme puanı', gems: 'Elmas', skin: 'Kostüm', char: 'Karakter' };
  const cats = box.table.map(x => ({ kind: x.kind, name: label[x.kind], pct: +(x.w / tw * 100).toFixed(1), min: x.min, max: x.max }));
  const chars = C.RARITY_ORDER.map(r => ({ rarity: r, name: C.RARITIES[r].name, pct: +((box.rarity[r] || 0) / rw * 100).toFixed(2), count: CH.CHARACTERS.filter(c => c.rarity === r && !c.season).length }));
  const charPct = box.table.find(x => x.kind === 'char').w / tw * 100;
  return { id: box.id, name: box.name, icon: box.icon, color: box.color, price: box.price, rolls: box.rolls, categories: cats, rarities: chars,
    perRollCharacterPct: +charPct.toFixed(1), dupeNote: 'Sahip olduğun karakter çıkarsa altın alırsın.' };
}

/** Kupa Yolu / görev / hediye ödüllerini uygular. */
function applyRewards(user, rewards) {
  const out = [];
  for (const r of rewards) {
    const n = r.n || 1;
    switch (r.t) {
      case 'gold': user.gold += r.v; out.push({ kind: 'gold', amount: r.v }); break;
      case 'gems': user.gems += r.v; out.push({ kind: 'gems', amount: r.v }); break;
      case 'power': user.power += r.v; out.push({ kind: 'power', amount: r.v }); break;
      case 'box': if (!user.chests) user.chests = {}; user.chests[r.v] = (user.chests[r.v] || 0) + n; out.push({ kind: 'box', id: r.v, amount: n }); break;
      case 'skin': out.push(grantSkin(user, r.v)); break;
      case 'char': out.push(grantCharacter(user, r.v)); break;
      case 'icon': if (!Array.isArray(user.ownedIcons)) user.ownedIcons = []; if (!user.ownedIcons.includes(r.v)) user.ownedIcons = [...user.ownedIcons, r.v]; out.push({ kind: 'icon', id: r.v }); break;
      case 'cos': if (!Array.isArray(user.cosmetics)) user.cosmetics = []; if (!user.cosmetics.includes(r.v)) user.cosmetics = [...user.cosmetics, r.v]; out.push({ kind: 'cos', id: r.v }); break;
      default: throw new Error('Bilinmeyen ödül: ' + r.t);
    }
  }
  return out;
}
module.exports = { openBox, oddsOf, rollOne, grantCharacter, grantSkin, applyRewards };
