'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../shared/constants');
const CH = require('../shared/characters');
const PH = require('../shared/physics');
const MAPS = require('../shared/maps');
const { Match } = require('../server/game/simulation');
const rewards = require('../server/game/rewards');
const quests = require('../server/game/quests');
const shop = require('../server/game/shop');

const P = (uid, team, bid = 'nisan', level = 1) => ({ uid: String(uid), name: 'p' + uid, team, bid, level });
function mk(mode, players, extra = {}) {
  const m = new Match(Object.assign({ id: 't', mode, players }, extra));
  return m;
}
function runMs(m, ms) { const n = Math.ceil(ms / (1000 / C.TICK_RATE)); for (let i = 0; i < n; i++) m.step(); }
function toPlay(m) { let g = 0; while (m.phase !== 'play' && g++ < 1000) m.step(); assert.equal(m.phase, 'play'); }
function place(p, x, y) { p.x = x; p.y = y; }

test('12 özgün karakter ve 6 sınıf tanımlı', () => {
  assert.ok(CH.CHARACTERS.length >= 12);
  assert.equal(new Set(CH.CHARACTERS.map(c => c.id)).size, CH.CHARACTERS.length);
  const classes = new Set(CH.CHARACTERS.map(c => c.cls));
  for (const c of ['Tank', 'Savaşçı', 'Keskin Nişancı', 'Suikastçı', 'Destek', 'Kontrol Uzmanı']) assert.ok(classes.has(c), c);
  for (const c of CH.CHARACTERS) { assert.ok(c.name && c.hp > 0 && c.speed > 0 && c.attack.dmg > 0 && c.attack.range > 0 && c.attack.cd > 0 && c.super.name && c.super.desc && C.RARITIES[c.rarity]); }
});

test('en az 10 arena + 5 Savaş Topu haritası; birbirinin kopyası değil; spawnlar yürünebilir', () => {
  const arena = MAPS.MAPS.filter(m => m.kind === 'arena'), ball = MAPS.MAPS.filter(m => m.kind === 'ball');
  assert.ok(arena.length >= 10 && ball.length >= 5);
  const sigs = new Set(MAPS.MAPS.map(m => m.tiles.join('')));
  assert.equal(sigs.size, MAPS.MAPS.length, 'haritalar benzersiz olmalı');
  for (const m of MAPS.MAPS) {
    for (const s of [...m.spawns.A, ...m.spawns.B, m.gem, m.ball]) assert.ok(!PH.blocksPlayer(PH.tileAt(m, Math.floor(s.x / 40), Math.floor(s.y / 40))), `${m.id} spawn engelli`);
    if (m.kind === 'ball') assert.ok(m.goals && m.goals.A && m.goals.B);
    const kinds = new Set(m.tiles); assert.ok(kinds.has(4) || kinds.has(3) || kinds.has(2), m.id + ' dekor/engel içermeli');
  }
});

test('hareket sunucuda hesaplanır: hız sınırı aşılamaz, sahte girdi kırpılır', () => {
  const m = mk('teambattle', [P(1, 'A'), P(2, 'B')]); toPlay(m);
  const a = m.players[0]; place(a, 300, 400); const x0 = a.x;
  m.setInput(a, { mx: 1000, my: 0, aim: 0, fire: false });   // sahte büyük değer
  runMs(m, 1000);
  const moved = a.x - x0; const max = CH.byId[a.bid].speed * 1.02;
  assert.ok(moved > 0 && moved <= max, `hareket ${moved} <= ${max}`);
  m.setInput(a, { mx: NaN, my: Infinity, aim: 'x', fire: 1 }); assert.ok(isFinite(a.input.mx) && isFinite(a.input.my) && isFinite(a.input.aim));
});

test('duvar çarpışması: oyuncu duvardan geçemez ve harita dışına çıkamaz', () => {
  const m = mk('teambattle', [P(1, 'A'), P(2, 'B')]); toPlay(m);
  const a = m.players[0]; place(a, 100, 400);
  m.setInput(a, { mx: -1, my: 0, aim: 0 }); runMs(m, 3000);
  assert.ok(a.x >= 40 + C.PLAYER_R - 0.5, 'sol duvara girmemeli: ' + a.x);
});

