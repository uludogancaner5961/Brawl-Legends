'use strict';
/* SQLite veritabanı katmanı testleri. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'); const os = require('os'); const path = require('path'); const crypto = require('crypto');
const db = require('../server/db');
const User = require('../server/models/User');
const Clan = require('../server/models/Clan');
const Match = require('../server/models/Match');
const Friend = require('../server/models/Friend');
const dir = path.join(os.tmpdir(), 'bl-localdb-' + crypto.randomBytes(4).toString('hex'));
const mk = (n, extra) => ({ username: n, usernameLower: n.toLowerCase(), email: n.toLowerCase() + '@x.io', passwordHash: 'h', brawlers: [{ id: 'granit' }], ...extra });

test.before(async () => { await db.connect({ databaseUrl: '', dataDir: dir }); });
test.after(async () => { await db.disconnect(); fs.rmSync(dir, { recursive: true, force: true }); });

test('varsayılanlar, tür dönüşümü ve doğrulama', async () => {
  const u = await User.create(mk('Alpha'));
  assert.match(String(u._id), /^[0-9a-f]{24}$/); assert.equal(u.role, 'user'); assert.equal(u.brawlers[0].level, 1); assert.equal(u.shards, undefined, 'parçacık sistemi kaldırıldı'); assert.deepEqual(u.trophyRoad.claimed, []); assert.equal(u.welcomeGift.granted, false); assert.ok(u.createdAt instanceof Date);
  await assert.rejects(User.create(mk('Bo')), e => e.name === 'ValidationError');           // minlength
  await assert.rejects(User.create(mk('Gamma', { role: 'root' })), e => e.name === 'ValidationError'); // enum
  await assert.rejects(User.create({ username: 'NoEmail' }), e => e.name === 'ValidationError');
});
test('benzersiz indeks: E11000 (kod 11000), e-posta ve usernameLower', async () => {
  await User.create(mk('Dup'));
  await assert.rejects(User.create(mk('Dup2', { usernameLower: 'dup' })), e => e.code === 11000);
  await assert.rejects(User.create(mk('Dup3', { email: 'dup@x.io' })), e => e.code === 11000);
  const n = await User.countDocuments({ usernameLower: 'dup' }); assert.equal(n, 1);
});
test('sorgular: findOne/find/sort/limit/select/regex/$or/$in/$gt/lean', async () => {
  for (let i = 0; i < 5; i++) await User.create(mk('Qux' + i, { trophies: i * 10 }));
  const top = await User.find({ usernameLower: /^qux/ }).sort({ trophies: -1 }).limit(2).select('username trophies');
  assert.deepEqual(top.map(x => x.username), ['Qux4', 'Qux3']); assert.equal(top[0].email, undefined);
  assert.equal((await User.find({ $or: [{ trophies: { $gt: 30 } }, { username: 'Qux0' }], usernameLower: /^qux/ }).lean()).length, 2);
  assert.equal(await User.countDocuments({ username: { $in: ['Qux1', 'Qux2', 'nope'] } }), 2);
  assert.equal((await User.findOne({ username: 'Qux1' })).trophies, 10);
  assert.equal(await User.findById('zzzzzzzzzzzzzzzzzzzzzzzz'), null);
  assert.equal((await User.find({ username: /^Qux/ }).sort('-trophies').skip(1).limit(1))[0].username, 'Qux3');
});
test('güncelleme: $set/$inc/$push/$pull/noktalı yol/upsert', async () => {
  const u = await User.create(mk('Upd')); const id = u._id;
  await User.updateOne({ _id: id }, { $inc: { gold: 5 }, $set: { 'brawlers.0.trophies': 33 } });
  let d = await User.findById(id); assert.equal(d.brawlers[0].trophies, 33);
  const g0 = d.gold; await User.updateOne({ _id: id }, { $inc: { gold: 7 } }); assert.equal((await User.findById(id)).gold, g0 + 7);
  const c = await Clan.create({ name: 'Klan1', tag: 'K1', members: [{ user: id, role: 'leader' }] });
  assert.ok(c.members[0].joinedAt instanceof Date);
  await Clan.updateOne({ _id: c._id }, { $push: { invites: { user: id, by: id } } }); assert.equal((await Clan.findById(c._id)).invites.length, 1);
  await Clan.updateOne({ _id: c._id }, { $pull: { invites: { user: id } } }); assert.equal((await Clan.findById(c._id)).invites.length, 0);
  const r = await Clan.updateOne({ name: 'Yok' }, { $set: { tag: 'Y' } }); assert.equal(r.matchedCount, 0);
  const up = await require('../server/models/Character').updateOne({ charId: 'zz' }, { $set: { name: 'Z' } }, { upsert: true }); assert.equal(up.upsertedCount, 1);
});
test('save(): değişen alanlar kaydedilir, alt belgeler varsayılan/_id alır, VersionError', async () => {
  const u = await User.create(mk('Svv')); const a = await User.findById(u._id), b = await User.findById(u._id);
  a.gold += 10; a.brawlers.push({ id: 'x2' }); await a.save();
  assert.equal((await User.findById(u._id)).brawlers.length, 2);
  b.brawlers[0].trophies = 9; await assert.rejects(b.save(), e => e.name === 'VersionError');
  const b2 = await User.findById(u._id), b3 = await User.findById(u._id); b2.gold = 1; b3.xp = 9; await b2.save(); await b3.save();   // dizi dışı alanlar çakışmaz
  const f = await User.findById(u._id); assert.equal(f.gold, 1); assert.equal(f.xp, 9);
  const c = await Clan.create({ name: 'SvClan', tag: 'SV', members: [{ user: u._id }] }); c.invites.push({ user: u._id, by: u._id }); await c.save();
  assert.ok((await Clan.findById(c._id)).invites[0].at instanceof Date);
  await assert.rejects((async () => { const x = await User.findById(u._id); x.gold = -5; await x.save(); })(), e => e.name === 'ValidationError');
});
test('populate: tekil ve dizi içi referanslar, kaydetme populate edilmiş alanı bozmaz', async () => {
  const a = await User.create(mk('PopA')), b = await User.create(mk('PopB'));
  const c = await Clan.create({ name: 'PopClan', tag: 'PC', members: [{ user: a._id, role: 'leader' }, { user: b._id }] });
  const cl = await Clan.findById(c._id); await cl.populate('members.user', 'username trophies');
  assert.equal(cl.members[0].user.username, 'PopA'); assert.equal(cl.members[0].user.email, undefined);
  cl.trophies = 77; await cl.save();
  assert.equal(cl.members[1].user.username, 'PopB');                       // hâlâ populate
  const raw = await Clan.findById(c._id).lean(); assert.equal(typeof raw.members[0].user, 'string'); assert.equal(raw.trophies, 77);
  const f = await Friend.create({ requester: a._id, recipient: b._id });
  const rows = await Friend.find({ $or: [{ requester: a._id }, { recipient: a._id }] }).populate('requester recipient', 'username');
  assert.equal(rows[0].recipient.username, 'PopB'); assert.equal(rows[0].id, String(f._id));
  await assert.rejects(Friend.create({ requester: a._id, recipient: b._id }), e => e.code === 11000);
});
test('aggregate: $match/$group/$unwind/$sort/$limit/$project ve deleteOne', async () => {
  await Match.create({ matchId: 'm1', mode: 'brawlball', practice: false, duration: 100, players: [] });
  await Match.create({ matchId: 'm2', mode: 'brawlball', practice: false, duration: 200, players: [] });
  await Match.create({ matchId: 'm3', mode: 'duel', practice: true, duration: 50, players: [] });
  const g = await Match.aggregate([{ $match: { practice: false } }, { $group: { _id: '$mode', n: { $sum: 1 }, avg: { $avg: '$duration' } } }]);
  assert.deepEqual(g, [{ _id: 'brawlball', n: 2, avg: 150 }]);
  const agg = await User.aggregate([{ $unwind: '$brawlers' }, { $sort: { 'brawlers.trophies': -1 } }, { $limit: 1 }, { $project: { username: 1, brawler: '$brawlers.id', value: '$brawlers.trophies' } }]);
  assert.equal(agg.length, 1); assert.ok('value' in agg[0]);
  const m = await Match.findOne({ matchId: 'm3' }); await m.deleteOne(); assert.equal(await Match.countDocuments({ matchId: 'm3' }), 0);
});
test('KALICILIK: kapat/aç sonrası tüm veri geri gelir; unique indeks yeniden kurulur', async () => {
  const before = await User.countDocuments({}); const u = await User.findOne({ username: 'Alpha' }); u.gold = 31337; u.brawlers[0].trophies = 55; await u.save();
  await db.disconnect(); await db.connect({ databaseUrl: '', dataDir: dir });
  assert.equal(await User.countDocuments({}), before);
  const r = await User.findOne({ username: 'Alpha' }); assert.equal(r.gold, 31337); assert.equal(r.brawlers[0].trophies, 55); assert.ok(r.createdAt instanceof Date);
  assert.ok(r.lastLogin instanceof Date);
  await assert.rejects(User.create(mk('Alpha2', { email: 'alpha@x.io' })), e => e.code === 11000);
  const c = await Clan.findOne({ name: 'PopClan' }); assert.equal(c.members.length, 2);
});
test('SQLite dosyası gerçek bir SQLite veritabanıdır ve veriler tabloda durur', async () => {
  const st = db.getStore(); assert.ok(st.file.endsWith('.sqlite')); assert.ok(['better-sqlite3', 'node:sqlite'].includes(st.driver));
  assert.equal(fs.readFileSync(st.file).subarray(0, 15).toString(), 'SQLite format 3');
  const row = st.db.prepare("SELECT COUNT(*) AS n FROM docs WHERE coll = 'users'").get(); assert.equal(Number(row.n), await User.countDocuments({}));
});
test('çökme dayanıklılığı: süreç öldürülse bile (kapatma yapılmadan) tamamlanan yazma kaybolmaz', async () => {
  const { spawnSync } = require('child_process'); const d2 = path.join(os.tmpdir(), 'bl-crash-' + crypto.randomBytes(3).toString('hex'));
  const code = `const db=require(${JSON.stringify(path.join(__dirname, '..', 'server', 'db'))});const User=require(${JSON.stringify(path.join(__dirname, '..', 'server', 'models', 'User'))});
    db.connect({databaseUrl:'',dataDir:${JSON.stringify(d2)}}).then(async()=>{await User.create({username:'Crash',usernameLower:'crash',email:'c@x.io',passwordHash:'h',brawlers:[{id:'granit'}],gold:777});process.kill(process.pid,'SIGKILL');});`;
  spawnSync(process.execPath, ['-e', code]);
  await db.connect({ databaseUrl: '', dataDir: d2 }); const u = await User.findOne({ username: 'Crash' }); assert.ok(u); assert.equal(u.gold, 777);
  await db.disconnect(); await db.connect({ databaseUrl: '', dataDir: dir }); fs.rmSync(d2, { recursive: true, force: true });
});
test('eski ndjson veritabanı (önceki sürüm) ilk açılışta SQLite\'a aktarılır, hiçbir kayıt kaybolmaz', async () => {
  const d3 = path.join(os.tmpdir(), 'bl-legacy-' + crypto.randomBytes(3).toString('hex')); fs.mkdirSync(d3, { recursive: true });
  const doc = { _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', username: 'Eski', usernameLower: 'eski', email: 'e@x.io', passwordHash: 'h', role: 'user', gold: 4321, trophies: 50, brawlers: [{ id: 'granit', level: 3, trophies: 50, highest: 50, wins: 2 }], createdAt: { $date: 1700000000000 }, __v: 0 };
  fs.writeFileSync(path.join(d3, 'brawl-legends.ndjson'), JSON.stringify({ c: 'users', o: 's', d: doc }) + '\n' + JSON.stringify({ c: 'users', o: 's', d: { ...doc, _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', username: 'Silinen', usernameLower: 'silinen', email: 's@x.io' } }) + '\n' + JSON.stringify({ c: 'users', o: 'd', i: 'bbbbbbbbbbbbbbbbbbbbbbbb' }) + '\n{"c":"users","o":"s","d":{"_id":"cc');
  await db.disconnect(); await db.connect({ databaseUrl: '', dataDir: d3 });
  assert.equal(await User.countDocuments({}), 1); const u = await User.findOne({ username: 'Eski' }); assert.equal(u.gold, 4321); assert.equal(u.brawlers[0].level, 3); assert.ok(u.createdAt instanceof Date);
  assert.ok(fs.existsSync(path.join(d3, 'brawl-legends.ndjson.imported')));
  await db.disconnect(); await db.connect({ databaseUrl: '', dataDir: d3 }); assert.equal(await User.countDocuments({}), 1);   // ikinci açılışta tekrar içe aktarılmaz
  await db.disconnect(); await db.connect({ databaseUrl: '', dataDir: dir }); fs.rmSync(d3, { recursive: true, force: true });
});
test('her iki SQLite sürücüsü de çalışır (better-sqlite3 ve node:sqlite)', async () => {
  const Module = require('module'); const orig = Module._load; const d4 = path.join(os.tmpdir(), 'bl-drv-' + crypto.randomBytes(3).toString('hex'));
  const seen = [];
  for (const block of [null, 'better-sqlite3']) {
    Module._load = function (req, ...a) { if (block && req === block) throw new Error('blocked'); return orig.call(this, req, ...a); };
    try { await db.disconnect(); await db.connect({ databaseUrl: '', dataDir: d4, dbName: 'drv' }); seen.push(db.getStore().driver); await User.create(mk('Drv' + seen.length)); } finally { Module._load = orig; }
  }
  await db.disconnect(); await db.connect({ databaseUrl: '', dataDir: d4, dbName: 'drv' }); assert.equal(await User.countDocuments({}), 2);   // iki sürücü aynı dosyayı okur
  assert.ok(seen.includes('node:sqlite')); await db.disconnect(); await db.connect({ databaseUrl: '', dataDir: dir }); fs.rmSync(d4, { recursive: true, force: true });
});
test('iki süreç aynı veri klasörünü açamaz (kilit)', async () => {
  const { spawnSync } = require('child_process');
  fs.writeFileSync(path.join(dir, 'brawl-legends.lock'), String(process.ppid));   // canlı başka PID
  const r = spawnSync(process.execPath, ['-e', `require('${path.join(__dirname, '..', 'server', 'db').replace(/\\/g, '/')}').connect({databaseUrl:'',dataDir:${JSON.stringify(dir)}}).then(()=>process.exit(0),e=>{console.log(e.message);process.exit(3)})`]);
  fs.writeFileSync(path.join(dir, 'brawl-legends.lock'), String(process.pid));
  assert.equal(r.status, 3); assert.match(String(r.stdout), /başka bir sunucu/);
});

test('mongoexport (Extended JSON) dosyalarından içe aktarma: kullanıcı, klan referansı ve maç korunur; tekrar çalıştırma çoğaltmaz', async () => {
  const d5 = path.join(os.tmpdir(), 'bl-imp-' + crypto.randomBytes(3).toString('hex')); const src = path.join(d5, 'src'); fs.mkdirSync(src, { recursive: true });
  const uid = 'dddddddddddddddddddddddd', cid = 'eeeeeeeeeeeeeeeeeeeeeeee';
  fs.writeFileSync(path.join(src, 'users.json'), JSON.stringify({ _id: { $oid: uid }, username: 'Mongo', usernameLower: 'mongo', email: 'm@x.io', passwordHash: 'h', gold: { $numberInt: '555' }, trophies: 70, clan: { $oid: cid }, brawlers: [{ id: 'granit', trophies: 70 }], createdAt: { $date: '2024-01-01T00:00:00Z' } }) + '\n');
  fs.writeFileSync(path.join(src, 'clans.json'), JSON.stringify({ _id: { $oid: cid }, name: 'MKlan', tag: 'MK', members: [{ user: { $oid: uid }, role: 'leader' }] }) + '\n');
  fs.writeFileSync(path.join(src, 'matches.json'), JSON.stringify({ _id: { $oid: 'ffffffffffffffffffffffff' }, matchId: 'x1', mode: 'duel', players: [{ user: { $oid: uid }, result: 'win' }] }) + '\n');
  const { importDir } = require('../scripts/import-mongoexport');
  await db.disconnect();
  const r1 = await importDir(src, { dataDir: d5, databaseUrl: '', log: () => {} }); assert.deepEqual([r1.imported.User, r1.imported.Clan, r1.imported.Match, r1.failed.length], [1, 1, 1, 0]);
  const r2 = await importDir(src, { dataDir: d5, databaseUrl: '', log: () => {} }); assert.deepEqual([r2.imported.User, r2.skipped.User], [0, 1]);
  await db.connect({ databaseUrl: '', dataDir: d5 });
  const u = await User.findOne({ username: 'Mongo' }); assert.equal(u.gold, 555); assert.equal(u.clan, cid); assert.ok(u.createdAt instanceof Date);
  assert.equal((await Clan.findById(u.clan).populate('members.user', 'username')).members[0].user.username, 'Mongo'); assert.equal(await Match.countDocuments({}), 1);
  await db.disconnect(); await db.connect({ databaseUrl: '', dataDir: dir }); fs.rmSync(d5, { recursive: true, force: true });
});

test('eski kayıt okunurken eksik alanlar şema varsayılanıyla dolar (Klan/Kullanıcı 500 vermez)', async () => {
  const c = await Clan.create({ name: 'EskiKlan', tag: 'EK', members: [] });
  const coll = db.getStore().collection('clans'); const raw = JSON.parse(JSON.stringify(coll.get(c._id)));
  delete raw.applications; delete raw.mutes; delete raw.points; delete raw.invites; coll.commit(raw._id, raw);
  const back = await Clan.findById(c._id);
  assert.deepEqual(back.applications, []); assert.deepEqual(back.mutes, []); assert.equal(back.points, 0);
});
