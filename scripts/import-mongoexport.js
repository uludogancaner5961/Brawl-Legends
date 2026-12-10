'use strict';
/* Eski MongoDB verisini SQLite'a aktarır — MongoDB sürücüsü GEREKTİRMEZ.
   1) Eski MongoDB'den her koleksiyonu dışa aktarın (mongoexport, satır başına bir JSON):
        mongoexport --uri="mongodb://127.0.0.1:27017/brawl-legends" --collection=users --out=users.json
      (users, matches, clans, friends, notifications, bans, announcements, characters)
   2) npm run import:mongoexport -- <klasör>     (klasörde users.json, clans.json ... bulunur)
   Mevcut kayıtlar (aynı _id) atlanır; hiçbir şey silinmez. Kullanıcı adı çakışırsa ada numara eklenir. */
const fs = require('fs'); const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const db = require('../server/db');
const NAMES = { User: 'users', Match: 'matches', Clan: 'clans', Character: 'characters', Friend: 'friends', Notification: 'notifications', Ban: 'bans', Announcement: 'announcements' };

function convert(v) {   // MongoDB Extended JSON -> düz değerler
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(convert);
  const k = Object.keys(v);
  if (k.length === 1 && k[0] === '$oid') return String(v.$oid);
  if (k.length === 1 && k[0] === '$date') return new Date(typeof v.$date === 'object' ? Number(v.$date.$numberLong) : v.$date);
  if (k.length === 1 && (k[0] === '$numberInt' || k[0] === '$numberLong' || k[0] === '$numberDouble')) return Number(v[k[0]]);
  const o = {}; for (const x of k) o[x] = convert(v[x]); return o;
}
async function importDir(dir, { dataDir, databaseUrl, log = console.log } = {}) {
  const info = await db.connect({ dataDir, databaseUrl }); const store = db.getStore(); const rep = { imported: {}, skipped: {}, renamed: [], failed: [] };
  try {
    for (const [model, coll] of Object.entries(NAMES)) {
      const f = path.join(dir, coll + '.json'); const c = store.collection(coll); rep.imported[model] = 0; rep.skipped[model] = 0;
      if (!fs.existsSync(f)) continue;
      const text = fs.readFileSync(f, 'utf8').trim(); const rows = text.startsWith('[') ? JSON.parse(text) : text.split('\n').filter(Boolean).map(l => JSON.parse(l));
      for (const raw of rows) {
        const doc = convert(raw); const id = String(doc._id);
        if (c.get(id)) { rep.skipped[model]++; continue; }
        try { c.commit(id, doc); rep.imported[model]++; }
        catch (e) {
          if (e.code === 11000 && model === 'User') {
            let ok = false;
            for (let i = 2; i < 60 && !ok; i++) { const nm = String(doc.username).slice(0, 12) + '_' + i; try { c.commit(id, { ...doc, username: nm, usernameLower: nm.toLowerCase() }); ok = true; rep.imported[model]++; rep.renamed.push(`${doc.username} -> ${nm}`); } catch (e2) { if (e2.code !== 11000) throw e2; } }
            if (!ok) rep.failed.push({ model, id, error: e.message });
          } else rep.failed.push({ model, id, error: e.message });
        }
      }
      log(`${model}: ${rep.imported[model]} kayıt aktarıldı${rep.skipped[model] ? `, ${rep.skipped[model]} zaten vardı` : ''}`);
    }
  } finally { await db.disconnect(); }
  if (rep.renamed.length) log('Yeniden adlandırılanlar: ' + rep.renamed.join(', '));
  if (rep.failed.length) { const out = path.join(info.dataDir, 'import-failed.json'); fs.writeFileSync(out, JSON.stringify(rep.failed, null, 2)); log(`UYARI: ${rep.failed.length} kayıt aktarılamadı → ${out}`); }
  return rep;
}
module.exports = { importDir, convert };
if (require.main === module) {
  const dir = process.argv[2]; if (!dir) { console.error('Kullanım: npm run import:mongoexport -- <mongoexport klasörü>'); process.exit(1); }
  importDir(dir).then(() => console.log('Tamam.')).catch(e => { console.error('Başarısız:', e.message); process.exit(1); });
}
