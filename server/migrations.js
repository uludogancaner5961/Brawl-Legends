'use strict';
/* Güvenli veritabanı geçişleri. Her adım idempotenttir (tekrar çalışsa zarar vermez), hiçbir kullanıcı verisi silinmez.
   v2 (Büyük Ekonomi Güncellemesi):
     - Tüm hesaplara TEK SEFERLİK 1000 elmas hoş geldin hediyesi (welcomeGift.granted bayrağı ile; ikinci kez verilmez)
     - Karakter parçacığı sistemi kaldırıldı: eski `shards` alanı silinir, biriken parçalar altına çevrilir (kayıp olmasın)
     - peakTrophies (Kupa Yolu için ulaşılan en yüksek kupa) hesaplanır
   Çalışmadan önce veritabanı yedeği alınır (SQLite: .pre-v2.bak dosyası, Postgres: bl_docs_bak_pre_v2 tablosu). */
const db = require('./db');
const User = require('./models/User');
const C = require('../shared/constants');
const { withUserLock } = require('./util');

const SHARD_GOLD = { common: 0, rare: 3, epic: 6, mythic: 10, legendary: 12 };   // parça başına altın karşılığı

async function migrateUser(id) {
  return withUserLock(id, async () => {
    const u = await User.findById(id); if (!u) return null;
    const rep = { gift: false, shardGold: 0, shardsRemoved: false };
    if (!u.welcomeGift || !u.welcomeGift.granted) {
      u.gems += C.WELCOME_GEMS; u.welcomeGift = { granted: true, seen: false, at: new Date(), gems: C.WELCOME_GEMS }; rep.gift = true;
    }
    if (u.shards !== undefined) {
      const CH = require('../shared/characters'); let gold = 0;
      for (const [cid, n] of Object.entries(u.shards || {})) { const ch = CH.byId[cid]; gold += Math.round((Number(n) || 0) * (ch ? (SHARD_GOLD[ch.rarity] ?? 3) : 3)); }
      if (gold > 0) u.gold += gold; rep.shardGold = gold; delete u.shards; rep.shardsRemoved = true;
    }
    const peak = Math.max(u.peakTrophies || 0, u.trophies || 0, u.brawlers.reduce((s, b) => s + (b.highest || 0), 0));
    if (peak !== u.peakTrophies) u.peakTrophies = peak;
    if (!u.trophyRoad) u.trophyRoad = { claimed: [] };
    await u.save();
    return rep;
  });
}

async function runMigrations(log = console.log) {
  const store = db.getStore();
  const ver = Number(await store.getMeta('schema_version')) || 1;
  if (ver >= 2) return { ran: false, version: ver };
  const users = await User.find({}).select('_id');
  if (users.length) { const b = await store.snapshot('pre_v2'); log(`[geçiş] Yedek alındı: ${b}`); }
  let gifts = 0, shardUsers = 0;
  for (const { _id } of users) {
    const r = await migrateUser(_id); if (!r) continue;
    if (r.gift) gifts++;
    if (r.shardsRemoved) shardUsers++;
    if (r.shardGold > 0) { try { await require('./util').notify(_id, 'migration', `Karakter parçaları kaldırıldı; ${r.shardGold} altın karşılık hesabına eklendi.`, { gold: r.shardGold }); } catch (e) { /* bildirim kritik değil */ } }
  }
  await store.flush();
  await store.setMeta('schema_version', 2);
  log(`[geçiş] v2 tamamlandı: ${users.length} hesap, ${gifts} hesaba ${C.WELCOME_GEMS} elmas hediye, ${shardUsers} hesapta parçacık alanı temizlendi.`);
  return { ran: true, version: 2, users: users.length, gifts, shardUsers };
}
module.exports = { runMigrations, migrateUser };
