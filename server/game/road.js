'use strict';
/* Kupa Yolu: ödüller ulaşılan EN YÜKSEK toplam kupaya göre açılır ve yalnızca bir kez alınır. */
const C = require('../../shared/constants');
const { applyRewards } = require('./boxes');

function view(user) {
  const peak = Math.max(user.peakTrophies || 0, user.trophies || 0); const claimed = user.trophyRoad ? user.trophyRoad.claimed : [];
  const list = C.roadList(peak).map(m => ({ at: m.at, rewards: m.r, claimed: claimed.includes(m.at), claimable: peak >= m.at && !claimed.includes(m.at) }));
  return { trophies: user.trophies, peak, milestones: list, claimable: list.filter(m => m.claimable).length };
}
function claim(user, at) {
  const m = C.roadEntry(at); if (!m) return { error: 'Geçersiz kilometre taşı.' };
  const peak = Math.max(user.peakTrophies || 0, user.trophies || 0);
  if (peak < at) return { error: `Bu ödül için ${at} kupa gerekir.` };
  if (user.trophyRoad.claimed.includes(at)) return { error: 'Bu ödülü zaten aldın.' };
  user.trophyRoad.claimed.push(at);   // önce işaretle, sonra ver (aynı kayıt içinde)
  user.peakTrophies = peak;
  return { rewards: applyRewards(user, m.r) };
}
module.exports = { view, claim };