test('saldırı hasarı ve hasar hesaplama (sunucu)', () => {
  const m = mk('teambattle', [P(1, 'A', 'nisan'), P(2, 'B', 'granit')]); toPlay(m);
  const a = m.players[0], b = m.players[1]; place(a, 400, 400); place(b, 600, 400); b.spawnShieldUntil = 0;
  const hp0 = b.hp; m.setInput(a, { mx: 0, my: 0, aim: 0, dist: 200, fire: true }); runMs(m, 400);
  assert.equal(b.hp, hp0 - 1100, 'Nişan 1100 hasar vermeli');
  assert.ok(a.stats.damage === 1100 && a.sup > 0, 'süper dolumu başlamalı');
});

test('seviye bonusu can/hasarı ölçekler; kalkan hasarı azaltır', () => {
  const st1 = CH.stats('granit', 1), st11 = CH.stats('granit', 11);
  assert.ok(st11.hp > st1.hp * 1.4 && st11.hp < st1.hp * 1.6);
  const m = mk('teambattle', [P(1, 'A'), P(2, 'B')]); toPlay(m);
  const b = m.players[1]; b.spawnShieldUntil = 0; b.shieldUntil = m.time + 5000; b.shieldReduce = 0.5; const h = b.hp; m.damage(b, 1000, m.players[0]);
  assert.equal(b.hp, h - 500);
});

test('ölüm, süper yetenek ve yeniden doğma', () => {
  const m = mk('teambattle', [P(1, 'A', 'alev'), P(2, 'B')]); toPlay(m);
  const a = m.players[0], b = m.players[1]; b.spawnShieldUntil = 0; place(a, 400, 400); place(b, 450, 400);
  a.sup = 100; m.action(a, 'super', { aim: 0, dist: 100 });
  assert.equal(b.hp, b.maxHp - 1500); assert.ok(a.sup <= 100, 'süper kullanıldı; dolum hasarla yeniden başlar');
  a.sup = 50; assert.equal(m.action(a, 'super', {}), false, 'dolmamış süper kullanılamaz');
  b.hp = 5; m.damage(b, 100, a);
  assert.equal(b.alive, false); assert.equal(m.kills.A, 1);
  runMs(m, C.RESPAWN_MS + 200); assert.equal(b.alive, true); assert.equal(b.hp, b.maxHp);
});

test('çalıdaki düşman rakip snapshot\'ında gizlenir (wallhack engeli)', () => {
  const m = mk('teambattle', [P(1, 'A'), P(2, 'B')]); toPlay(m);
  let bush = null; for (let i = 0; i < m.map.tiles.length && !bush; i++) if (m.map.tiles[i] === 4) bush = { x: (i % m.map.w) * 40 + 20, y: Math.floor(i / m.map.w) * 40 + 20 };
  place(m.players[1], bush.x, bush.y); place(m.players[0], 1000 > bush.x ? bush.x + 400 : bush.x - 400, bush.y);
  m.players[1].revealUntil = 0;
  const sA = m.snapshot('A', []), sB = m.snapshot('B', []);
  assert.ok(!sA.p.some(p => p.i === 1), 'A takımı çalıdaki rakibi görmemeli');
  assert.ok(sB.p.some(p => p.i === 1));
  place(m.players[0], bush.x + 60, bush.y); assert.ok(m.snapshot('A', []).p.some(p => p.i === 1), 'yakındaki rakip açığa çıkar');
});

test('Savaş Topu: alma, taşıma, saldırı yasağı, atış, duvardan sekme', () => {
  const m = mk('brawlball', [P(1, 'A', 'alev'), P(2, 'B')], { mapId: 'stadyum_klasik' }); toPlay(m);
  const a = m.players[0], b = m.ball; place(a, 500, 360); b.x = 524; b.y = 360; b.vx = b.vy = 0;
  runMs(m, 100); assert.equal(b.carrier, 0); assert.ok(a.hasBall);
  const proj0 = m.projs.length; m.setInput(a, { mx: 0, my: 0, aim: 0, fire: true }); runMs(m, 300);
  assert.equal(m.projs.length, proj0, 'top taşıyan saldıramaz');
  m.setInput(a, { mx: 0, my: 0, aim: 0, fire: false });
  assert.ok(m.action(a, 'kick', { aim: 0 })); assert.equal(b.carrier, -1); assert.ok(b.vx > 800);
  // yukarı duvara doğru: sekme
  place(a, 700, 200); m.setInput(a, { mx: 0, my: 0, aim: -Math.PI / 2 }); b.x = 700; b.y = 120; b.vx = 0; b.vy = -600; b.noPickUntil = m.time + 1000; b.noPickPid = 0;
  runMs(m, 300); assert.ok(b.vy > 0, 'top duvardan sekmeli: vy=' + b.vy);
});

