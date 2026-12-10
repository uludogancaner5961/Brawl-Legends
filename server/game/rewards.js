'use strict';
/* Kupa, XP, ödül hesaplamaları (sunucuda). Saf fonksiyonlar - test edilebilir. */
const C = require('../../shared/constants');

function trophyDelta(brawlerTrophies, result) {
  if (result === 'win') return 8;
  if (result === 'draw') return 0;
  const t = brawlerTrophies;
  let loss = t < 30 ? 0 : t < 150 ? 2 : t < 400 ? 4 : t < 800 ? 6 : 8;
  return loss ? -Math.min(loss, t) : 0;
}
function levelFromXp(xp) {
  let level = 1, need = C.xpForLevel(1), rest = xp;
  while (rest >= need && level < 100) { rest -= need; level++; need = C.xpForLevel(level); }
  return { level, into: rest, need };
}
/** Maç ödülleri (dostluk maçı yarısı). Kaybeden de ilerler: kazanma/kaybetme oranı yaklaşık 2.3:1 -> 1.9:1. */
function baseRewards(result, friendly) {
  const k = friendly ? 0.5 : 1;
  const w = result === 'win', d = result === 'draw';
  return { xp: Math.round((w ? 40 : d ? 28 : 22) * k), gold: Math.round((w ? 100 : d ? 65 : 40) * k), power: Math.round((w ? 20 : d ? 14 : 9) * k) };
}
/** Maç sonrası kutu düşme şansları (sonuca göre). rng enjekte edilebilir. */
function boxDrop(result, rng = Math.random) {
  const roll = rng();
  if (result === 'win') return roll < 0.01 ? 'legend' : roll < 0.10 ? 'big' : roll < 0.48 ? 'small' : null;
  if (result === 'draw') return roll < 0.25 ? 'small' : null;
  return roll < 0.14 ? 'small' : null;
}
module.exports = { trophyDelta, levelFromXp, baseRewards, boxDrop };
