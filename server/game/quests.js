'use strict';
/* Görev şablonları, üretim ve ilerleme. */
const CH = require('../../shared/characters');

const DAILY = [
  { type: 'win_matches', target: 2, desc: '2 maç kazan', reward: { gold: 300, gems: 3 } },
  { type: 'play_matches', target: 3, desc: '3 maç oyna', reward: { gold: 200, power: 25 } },
  { type: 'deal_damage', target: 12000, desc: '12.000 hasar ver', reward: { power: 45, gold: 100 } },
  { type: 'kills', target: 5, desc: '5 rakip yen', reward: { gold: 250, gems: 2 } },
  { type: 'ball_goals', target: 2, desc: 'Savaş Topu\'nda 2 gol at', reward: { gold: 350, gems: 4 } },
  { type: 'play_class', cls: 'Tank', target: 2, desc: 'Tank sınıfı karakterle 2 maç oyna', reward: { gold: 250, power: 20 } },
  { type: 'play_class', cls: 'Keskin Nişancı', target: 2, desc: 'Keskin Nişancı ile 2 maç oyna', reward: { gold: 250, power: 20 } },
  { type: 'play_class', cls: 'Destek', target: 2, desc: 'Destek sınıfı ile 2 maç oyna', reward: { gold: 250, power: 20 } }
];
const WEEKLY = [
  { type: 'win_matches', target: 10, desc: 'Bu hafta 10 maç kazan', reward: { gems: 40, power: 120, chest: 'big' } },
  { type: 'ball_goals', target: 8, desc: 'Savaş Topu\'nda 8 gol at', reward: { gems: 25, gold: 900 } },
  { type: 'play_matches', target: 25, desc: '25 maç oyna', reward: { chest: 'big', gold: 600 } },
  { type: 'kills', target: 40, desc: '40 rakip yen', reward: { gold: 1500, gems: 20 } },
  { type: 'deal_damage', target: 100000, desc: '100.000 hasar ver', reward: { gems: 25, power: 150 } },
  { type: 'play_class', cls: 'Suikastçı', target: 5, desc: 'Suikastçı ile 5 maç oyna', reward: { gold: 1000, chest: 'small' } }
];

const startOfDay = d => { const x = new Date(d); x.setUTCHours(0, 0, 0, 0); return x; };
const endOfDay = d => new Date(startOfDay(d).getTime() + 86400000);
const endOfWeek = d => { const s = startOfDay(d); const dow = (s.getUTCDay() + 6) % 7; return new Date(s.getTime() + (7 - dow) * 86400000); };
function pick(list, n) {
  const a = list.slice(); const out = [];
  while (out.length < n && a.length) out.push(a.splice(Math.floor(Math.random() * a.length), 1)[0]);
  return out;
}
const mk = (tpl, period, exp, i) => ({ qid: period[0] + Date.now().toString(36) + i, period, type: tpl.type, cls: tpl.cls || null, target: tpl.target, desc: tpl.desc, reward: tpl.reward, progress: 0, done: false, expiresAt: exp });

/** Süresi dolanları siler, eksikleri üretir. Değişiklik olduysa true. */
function ensureQuests(user, now = new Date()) {
  let changed = false;
  const before = user.quests.length;
  user.quests = user.quests.filter(q => q.expiresAt > now);
  if (user.quests.length !== before) changed = true;
  if (!user.quests.some(q => q.period === 'daily')) { pick(DAILY, 3).forEach((t, i) => user.quests.push(mk(t, 'daily', endOfDay(now), i))); changed = true; }
  if (!user.quests.some(q => q.period === 'weekly')) { pick(WEEKLY, 3).forEach((t, i) => user.quests.push(mk(t, 'weekly', endOfWeek(now), i))); changed = true; }
  return changed;
}

/** Maç sonrası ilerleme. Tamamlananların ödülünü otomatik verir. Tamamlanan görev listesini döndürür. */
function applyProgress(user, s) {
  const done = [];
  const cls = CH.byId[s.bid] ? CH.byId[s.bid].cls : null;
  for (const q of user.quests) {
    if (q.done) continue;
    let add = 0;
    switch (q.type) {
      case 'win_matches': add = s.won ? 1 : 0; break;
      case 'play_matches': add = 1; break;
      case 'deal_damage': add = s.damage; break;
      case 'kills': add = s.kills; break;
      case 'ball_goals': add = s.goals; break;
      case 'play_class': add = q.cls === cls ? 1 : 0; break;
    }
    if (!add) continue;
    q.progress = Math.min(q.target, q.progress + add);
    if (q.progress >= q.target) {
      q.done = true;
      const r = q.reward || {};
      if (r.gold) user.gold += r.gold;
      if (r.gems) user.gems += r.gems;
      if (r.power) user.power += r.power;
      if (r.chest) user.chests[r.chest] = (user.chests[r.chest] || 0) + 1;
      done.push({ desc: q.desc, reward: r });
    }
  }
  return done;
}
module.exports = { ensureQuests, applyProgress };