test('Savaş Topu: gol, skor, yeniden başlatma, ilk 2 gol kazanır', () => {
  const m = mk('brawlball', [P(1, 'A'), P(2, 'B')]); toPlay(m);
  const b = m.ball; const gB = m.map.goals.B;
  b.carrier = -1; b.x = gB.x0 + 20; b.y = (gB.y0 + gB.y1) / 2; b.vx = 100; b.vy = 0; b.lastTeam = 'A'; b.lastPid = 0;
  m.step(); assert.equal(m.goals.A, 1); assert.equal(m.phase, 'break');
  runMs(m, 3300);
  assert.equal(m.phase, 'countdown', 'yeniden başlama sayacı');
  assert.equal(Math.round(b.x), Math.round(m.map.ball.x)); assert.equal(Math.round(b.y), Math.round(m.map.ball.y));
  assert.equal(Math.round(m.players[0].x), Math.round(m.players[0].spawn.x));
  toPlay(m);
  b.x = gB.x0 + 20; b.y = (gB.y0 + gB.y1) / 2; b.vx = 100; b.lastTeam = 'A'; b.lastPid = 0;
  m.step(); assert.equal(m.over, true); assert.equal(m.result.winner, 'A'); assert.equal(m.result.score.A, 2);
  assert.equal(m.result.players[0].goals, 2);
});

test('Savaş Topu: süre bitince beraberlikte uzatma (altın gol) çalışır', () => {
  const m = mk('brawlball', [P(1, 'A'), P(2, 'B')]); toPlay(m);
  m.timeLeft = 10; runMs(m, 100);
  assert.equal(m.overtime, true); assert.ok(!m.over); toPlay(m);
  const gA = m.map.goals.A; m.ball.carrier = -1; m.ball.x = gA.x1 - 30; m.ball.y = (gA.y0 + gA.y1) / 2; m.ball.vx = -100; m.ball.lastTeam = 'B'; m.ball.lastPid = 1;
  m.step(); assert.ok(m.over); assert.equal(m.result.winner, 'B'); assert.equal(m.result.reason, 'golden');
});

test('Savaş Topu: top taşıyan hasar alırsa topu düşürür', () => {
  const m = mk('brawlball', [P(1, 'A'), P(2, 'B')]); toPlay(m);
  const a = m.players[0]; a.spawnShieldUntil = 0; m.ball.carrier = 0; a.hasBall = true;
  m.damage(a, 100, m.players[1]); assert.equal(m.ball.carrier, -1); assert.ok(!a.hasBall);
});

