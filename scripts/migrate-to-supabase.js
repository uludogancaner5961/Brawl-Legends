'use strict';
/* Yerel SQLite verisini (hesaplar, kupalar, maçlar...) Supabase/PostgreSQL'e kopyalar. Kaynak dosyaya DOKUNMAZ.
   Kullanım:  DATABASE_URL="postgres://..." npm run migrate:supabase [-- ./data/brawl-legends.sqlite]
   Hedefte aynı _id'li kayıt varsa atlanır (üzerine yazılmaz); kullanıcı adı/e-posta çakışması olursa kayıt raporlanır. */
const fs = require('fs'); const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const { Store } = require('../server/db/local/store');
const { PgStore } = require('../server/db/local/store-pg');

async function migrate({ url, srcDir, srcName = 'brawl-legends', log = console.log }) {
  if (!url) throw new Error('DATABASE_URL (Supabase bağlantı adresi) gerekli.');
  const file = path.join(srcDir, srcName + '.sqlite');
  if (!fs.existsSync(file)) throw new Error('Kaynak SQLite dosyası bulunamadı: ' + file);
  // kaynak: salt-okunur kullanım için kopya üzerinde aç (kilit/WAL dosyalarına dokunma)
  const tmp = fs.mkdtempSync(path.join(require('os').tmpdir(), 'bl-src-')); fs.copyFileSync(file, path.join(tmp, srcName + '.sqlite'));
  for (const ext of ['-wal', '-shm']) if (fs.existsSync(file + ext)) fs.copyFileSync(file + ext, path.join(tmp, srcName + '.sqlite' + ext));
  const src = new Store(tmp, srcName).open();
  const dst = new PgStore(url, { name: srcName }); await dst.open();
  const rep = { copied: {}, skipped: {}, failed: [] };
  try {
    await dst.snapshot('pre_import');
    for (const [name, c] of src.colls) {
      const d = dst.collection(name); rep.copied[name] = 0; rep.skipped[name] = 0;
      for (const doc of c.all()) {
        if (d.get(doc._id)) { rep.skipped[name]++; continue; }
        try { d.commit(doc._id, doc); rep.copied[name]++; } catch (e) { rep.failed.push({ coll: name, id: doc._id, error: e.message }); }
      }
      log(`${name}: ${rep.copied[name]} kayıt kopyalandı${rep.skipped[name] ? `, ${rep.skipped[name]} zaten vardı` : ''}`);
    }
    if (!(await dst.flush(120000))) throw new Error('Kayıtların tamamı Postgres\'e yazılamadı.');
  } finally { await dst.close(); src.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
  if (rep.failed.length) log(`UYARI: ${rep.failed.length} kayıt kopyalanamadı: ` + JSON.stringify(rep.failed.slice(0, 5)));
  return rep;
}
module.exports = { migrate };
if (require.main === module) {
  const f = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, '..', 'data', 'brawl-legends.sqlite');
  migrate({ url: process.env.DATABASE_URL || process.env.SUPABASE_DB_URL, srcDir: path.dirname(f), srcName: path.basename(f, '.sqlite') })
    .then(() => console.log('Taşıma tamamlandı. Sunucuyu DATABASE_URL ile başlatın.')).catch(e => { console.error('Taşıma başarısız:', e.message); process.exit(1); });
}
