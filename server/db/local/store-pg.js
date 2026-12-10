'use strict';
/* PostgreSQL / Supabase deposu.
   Belgeler `bl_docs` tablosunda (jsonb) tutulur; açılışta tamamı belleğe yüklenir, okumalar bellekten yapılır.
   Yazmalar bellekte anında görünür ve sıralı bir kuyrukla (belge başına birleştirilerek, toplu transaction) Postgres'e yazılır.
   Bağlantı koparsa yazmalar kuyrukta bekler ve tekrar denenir; kapanışta (SIGTERM) kuyruk boşaltılır. */
const { Collection, stringify, parse } = require('./store');

const sleep = ms => new Promise(r => setTimeout(r, ms));

class PgStore {
  constructor(url, opts = {}) {
    this.url = url; this.name = opts.name || 'brawl-legends'; this.driver = 'postgres';
    this.colls = new Map(); this.pending = new Map(); this.timer = null; this.draining = null; this.fails = 0; this.closed = false;
    this.lastOkAt = 0; this.lastError = null; this.written = 0;
    const u = (() => { try { return new URL(url); } catch (e) { return null; } })();
    this.host = u ? u.host : '?'; this.file = this.host + ' (postgres)';
    this.ssl = opts.ssl !== undefined ? opts.ssl : !/^(false|0|off|disable)$/i.test(process.env.DATABASE_SSL || '') && !(u && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname));
    this.useLock = opts.lock !== undefined ? opts.lock : !(/^(off|0|false)$/i.test(process.env.DB_LOCK || '') || (u && u.port === '6543'));
  }
  async open() {
    let Pool; try { ({ Pool } = require('pg')); } catch (e) { throw new Error('"pg" paketi kurulu değil: npm install'); }
    this.pool = new Pool({ connectionString: this.url, ssl: this.ssl ? { rejectUnauthorized: false } : false, max: 4, connectionTimeoutMillis: 15000, idleTimeoutMillis: 30000, keepAlive: true });
    this.pool.on('error', e => { this.lastError = e.message; });
    await this.pool.query('SELECT 1');
    await this.pool.query(`CREATE TABLE IF NOT EXISTS bl_docs (coll text NOT NULL, id text NOT NULL, doc jsonb NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (coll, id));
      CREATE TABLE IF NOT EXISTS bl_meta (k text PRIMARY KEY, v text);`);
    // Supabase'de public tablolar PostgREST ile (anon anahtarla) açılabilir: RLS ile dışarıya tamamen kapat. Sunucu postgres rolüyle bağlanır, RLS'yi aşar.
    try { await this.pool.query('ALTER TABLE bl_docs ENABLE ROW LEVEL SECURITY; ALTER TABLE bl_meta ENABLE ROW LEVEL SECURITY;'); } catch (e) { console.warn('[db] RLS etkinleştirilemedi:', e.message); }
    if (this.useLock) await this._lock();
    const res = await this.pool.query('SELECT coll, id, doc::text AS doc FROM bl_docs');
    for (const r of res.rows) this.collection(r.coll)._loadSet(parse(r.doc));
    this.loaded = res.rows.length; this.lastOkAt = Date.now();
    this._sig = ['SIGINT', 'SIGTERM'].map(s => { const h = () => { this.close().finally(() => process.exit(0)); }; if (process.listenerCount(s) === 0) { process.once(s, h); return [s, h]; } return null; }).filter(Boolean);
    return this;
  }
  /** Aynı veritabanına ikinci bir sunucunun yazmasını engeller (iki önbellek birbirinin verisini ezmesin). Dağıtım sırasında eski süreç kapanana kadar bekler. */
  async _lock() {
    const client = await this.pool.connect();
    if (this.closed) { client.release(true); return; }
    this.lockClient = client;
    client.on('error', e => {   // kilit bağlantısı koptuysa (kilit düşer) yeniden almayı dene
      this.lastError = e.message; if (this.lockClient === client) this.lockClient = null;
      if (this.closed) return;
      console.warn('[db] kilit bağlantısı koptu, yeniden alınıyor:', e.message);
      clearTimeout(this._relockTimer);
      this._relockTimer = setTimeout(() => { if (!this.closed && !this.lockClient) this._locking = this._lock().catch(err => console.error('[db] UYARI: kilit yeniden alınamadı:', err.message)); }, 1000);
    });
    const wait = Number(process.env.DB_LOCK_WAIT_MS) || 30000, t0 = Date.now();
    for (;;) {
      const r = await client.query("SELECT pg_try_advisory_lock(hashtext('brawl-legends:' || $1)) AS ok", [this.name]);
      if (r.rows[0].ok) return;
      if (Date.now() - t0 > wait) {
        if (this.lockClient === client) this.lockClient = null; client.release(true);
        throw new Error('Bu veritabanını başka bir Brawl Legends sunucusu kullanıyor (kilit alınamadı). Eski süreci kapatın. (DB_LOCK=off ile devre dışı bırakılabilir)');
      }
      await sleep(1500);
    }
  }
  collection(name) { let c = this.colls.get(name); if (!c) { c = new Collection(this, name); this.colls.set(name, c); } return c; }
  _enqueue(coll, id, doc) {
    if (this.closed) throw new Error('Veritabanı kapalı.');
    this.pending.set(coll + '\u0000' + id, { coll, id, doc });
    if (!this.timer && !this.draining) this.timer = setTimeout(() => { this.timer = null; this._drain(); }, 15);
  }
  _put(coll, id, doc) { this._enqueue(coll, id, stringify(doc)); }
  _del(coll, id) { this._enqueue(coll, id, null); }
  async _writeBatch(batch) {
    const ups = batch.filter(b => b.doc !== null), dels = batch.filter(b => b.doc === null);
    const c = await this.pool.connect(); let broken = false;
    try {
      await c.query('BEGIN');
      if (ups.length) await c.query('INSERT INTO bl_docs (coll, id, doc) SELECT c, i, d::jsonb FROM unnest($1::text[], $2::text[], $3::text[]) AS t(c, i, d) ON CONFLICT (coll, id) DO UPDATE SET doc = EXCLUDED.doc, updated_at = now()', [ups.map(b => b.coll), ups.map(b => b.id), ups.map(b => b.doc)]);
      if (dels.length) await c.query('DELETE FROM bl_docs WHERE (coll, id) IN (SELECT c, i FROM unnest($1::text[], $2::text[]) AS t(c, i))', [dels.map(b => b.coll), dels.map(b => b.id)]);
      await c.query('COMMIT');
    } catch (e) { broken = true; try { await Promise.race([c.query('ROLLBACK'), sleep(2000)]); } catch (e2) { /* bağlantı yok */ } throw e; } finally { c.release(broken); }   // hatalı bağlantı havuza geri verilmez
  }
  /** Zaman aşımlı yazma: takılan bir bağlantı kuyruğu sonsuza dek bekletmesin. */
  _writeBatchSafe(batch) {
    let t; const timeout = new Promise((_, rej) => { t = setTimeout(() => rej(new Error('Postgres yazma zaman aşımı (15 sn)')), 15000); });
    return Promise.race([this._writeBatch(batch), timeout]).finally(() => clearTimeout(t));
  }
  _drain() {
    if (this.draining) return this.draining;
    this.draining = (async () => {
      try {
        while (this.pending.size) {
          const batch = [...this.pending.values()]; this.pending = new Map();
          try { await this._writeBatchSafe(batch); this.fails = 0; this.lastOkAt = Date.now(); this.lastError = null; this.written += batch.length; }
          catch (e) {
            for (const b of batch) { const k = b.coll + '\u0000' + b.id; if (!this.pending.has(k)) this.pending.set(k, b); }   // daha yeni sürüm varsa ona dokunma
            this.fails++; this.lastError = e.message;
            console.error(`[db] Postgres yazma hatası (${this.fails}. deneme, ${this.pending.size} belge bekliyor): ${e.message}`);
            if (this.closed && this.fails >= 3) return;
            await sleep(Math.min(15000, 400 * 2 ** Math.min(this.fails, 6)));
          }
        }
      } finally { this.draining = null; if (this.pending.size && !this.closed && !this.timer) this.timer = setTimeout(() => { this.timer = null; this._drain(); }, 200); }
    })();
    return this.draining;
  }
  /** Bekleyen tüm yazmalar Postgres'e ulaşana kadar bekler (en fazla maxMs). */
  async flush(maxMs = 20000) {
    if (this.timer) { clearTimeout(this.timer); this.timer = null; }
    const t0 = Date.now();
    while ((this.pending.size || this.draining) && Date.now() - t0 < maxMs) { await this._drain(); if (this.pending.size) await sleep(100); }
    return this.pending.size === 0;
  }
  stats() { return { driver: 'postgres', pending: this.pending.size + (this.draining ? 1 : 0), fails: this.fails, lastOkAt: this.lastOkAt, lastError: this.lastError, written: this.written }; }
  async close() {
    if (this.closed) return; const ok = await this.flush(); this.closed = true;
    if (!ok) console.error(`[db] UYARI: kapanışta ${this.pending.size} yazma Postgres'e ulaştırılamadı!`);
    for (const [s, h] of this._sig || []) process.removeListener(s, h);
    clearTimeout(this._relockTimer);
    if (this._locking) await Promise.race([this._locking, sleep(3000)]);
    try { if (this.lockClient) { const c = this.lockClient; this.lockClient = null; await Promise.race([c.query('SELECT pg_advisory_unlock_all()'), sleep(2000)]); c.release(true); } } catch (e) { /* yok */ }
    try { await Promise.race([this.pool.end(), sleep(5000)]); } catch (e) { /* yok */ }
  }
  /** Tüm veriyi siler (yalnızca testler için). */
  async drop() { await this.flush(); for (const c of this.colls.values()) { c.docs.clear(); for (const i of c.indexes) if (i.map) i.map.clear(); } await this.pool.query('DELETE FROM bl_docs'); }
  /** Taşıma öncesi tablo yedeği (aynı veritabanında). */
  async snapshot(label) {
    await this.flush(); const t = 'bl_docs_bak_' + String(label).replace(/[^a-z0-9_]/gi, '_').toLowerCase();
    await this.pool.query(`CREATE TABLE IF NOT EXISTS ${t} AS SELECT * FROM bl_docs`); try { await this.pool.query(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`); } catch (e) { /* yok */ }
    return t;
  }
  async getMeta(k) { const r = await this.pool.query('SELECT v FROM bl_meta WHERE k = $1', [k]); return r.rows[0] ? r.rows[0].v : null; }
  async setMeta(k, v) { await this.pool.query('INSERT INTO bl_meta (k, v) VALUES ($1, $2) ON CONFLICT (k) DO UPDATE SET v = EXCLUDED.v', [k, String(v)]); }
}
module.exports = { PgStore };