test('Elmas Kapmaca: toplama, ölünce düşürme, çifte alım yok', () => {
  const m = mk('gemgrab', [P(1, 'A'), P(2, 'B')]); toPlay(m);
  const a = m.players[0], b = m.players[1]; place(a, 300, 400); place(b, 300, 400);
  m.gemList.push({ id: 900, x: 300, y: 400, vx: 0, vy: 0 }); m.step();
  assert.equal(a.gems + b.gems, 1, 'aynı elmas iki oyuncuya verilmez'); assert.equal(m.gemList.filter(g => g.id === 900).length, 0);
  place(b, 900, 400); a.gems = 5; a.spawnShieldUntil = 0; m.damage(a, 1e6, b); assert.equal(a.gems, 0); assert.ok(m.gemList.length >= 5);
});
function gemSetup() { const m = mk('gemgrab', [P(1, 'A'), P(2, 'B')]); toPlay(m); place(m.players[0], 200, 200); place(m.players[1], 1000, 600); m.gemList.length = 0; m.gemTimer = -1e9; return [m, m.players[0], m.players[1]]; }
test('Elmas Kapmaca: 10 elmas 20 sn sayar, düşerse iptal, bitince kazanır', () => {
  const [m, a] = gemSetup(); a.gems = 10; m.step(); assert.ok(m.gemCd && m.gemCd.team === 'A'); assert.equal(Math.round(m.gemCd.left / 100), 200 - 0, 'yaklaşık 20 sn');
  a.gems = 9; m.step(); assert.equal(m.gemCd, null);
  a.gems = 10; runMs(m, 19500); assert.ok(!m.over); runMs(m, 1200); assert.ok(m.over); assert.equal(m.result.winner, 'A'); assert.equal(m.result.reason, 'gems');
});
test('Elmas Kapmaca: 10-10 kazanan yok; 11-10 lidere sayaç; eşitlik iptal; 12-11 yeniden başlar', () => {
  const [m, a, b] = gemSetup(); a.gems = 10; b.gems = 10; runMs(m, 22000);
  assert.ok(!m.over && m.gemCd === null, '10-10 otomatik kazanma yok');
  a.gems = 11; m.step(); assert.ok(m.gemCd && m.gemCd.team === 'A', '11-10 lider sayar');
  runMs(m, 5000); b.gems = 11; m.step(); assert.equal(m.gemCd, null, '11-11 iptal');
  a.gems = 12; m.step(); assert.ok(m.gemCd && m.gemCd.team === 'A' && m.gemCd.left > 19500, '12-11 20 sn baştan');
  b.gems = 13; m.step(); assert.ok(m.gemCd && m.gemCd.team === 'B', 'lider değişince karşı takım sayar');
});
test('Elmas Kapmaca: rezerv en fazla 29 elmas üretir, düşenler hakkı artırmaz', () => {
  const m = mk('gemgrab', [P(1, 'A'), P(2, 'B')]); toPlay(m); place(m.players[0], 100, 100); place(m.players[1], 1100, 700);
  runMs(m, 160000);
  assert.equal(m.gemsProduced, 29); const total = () => m.gemList.length + m.players[0].gems + m.players[1].gems;
  assert.ok(total() <= 29);
  const before = m.gemsProduced; m.players[0].gems = 3; m.players[0].spawnShieldUntil = 0; m.damage(m.players[0], 1e6, m.players[1]); runMs(m, 12000);
  assert.equal(m.gemsProduced, before);
});
test('Elmas Kapmaca: anlık görüntüde sayaç ve kalan üretim senkron', () => {
  const [m, a] = gemSetup(); a.gems = 10; m.step(); const s = m.snapshot('A', false);
  const s2 = m.snapshot('B', false); assert.deepEqual(s2.cd, s.cd); assert.deepEqual(s2.sc, s.sc); assert.equal(s2.gp, s.gp);
  if (s) { assert.ok(s.cd && s.cd.t === 0 && s.cd.l > 19000); assert.equal(typeof s.gp, 'number'); }
});

test('Takım Savaşı: skor sınırına ulaşan kazanır; Düello 2 tur; İkili Hayatta Kalma', () => {
  let m = mk('teambattle', [P(1, 'A'), P(2, 'B')]); toPlay(m);
  for (let i = 0; i < 10; i++) { const v = m.players[1]; if (!v.alive) { runMs(m, C.RESPAWN_MS + 50); } v.spawnShieldUntil = 0; m.damage(v, 1e6, m.players[0]); }
  assert.ok(m.over && m.result.winner === 'A' && m.result.score.A === 10);
  for (const [mode, ps] of [['duel', [P(1, 'A'), P(2, 'B')]], ['duosurvival', [P(1, 'A'), P(2, 'A'), P(3, 'B'), P(4, 'B')]]]) {
    m = mk(mode, ps); toPlay(m);
    for (let r = 0; r < 2; r++) { toPlay(m); for (const v of m.players.filter(p => p.team === 'B')) { v.spawnShieldUntil = 0; m.damage(v, 1e7, m.players[0]); } m.step(); if (!m.over) runMs(m, 2600); }
    assert.ok(m.over, mode + ' bitmeli'); assert.equal(m.result.winner, 'A'); assert.equal(m.result.score.A, 2);
  }
});

