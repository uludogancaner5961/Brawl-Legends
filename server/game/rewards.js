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
function baseRewards(result, friendly) {
  const k = friendly ? 0.5 : 1;
  const w = result === 'win', d = result === 'draw';
  return { xp: Math.round((w ? 30 : d ? 20 : 15) * k), gold: Math.round((w ? 40 : d ? 25 : 15) * k), power: Math.round((w ? 12 : d ? 8 : 6) * k) };
}
module.exports = { trophyDelta, levelFromXp, baseRewards };
