'use strict';
/* Supabase/PostgreSQL deposu testleri. TEST_DATABASE_URL (veya DATABASE_URL) yoksa ATLANIR (sahte başarı yok). */
const test = require('node:test'); const assert = require('node:assert/strict');
const url = process.env.TEST_DATABASE_URL;   // ASLA DATABASE_URL değil: testler tabloyu siler
process.env.ALLOW_DB_DROP = '1';
const db = require('../server/db');
const User = require('../server/models/User');
const skip = url ? false : 'TEST_DATABASE_URL tanımlı değil';
const mk = (n, extra) => ({ username: n, usernameLower: n.toLowerCase(), email: n.toLowerCase() + '@x.io', passwordHash: 'h', brawlers: [{ id: 'granit' }], ...extra });
const conn = (o = {}) => db.connect({ databaseUrl: url, ...o });

test('postgres: kayıtlar kapat/aç sonrası geri gelir, tarih ve alt belgeler korunur', { skip }, async () => {
  await conn(); await db.dropDatabase();
  const u = await User.create(mk('Pguser', { gold: 1234 })); u.brawlers[0].trophies = 41; u.brawlers.push({ id: 'alev' }); await u.save();
  await db.disconnect(); const info = await conn();
  assert.equal(info.mode, 'postgres'); assert.equal(await User.countDocuments({}), 1);
  const r = await User.findOne({ username: 'Pguser' }); assert.equal(r.gold, 1234); assert.equal(r.brawlers.length, 2); assert.equal(r.brawlers[0].trophies, 41); assert.ok(r.createdAt instanceof Date);
  await assert.rejects(User.create(mk('Other', { email: 'pguser@x.io' })), e => e.code === 11000);
  await db.disconnect();
});
test('postgres: tablolar RLS ile dışarıya kapalıdır (anon anahtar okuyamaz)', { skip }, async () => {
  await conn(); const st = db.getStore();
  const r = await st.pool.query("SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('bl_docs','bl_meta') ORDER BY 1");
  assert.deepEqual(r.rows.map(x => [x.relname, x.relrowsecurity]), [['bl_docs', true], ['bl_meta', true]]); await db.disconnect();
});
test('postgres: yazma kuyruğu — kapanışta bekleyen yazmalar boşaltılır (flush)', { skip }, async () => {
  await conn(); await db.dropDatabase();
  for (let i = 0; i < 60; i++) await User.create(mk('Bulk' + i));
  await db.disconnect();   // kuyruk henüz boşalmamış olabilir; close() flush eder
  await conn(); assert.equal(await User.countDocuments({}), 60); await db.disconnect();
});
test('postgres: bağlantı kesilse bile yazmalar kaybolmaz, yeniden denenir', { skip }, async () => {
  await conn(); await db.dropDatabase(); const st = db.getStore();
  await User.create(mk('Before'));
  await st.flush();
  // tüm havuz bağlantılarını sunucu tarafında öldür
  const killer = new (require('pg').Client)({ connectionString: url, ssl: false }); await killer.connect();
  await killer.query("SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE pid <> pg_backend_pid() AND datname = current_database() AND application_name = ''");
  await new Promise(r => setTimeout(r, 200));
  await User.create(mk('After')); const u = await User.findOne({ username: 'Before' }); u.gold = 999; await u.save();
  assert.ok(await st.flush(30000), 'kuyruk boşalmalı');
  const chk = await killer.query("SELECT count(*)::int AS n FROM bl_docs WHERE coll = 'users'"); assert.equal(chk.rows[0].n, 2);
  await killer.end(); await db.disconnect();
});
test('postgres: aynı veritabanını ikinci sunucu açamaz (advisory lock)', { skip }, async () => {
  await conn(); const { PgStore } = require('../server/db/local/store-pg');
  process.env.DB_LOCK_WAIT_MS = '1200'; const second = new PgStore(url, { name: 'brawl-legends', ssl: false });
  await assert.rejects(second.open(), /başka bir Brawl Legends sunucusu/); try { await second.pool.end(); } catch (e) {}
  delete process.env.DB_LOCK_WAIT_MS; await db.disconnect();
  const third = new PgStore(url, { name: 'brawl-legends', ssl: false }); await third.open(); await third.close();   // ilk kapanınca kilit serbest
});

test('sqlite -> supabase taşıma: kayıtlar eksiksiz kopyalanır, tekrar çalıştırma çoğaltmaz, kaynak değişmez', { skip }, async () => {
  const os = require('os'), path = require('path'), fs = require('fs'), crypto = require('crypto');
  const dir = path.join(os.tmpdir(), 'bl-mig-' + crypto.randomBytes(3).toString('hex'));
  await db.connect({ databaseUrl: '', dataDir: dir }); const u = await User.create(mk('Tasinan', { gold: 4321, trophies: 88 })); await User.create(mk('Tasinan2'));
  const Clan = require('../server/models/Clan'); await Clan.create({ name: 'TKlan', tag: 'TK', members: [{ user: u._id, role: 'leader' }] }); await db.disconnect();
  await conn(); await db.dropDatabase(); await db.disconnect();
  const { migrate } = require('../scripts/migrate-to-supabase');
  const r1 = await migrate({ url, srcDir: dir, log: () => {} }); assert.deepEqual([r1.copied.users, r1.copied.clans, r1.failed.length], [2, 1, 0]);
  const r2 = await migrate({ url, srcDir: dir, log: () => {} }); assert.deepEqual([r2.copied.users, r2.skipped.users], [0, 2]);
  await conn(); const t = await User.findOne({ username: 'Tasinan' }); assert.equal(t.gold, 4321); assert.equal(await Clan.countDocuments({}), 1); await db.dropDatabase(); await db.disconnect();
  await db.connect({ databaseUrl: '', dataDir: dir }); assert.equal(await User.countDocuments({}), 2); await db.disconnect(); fs.rmSync(dir, { recursive: true, force: true });
});