test('bağlantı kopması: süre dolunca oyuncu ayrılmış sayılır ve rakip kazanır', () => {
  const m = mk('teambattle', [P(1, 'A'), P(2, 'B')]); toPlay(m);
  const a = m.players[0]; a.connected = false; a.discAt = m.time;
  runMs(m, C.DISCONNECT_GRACE_MS - 1000); assert.ok(!a.left && !m.over);
  a.connected = true; runMs(m, 3000); assert.ok(!a.left, 'geri bağlanan oyuncu korunur');
  a.connected = false; a.discAt = m.time; runMs(m, C.DISCONNECT_GRACE_MS + 500);
  assert.ok(a.left && m.over && m.result.winner === 'B'); assert.equal(m.result.players[0].result, 'loss');
});

test('izleyici akışı gecikmelidir', () => {
  const m = mk('teambattle', [P(1, 'A'), P(2, 'B')]); toPlay(m);
  for (let i = 0; i < 240; i++) { m.step(); if (m.tick % 2 === 0) m.buildSnapshots(); }
  const frames = m.popSpectatorFrames();
  assert.ok(frames.length > 0 && frames.every(f => f.st <= m.time - C.SPECTATE_DELAY_MS));
});

test('kupa hesabı sunucuda: galibiyet +8, mağlubiyet kademeli, 0 altına inmez', () => {
  assert.equal(rewards.trophyDelta(0, 'win'), 8); assert.equal(rewards.trophyDelta(0, 'loss'), 0);
  assert.equal(rewards.trophyDelta(100, 'loss'), -2); assert.equal(rewards.trophyDelta(500, 'loss'), -6); assert.equal(rewards.trophyDelta(1000, 'loss'), -8);
  assert.equal(rewards.trophyDelta(500, 'draw'), 0);
  assert.equal(C.leagueFor(0).id, 'bronze'); assert.equal(C.leagueFor(2500).id, 'legend');
  assert.equal(rewards.levelFromXp(0).level, 1); assert.ok(rewards.levelFromXp(5000).level > 5);
});

test('görevler: üretim, ilerleme ve ödülün otomatik verilmesi', () => {
  const u = { quests: [], gold: 0, gems: 0, power: 0, chests: { small: 0, big: 0, legend: 0 } };
  quests.ensureQuests(u); assert.equal(u.quests.filter(q => q.period === 'daily').length, 3); assert.equal(u.quests.filter(q => q.period === 'weekly').length, 3);
  u.quests = [{ qid: 'x', period: 'daily', type: 'ball_goals', target: 2, desc: 'g', reward: { gold: 150, gems: 2 }, progress: 0, done: false, expiresAt: new Date(Date.now() + 1e6) }];
  assert.equal(quests.applyProgress(u, { won: false, damage: 0, kills: 0, goals: 1, bid: 'granit' }).length, 0);
  const done = quests.applyProgress(u, { won: true, damage: 0, kills: 0, goals: 1, bid: 'granit' });
  assert.equal(done.length, 1); assert.equal(u.gold, 150); assert.equal(u.gems, 2);
  assert.equal(quests.applyProgress(u, { goals: 5, bid: 'granit' }).length, 0, 'tekrar ödül verilmez');
});

test('mağaza fiyatları sunucu kataloğundan gelir', () => {
  const o = shop.dailyOffers(); assert.ok(o.length >= 5); assert.ok(o.every(x => x.price));
  assert.equal(shop.findOffer('gold_1').price.gems, 10); assert.equal(shop.findOffer('olmayan'), null);
  assert.deepEqual(shop.dailyOffers(new Date('2026-01-01')).map(x => x.sku), shop.dailyOffers(new Date('2026-01-01')).map(x => x.sku), 'aynı gün aynı teklifler');
});

test('simülasyon performansı: 6 oyunculu maç 1 dakika < 1 sn CPU', () => {
  const ps = [P(1, 'A', 'alev'), P(2, 'A', 'firtina'), P(3, 'A', 'sifa'), P(4, 'B', 'nisan'), P(5, 'B', 'golge'), P(6, 'B', 'mamut')];
  const m = mk('brawlball', ps); toPlay(m); ps.forEach((_, i) => m.setInput(m.players[i], { mx: Math.cos(i), my: Math.sin(i), aim: i, fire: true }));
  const t = process.hrtime.bigint(); for (let i = 0; i < 2400; i++) { m.step(); if (i % 2 === 0) m.buildSnapshots(); }
  const ms = Number(process.hrtime.bigint() - t) / 1e6; assert.ok(ms < 1000, 'süre ' + ms + 'ms');
});

