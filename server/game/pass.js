'use strict';
/* Efsane Geçişi: sezon, XP, kademe, satın alma ve ödül alma — tamamı sunucuda. */
const P = require('../../shared/pass');
const C = require('../../shared/constants');
const boxes = require('./boxes');

const T = ['free', 'legend', 'plus'];

/** Yeni sezon başladıysa eski ilerlemeyi arşive taşır ve sıfırlar (alınmamış eski ödüller yeniden dağıtılmaz). Değişirse true. */
function ensureSeason(u, now = Date.now()) {
  const S = P.seasonAt(now);
  if (u.pass && u.pass.season === S.n) {   // eski kayıtlarda eksik alanları tamamla
    let fixed = false; const c = u.pass.claimed = u.pass.claimed || {};
    for (const k of T) if (!Array.isArray(c[k])) { c[k] = []; fixed = true; }
    return fixed;
  }
  if (u.pass && u.pass.season > 0) {
    u.passHistory = [...(u.passHistory || []), { season: u.pass.season, xp: u.pass.xp, tier: P.tierOf(u.pass.xp), level: u.pass.level, claimed: { free: u.pass.claimed.free.length, legend: u.pass.claimed.legend.length, plus: u.pass.claimed.plus.length }, archivedAt: new Date(now) }].slice(-20);
  }
  u.pass = { season: S.n, xp: 0, level: 0, autoTo: 0, claimed: { free: [], legend: [], plus: [] } };
  return true;
}
const tierOf = u => P.tierOf(u.pass.xp);
function view(u, now = Date.now()) {
  const S = P.seasonAt(now), tier = tierOf(u);
  return {
    season: { n: S.n, name: S.name, color: S.color, color2: S.color2, emoji: S.emoji, charId: S.charId, charTier: S.charTier, endsAt: S.end },
    xp: u.pass.xp, tier, into: tier >= P.TIERS ? P.TIER_XP : u.pass.xp - tier * P.TIER_XP, tierXp: P.TIER_XP, level: u.pass.level, price: P.PRICE,
    claimed: u.pass.claimed, tiers: P.tiers(S), history: (u.passHistory || []).map(h => ({ season: h.season, tier: h.tier, level: h.level }))
  };
}
/** XP ekler; tamamlanan kademe sayısını döndürür. */
function addXp(u, n, now = Date.now()) {
  ensureSeason(u, now); n = Math.max(0, Math.floor(n)); if (!n) return { gained: 0, tierUp: 0, tier: tierOf(u) };
  const before = tierOf(u); u.pass.xp = Math.min(P.TIERS * P.TIER_XP, u.pass.xp + n);
  return { gained: n, tierUp: tierOf(u) - before, tier: tierOf(u) };
}
/** Satın alma: 'legend' (169) veya 'plus' (259; Efsane sahibi yalnızca farkı öder). Elmas yalnızca başarıda düşer. */
function buy(u, which, now = Date.now()) {
  ensureSeason(u, now);
  if (which !== 'legend' && which !== 'plus') return { error: 'Geçersiz paket.' };
  const want = which === 'plus' ? 2 : 1;
  if (u.pass.level >= want) return { error: 'Bu paket zaten sende.' };
  const cost = P.PRICE[which] - (u.pass.level === 1 ? P.PRICE.legend : 0);
  if (u.gems < cost) return { error: 'Yetersiz elmas.' };
  u.gems -= cost; u.pass.level = want;
  if (want === 2) { u.pass.autoTo = 5; u.pass.xp = Math.max(u.pass.xp, 5 * P.TIER_XP); }    // Plus: ilk 5 kademe otomatik açılır
  return { cost, level: want };
}
function claimable(u, track, tier) {
  if (!T.includes(track)) return 'Geçersiz kol.';
  if (!(tier >= 1 && tier <= P.TIERS)) return 'Geçersiz kademe.';
  if (tier > tierOf(u)) return 'Bu kademeye henüz ulaşmadın.';
  if (track === 'legend' && u.pass.level < 1) return 'Efsane Geçişi gerekli.';
  if (track === 'plus' && u.pass.level < 2) return 'Efsane Plus gerekli.';
  if (u.pass.claimed[track].includes(tier)) return 'Bu ödül zaten alındı.';
  return null;
}
function claim(u, track, tier, now = Date.now()) {
  ensureSeason(u, now);
  const err = claimable(u, track, tier); if (err) return { error: err };
  const row = P.tiers(P.seasonAt(now))[tier - 1][track];
  u.pass.claimed[track] = [...u.pass.claimed[track], tier];
  return { rewards: boxes.applyRewards(u, row) };
}
function claimAll(u, now = Date.now()) {
  ensureSeason(u, now); const all = [];
  for (let t = 1; t <= tierOf(u); t++) for (const tr of T) if (!claimable(u, tr, t)) all.push(...claim(u, tr, t, now).rewards);
  return all;
}
/** Maç sonrası XP: sonuç + kupa kazancı. */
function matchXp(result, trophyDelta) {
  const X = P.XP; return (result === 'win' ? X.win : result === 'draw' ? X.draw : X.loss) + Math.min(X.trophyCap, Math.max(0, trophyDelta || 0) * X.perTrophy);
}
module.exports = { ensureSeason, view, addXp, buy, claim, claimAll, claimable, matchXp, tierOf };
