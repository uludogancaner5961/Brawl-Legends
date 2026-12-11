'use strict';
/* Karakter görevleri: yalnızca gerçek maç olaylarıyla (sunucu istatistikleri) ilerler; pasif "giriş yap" görevi yoktur.
   Her sahip olunan karakterde aynı anda 3 görev aktiftir; biri bitince ödülü verilir ve (bir üst hedefle) yeni görev açılır. */
const CH = require('../../shared/characters');
const boxes = require('./boxes');

const TPL = {
  win_matches: { desc: n => `${n} maç kazan`, base: 3, reward: t => ({ gold: 400 + t * 200, power: 150 + t * 100 }) },
  kills: { desc: n => `${n} rakip yen`, base: 10, reward: t => ({ gold: 300 + t * 150, gems: 2 + t }) },
  deal_damage: { desc: n => `${n.toLocaleString('tr-TR')} hasar ver`, base: 5000, reward: t => ({ power: 300 + t * 150, gold: 200 }) },
  supers: { desc: n => `${n} süper kullan`, base: 3, reward: t => ({ gold: 250 + t * 100, chest: 'small' }) },
  survive: { desc: n => `${n} maçı hayatta bitir (Düello/Takım Savaşı/İkili Hayatta Kalma)`, base: 2, reward: t => ({ gems: 4 + t * 2, power: 200 }) },
  assists: { desc: n => `${n} asist yap`, base: 5, reward: t => ({ gold: 350 + t * 150, gems: 2 }) },
  goals: { desc: n => `Savaş Topu'nda ${n} gol at`, base: 2, reward: t => ({ gold: 450 + t * 200, power: 200 }) },
  gems: { desc: n => `Elmas Kapmaca'da ${n} elmas topla`, base: 15, reward: t => ({ gems: 5 + t * 2, gold: 300 }) },
  play_matches: { desc: n => `${n} maç tamamla`, base: 3, reward: t => ({ gold: 300 + t * 100, power: 100, chest: t >= 1 ? 'big' : undefined }) }
};
const ORDER = Object.keys(TPL);
const targetFor = (tpl, n) => Math.round(TPL[tpl].base * (1 + 0.6 * n));
const toRewards = r => { const out = []; if (r.gold) out.push({ t: 'gold', v: r.gold }); if (r.power) out.push({ t: 'power', v: r.power }); if (r.gems) out.push({ t: 'gems', v: r.gems }); if (r.chest) out.push({ t: 'box', v: r.chest, n: 1 }); if (r.cos) out.push({ t: 'cos', v: r.cos }); return out; };
const doneMap = u => (u.cquestDone && typeof u.cquestDone === 'object') ? u.cquestDone : (u.cquestDone = {});

function make(u, cid, tpl) {
  const n = doneMap(u)[cid + '.' + tpl] || 0;
  const target = targetFor(tpl, n), r = TPL[tpl].reward(n);
  if (n >= 2 && tpl === 'win_matches') r.cos = 'frame:gold';   // ileri seviye kozmetik ödül
  return { qid: cid + '.' + tpl + '.' + n, cid, tpl, tier: n, target, progress: 0, desc: TPL[tpl].desc(target), reward: r };
}
/** Sahip olunan her karakterde 3 aktif görev olacak şekilde tamamlar. Değişirse true. */
function ensure(u) {
  let changed = false; u.cquests = Array.isArray(u.cquests) ? u.cquests : [];
  const valid = new Set(u.brawlers.map(b => b.id));
  const kept = u.cquests.filter(q => valid.has(q.cid) && TPL[q.tpl]); if (kept.length !== u.cquests.length) { u.cquests = kept; changed = true; }
  for (const b of u.brawlers) {
    const mine = u.cquests.filter(q => q.cid === b.id), have = new Set(mine.map(q => q.tpl));
    if (mine.length >= 3) continue;
    // karaktere göre sabit başlangıç sırası: farklı karakterler farklı görevlerle başlar
    let start = 0; for (const ch of b.id) start = (start * 31 + ch.charCodeAt(0)) % ORDER.length;
    for (let i = 0; i < ORDER.length && mine.length < 3; i++) {
      const tpl = ORDER[(start + i) % ORDER.length]; if (have.has(tpl)) continue;
      const q = make(u, b.id, tpl); u.cquests.push(q); mine.push(q); have.add(tpl); changed = true;
    }
  }
  return changed;
}
/** Maç sonu ilerleme. s: {bid, won, kills, damage, supers, assists, goals, gems, survived, modeId}. Biten görevlerin ödülünü verir. */
function applyMatch(u, s) {
  ensure(u); const done = [];
  const surviveMode = ['duel', 'teambattle', 'duosurvival'].includes(s.modeId);
  const add = { win_matches: s.won ? 1 : 0, kills: s.kills, deal_damage: s.damage, supers: s.supers, survive: surviveMode && s.survived ? 1 : 0, assists: s.assists, goals: s.modeId === 'brawlball' ? s.goals : 0, gems: s.modeId === 'gemgrab' ? s.gems : 0, play_matches: 1 };
  const next = [];
  for (const q of u.cquests) {
    if (q.cid !== s.bid) { next.push(q); continue; }
    q.progress = Math.min(q.target, q.progress + (add[q.tpl] || 0));
    if (q.progress < q.target) { next.push(q); continue; }
    const rewards = boxes.applyRewards(u, toRewards(q.reward));
    doneMap(u)[q.cid + '.' + q.tpl] = (doneMap(u)[q.cid + '.' + q.tpl] || 0) + 1;
    done.push({ cid: q.cid, desc: q.desc, reward: q.reward, rewards });
  }
  u.cquests = next; ensure(u);
  return done;
}
const view = (u, cid) => u.cquests.filter(q => !cid || q.cid === cid).map(q => ({ qid: q.qid, cid: q.cid, desc: q.desc, progress: q.progress, target: q.target, reward: q.reward, tier: q.tier }));
module.exports = { ensure, applyMatch, view, TPL };