// ---------------------------------------------------------------- yeni karakter mekanikleri
function duel(bidA, bidB) {
  const m = mk('duel', [P(1, 'A', bidA, 5), P(2, 'B', bidB, 5)], { mapId: 'cicek_vadisi', practice: true }); toPlay(m);
  const a = m.players[0], b = m.players[1]; place(a, 400, 400); place(b, 560, 400); return { m, a, b };
}
test('Rüzgâr süper: kendini hızlandırır, süre bitince normale döner', () => {
  const { m, a } = duel('ruzgar', 'granit'); a.sup = 100; m.action(a, 'super', { aim: 0 });
  assert.ok(a.hasteUntil > m.time && a.hasteMul > 1);
  const snap = m.snapshot('A'); assert.ok(snap.p.find(p => p.i === a.id).fl & 64, 'hız bayrağı');
  runMs(m, 4000); assert.ok(!(m.snapshot('A').p.find(p => p.i === a.id).fl & 64));
});
test('Şimşek süper: saldırı bekleme süresi kısalır', () => {
  const { m, a } = duel('simsek', 'granit'); a.sup = 100; m.action(a, 'super', { aim: 0 });
  assert.ok(a.rageUntil > m.time); m.setInput(a, { aim: 0, dist: 300, fire: true }); m.step();
  const cd = CH.byId.simsek.attack.cd; assert.ok(a.atkReadyAt - m.time <= cd / a.rageMul + 60, 'öfke bekleme süresini böler');
});
test('Robo mermisi ve süperi rakibi sersemletir', () => {
  const { m, a, b } = duel('robo', 'granit'); a.sup = 100; place(b, a.x + 80, a.y); m.action(a, 'super', { aim: 0 });
  assert.ok(b.stunUntil > m.time + 800, 'şok dalgası sersemletir');
});
test('Demirci süper: sersemletir ve duvara çarpmadan geriye iter, haritadan çıkarmaz', () => {
  const { m, a, b } = duel('demirci', 'granit'); a.sup = 100; place(b, a.x + 90, a.y); const x0 = b.x; m.action(a, 'super', { aim: 0 });
  assert.ok(b.x > x0 + 20, 'geri itildi'); assert.ok(b.stunUntil > m.time);
  const mp = m.map; place(b, 1.5 * 40 + 3, 400); place(a, 2.5 * 40 + 20, 400); a.sup = 100; m.action(a, 'super', { aim: Math.PI });
  assert.ok(b.x >= 40 + 13, 'duvara girmedi (x=' + b.x + ')');
});
test('Bilge şifa alanı müttefiki iyileştirir', () => {
  const m = mk('teambattle', [P(1, 'A', 'bilge', 5), P(2, 'A', 'granit', 5), P(3, 'B', 'granit', 5)], { mapId: 'cicek_vadisi', practice: true }); toPlay(m);
  const [a, ally, foe] = m.players; place(a, 400, 400); place(ally, 470, 400); place(foe, 1000, 600); ally.hp = 1000; a.sup = 100;
  m.action(a, 'super', { aim: 0, dist: 100 }); runMs(m, 1500); assert.ok(ally.hp > 1000, 'müttefik iyileşti: ' + ally.hp);
});
test('Hayalet süper: ışınlanır ve gizlenir, harita dışına çıkmaz', () => {
  const { m, a } = duel('hayalet', 'granit'); a.sup = 100; place(a, 40 * 1.5, 400); m.action(a, 'super', { aim: Math.PI });
  assert.ok(a.x > 40 && a.x < m.map.pw && PH.tileAt(m.map, Math.floor(a.x / 40), Math.floor(a.y / 40)) !== 1, 'duvara/dışarıya ışınlanmadı');
  assert.ok(a.stealthUntil > m.time);
});
test('Ejder süper: 18 delici mermi, duvarda biter', () => {
  const { m, a } = duel('ejder', 'granit'); a.sup = 100; m.action(a, 'super', { aim: 0 }); assert.ok(m.projs.length >= 18);
  runMs(m, 3000); assert.equal(m.projs.length, 0, 'tüm mermiler menzil/duvarda bitti');
});
test('tüm karakterlerin süperi her harita türünde çalışır ve durum bozulmaz (duman testi)', () => {
  for (const ch of CH.CHARACTERS) {
    const m = mk('teambattle', [P(1, 'A', ch.id, 11), P(2, 'B', 'granit', 11)], { mapId: 'lav_cukuru', practice: true }); toPlay(m);
    const [a, b] = m.players; place(a, 300, 360); place(b, 420, 360); a.sup = 100;
    assert.doesNotThrow(() => { m.action(a, 'super', { aim: 0, dist: 120 }); runMs(m, 1200); }, ch.id);
    for (const p of m.players) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.hp), ch.id);
  }
});

