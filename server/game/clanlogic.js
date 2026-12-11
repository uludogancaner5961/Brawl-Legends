'use strict';
/* Klan etkinlikleri: haftalık görevler, katkı puanı, sezon sıralaması ve ödülleri (hepsi sunucuda). */
const Clan = require('../models/Clan');
const boxes = require('./boxes');

const weekKeyOf = (now = Date.now()) => { const d = new Date(now); d.setUTCHours(0, 0, 0, 0); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); return d.toISOString().slice(0, 10); };
const seasonKeyOf = (now = Date.now()) => new Date(now).toISOString().slice(0, 7);
const weekEnd = (now = Date.now()) => new Date(weekKeyOf(now) + 'T00:00:00Z').getTime() + 7 * 86400000;
const seasonEnd = (now = Date.now()) => { const d = new Date(now); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); };

const QTPL = [
  { type: 'wins', per: 2, desc: n => `Klan olarak ${n} maç kazanın`, reward: [{ t: 'gold', v: 1500 }, { t: 'power', v: 800 }] },
  { type: 'matches', per: 4, desc: n => `Klan olarak ${n} maç oynayın`, reward: [{ t: 'gold', v: 1000 }, { t: 'box', v: 'small', n: 2 }] },
  { type: 'kills', per: 12, desc: n => `Klan olarak ${n} rakip yenin`, reward: [{ t: 'gems', v: 15 }, { t: 'power', v: 600 }] },
  { type: 'damage', per: 15000, desc: n => `Klan olarak ${n.toLocaleString('tr-TR')} hasar verin`, reward: [{ t: 'box', v: 'big', n: 1 }, { t: 'gold', v: 1200 }] },
  { type: 'goals', per: 3, desc: n => `Klan olarak ${n} gol atın`, reward: [{ t: 'gems', v: 20 }, { t: 'gold', v: 1000 }] }
];
const SEASON_REWARDS = [
  { max: 1, rewards: [{ t: 'gems', v: 150 }, { t: 'box', v: 'legend', n: 2 }, { t: 'cos', v: 'frame:clan' }] },
  { max: 3, rewards: [{ t: 'gems', v: 90 }, { t: 'box', v: 'legend', n: 1 }, { t: 'cos', v: 'emoji:clan' }] },
  { max: 10, rewards: [{ t: 'gems', v: 50 }, { t: 'box', v: 'big', n: 2 }] },
  { max: 50, rewards: [{ t: 'gold', v: 3000 }, { t: 'box', v: 'big', n: 1 }] }
];
const bump = (clan, now) => Math.max(5, clan.members.length);

/** Hafta/sezon geçişlerini uygular. Değişirse true. */
async function ensure(clan, now = Date.now()) {
  let ch = false; const wk = weekKeyOf(now), sk = seasonKeyOf(now);
  if (!clan.week || clan.week.key !== wk) {
    const pick = [...QTPL].sort(() => Math.random() - .5).slice(0, 3), n = bump(clan);
    clan.week = { key: wk, quests: pick.map((t, i) => ({ qid: wk + ':' + t.type, type: t.type, target: t.per * n, progress: 0, done: false, doneAt: 0, desc: t.desc(t.per * n), reward: t.reward, claimed: [] })) };
    for (const m of clan.members) { m.weekPts = 0; m.weekKey = wk; }
    ch = true;
  }
  if (clan.season !== sk) {
    if (clan.season) {
      clan.prevSeason = { key: clan.season, points: clan.points };
      clan.seasonClaim = { key: clan.season, claimed: [], rank: null };
    }
    clan.season = sk; clan.points = 0; ch = true;
  }
  return ch;
}
/** Önceki sezondaki sıra (puan eşitliğinde daha eski klan önde). */
async function prevRank(clan) {
  const key = clan.seasonClaim.key, mine = clan.prevSeason ? clan.prevSeason.points : 0;
  const all = await Clan.find({}); let rank = 1;
  for (const c of all) { if (String(c._id) === String(clan._id)) continue; const pts = c.season === key ? c.points : (c.prevSeason && c.prevSeason.key === key ? c.prevSeason.points : 0); if (pts > mine || (pts === mine && String(c._id) < String(clan._id))) rank++; }
  return rank;
}
/** Maç sonrası katkı. Tamamlanan görevlerin listesini döndürür. */
async function onMatch(clanId, userId, s) {
  const clan = await Clan.findById(clanId); if (!clan) return [];
  await ensure(clan);
  const mem = clan.members.find(m => String(m.user) === String(userId)); if (!mem) return [];
  const pts = (s.won ? 10 : 4) + Math.min(10, s.kills || 0);
  mem.points = (mem.points || 0) + pts; mem.weekPts = (mem.weekPts || 0) + pts; clan.points += pts;
  const add = { wins: s.won ? 1 : 0, matches: 1, kills: s.kills || 0, damage: s.damage || 0, goals: s.goals || 0 }, done = [];
  for (const q of clan.week.quests) {
    if (q.done) continue; q.progress = Math.min(q.target, q.progress + (add[q.type] || 0));
    if (q.progress >= q.target) { q.done = true; q.doneAt = Date.now(); done.push(q); }
  }
  clan.markModified('week'); clan.markModified('members');
  await clan.save(); return { done, pts };
}
function claimQuest(clan, user, qid) {
  const q = clan.week && clan.week.quests.find(x => x.qid === qid); if (!q) return { error: 'Görev bulunamadı.' };
  if (!q.done) return { error: 'Görev henüz tamamlanmadı.' };
  const mem = clan.members.find(m => String(m.user) === String(user._id)); if (!mem) return { error: 'Klan üyesi değilsin.' };
  if (new Date(mem.joinedAt).getTime() > q.doneAt) return { error: 'Bu görev sen katılmadan önce tamamlandı.' };
  if (q.claimed.includes(String(user._id))) return { error: 'Ödülü zaten aldın.' };
  q.claimed = [...q.claimed, String(user._id)]; clan.markModified('week');
  return { rewards: boxes.applyRewards(user, q.reward) };
}
async function claimSeason(clan, user) {
  const sc = clan.seasonClaim; if (!sc) return { error: 'Alınacak sezon ödülü yok.' };
  const mem = clan.members.find(m => String(m.user) === String(user._id)); if (!mem) return { error: 'Klan üyesi değilsin.' };
  if ((sc.claimed || []).includes(String(user._id))) return { error: 'Sezon ödülünü zaten aldın.' };
  if (sc.rank == null) sc.rank = await prevRank(clan);
  const tier = SEASON_REWARDS.find(t => sc.rank <= t.max); if (!tier) return { error: `Geçen sezon sıran #${sc.rank}: ödül yok.` };
  if (!(clan.prevSeason && clan.prevSeason.points > 0)) return { error: 'Geçen sezon puanı yok.' };
  sc.claimed = [...(sc.claimed || []), String(user._id)]; clan.seasonClaim = { ...sc }; clan.markModified('seasonClaim');
  return { rewards: boxes.applyRewards(user, tier.rewards), rank: sc.rank };
}
module.exports = { ensure, onMatch, claimQuest, claimSeason, prevRank, weekKeyOf, seasonKeyOf, weekEnd, seasonEnd, SEASON_REWARDS };
