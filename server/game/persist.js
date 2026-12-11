'use strict';
/* Maç sonucunu veritabanına (SQLite) kaydeder; kupa/XP/altın/görev/sandık hesaplarını sunucuda yapar. */
const User = require('../models/User');
const MatchModel = require('../models/Match');
const Clan = require('../models/Clan');
const C = require('../../shared/constants');
const { trophyDelta, levelFromXp, baseRewards, boxDrop } = require('./rewards');
const { ensureQuests, applyProgress } = require('./quests');
const cq = require('./cquests');
const pass = require('./pass');
const clanLogic = require('./clanlogic');

async function updateUser(m, pr, meta, counts) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const user = await User.findById(pr.uid);
      if (!user) return null;
      const b = user.brawler(pr.bid);
      const out = { result: pr.result, trophyDelta: 0, xp: 0, gold: 0, power: 0, chest: null, levelUp: false, quests: [], brawlerTrophies: b ? b.trophies : 0 };
      if (!b) return out;
      if (counts) {
        const delta = (m.ranked && !meta.friendly) ? trophyDelta(b.trophies, pr.result) : 0;
        b.trophies = Math.max(0, b.trophies + delta); b.highest = Math.max(b.highest, b.trophies);
        if (pr.result === 'win') b.wins++;
        user.recalcTrophies();
        out.trophyDelta = delta; out.brawlerTrophies = b.trophies;
        if (pr.result === 'win') user.wins++; else if (pr.result === 'loss') user.losses++; else user.draws++;
        const base = pr.left ? { xp: 0, gold: 0, power: 0 } : baseRewards(pr.result, meta.friendly);
        const oldLevel = levelFromXp(user.xp).level;
        user.xp += base.xp; user.gold += base.gold; user.power += base.power;
        out.xp = base.xp; out.gold = base.gold; out.power = base.power;
        out.levelUp = levelFromXp(user.xp).level > oldLevel; user.level = levelFromXp(user.xp).level;
        if (!pr.left && !meta.friendly) {
          const box = boxDrop(pr.result);
          if (box) { user.chests[box] = (user.chests[box] || 0) + 1; out.chest = box; }
        }
        user.stats.matches++; user.stats.kills += pr.kills; user.stats.damage += pr.damage; user.stats.goals += pr.goals;
        ensureQuests(user);
        out.quests = applyProgress(user, { won: pr.result === 'win', damage: pr.damage, kills: pr.kills, goals: pr.goals, bid: pr.bid });
        out.cquests = cq.applyMatch(user, { bid: pr.bid, won: pr.result === 'win', kills: pr.kills, damage: pr.damage, supers: pr.supers || 0, assists: pr.assists || 0, goals: pr.goals, gems: pr.gems || 0, survived: !!pr.survived, modeId: m.modeId });
        // Efsane Geçişi XP: maç sonucu + kupa + biten görevler
        const px = pass.matchXp(pr.result, delta) + out.quests.length * 60 + out.cquests.length * 50;
        const pxr = pass.addXp(user, pr.left ? 0 : px); out.pass = { xp: pxr.gained, tierUp: pxr.tierUp, tier: pxr.tier };
        if (user.clan && delta) await Clan.updateOne({ _id: user.clan }, { $inc: { trophies: delta } });
        if (user.clan && !pr.left && !meta.friendly) { try { const r = await clanLogic.onMatch(user.clan, user._id, { won: pr.result === 'win', kills: pr.kills, damage: pr.damage, goals: pr.goals }); out.clan = r && r.pts ? { pts: r.pts, done: (r.done || []).map(q => q.desc) } : null; } catch (e) { console.error('[persist] klan katkısı', e.message); } }
      }
      user.peakTrophies = Math.max(user.peakTrophies || 0, user.trophies);
      user.markModified('brawlers');
      await user.save();
      return out;
    } catch (e) {
      if (e.name === 'VersionError' && attempt < 2) continue;
      throw e;
    }
  }
}

/** @returns Map uid -> sonuç yükü */
async function finalizeMatch(m, meta) {
  const r = m.result;
  const out = new Map();
  const counts = !m.practice && r.reason !== 'abandoned' && r.duration >= (process.env.MIN_MATCH_SECONDS !== undefined ? Number(process.env.MIN_MATCH_SECONDS) : 15);
  for (const pr of r.players) {
    let o = { result: pr.result, trophyDelta: 0, xp: 0, gold: 0, power: 0, chest: null, levelUp: false, quests: [] };
    if (!m.practice) {
      try { o = (await updateUser(m, pr, meta, counts)) || o; } catch (e) { console.error('[persist] kullanıcı güncellenemedi', pr.uid, e.message); }
    }
    out.set(pr.uid, o);
  }
  if (!m.practice) {
    try {
      await MatchModel.create({
        matchId: String(m.id), mode: m.modeId, mapId: m.map.id, ranked: m.ranked && !meta.friendly, practice: false, winner: r.winner, reason: r.reason, score: r.score, duration: r.duration,
        players: r.players.map(p => ({ user: p.uid, username: p.name, team: p.team, brawler: p.bid, kills: p.kills, deaths: p.deaths, damage: p.damage, goals: p.goals, result: p.result, left: p.left, trophyDelta: (out.get(p.uid) || {}).trophyDelta || 0 }))
      });
    } catch (e) { console.error('[persist] maç kaydedilemedi', e.message); }
  }
  return out;
}
module.exports = { finalizeMatch };