test('sezon karakteri (Aurora) kutu/mağaza havuzunda çıkmaz; yalnızca Geçiş ile kazanılır, savaşta çalışır', () => {
  const CHm = require('../shared/characters'), boxes = require('../server/game/boxes');
  assert.equal(CHm.byId.aurora.season, 1);
  const u = { gold: 0, gems: 0, power: 0, brawlers: [], ownedSkins: [], ownedIcons: [], cosmetics: [], chests: {}, brawler(id) { return this.brawlers.find(b => b.id === id); } };
  for (let i = 0; i < 400; i++) { const r = boxes.openBox(u, 'legend'); for (const x of r) { assert.ok(!(x.kind === 'char' && x.id === 'aurora'), 'kutudan çıkmamalı'); assert.ok(!(x.kind === 'skin' && CHm.skinById[x.id] && CHm.skinById[x.id].passOnly)); } }
  const so = shop.slotOffers({ _id: 'x', brawler: () => null, ownedSkins: [] }, 5).filter(o => o.section === 'char'); assert.ok(so.every(o => o.charId !== 'aurora'));
  assert.equal(shop.findOffer('char:aurora'), null);
  const m = mk('teambattle', [P(1, 'A', 'aurora'), P(2, 'B', 'granit')], { mapId: 'cicek_vadisi', practice: true }); toPlay(m); const a = m.players[0], b = m.players[1]; place(a, 300, 400); place(b, 420, 400); b.spawnShieldUntil = 0; a.spawnShieldUntil = 0;
  m.setInput(a, { mx: 0, my: 0, aim: 0, fire: true }); runMs(m, 1500); assert.ok(b.hp < b.maxHp, 'Aurora saldırısı hasar verir'); a.sup = 100; m.useSuper(a); assert.equal(a.stats.supers, 1);
});
test('asist ve süper sayacı maç sonucunda raporlanır', () => {
  const m = mk('teambattle', [P(1, 'A'), P(2, 'A'), P(3, 'B')], { mapId: 'cicek_vadisi', practice: true }); toPlay(m); const [a, c, v] = m.players; v.spawnShieldUntil = 0; a.spawnShieldUntil = 0; c.spawnShieldUntil = 0;
  m.damage(v, 100, c); m.damage(v, 1e6, a); assert.equal(a.stats.kills, 1); assert.equal(c.stats.assists, 1);
});

test('eski hesap (cosmetics/ownedIcons/chests/pass.claimed alanı eksik): Geçiş ödülü 500 vermez', () => {
  const boxes = require('../server/game/boxes'), PS = require('../server/game/pass'), P = require('../shared/pass');
  const u = { gems: 0, gold: 0, power: 0, pass: { season: P.seasonAt().n, xp: 30 * P.TIER_XP, level: 2, autoTo: 0 } };   // claimed + cosmetics yok
  assert.doesNotThrow(() => PS.ensureSeason(u));
  const out = boxes.applyRewards(u, [{ t: 'cos', v: 'frame:legend' }, { t: 'icon', v: '🌌' }, { t: 'box', v: 'small' }]);
  assert.equal(out.length, 3); assert.deepEqual(u.cosmetics, ['frame:legend']); assert.equal(u.chests.small, 1);
  const r = PS.claim(u, 'plus', 5); assert.ok(!r.error, r.error); assert.deepEqual(u.pass.claimed.plus, [5]);
});
