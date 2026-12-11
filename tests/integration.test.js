'use strict';
/* Gerçek Socket.IO istemcileri + gerçek SQLite veritabanı ile uçtan uca testler. */
const test = require('node:test');
const assert = require('node:assert/strict');
const os = require('os');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { io: ioc } = require('socket.io-client');
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });

process.env.JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(16).toString('hex');
process.env.AUTH_RATE_MAX = '5000'; process.env.API_RATE_MAX = '100000'; process.env.MM_PARTIAL_AFTER_MS = '1500'; process.env.MIN_MATCH_SECONDS = '1';

const tmpDir = path.join(os.tmpdir(), 'bl-test-' + crypto.randomBytes(4).toString('hex'));
const TEST_PG = process.env.TEST_DATABASE_URL || '';   // boşsa yerel SQLite; .env'deki DATABASE_URL'ye ASLA bağlanılmaz
if (TEST_PG) process.env.ALLOW_DB_DROP = '1';
const startOpts = () => ({ dataDir: tmpDir, port: 0, databaseUrl: TEST_PG });

const C = require('../shared/constants');
const { runMigrations } = require('../server/migrations');
const ctx = require('../server/context');
const User = require('../server/models/User');
let srv, base, up = false;
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function http(path, body, token, method) {
  const r = await fetch(base + '/api' + path, { method: method || (body ? 'POST' : 'GET'), headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, body: await r.json().catch(() => ({})) };
}
let uidc = 0;
async function reg(prefix = 'u') { const n = prefix + (++uidc) + Math.floor(Math.random() * 1e4); const r = await http('/auth/register', { username: n, email: n + '@test.com', password: 'secret12' }); assert.equal(r.status, 200, JSON.stringify(r.body)); return { name: n, token: r.body.token, id: r.body.user.id, user: r.body.user }; }
function client(token) {
  return new Promise((resolve, reject) => {
    const s = ioc(base, { auth: { token }, transports: ['websocket'], reconnection: false, forceNew: true });
    s.log = []; s.onAny((e, d) => { s.log.push([e, d]); });
    s.on('connect', () => resolve(s)); s.on('connect_error', e => reject(e));
  });
}
const emit = (s, e, d) => new Promise((res, rej) => s.timeout(5000).emit(e, d || {}, (err, r) => err ? rej(err) : r && r.ok === false ? rej(new Error(r.error)) : res(r)));
function waitEvt(s, evt, pred, ms = 15000) {
  return new Promise((res, rej) => {
    const hit = s.log.find(([e, d]) => e === evt && (!pred || pred(d))); if (hit) return res(hit[1]);
    const t = setTimeout(() => { s.offAny(h); rej(new Error('Zaman aşımı: ' + evt)); }, ms);
    const h = (e, d) => { if (e === evt && (!pred || pred(d))) { clearTimeout(t); s.offAny(h); res(d); } }; s.onAny(h);
  });
}
const entryOf = uid => ctx.manager.entryOf(uid);
async function waitPlay(uid) { for (let i = 0; i < 400; i++) { const e = entryOf(uid); if (e && e.m.phase === 'play') return e.m; await sleep(50); } throw new Error('maç play fazına geçmedi'); }
async function startMatch(mode, n, prefix) {
  const us = []; for (let i = 0; i < n; i++) us.push(await reg(prefix + i + '_'));
  const ss = []; for (const u of us) ss.push(await client(u.token));
  for (const s of ss) await emit(s, 'queue:join', { mode, bid: 'nisan' });
  await Promise.all(ss.map(s => waitEvt(s, 'match:start')));
  const m = await waitPlay(us[0].id);
  return { us, ss, m };
}
const cleanup = (...ss) => ss.flat().forEach(s => s && s.disconnect());
const skip = { skip: undefined };

test.before(async () => {
  up = true;
  srv = await require('../server/server').start(startOpts()); base = 'http://127.0.0.1:' + srv.port;
});
test.after(async () => { if (!up) return; try { await require('../server/db').dropDatabase(); } catch (e) {} await srv.stop(); try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch (e) {} });
const T = (name, fn) => test(name, { timeout: 120000 }, async t => { if (!up) return t.skip('DB yok'); await fn(t); });

T('Veritabanı (SQLite) bağlantı testi: sağlık ucu db=true, karakter kataloğu kaydedildi', async () => {
  const r = await http('/health'); assert.equal(r.body.db, true);
  assert.equal(await require('../server/models/Character').countDocuments(), C.CHARACTER_COUNT || require('../shared/characters').CHARACTERS.length);
});

T('kayıt testi: doğrulama, çiftleri engelleme, şifre bcrypt ile saklanır', async () => {
  const a = await reg('kayit');
  assert.equal(a.user.gold, C.START.gold + C.GIFT2.gold); assert.equal(a.user.brawlers.length, 4);
  const doc = await User.findById(a.id); assert.match(doc.passwordHash, /^\$2[aby]\$/); assert.notEqual(doc.passwordHash, 'secret12');
  assert.equal((await http('/auth/register', { username: a.name.toUpperCase(), email: 'x' + a.name + '@t.com', password: 'secret12' })).status, 409);
  assert.equal((await http('/auth/register', { username: 'ab', email: 'a@b.com', password: 'secret12' })).status, 400);
  assert.equal((await http('/auth/register', { username: 'okname', email: 'bad', password: 'secret12' })).status, 400);
  assert.equal((await http('/auth/register', { username: 'okname2', email: 'o@b.com', password: '123' })).status, 400);
  assert.equal((await http('/auth/register', { username: { $ne: 1 }, email: 'o@b.com', password: 'secret12' })).status, 400, 'NoSQL enjeksiyonu reddedilmeli');
});

T('giriş testi: kullanıcı adı / e-posta ile giriş, yanlış şifre ve token zorunluluğu', async () => {
  const a = await reg('giris');
  assert.equal((await http('/auth/login', { login: a.name, password: 'secret12' })).status, 200);
  assert.equal((await http('/auth/login', { login: a.name + '@test.com', password: 'secret12' })).status, 200);
  assert.equal((await http('/auth/login', { login: a.name, password: 'yanlis!!' })).status, 401);
  assert.equal((await http('/auth/login', { login: 'yokboyle', password: 'secret12' })).status, 401);
  assert.equal((await http('/profile/brawlers')).status, 401); assert.equal((await http('/profile/brawlers', null, 'sahte.token.x')).status, 401);
});

T('socket bağlantı testi: geçersiz token reddedilir, geçerli token bağlanır', async () => {
  await assert.rejects(client('sahte'), /auth/); await assert.rejects(client(''), /auth/);
  const a = await reg('sock'); const s = await client(a.token); await waitEvt(s, 'ready'); assert.ok(ctx.presence.has(a.id)); s.disconnect();
});

T('sahip olunmayan karakter ile eşleşme/oda reddedilir', async () => {
  const a = await reg('own'); const s = await client(a.token);
  await assert.rejects(emit(s, 'queue:join', { mode: 'duel', bid: 'dondurucu' }), /sahip değilsin/);
  await assert.rejects(emit(s, 'practice:start', { mode: 'duel', bid: 'golge' }), /sahip değilsin/); s.disconnect();
});

T('1v1 Düello: eşleştirme, sunucu hareketi, hasar, kupa kaydı (SQLite)', async () => {
  const { us, ss, m } = await startMatch('duel', 2, 'duel');
  assert.equal(m.players.length, 2); assert.notEqual(m.players[0].team, m.players[1].team); assert.equal(m.ranked, true);
  const p0 = m.playerByUid(us[0].id), p1 = m.playerByUid(us[1].id);
  // hareket: sahte büyük değerle hız sınırı aşılamaz
  const x0 = p0.x; ss[0].emit('g:in', { seq: 1, mx: 999, my: 0, aim: 0, dist: 100, fire: false }); await sleep(500);
  const dx = Math.abs(p0.x - x0) + Math.abs(0); assert.ok(dx > 20 && dx <= p0.speed * 0.6, 'hız sınırı: ' + dx);
  ss[0].emit('g:in', { seq: 2, mx: 0, my: 0, aim: 0, fire: false });
  // hasar: p1'i p0'ın önüne al, ateş et
  const same = p0.team; let kills = 0;
  for (let round = 0; round < 2; round++) {
    await waitPlay(us[0].id);
    const a = m.players.find(p => p.team === 'A'), b = m.players.find(p => p.team === 'B');
    a.x = 400; a.y = 360; b.x = 600; b.y = 360; b.hp = 900; b.spawnShieldUntil = 0; a.spawnShieldUntil = 0;
    const attacker = us.find(u => u.id === a.uid); const sock = ss[us.indexOf(attacker)];
    sock.emit('g:in', { seq: 10 + round, mx: 0, my: 0, aim: 0, dist: 200, fire: true });
    await sleep(600); sock.emit('g:in', { seq: 20 + round, mx: 0, my: 0, aim: 0, fire: false });
    assert.equal(b.alive, false, 'rakip ölmeli (tur ' + (round + 1) + ')');
    if (round === 0) await sleep(5600);
  }
  const res = await Promise.all(ss.map(s => waitEvt(s, 'match:result', null, 20000)));
  const winner = res.find(r => r.mine.result === 'win'), loser = res.find(r => r.mine.result === 'loss');
  assert.ok(winner && loser); assert.equal(winner.mine.trophyDelta, 8); assert.equal(loser.mine.trophyDelta, 0);
  const wDoc = await User.findOne({ _id: us[res.indexOf(winner)].id });
  assert.ok(winner.mine.pass && winner.mine.pass.xp >= 45 + 16, 'kazanan Geçiş XP aldı'); assert.ok(loser.mine.pass.xp >= 25 && loser.mine.pass.xp < winner.mine.pass.xp);
  assert.equal((await User.findById(us[res.indexOf(winner)].id)).pass.xp, winner.mine.pass.xp);
  assert.equal(wDoc.trophies, 8); assert.equal(wDoc.wins, 1); assert.equal(wDoc.brawler('nisan').trophies, 8); assert.ok(wDoc.xp > 0 && wDoc.gold > C.START.gold);
  assert.equal(await require('../server/models/Match').countDocuments({ mode: 'duel', winner: { $in: ['A', 'B'] } }) >= 1, true);
  cleanup(ss);
});

T('3v3 Savaş Topu: 6 oyuncu eşleşir, takımlar dengeli; gol, yeniden başlatma, maç sonucu', async () => {
  const { us, ss, m } = await startMatch('brawlball', 6, 'ball');
  assert.equal(m.players.length, 6); assert.equal(m.teamBy.A.length, 3); assert.equal(m.teamBy.B.length, 3); assert.ok(m.ranked);
  const start = await waitEvt(ss[0], 'match:start'); assert.equal(start.mode, 'brawlball'); assert.equal(start.players.length, 6);
  // sunucu topu: oyuncu topu alır ve atar
  // harita her maçta rastgele: üstünde 7 ardışık boş zemin karosu olan bir şerit bul (kaya/su/çalı olmayan)
  let lane = null; for (let ty = 2; ty < m.map.h - 2 && !lane; ty++) for (let tx = 4; tx + 7 < m.map.w - 4 && !lane; tx++) { let free = true; for (let k = 0; k < 7; k++) if (m.map.tiles[ty * m.map.w + tx + k] !== 0) free = false; if (free) lane = { x: tx * 40 + 20, y: ty * 40 + 20 }; }
  assert.ok(lane, 'boş şerit bulunmalı');
  const a = m.teamBy.A[0]; a.x = lane.x; a.y = lane.y; m.ball.x = lane.x + 24; m.ball.y = lane.y; m.ball.vx = m.ball.vy = 0; m.ball.carrier = -1; m.ball.noPickUntil = 0;
  for (let i = 0; i < 30 && m.ball.carrier < 0; i++) await sleep(40);
  assert.equal(m.ball.carrier, a.id, 'top alınmalı');
  const sock = ss[us.findIndex(u => u.id === a.uid)];
  sock.emit('g:act', { type: 'kick', aim: 0, dist: 100 }); await sleep(250); assert.ok(m.ball.vx > 100 || m.ball.x > lane.x + 60, 'top atılmalı');
  // gol 1
  const gB = m.map.goals.B; const goal = async () => { m.ball.carrier = -1; m.teamBy.A.forEach(p => { p.hasBall = false; }); m.ball.x = gB.x0 + 20; m.ball.y = (gB.y0 + gB.y1) / 2; m.ball.vx = 50; m.ball.vy = 0; m.ball.lastTeam = 'A'; m.ball.lastPid = a.id; };
  await goal(); const ev = await waitEvt(ss[0], 'g:s', s => (s.ev || []).some(e => e.e === 'goal')); assert.equal(m.goals.A, 1);
  await sleep(3400);
  assert.equal(Math.round(m.ball.x), Math.round(m.map.ball.x), 'top ortaya'); assert.equal(m.phase, 'countdown');
  assert.equal(Math.round(m.teamBy.A[1].x), Math.round(m.teamBy.A[1].spawn.x), 'oyuncular başlangıçta');
  await waitPlay(us[0].id); await goal();
  const res = await Promise.all(ss.map(s => waitEvt(s, 'match:result', null, 20000)));
  assert.ok(res.every(r => r.winner === 'A' && r.score.A === 2));
  const winners = res.filter(r => r.mine.result === 'win').length; assert.equal(winners, 3);
  const doc = await User.findById(us[res.findIndex(r => r.mine.result === 'win')].id); assert.equal(doc.trophies, 8); assert.ok(doc.stats.goals >= 0);
  cleanup(ss);
});

for (const [mode, n] of [['gemgrab', 6], ['brawlball', 6], ['teambattle', 6], ['duel', 2], ['duosurvival', 4]]) {
  T(`oyun modu ${mode}: ${n} gerçek oyuncu eşleşir, sunucu simülasyonu işler, ayrılan takım yenilir, sonuç SQLite'a yazılır`, async () => {
    const { us, ss, m } = await startMatch(mode, n, 'md' + mode.slice(0, 3));
    assert.equal(m.modeId, mode); assert.equal(m.players.length, n); assert.equal(m.teamBy.A.length, n / 2);
    const p = m.players[0], x0 = p.x, y0 = p.y;
    ss[0].emit('g:in', { seq: 1, mx: 1, my: 1, aim: 0.5, dist: 150, fire: true }); await sleep(700);
    assert.ok(Math.hypot(p.x - x0, p.y - y0) > 5, 'sunucu hareketi işlemeli');
    const teamB = us.map((u, i) => [u, ss[i], m.players.find(q => String(q.uid) === String(u.id))]).filter(x => x[2].team === 'B');
    const win = waitEvt(ss[0], 'match:result', null, 20000);
    for (const [, sock] of teamB) await emit(sock, 'g:leave');
    const r = await win; assert.equal(r.mine.result, 'win');
    await sleep(300); assert.ok(await require('../server/models/Match').countDocuments({ mode }) >= 1, 'maç kaydı kalıcı');
    cleanup(ss);
  });
}

T('bağlantı kopması ve yeniden bağlanma: maç sürer, oyuncu geri döner', async () => {
  const { us, ss, m } = await startMatch('duel', 2, 'rc');
  const p = m.playerByUid(us[0].id); ss[0].disconnect(); await sleep(400);
  assert.equal(p.connected, false); assert.ok(!m.over);
  const s2 = await client(us[0].token); const st = await waitEvt(s2, 'match:start', d => d.resume);
  assert.equal(st.matchId, m.id); assert.equal(p.connected, true);
  const snap = await waitEvt(s2, 'g:s'); assert.ok(snap.p.some(q => q.i === st.you));
  cleanup(s2, ss[1]);
});

T('oyuncu maçtan ayrılırsa mağlubiyet sayılır ve rakip kazanır', async () => {
  const { us, ss, m } = await startMatch('duel', 2, 'lv');
  await emit(ss[1], 'g:leave'); const r = await waitEvt(ss[0], 'match:result', null, 15000);
  assert.equal(r.mine.result, 'win'); const d = await User.findById(us[1].id); assert.equal(d.losses, 1); cleanup(ss);
});

T('özel oda: oluştur, katıl, takım değiştir, arkadaş maçı başlat (kupasız)', async () => {
  const a = await reg('room'), b = await reg('room'); const sa = await client(a.token), sb = await client(b.token);
  const r = await emit(sa, 'room:create', { mode: 'brawlball', bid: 'granit' }); assert.equal(r.room.code.length, 5);
  const j = await emit(sb, 'room:join', { code: r.room.code.toLowerCase(), bid: 'alev' }); assert.equal(j.room.members.length, 2);
  await assert.rejects(emit(sb, 'room:start'), /sadece oda sahibi/i);
  await emit(sb, 'room:team', { team: 'B' });
  await emit(sa, 'room:start'); await Promise.all([waitEvt(sa, 'match:start'), waitEvt(sb, 'match:start')]);
  const e = entryOf(a.id); assert.equal(e.meta.friendly, true);
  await emit(sb, 'g:leave'); const res = await waitEvt(sa, 'match:result', null, 15000); assert.equal(res.mine.trophyDelta, 0);
  assert.equal((await User.findById(a.id)).trophies, 0); cleanup(sa, sb);
});

T('antrenman: tek kişilik sunucu simülasyonu, kupa/ödül yok', async () => {
  const a = await reg('prac'); const s = await client(a.token); await emit(s, 'practice:start', { mode: 'brawlball', bid: 'sifa' });
  await waitEvt(s, 'match:start'); const m = await waitPlay(a.id); assert.equal(m.practice, true);
  await emit(s, 'g:leave'); await sleep(200); assert.equal((await User.findById(a.id)).stats.matches, 0); s.disconnect();
});

T('izleyici: canlı maçı görür, gecikmeli akış alır, maçı etkileyemez', async () => {
  const { us, ss, m } = await startMatch('duel', 2, 'sp'); const w = await reg('watch'); const sw = await client(w.token);
  const list = await emit(sw, 'spectate:list'); assert.ok(list.matches.some(x => x.id === m.id));
  await emit(sw, 'spectate:join', { id: m.id }); const st = await waitEvt(sw, 'spectate:start'); assert.equal(st.spectator, true);
  const p = m.players[0], x0 = p.x; sw.emit('g:in', { seq: 1, mx: 1, my: 0, aim: 0, fire: true }); sw.emit('g:act', { type: 'super' }); await sleep(500); assert.equal(p.x, x0, 'izleyici girdisi yok sayılmalı');
  await assert.rejects(emit(ss[0], 'spectate:join', { id: m.id }), /maç oynarken/i);
  await waitEvt(sw, 'g:s', null, 9000); cleanup(sw, ss);
});

T('eşleştirme: yeterli oyuncu yoksa 2 oyuncuyla kısmi maç başlar; kuyruktan çıkış çalışır', async () => {
  const a = await reg('mm'), b = await reg('mm'), c = await reg('mm'); const [sa, sb, sc] = await Promise.all([a, b, c].map(u => client(u.token)));
  await emit(sc, 'queue:join', { mode: 'teambattle', bid: 'alev' }); assert.equal(ctx.matchmaking.has(c.id), true); await emit(sc, 'queue:leave'); assert.equal(ctx.matchmaking.has(c.id), false);
  await emit(sa, 'queue:join', { mode: 'teambattle', bid: 'alev' }); await emit(sb, 'queue:join', { mode: 'teambattle', bid: 'granit' });
  const st = await waitEvt(sa, 'match:start', null, 12000); assert.equal(st.players.length, 2); cleanup(sa, sb, sc);
});

T('arkadaş sistemi: istek, kabul, çevrimiçi durum, silme', async () => {
  const a = await reg('fr'), b = await reg('fr'); const sb = await client(b.token);
  assert.equal((await http('/friends/request', { username: a.name }, b.token)).status, 200);
  assert.equal((await http('/friends/request', { username: a.name }, b.token)).status, 400);
  const la = (await http('/friends', null, a.token)).body; assert.equal(la.incoming.length, 1);
  assert.equal((await http('/friends/accept', { fid: la.incoming[0].fid }, b.token)).status, 403, 'başkası kabul edemez');
  assert.equal((await http('/friends/accept', { fid: la.incoming[0].fid }, a.token)).status, 200);
  const lb = (await http('/friends', null, a.token)).body; assert.equal(lb.friends.length, 1); assert.equal(lb.friends[0].online, true);
  assert.equal((await http('/friends/remove', { fid: lb.friends[0].fid }, a.token)).status, 200); assert.equal((await http('/friends', null, a.token)).body.friends.length, 0); sb.disconnect();
});

T('klan sistemi: kur, davet, katıl, terfi, yetki kontrolü, ayrıl', async () => {
  const L = await reg('cl'), M = await reg('cl'), X = await reg('cl');
  const c = await http('/clans/create', { name: 'Test Klan ' + uidc, tag: 'TK' + (uidc % 100), description: 'deneme' }, L.token); assert.equal(c.status, 200, JSON.stringify(c.body));
  assert.equal((await http('/clans/invite', { username: M.name }, L.token)).status, 200);
  assert.equal((await http('/clans/join', { id: c.body.clan.id }, M.token)).status, 200);
  assert.equal((await http('/clans/promote', { userId: L.id }, M.token)).status, 403, 'üye terfi veremez');
  assert.equal((await http('/clans/kick', { userId: L.id }, M.token)).status, 403);
  assert.equal((await http('/clans/promote', { userId: M.id }, L.token)).status, 200);
  const view = (await http('/clans/mine', null, M.token)).body.clan; assert.equal(view.members.find(m => m.id === M.id).role, 'elder');
  assert.equal((await http('/clans/join', { id: c.body.clan.id }, X.token)).status, 200);
  assert.equal((await http('/clans/kick', { userId: X.id }, M.token)).status, 403, 'kıdemli atamaz (yardımcı lider+ gerekir)');
  assert.equal((await http('/clans/kick', { userId: X.id }, L.token)).status, 200);
  assert.equal((await http('/clans/leave', {}, L.token)).status, 200); assert.equal((await http('/clans/mine', null, M.token)).body.clan.members.find(m => m.role === 'leader').id, M.id, 'liderlik devredilir');
});

T('mağaza & kutu & geliştirme: sunucu doğrulaması (fiyat istemciden alınmaz)', async () => {
  const a = await reg('shop'); const g0 = a.user.gems;
  assert.equal(g0, C.START.gems + C.WELCOME_GEMS + C.GIFT3.gems);
  assert.equal((await http('/economy/shop/buy', { sku: 'gold_1', price: { gems: 0 } }, a.token)).body.user.gems, g0 - 10, 'istemci fiyatı yok sayılır');
  assert.equal((await http('/economy/shop/buy', { sku: 'bedava' }, a.token)).status, 400);
  assert.equal((await http('/economy/shop/daily-gift', {}, a.token)).status, 200); assert.equal((await http('/economy/shop/daily-gift', {}, a.token)).status, 400, 'günde bir kez');
  const o = await http('/economy/boxes/open', { type: 'small' }, a.token); assert.equal(o.status, 200); assert.equal(o.body.rewards.length, C.BOXES.small.rolls); assert.equal((await http('/economy/boxes/open', { type: 'small' }, a.token)).status, 400, 'kutu tükendi');
  const up = await http('/profile/brawlers/upgrade', { id: 'granit' }, a.token); assert.equal(up.status, 200); assert.equal(up.body.user.brawlers.find(b => b.id === 'granit').level, 2);
  assert.equal((await http('/profile/brawlers/select', { id: 'ejder' }, a.token)).status, 400, 'sahip olunmayan karakter seçilemez');
  const sh = (await http('/economy/shop', null, a.token)).body; assert.ok(sh.daily.find(d => d.type === 'skin')); assert.ok(sh.characters.length >= 17); assert.ok(!JSON.stringify(sh).includes('shard'), 'parçacık yok');
  assert.equal((await http('/economy/quests', null, a.token)).body.quests.length, 6);
});

T('3. hediye (2000 elmas): yeni hesaba bir kez, eski hesaba göç ile bir kez, onay elmas eklemez', async () => {
  const a = await reg('g3'); assert.equal(a.user.gift3.granted, true); assert.equal(a.user.gift3.seen, false); assert.equal(a.user.gems, C.START.gems + 1000 + 2000);
  const ack = await http('/economy/gift3/ack', {}, a.token); assert.equal(ack.body.user.gift3.seen, true); assert.equal(ack.body.user.gems, C.START.gems + 3000);
  const M = require('../server/migrations'); assert.equal((await M.migrateUser(a.id)).gift3, false);
  const old = await reg('g3old'); const d = await User.findById(old.id); d.gift3 = undefined; d.gems = 7; await d.save();
  assert.equal((await M.migrateUser(old.id)).gift3, true); assert.equal((await M.migrateUser(old.id)).gift3, false); assert.equal((await User.findById(old.id)).gems, 2007);
});
T('2. hediye: yeni hesaba bir kez, eski hesaba göç ile bir kez, tekrar verilmez', async () => {
  const a = await reg('g2'); assert.equal(a.user.gift2.granted, true); assert.equal(a.user.gift2.seen, false);
  assert.equal(a.user.gold, C.START.gold + 10000); assert.equal(a.user.power, C.START.power + 15000);
  const ack = await http('/economy/gift2/ack', {}, a.token); assert.equal(ack.body.user.gift2.seen, true); assert.equal(ack.body.user.gold, C.START.gold + 10000, 'onay altın eklemez');
  assert.equal((await require('../server/migrations').migrateUser(a.id)).gift2, false);
  // eski hesap: gift2 yok → göç bir kez verir, ilk hediye (elmas) ve diğer veriler korunur
  const old = await reg('g2old'); const d = await User.findById(old.id); d.gift2 = undefined; d.gold = 123; d.power = 7; const gems0 = d.gems; await d.save();
  const r1 = await require('../server/migrations').migrateUser(old.id); assert.equal(r1.gift2, true);
  const r2 = await require('../server/migrations').migrateUser(old.id); assert.equal(r2.gift2, false);
  const d2 = await User.findById(old.id); assert.equal(d2.gold, 10123); assert.equal(d2.power, 15007); assert.equal(d2.gems, gems0);
});
T('mağaza: 2 saatlik teklifler, sunucu doğrulamalı satın alma, tek seferlik, dilim yenilenmesi, ücretsiz ödüller', async () => {
  const a = await reg('slot'); const sh = await http('/economy/shop', null, a.token); const slot = sh.body.slot;
  assert.ok(slot.offers.length >= 5); for (const k of ['mega', 'gold', 'power', 'special']) assert.ok(slot.offers.some(o => o.section === k), k);
  assert.ok(slot.offers.every(o => o.discount >= 0 && o.listPrice && o.price)); assert.ok(slot.endsAt > Date.now() && slot.endsAt - Date.now() <= 2 * 3600 * 1000);
  const again = (await http('/economy/shop', null, a.token)).body.slot; assert.deepEqual(again.offers.map(o => o.sku), slot.offers.map(o => o.sku), 'aynı dilimde aynı teklifler');
  const g = slot.offers.find(o => o.section === 'gold'); const u0 = a.user;
  const bad = await http('/economy/shop/slot-buy', { sku: g.sku, price: { gems: 0 } }, a.token); assert.equal(bad.status, 200, 'istemci fiyatı yok sayılır');
  assert.equal(bad.body.user.gems, u0.gems - g.price.gems); assert.equal(bad.body.user.gold, u0.gold + g.rewards[0].v);
  assert.equal((await http('/economy/shop/slot-buy', { sku: g.sku }, a.token)).status, 400, 'ikinci kez alınamaz');
  assert.equal((await http('/economy/shop/slot-buy', { sku: 's1:gold' }, a.token)).status, 400, 'geçersiz/eski teklif');
  // yetersiz elmas: hiçbir şey verilmez
  const poor = await User.findById(a.id); poor.gems = 1; await poor.save();
  const m = slot.offers.find(o => o.section === 'mega'); const pr = await http('/economy/shop/slot-buy', { sku: m.sku }, a.token); assert.equal(pr.status, 400);
  assert.equal((await User.findById(a.id)).gems, 1);
  // 2 saat sonra: yeni dilim, eski sku geçersiz, yeni teklifler satın alınabilir
  const realNow = Date.now; try { Date.now = () => realNow() + 2 * 3600 * 1000 + 1000;
    const g2 = await User.findById(a.id); g2.gems = 5000; await g2.save();
    const s2 = (await http('/economy/shop', null, a.token)).body.slot; assert.notEqual(s2.slot, slot.slot); assert.ok(s2.offers.every(o => !o.bought));
    assert.equal((await http('/economy/shop/slot-buy', { sku: g.sku }, a.token)).status, 400, 'eski dilimin teklifi geçersiz');
    assert.equal((await http('/economy/shop/slot-buy', { sku: s2.offers.find(o => o.section === 'gold').sku }, a.token)).status, 200);
  } finally { Date.now = realNow; }
  // paralel çift tıklama: yalnızca biri geçer
  const b = await reg('slot2'); const bs = (await http('/economy/shop', null, b.token)).body.slot.offers.find(o => o.section === 'power');
  const rs = await Promise.all([1, 2, 3].map(() => http('/economy/shop/slot-buy', { sku: bs.sku }, b.token))); assert.equal(rs.filter(r => r.status === 200).length, 1);
  // ücretsiz ödül: günde bir kez
  const f = (await http('/economy/shop', null, b.token)).body.free.items[0]; const c1 = await http('/economy/shop/free-claim', { id: f.id }, b.token); assert.equal(c1.status, 200);
  assert.equal((await http('/economy/shop/free-claim', { id: f.id }, b.token)).status, 400); assert.equal((await http('/economy/shop/free-claim', { id: 'x' }, b.token)).status, 400);
});

T('Efsane Geçişi: 30 kademe, satın alma doğrulaması, Plus ilk 5 kademe, ödül bir kez, XP maç sonunda', async () => {
  const P = require('../shared/pass'); const a = await reg('pass');
  const v0 = (await http('/economy/shop', null, a.token)).status; assert.equal(v0, 200);
  let v = (await http('/pass', null, a.token)).body.pass; assert.equal(v.tiers.length, 30); assert.equal(v.level, 0); assert.equal(v.tier, 0);
  assert.ok(v.tiers.every(t => t.free.length && t.legend.length && t.plus.length), 'her kademede 3 kolda ödül var');
  assert.equal((await http('/pass/claim', { track: 'free', tier: 1 }, a.token)).status, 400, 'kademeye ulaşmadan alınamaz');
  assert.equal((await http('/pass/buy', { which: 'plus' }, (await reg('poor')).token)).status, 200, 'başlangıç elması 1000+ → alabilir');
  // yetersiz elmas
  const p0 = await User.findById(a.id); p0.gems = 100; await p0.save();
  assert.equal((await http('/pass/buy', { which: 'legend' }, a.token)).status, 400); assert.equal((await User.findById(a.id)).gems, 100, 'başarısızlıkta elmas düşmez');
  p0.gems = 1000; await p0.save();
  const b1 = await http('/pass/buy', { which: 'legend' }, a.token); assert.equal(b1.status, 200); assert.equal(b1.body.user.gems, 1000 - 169);
  assert.equal((await http('/pass/buy', { which: 'legend' }, a.token)).status, 400, 'ikinci kez alınamaz');
  const b2 = await http('/pass/buy', { which: 'plus' }, a.token); assert.equal(b2.status, 200); assert.equal(b2.body.user.gems, 1000 - 259, 'Plus: Efsane sahibi yalnızca farkı öder');
  v = b2.body.pass; assert.equal(v.level, 2); assert.ok(v.tier >= 5, 'Plus: ilk 5 kademe otomatik açık');
  const c1 = await http('/pass/claim', { track: 'plus', tier: 1 }, a.token); assert.equal(c1.status, 200); assert.ok(c1.body.rewards.length);
  assert.equal((await http('/pass/claim', { track: 'plus', tier: 1 }, a.token)).status, 400, 'aynı ödül iki kez alınamaz');
  assert.equal((await http('/pass/claim', { track: 'legend', tier: 6 }, a.token)).status, 400, 'ulaşılmamış kademe');
  const rs = await Promise.all([1, 2, 3].map(() => http('/pass/claim', { track: 'legend', tier: 5 }, a.token))); assert.equal(rs.filter(r => r.status === 200).length, 1, 'paralel çift alma yok');
  const all = await http('/pass/claim-all', {}, a.token); assert.equal(all.status, 200);
  const cos = (await User.findById(a.id)).cosmetics; assert.ok(cos.includes('frame:legend') && cos.includes('frame:plus'));
  // seçim: sahip olunmayan kozmetik seçilemez
  assert.equal((await http('/pass/equip', { slot: 'fx', id: 'fx:rgb_plus' }, a.token)).status, 400);
  const eq = await http('/pass/equip', { slot: 'frame', id: 'frame:legend' }, a.token); assert.equal(eq.body.user.style.frame, 'frame:legend');
  // sezon değişimi: eski ilerleme arşivlenir, yeni sezon sıfırdan, kozmetikler kalır
  const PS = require('../server/game/pass'); const u = await User.findById(a.id); const nextTs = P.seasonAt().end + 1000;
  assert.equal(PS.ensureSeason(u, nextTs), true); assert.equal(u.pass.season, P.seasonAt().n + 1); assert.equal(u.pass.xp, 0); assert.equal(u.pass.level, 0);
  assert.equal(u.passHistory.length, 1); assert.equal(u.passHistory[0].level, 2); assert.ok(u.cosmetics.includes('frame:plus'));
  // sezon karakteri Efsane kolunda 20. kademe
  assert.equal(P.tiers()[19].legend[0].v, 'aurora');
});
T('karakter görevleri: gerçek maç istatistiğiyle ilerler, tamamlanınca ödül + yeni görev, pasif görev yok', async () => {
  const cq = require('../server/game/cquests'); const a = await reg('cq'); const u = await User.findById(a.id);
  cq.ensure(u); const mine = u.cquests.filter(q => q.cid === 'granit'); assert.equal(mine.length, 3);
  assert.ok(mine.every(q => !/giriş|gün/i.test(q.desc)));
  const win = u.cquests.find(q => q.cid === 'granit' && q.tpl === 'win_matches'); const g0 = u.gold;
  const base = { bid: 'granit', won: true, kills: 0, damage: 0, supers: 0, assists: 0, goals: 0, gems: 0, survived: true, modeId: 'teambattle' };
  if (win) { for (let i = 0; i < win.target - 1; i++) assert.equal(cq.applyMatch(u, base).filter(d => d.desc === win.desc).length, 0); }
  const other = cq.applyMatch(u, { ...base, bid: 'alev' }); assert.ok(!other.some(d => d.cid === 'granit'), 'başka karakterin maçı sayılmaz');
  if (win) { const done = cq.applyMatch(u, base); assert.ok(done.some(d => d.desc === win.desc)); assert.ok(u.gold > g0); }
  assert.equal(u.cquests.filter(q => q.cid === 'granit').length, 3, 'yeni görev açıldı');
  if (win) assert.ok(u.cquests.filter(q => q.cid === 'granit' && q.tpl === 'win_matches').every(q => q.target > win.target), 'sonraki görev daha yüksek hedef');
  const r = await http('/pass/cquests?cid=granit', null, a.token); assert.equal(r.status, 200); assert.equal(r.body.quests.length, 3);
});

T('klan: amblem, yetkiler, başvuru, duyuru/sabit mesaj, eski klan verisi korunur', async () => {
  const L = await reg('cl'), M = await reg('cm'), X = await reg('cx'); const nm = 'Kl' + Math.floor(Math.random() * 1e6);
  const mk = await http('/clans/create', { name: nm, tag: 'T' + Math.floor(Math.random() * 90 + 10), open: false }, L.token); assert.equal(mk.status, 200);
  assert.equal(mk.body.clan.emblem.shape, 'shield', 'varsayılan amblem'); const cid = mk.body.clan.id;
  // eski klan (yeni alanlar yok) sorunsuz görüntülenir
  const Clan = require('../server/models/Clan'); const raw = await Clan.findById(cid); raw.emblem = undefined; raw.week = null; await raw.save();
  assert.equal((await http('/clans/mine', null, L.token)).body.clan.members.length, 1);
  // amblem doğrulaması
  const up = await http('/clans/update', { emblem: { shape: 'hex', symbol: 'wolf', bg: '#ff0000', fg: 'javascript:1', pattern: 'rays', frame: 'glow' }, name: nm + 'x' }, L.token);
  assert.equal(up.status, 200); assert.equal(up.body.clan.emblem.shape, 'hex'); assert.equal(up.body.clan.emblem.fg, '#ffd23f', 'geçersiz renk reddedilip varsayılana döner'); assert.equal(up.body.clan.emblem.bg, '#ff0000'); assert.equal(up.body.clan.name, nm + 'x');
  assert.equal((await http('/clans/update', { emblem: { symbol: '<script>' } }, M.token)).status, 400, 'klansız kişi güncelleyemez');
  // kapalı klan: doğrudan katılım yok, başvuru var
  assert.equal((await http('/clans/join', { id: cid }, M.token)).status, 403);
  assert.equal((await http('/clans/apply', { id: cid, message: 'merhaba' }, M.token)).status, 200); assert.equal((await http('/clans/apply', { id: cid }, M.token)).status, 400, 'çift başvuru yok');
  const mine = (await http('/clans/mine', null, L.token)).body.clan; assert.equal(mine.applications.length, 1);
  assert.equal((await http('/clans/applications/accept', { userId: M.id }, M.token)).status, 400, 'yetkisiz kabul edemez');
  assert.equal((await http('/clans/applications/accept', { userId: M.id }, L.token)).status, 200);
  assert.equal((await http('/clans/mine', null, M.token)).body.clan.members.length, 2);
  // duyuru yalnızca yardımcı lider+; üye yapamaz
  assert.equal((await http('/clans/announce', { text: 'Hoş geldiniz' }, M.token)).status, 403);
  const an = await http('/clans/announce', { text: 'Cuma klan savaşı!' }, L.token); assert.equal(an.body.announcement.text, 'Cuma klan savaşı!');
  assert.equal((await http('/clans/mine', null, M.token)).body.clan.announcement.text, 'Cuma klan savaşı!');
});
T('klan sohbeti: gerçek zamanlı, geçmiş DB\'de, spam sınırı, emoji tepkisi, silme/susturma yetkileri', async () => {
  const L = await reg('chl'), M = await reg('chm'), N = await reg('chn'); const nm = 'Ch' + Math.floor(Math.random() * 1e6);
  const cid = (await http('/clans/create', { name: nm, tag: 'C' + Math.floor(Math.random() * 90 + 10), open: true }, L.token)).body.clan.id;
  await http('/clans/join', { id: cid }, M.token); await http('/clans/join', { id: cid }, N.token);
  const sl = await client(L.token), sm = await client(M.token), sn = await client(N.token);
  try {
    const o = await emit(sl, 'clan:open'); assert.ok(Array.isArray(o.messages)); await emit(sm, 'clan:open');
    const got = waitEvt(sl, 'clan:msg', m => m.text === 'Selam klan!!');
    await emit(sm, 'clan:msg', { text: '  Selam   klan!! ' }); const g = await got; assert.equal(g.name, M.name); assert.equal(g.role, 'member'); assert.ok(g.avatar);
    // spam: hemen ikinci mesaj engellenir
    await assert.rejects(emit(sm, 'clan:msg', { text: 'ikinci' }), /hızlı|bekle/); await sleep(800);
    await assert.rejects(emit(sm, 'clan:msg', { text: 'Selam klan!!' }), /tekrar|hızlı/);
    await assert.rejects(emit(sm, 'clan:msg', { text: '   ' }), /boş|hızlı/); await sleep(800);
    const q = await emit(sm, 'clan:msg', { quick: 'gg' }); assert.equal(q.message.kind, 'quick'); await sleep(800);
    await assert.rejects(emit(sm, 'clan:msg', { quick: 'yok' }), /Geçersiz/);
    const long = await emit(sm, 'clan:msg', { text: 'x'.repeat(500) }); assert.equal(long.message.text.length, 200);
    // geçmiş veritabanından
    const h = (await http('/clans/chat', null, L.token)).body; assert.ok(h.messages.length >= 3); assert.ok(h.messages.some(x => x.text === 'Selam klan!!'));
    // tepki
    const rid = g.id; const rr = waitEvt(sl, 'clan:react', r => r.id === rid);
    await emit(sm, 'clan:react', { id: rid, emoji: '🔥' }); assert.deepEqual((await rr).reactions['🔥'], [M.id]); await assert.rejects(emit(sm, 'clan:react', { id: rid, emoji: '💩' }), /kullanılamaz/);
    await emit(sm, 'clan:react', { id: rid, emoji: '🔥' }); assert.equal((await User.findById(M.id)) && true, true);
    // klansız oyuncu sohbete giremez/yazamaz
    const X = await reg('chx'); const sx = await client(X.token); await assert.rejects(emit(sx, 'clan:msg', { text: 'merhaba' }), /klanda değilsin/); await assert.rejects(emit(sx, 'clan:open'), /klanda değilsin/); sx.disconnect();
    // üye başkasının mesajını silemez; lider siler
    await assert.rejects(emit(sn, 'clan:del', { id: rid }), /yetkin/);
    const dd = waitEvt(sm, 'clan:del', d => d.id === rid); await emit(sl, 'clan:del', { id: rid }); await dd;
    const after = (await http('/clans/chat', null, L.token)).body.messages.find(x => x.id === rid); assert.equal(after.deleted, true); assert.equal(after.text, '');
    // susturma: üye yapamaz, lider yapar; susturulan yazamaz
    assert.equal((await http('/clans/chat/mute', { userId: N.id, minutes: 5 }, M.token)).status, 403);
    assert.equal((await http('/clans/chat/mute', { userId: M.id, minutes: 5 }, L.token)).status, 200); await sleep(800);
    await assert.rejects(emit(sm, 'clan:msg', { text: 'susturuldum' }), /Susturuldun/);
    assert.equal((await http('/clans/chat/mute', { userId: M.id, minutes: 0 }, L.token)).status, 200); await sleep(800); await emit(sm, 'clan:msg', { text: 'geri geldim' });
    // sabitle
    const last = (await http('/clans/chat', null, L.token)).body.messages.slice(-1)[0]; const pn = await http('/clans/pin', { id: last.id }, L.token); assert.equal(pn.body.pinned.id, last.id);
    assert.equal((await http('/clans/pin', { id: last.id }, M.token)).status, 403);
  } finally { cleanup(sl, sm, sn); }
});
T('klan etkinlikleri: haftalık görev ilerlemesi, tüm klan ödülü bir kez, katkı puanı, sezon ödülü/arşiv', async () => {
  const logic = require('../server/game/clanlogic'); const Clan = require('../server/models/Clan');
  const L = await reg('ql'), M = await reg('qm'); const nm = 'Qu' + Math.floor(Math.random() * 1e6);
  const cid = (await http('/clans/create', { name: nm, tag: 'Q' + Math.floor(Math.random() * 90 + 10), open: true }, L.token)).body.clan.id; await http('/clans/join', { id: cid }, M.token);
  let q = (await http('/clans/quests', null, L.token)).body; assert.equal(q.quests.length, 3);
  const tgt = q.quests[0]; const clan = await Clan.findById(cid);
  for (let i = 0; i < 3 || (i < 200 && !(await Clan.findById(cid)).week.quests[0].done); i++) await logic.onMatch(cid, i % 2 ? L.id : M.id, { won: true, kills: 10, damage: 99999, goals: 5 });
  q = (await http('/clans/quests', null, L.token)).body; assert.ok(q.quests[0].done && q.quests[0].progress === tgt.target);
  assert.ok(q.season.points > 0); const c2 = await Clan.findById(cid); assert.ok(c2.members.every(m => m.points > 0));
  const g0 = (await User.findById(L.id)).gold + (await User.findById(L.id)).gems;
  const cl = await http('/clans/quests/claim', { qid: tgt.qid }, L.token); assert.equal(cl.status, 200); assert.ok(cl.body.rewards.length);
  assert.equal((await http('/clans/quests/claim', { qid: tgt.qid }, L.token)).status, 400, 'aynı görev ödülü iki kez alınamaz');
  assert.equal((await http('/clans/quests/claim', { qid: tgt.qid }, M.token)).status, 200, 'klanın diğer üyesi de alır');
  assert.equal((await http('/clans/quests/claim', { qid: 'yok' }, M.token)).status, 400);
  // sezon geçişi: puan arşivlenir, ödül sırayla verilir
  const cc = await Clan.findById(cid); cc.season = '2000-01'; await cc.save();   // sezon geçmiş sayılır → bir sonraki erişimde arşivlenir
  const q2 = (await http('/clans/quests', null, L.token)).body; assert.equal(q2.season.claimable, true); const cc2 = await Clan.findById(cid); assert.ok(cc2.prevSeason.points > 0); assert.equal(cc2.points, 0);
  const sc = await http('/clans/season/claim', {}, L.token); assert.equal(sc.status, 200); assert.ok(sc.body.rank >= 1); assert.ok(sc.body.rewards.length);
  assert.equal((await http('/clans/season/claim', {}, L.token)).status, 400, 'sezon ödülü bir kez');
  const rk = await http('/clans/ranking/top?type=points', null, L.token); assert.equal(rk.status, 200); assert.ok(rk.body.clans.every(c => c.emblem && c.emblem.shape));
});
T('klan: aynı klandaki üye oda daveti alabilir (arkadaş olmasa da)', async () => {
  const L = await reg('ri'), M = await reg('rj'); const cid = (await http('/clans/create', { name: 'Ri' + Math.floor(Math.random() * 1e6), tag: 'R' + Math.floor(Math.random() * 90 + 10), open: true }, L.token)).body.clan.id; await http('/clans/join', { id: cid }, M.token);
  const sl = await client(L.token), sm = await client(M.token);
  try { await emit(sl, 'room:create', { mode: 'duel' }); const inv = waitEvt(sm, 'invite'); await emit(sl, 'room:invite', { friendId: M.id }); assert.ok((await inv).code);
    const X = await reg('rx'); await assert.rejects(emit(sl, 'room:invite', { friendId: X.id }), /klan/); } finally { cleanup(sl, sm); }
});

T('1000 elmas hoş geldin hediyesi: kayıtta bir kez, bayrak veritabanında, tekrar alınamaz, yeniden girişte tekrarlanmaz', async () => {
  const a = await reg('gift'); assert.equal(a.user.welcomeGift.granted, true); assert.equal(a.user.welcomeGift.seen, false); assert.equal(a.user.gems, C.START.gems + 1000 + C.GIFT3.gems);
  let d = await User.findById(a.id); assert.equal(d.welcomeGift.granted, true);
  const ack = await http('/economy/gift/ack', {}, a.token); assert.equal(ack.body.user.welcomeGift.seen, true); assert.equal(ack.body.user.gems, C.START.gems + 1000 + C.GIFT3.gems, 'onay elmas eklemez');
  await http('/economy/gift/ack', {}, a.token); await runMigrations(() => {}); const m = await require('../server/migrations').migrateUser(a.id); assert.equal(m.gift, false, 'migrasyon ikinci kez vermez');
  const l = await http('/auth/login', { login: a.name, password: 'secret12' }); assert.equal(l.body.user.gems, C.START.gems + 1000 + C.GIFT3.gems); assert.equal(l.body.user.welcomeGift.seen, true);
  assert.equal((await http('/economy/gift/claim', {}, a.token)).status, 404, 'hediye istemciden talep edilemez');
});

T('eski hesap geçişi: eski hesaplar 1000 elmas alır, parçacık alanı silinir (altına çevrilir), veri korunur, tekrar çalıştırma zararsız', async () => {
  const a = await reg('legacy'); const gems0 = a.user.gems;
  // eski şemayı taklit et: hediye yok, parçacık var
  const store = require('../server/db').getStore(); const raw = store.collection('users').get(a.id);
  const old = JSON.parse(JSON.stringify(raw)); old.gems = 20; old.gold = 777; old.welcomeGift = undefined; delete old.welcomeGift; delete old.gift3; old.shards = { mamut: 30, golge: 10 }; old._id = a.id; old.createdAt = new Date(raw.createdAt); old.updatedAt = new Date(raw.updatedAt); old.lastLogin = new Date(); old.bannedUntil = null;
  store.collection('users').commit(a.id, old);
  const r = await require('../server/migrations').migrateUser(a.id); assert.equal(r.gift, true); assert.equal(r.shardsRemoved, true);
  const d = await User.findById(a.id); assert.equal(d.gems, 20 + 1000 + 2000); assert.equal(d.gold, 777 + 30 * 6 + 10 * 3); assert.equal(d.shards, undefined); assert.equal(d.welcomeGift.granted, true); assert.equal(d.brawlers.length, 4); assert.equal(d.username, a.name);
  const r2 = await require('../server/migrations').migrateUser(a.id); assert.equal(r2.gift, false); assert.equal((await User.findById(a.id)).gems, 3020);
  assert.equal((await http('/auth/login', { login: a.name, password: 'secret12' })).status, 200, 'hesap bozulmadı');
  assert.ok(gems0 > 0);
});

T('kutular: ödül tablosu/olasılıklar gösterilir, ödül sunucuda belirlenir, aynı anda iki açma tek kutuyu iki kez harcamaz', async () => {
  const a = await reg('box'); const t = (await http('/economy/boxes', null, a.token)).body.boxes;
  assert.equal(t.length, 3); for (const b of t) { assert.ok(Math.abs(b.categories.reduce((s, x) => s + x.pct, 0) - 100) < 0.5); assert.ok(Math.abs(b.rarities.reduce((s, x) => s + x.pct, 0) - 100) < 0.5); assert.equal(b.rarities.length, 6); }
  assert.deepEqual(t[0].rarities.map(r => r.name), ['Yaygın', 'Nadir', 'Süper Nadir', 'Epik', 'Efsanevi', 'Mitik']);
  assert.equal((await http('/economy/boxes/open', { type: 'small', rewards: [{ kind: 'gems', amount: 99999 }] }, a.token)).body.user.gems < C.START.gems + 1000 + C.GIFT3.gems + 100, true, 'istemci ödül gönderemez');
  const b = await reg('box2'); await User.updateOne({ _id: b.id }, { 'chests.big': 1 });
  const [x, y] = await Promise.all([http('/economy/boxes/open', { type: 'big' }, b.token), http('/economy/boxes/open', { type: 'big' }, b.token)]);
  assert.deepEqual([x.status, y.status].sort(), [200, 400], 'yalnızca biri başarılı'); assert.equal((await User.findById(b.id)).chests.big, 0);
  const u = await User.findById(b.id); u.gems = 100000; u.gold = 9e6; await u.save();
  for (let i = 0; i < 12; i++) await http('/economy/shop/buy', { sku: 'box_legend' }, b.token);
  let chars = 0, dupes = 0; for (let i = 0; i < 12; i++) { const r = await http('/economy/boxes/open', { type: 'legend' }, b.token); assert.equal(r.status, 200); for (const x of r.body.rewards) { if (x.kind === 'char') chars++; if (x.kind === 'dupe') dupes++; assert.ok(['gold', 'power', 'gems', 'skin', 'char', 'dupe'].includes(x.kind)); } }
  assert.ok(chars + dupes > 0); const f = await User.findById(b.id); assert.equal(new Set(f.brawlers.map(z => z.id)).size, f.brawlers.length, 'karakter ikilenmez');
});

T('karakter açma: doğrudan satın alma (nadirliğe göre fiyat), yetersiz bakiye reddedilir, çift satın alma olmaz', async () => {
  const a = await reg('unl'); const gems0 = a.user.gems, gold0 = a.user.gold;
  assert.equal((await http('/profile/brawlers/unlock', { id: 'ruzgar' }, a.token)).status, 200);   // nadir: 400 altın
  const d = await User.findById(a.id); assert.equal(d.gold, gold0 - C.UNLOCK_PRICE.rare.gold); assert.ok(d.brawler('ruzgar'));
  assert.equal((await http('/profile/brawlers/unlock', { id: 'ruzgar' }, a.token)).status, 400, 'zaten sahip');
  assert.equal((await http('/profile/brawlers/unlock', { id: 'ejder' }, a.token)).status, 200); assert.equal((await User.findById(a.id)).gems, gems0 - C.UNLOCK_PRICE.mythic.gems);
  const poor = await reg('poor'); await User.updateOne({ _id: poor.id }, { gold: 0, gems: 0 }); assert.equal((await http('/profile/brawlers/unlock', { id: 'simsek' }, poor.token)).status, 400); assert.equal((await http('/profile/brawlers/unlock', { id: 'hayalet' }, poor.token)).status, 400); assert.equal((await User.findById(poor.id)).brawlers.length, 4);
  const [p, q] = await Promise.all([http('/economy/shop/buy', { sku: 'char:okcu' }, a.token), http('/economy/shop/buy', { sku: 'char:okcu' }, a.token)]); assert.deepEqual([p.status, q.status].sort(), [200, 400]);
});

T('kupa yolu: kupa yetmeden alınamaz, bir kez alınır (paralel istek dahil), ödüller doğru uygulanır, 10000 sonrası devam eder', async () => {
  const a = await reg('road'); const r0 = (await http('/economy/trophy-road', null, a.token)).body.road; assert.equal(r0.claimable, 0); assert.equal(r0.milestones[0].at, 100);
  assert.equal((await http('/economy/trophy-road/claim', { at: 100 }, a.token)).status, 400, 'kupa yetersiz');
  await User.updateOne({ _id: a.id }, { 'brawlers.0.trophies': 600, 'brawlers.0.highest': 600, trophies: 600, peakTrophies: 600 });
  const r1 = (await http('/economy/trophy-road', null, a.token)).body.road; assert.deepEqual(r1.milestones.filter(m => m.claimable).map(m => m.at), [100, 250, 500]);
  const gold0 = (await User.findById(a.id)).gold;
  const [x, y] = await Promise.all([http('/economy/trophy-road/claim', { at: 100 }, a.token), http('/economy/trophy-road/claim', { at: 100 }, a.token)]); assert.deepEqual([x.status, y.status].sort(), [200, 400], 'çift alım yok');
  assert.equal((await User.findById(a.id)).gold, gold0 + 400);
  assert.equal((await http('/economy/trophy-road/claim', { at: 100 }, a.token)).status, 400); assert.equal((await http('/economy/trophy-road/claim', { at: 101 }, a.token)).status, 400, 'geçersiz taş');
  const all = await http('/economy/trophy-road/claim-all', {}, a.token); assert.equal(all.status, 200); const d = await User.findById(a.id); assert.ok(d.brawler('ruzgar'), '500 kupa: karakter'); assert.equal(d.chests.small, 2, '250 kupa: kutu (+1 başlangıç)');
  assert.equal((await http('/economy/trophy-road/claim-all', {}, a.token)).status, 400);
  await User.updateOne({ _id: a.id }, { trophies: 100, peakTrophies: 12600 });   // kupa düşse de ulaşılan taşlar açık kalır
  const r2 = (await http('/economy/trophy-road', null, a.token)).body.road; assert.ok(r2.milestones.some(m => m.at === 12500 && m.claimable)); assert.ok(r2.milestones.some(m => m.at === 15000));
  assert.equal((await http('/economy/trophy-road/claim', { at: 12500 }, a.token)).status, 200);
});

T('liderlik tablosu: kupa sıralaması ve türler', async () => {
  const a = await reg('lb'); await User.updateOne({ _id: a.id }, { trophies: 99999, 'brawlers.0.trophies': 99999 });
  const r = (await http('/leaderboard?type=trophies', null, a.token)).body; assert.equal(r.rows[0].username, a.name);
  for (const t of ['level', 'wins', 'brawlers', 'clans']) assert.equal((await http('/leaderboard?type=' + t, null, a.token)).status, 200);
  assert.equal((await http('/leaderboard?type=hack', null, a.token)).status, 400);
});

T('yönetici: arka uç rol kontrolü, ban/ban kaldırma, duyuru', async () => {
  const u = await reg('adm'), v = await reg('victim');
  assert.equal((await http('/admin/stats', null, u.token)).status, 403, 'normal kullanıcı reddedilir'); assert.equal((await http('/admin/stats')).status, 401);
  await User.updateOne({ _id: u.id }, { role: 'admin' });
  const st = await http('/admin/stats', null, u.token); assert.equal(st.status, 200); assert.ok(st.body.totals.users >= 2);
  assert.ok((await http('/admin/players?q=' + v.name, null, u.token)).body.players.length === 1);
  const sv = await client(v.token); const ann = waitEvt(sv, 'announcement'); assert.equal((await http('/admin/announce', { text: 'Test duyurusu' }, u.token)).status, 200); assert.equal((await ann).text, 'Test duyurusu');
  const banned = waitEvt(sv, 'banned'); assert.equal((await http('/admin/ban', { userId: v.id, reason: 'hile', hours: 1 }, u.token)).status, 200); await banned;
  assert.equal((await http('/auth/login', { login: v.name, password: 'secret12' })).status, 403); assert.equal((await http('/profile/brawlers', null, v.token)).status, 403);
  await assert.rejects(client(v.token), /banned/);
  assert.equal((await http('/admin/ban', { userId: u.id, reason: 'x' }, u.token)).status, 400, 'yönetici banlanamaz');
  assert.equal((await http('/admin/unban', { userId: v.id }, u.token)).status, 200); assert.equal((await http('/auth/login', { login: v.name, password: 'secret12' })).status, 200);
});

T('eşleşme: son giren oyuncuya matched:true döner, iki oyuncu aynı maçta, çift kuyruk/maç engellenir', async () => {
  const a = await reg('mmx'), b = await reg('mmy');
  const sa = await client(a.token), sb = await client(b.token);
  const startA = waitEvt(sa, 'match:start'), startB = waitEvt(sb, 'match:start');
  const r1 = await emit(sa, 'queue:join', { mode: 'duel', bid: 'nisan' }); assert.equal(r1.matched, false, 'ilk oyuncu beklemede');
  await assert.rejects(emit(sa, 'queue:join', { mode: 'duel', bid: 'nisan' }), /kuyruktasın/, 'aynı oyuncu iki kez kuyruğa giremez');
  const r2 = await emit(sb, 'queue:join', { mode: 'duel', bid: 'nisan' }); assert.equal(r2.matched, true, 'son giren eşleşmeyi anında tamamlar');
  const [ia, ib] = await Promise.all([startA, startB]);
  assert.equal(ia.matchId, ib.matchId, 'aynı maç kimliği');
  await assert.rejects(emit(sa, 'queue:join', { mode: 'duel', bid: 'nisan' }), /maçtasın/, 'maçtayken kuyruğa girilemez');
  await assert.rejects(emit(sb, 'practice:start', { mode: 'duel', bid: 'nisan' }), /maçtasın/);
  sa.close(); sb.close();
});

T('harita editörü: kaydet, doğrula, yayınla, beğen, raporla, admin onay/kaldır, özel haritada antrenman', async () => {
  const MAPS = require('../shared/maps');
  const a = await reg('mapa'), b = await reg('mapb'), adm = await reg('mapadm'); await User.updateOne({ _id: adm.id }, { role: 'admin' });
  const empty = (h, w) => Array.from({ length: h }, () => '.'.repeat(w));
  const good = empty(20, 15); good[5] = '..##bb.........'; good[12] = '....rr..ww.....';
  // geçersiz girişler
  assert.equal((await http('/maps', { name: 'ab', kind: 'arena', mirror: 'x', rows: good }, a.token)).status, 400, 'kısa ad');
  assert.equal((await http('/maps', { name: 'Bozuk', kind: 'arena', mirror: 'x', rows: good.slice(1) }, a.token)).status, 400, 'yanlış satır sayısı');
  assert.equal((await http('/maps', { name: 'Bozuk', kind: 'arena', mirror: 'x', rows: good.map(r => r.replace('.', 'g')) }, a.token)).status, 400, 'kale karesi kullanıcıdan kabul edilmez');
  assert.equal((await http('/maps', { name: 'Bozuk', kind: 'x', mirror: 'x', rows: good }, a.token)).status, 400);
  assert.equal((await http('/maps', { name: 'Hiç', kind: 'arena', mirror: 'x', rows: good })).status, 401);
  // kaydet
  const sv = await http('/maps', { name: 'Benim Haritam', description: 'deneme', kind: 'arena', mirror: 'x', rows: good }, a.token);
  assert.equal(sv.status, 200, JSON.stringify(sv.body)); assert.equal(sv.body.validation.ok, true); assert.equal(sv.body.map.status, 'draft');
  const id = sv.body.map.id;
  // taslak başkasına görünmez ve oynanamaz
  assert.equal((await http('/maps/' + id, null, b.token)).status, 404);
  assert.ok(!(await http('/maps', null, b.token)).body.maps.some(m => m.id === id));
  // kapalı alan içeren harita yayınlanamaz
  const bad = empty(20, 15); bad[2] = '..####.........'; bad[3] = '..#..#.........'; bad[4] = '..####.........';
  const sb = await http('/maps', { name: 'Kapali Oda', kind: 'arena', mirror: 'x', rows: bad }, a.token);
  assert.equal(sb.status, 200); assert.equal(sb.body.validation.ok, false);
  const pb = await http('/maps/' + sb.body.map.id + '/publish', {}, a.token);
  assert.equal(pb.status, 400); assert.match(pb.body.error, /yayınlanamaz/);
  // başkası düzenleyemez/silemez/yayınlayamaz
  assert.equal((await http('/maps/' + id + '/publish', {}, b.token)).status, 403);
  assert.equal((await http('/maps/' + id, null, b.token, 'DELETE')).status, 403);
  assert.equal((await http('/maps', { id, name: 'Calindi', kind: 'arena', mirror: 'x', rows: good }, b.token)).status, 403);
  // yayınla
  const pu = await http('/maps/' + id + '/publish', {}, a.token); assert.equal(pu.status, 200); assert.equal(pu.body.map.status, 'published');
  assert.ok((await http('/maps', null, b.token)).body.maps.some(m => m.id === id), 'yayınlanan galeride görünür');
  // beğeni (tek, geri alınabilir, kendi haritası olmaz)
  assert.equal((await http('/maps/' + id + '/like', {}, a.token)).status, 400);
  let lk = await http('/maps/' + id + '/like', {}, b.token); assert.equal(lk.body.likes, 1); assert.equal(lk.body.liked, true);
  lk = await http('/maps/' + id + '/like', {}, b.token); assert.equal(lk.body.likes, 0);
  await http('/maps/' + id + '/like', {}, b.token);
  assert.equal((await http('/maps/' + id, null, b.token)).body.map.likes, 1);
  // özel haritada antrenman (uyumsuz mod reddedilir)
  const sb2 = await client(b.token);
  await assert.rejects(emit(sb2, 'practice:start', { mode: 'brawlball', bid: 'nisan', userMapId: id }), /Savaş Topu/);
  const st = waitEvt(sb2, 'match:start'); await emit(sb2, 'practice:start', { mode: 'teambattle', bid: 'nisan', userMapId: id });
  const info = await st; assert.ok(info.customMap && info.customMap.rows.length === 20, 'özel harita istemciye gönderilir');
  const en = entryOf(b.id); assert.ok(en.m.map.custom); assert.equal(en.m.map.w, 30);
  assert.equal((await http('/maps/' + id, null, b.token)).body.map.plays, 1);
  sb2.close();
  // rapor: tekrar edilemez, 3 farklı rapor → inceleme
  assert.equal((await http('/maps/' + id + '/report', { reason: 'uygunsuz' }, b.token)).status, 200);
  assert.equal((await http('/maps/' + id + '/report', {}, b.token)).status, 400, 'aynı kişi iki kez raporlayamaz');
  const r2 = await reg('rep'), r3 = await reg('rep');
  await http('/maps/' + id + '/report', {}, r2.token); const fl = await http('/maps/' + id + '/report', {}, r3.token); assert.equal(fl.body.flagged, true);
  assert.ok(!(await http('/maps', null, b.token)).body.maps.some(m => m.id === id), 'raporlanan harita galeriden kalkar');
  // admin
  assert.equal((await http('/admin/maps', null, a.token)).status, 403);
  const al = await http('/admin/maps?status=flagged', null, adm.token); assert.ok(al.body.maps.some(m => m.id === id && m.reports === 3));
  assert.equal((await http('/admin/maps/' + id + '/approve', {}, a.token)).status, 403);
  assert.equal((await http('/admin/maps/' + id + '/approve', {}, adm.token)).status, 200);
  const ap = (await http('/maps', null, b.token)).body.maps.find(m => m.id === id); assert.ok(ap && ap.approved, 'onaylanan harita rozetli');
  assert.equal((await http('/admin/maps/' + id + '/remove', {}, adm.token)).status, 200);
  assert.ok(!(await http('/maps', null, b.token)).body.maps.some(m => m.id === id));
  assert.equal((await http('/maps/' + id + '/publish', {}, a.token)).status, 403, 'kaldırılan harita yeniden yayınlanamaz');
  assert.equal((await http('/admin/maps/' + id + '/restore', {}, adm.token)).status, 200);
  // silme
  assert.equal((await http('/maps/' + id, null, a.token, 'DELETE')).status, 200); assert.equal((await http('/maps/' + id, null, a.token)).status, 404);
  // top haritası: kale bölgesi sabit, geçerli
  const ball = empty(18, 17); ball[4] = '.......##........';
  const bs = await http('/maps', { name: 'Top Sahasi', kind: 'ball', mirror: 'x', rows: ball }, a.token); assert.equal(bs.status, 200); assert.equal(bs.body.validation.ok, true, JSON.stringify(bs.body.validation));
  const lim = []; for (let i = 0; i < 25; i++) lim.push((await http('/maps', { name: 'Limit ' + i, kind: 'arena', mirror: 'x', rows: empty(20, 15) }, b.token)).status);
  assert.ok(lim.filter(x => x === 200).length <= 20 && lim.includes(400), 'harita sayısı sınırlı');
});

T('veriler kalıcıdır: sunucu yeniden başlayınca kullanıcı ve kupa korunur', async () => {
  const a = await reg('persist'); await User.updateOne({ _id: a.id }, { gold: 4242 });
  await srv.stop(); srv = await require('../server/server').start(startOpts()); base = 'http://127.0.0.1:' + srv.port;
  const r = await http('/auth/login', { login: a.name, password: 'secret12' }); assert.equal(r.status, 200); assert.equal(r.body.user.gold, 4242);
});
