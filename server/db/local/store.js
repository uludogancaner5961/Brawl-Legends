'use strict';
/* Kalıcı depo: SQLite (WAL, synchronous=FULL). Belgeler JSON olarak `docs` tablosunda saklanır;
   hızlı sorgu için bellekte önbelleklenir, her yazma önce SQLite'a (anında, kalıcı) sonra belleğe gider. */
const fs = require('fs');
const path = require('path');
const { clone } = require('../schema');

function stringify(o) { return JSON.stringify(o, function (k, v) { const raw = this[k]; return raw instanceof Date ? { $date: raw.getTime() } : v; }); }
function parse(line) { return JSON.parse(line, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length === 1 && typeof v.$date === 'number' ? new Date(v.$date) : v)); }

function dupError(coll, idx, doc) {
  const keyValue = {}; for (const f of idx.fields) keyValue[f] = f.split('.').reduce((o, p) => (o == null ? o : o[p]), doc) ?? null;
  const e = new Error(`Yinelenen anahtar (E11000) collection: ${coll} index: ${idx.name} dup key: ${JSON.stringify(keyValue)}`);
  e.name = 'DuplicateKeyError'; e.code = 11000; e.keyPattern = Object.fromEntries(idx.fields.map(f => [f, 1])); e.keyValue = keyValue;
  return e;
}

class Collection {
  constructor(store, name) { this.store = store; this.name = name; this.docs = new Map(); this.indexes = []; }
  ensureIndexes(defs) {
    for (const d of defs) {
      if (this.indexes.some(i => i.name === d.name)) continue;
      const idx = { name: d.name, fields: d.fields, unique: d.unique, map: d.unique ? new Map() : null, enforced: !!d.unique };
      if (idx.unique) {
        for (const doc of this.docs.values()) {
          const k = this._key(idx, doc);
          if (idx.map.has(k)) { idx.enforced = false; idx.map.clear(); console.warn(`[db] UYARI: "${this.name}.${idx.name}" benzersiz indeksi uygulanamadı: mevcut kayıtlarda tekrar eden değer var (veri silinmedi).`); break; }
          idx.map.set(k, doc._id);
        }
      }
      this.indexes.push(idx);
    }
  }
  _key(idx, doc) { return JSON.stringify(idx.fields.map(f => { const v = f.split('.').reduce((o, p) => (o == null ? o : o[p]), doc); return v === undefined ? null : (v instanceof Date ? v.getTime() : v); })); }
  get(id) { return this.docs.get(String(id)); }
  all() { return this.docs.values(); }
  get size() { return this.docs.size; }
  findUnique(field, value) {
    const idx = this.indexes.find(i => i.enforced && i.fields.length === 1 && i.fields[0] === field);
    if (!idx) return undefined;
    const id = idx.map.get(JSON.stringify([value instanceof Date ? value.getTime() : value]));
    return id === undefined ? null : this.docs.get(id) || null;
  }
  /** Tek yazma noktası: benzersizlik denetler, belleği ve günlüğü günceller. next=null -> sil. */
  commit(id, next) {
    id = String(id);
    const prev = this.docs.get(id);
    if (next) {
      for (const idx of this.indexes) {
        if (!idx.enforced) continue;
        const k = this._key(idx, next); const owner = idx.map.get(k);
        if (owner !== undefined && owner !== id) throw dupError(this.name, idx, next);
      }
    }
    if (next) this.store._put(this.name, id, next); else if (prev) this.store._del(this.name, id);   // önce SQLite (kalıcı), başarısızsa bellek değişmez
    for (const idx of this.indexes) if (idx.enforced && prev) { const k = this._key(idx, prev); if (idx.map.get(k) === id) idx.map.delete(k); }
    if (next) { this.docs.set(id, next); for (const idx of this.indexes) if (idx.enforced) idx.map.set(this._key(idx, next), id); }
    else if (prev) this.docs.delete(id);
  }
  _loadSet(doc) { this.docs.set(String(doc._id), doc); }
  _loadDel(id) { this.docs.delete(String(id)); }
}

/* SQLite sürücüsü: better-sqlite3 (varsa) -> yoksa Node'un yerleşik node:sqlite modülü (Node 22.5+). */
function openSqlite(file) {
  try {
    const D = require('better-sqlite3'); const d = new D(file);
    return { kind: 'better-sqlite3', exec: s => d.exec(s), prepare: s => d.prepare(s), close: () => d.close() };
  } catch (e1) {
    try {
      const orig = process.emitWarning;
      process.emitWarning = function (w, ...r) { if (/SQLite is an experimental/i.test(String(w && w.message || w))) return; return orig.call(process, w, ...r); };
      let S; try { S = require('node:sqlite'); } finally { process.emitWarning = orig; }
      const d = new S.DatabaseSync(file);
      return { kind: 'node:sqlite', exec: s => d.exec(s), prepare: s => d.prepare(s), close: () => d.close() };
    } catch (e2) {
      throw new Error('SQLite sürücüsü yüklenemedi. "npm install" ile better-sqlite3 kurun veya Node.js 22.5+ kullanın. (' + e1.message.split('\n')[0] + ')');
    }
  }
}

class Store {
  constructor(dir, name) {
    this.dir = dir; this.name = name; this.file = path.join(dir, name + '.sqlite'); this.legacyFile = path.join(dir, name + '.ndjson');
    this.lockFile = path.join(dir, name + '.lock'); this.colls = new Map(); this.closed = false;
  }
  open() {
    fs.mkdirSync(this.dir, { recursive: true });
    this._lock();
    try {
      this.db = openSqlite(this.file); this.driver = this.db.kind;
      this.db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = FULL; PRAGMA busy_timeout = 5000;');
      this.db.exec('CREATE TABLE IF NOT EXISTS docs (coll TEXT NOT NULL, id TEXT NOT NULL, doc TEXT NOT NULL, PRIMARY KEY (coll, id)) WITHOUT ROWID; CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);');
      this.stPut = this.db.prepare('INSERT OR REPLACE INTO docs (coll, id, doc) VALUES (?, ?, ?)');
      this.stDel = this.db.prepare('DELETE FROM docs WHERE coll = ? AND id = ?');
      this.stAll = this.db.prepare('SELECT coll, id, doc FROM docs');
      let n = 0;
      for (const r of this.stAll.all()) { this.collection(r.coll)._loadSet(parse(r.doc)); n++; }
      if (n === 0) this._importLegacy();
    } catch (e) { this._unlock(); throw e; }
    this._exitHook = () => this.close(); process.on('exit', this._exitHook);
    this._sig = ['SIGINT', 'SIGTERM'].map(s => { const h = () => { this.close(); process.exit(0); }; if (process.listenerCount(s) === 0) { process.once(s, h); return [s, h]; } return null; }).filter(Boolean);
    return this;
  }
  /** Eski sürümün ndjson dosyası varsa tek seferlik, tek işlemde (transaction) SQLite'a aktarır; dosya silinmez, .imported olarak saklanır. */
  _importLegacy() {
    if (!fs.existsSync(this.legacyFile)) return;
    const live = new Map(); let bad = 0;
    for (const line of fs.readFileSync(this.legacyFile, 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { const r = parse(line); if (r.o === 's') live.set(r.c + '\u0000' + r.d._id, [r.c, r.d]); else if (r.o === 'd') live.delete(r.c + '\u0000' + r.i); } catch (e) { bad++; }
    }
    this.db.exec('BEGIN');
    try { for (const [c, d] of live.values()) { this.stPut.run(c, String(d._id), stringify(d)); this.collection(c)._loadSet(d); } this.db.exec('COMMIT'); }
    catch (e) { this.db.exec('ROLLBACK'); throw e; }
    fs.renameSync(this.legacyFile, this.legacyFile + '.imported');
    console.log(`[db] Eski dosya veritabanından ${live.size} kayıt SQLite'a aktarıldı (${this.legacyFile}.imported olarak saklandı).`);
  }
  _lock() {
    try {
      if (fs.existsSync(this.lockFile)) {
        const pid = parseInt(fs.readFileSync(this.lockFile, 'utf8'), 10);
        let alive = false; if (pid && pid !== process.pid) { try { process.kill(pid, 0); alive = true; } catch (e) { alive = e.code === 'EPERM'; } }
        if (alive) throw new Error(`Veri klasörü (${this.dir}) başka bir sunucu süreci (PID ${pid}) tarafından kullanılıyor. Önce onu kapatın.`);
      }
      fs.writeFileSync(this.lockFile, String(process.pid));
    } catch (e) { if (/başka bir sunucu/.test(e.message)) throw e; }
  }
  _unlock() { try { fs.unlinkSync(this.lockFile); } catch (e) { /* yok */ } }
  collection(name) { let c = this.colls.get(name); if (!c) { c = new Collection(this, name); this.colls.set(name, c); } return c; }
  _put(coll, id, doc) { this.db.exec('SAVEPOINT p'); try { this.stPut.run(coll, id, stringify(doc)); this.db.exec('RELEASE p'); } catch (e) { this.db.exec('ROLLBACK TO p; RELEASE p'); throw e; } }
  _del(coll, id) { this.stDel.run(coll, id); }
  async flush() { return true; /* yazmalar anında SQLite'a gider */ }
  stats() { return { driver: this.driver, pending: 0, fails: 0 }; }
  async getMeta(k) { const r = this.db.prepare('SELECT v FROM meta WHERE k = ?').get(k); return r ? r.v : null; }
  async setMeta(k, v) { this.db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)').run(k, String(v)); }
  async snapshot(label) { this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); const f = this.file + '.pre-' + label + '.bak'; if (!fs.existsSync(f)) fs.copyFileSync(this.file, f); return f; }
  async close() {
    if (this.closed) return; this.closed = true;
    try { this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch (e) { /* yok */ }
    try { this.db.close(); } catch (e) { /* yok */ }
    if (this._exitHook) process.removeListener('exit', this._exitHook);
    for (const [s, h] of this._sig || []) process.removeListener(s, h);
    this._unlock();
  }
  /** Tüm veriyi siler (yalnızca testler için). */
  async drop() { this.db.exec('DELETE FROM docs'); for (const c of this.colls.values()) { c.docs.clear(); for (const i of c.indexes) if (i.map) i.map.clear(); } }
  backup(dest) { this.db.exec('PRAGMA wal_checkpoint(TRUNCATE)'); fs.copyFileSync(this.file, dest); }
}
module.exports = { Store, Collection, stringify, parse };
