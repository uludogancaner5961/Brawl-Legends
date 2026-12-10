'use strict';
/* Veritabanı katmanı: SQLite (kalıcı, tek dosya). MongoDB/Mongoose KULLANILMAZ.
   Modeller Mongoose benzeri bir arayüz sunar (server/db/local/*); veriler SQLite dosyasında saklanır. */
const path = require('path');
const { Schema, newId } = require('./schema');
const { createModel, pluralize } = require('./local/model');
const { Store } = require('./local/store');
const { PgStore } = require('./local/store-pg');

const state = { store: null, gen: 0, models: new Map(), entries: new Map() };

function impl(entry) {
  if (!state.store) throw new Error('Veritabanı henüz başlatılmadı (db.connect çağrılmadı).');
  if (entry.impl && entry.gen === state.gen) return entry.impl;
  entry.impl = state.models.get(entry.name) || createModel(entry.name, entry.schema, state.store, state.models);
  entry.gen = state.gen; return entry.impl;
}
function model(name, schema) {
  if (state.entries.has(name)) return state.entries.get(name).proxy;
  const entry = { name, schema, impl: null, gen: -1 };
  entry.proxy = new Proxy(function () {}, {
    get(_, prop) { const m = impl(entry); const v = m[prop]; return typeof v === 'function' && typeof prop === 'string' && prop !== 'prototype' && !/^[A-Z]/.test(prop) ? v.bind(m) : v; },
    construct(_, args) { return new (impl(entry))(...args); },
    has(_, prop) { return prop in impl(entry); },
    getPrototypeOf() { return Object.getPrototypeOf(impl(entry)); }
  });
  state.entries.set(name, entry);
  return entry.proxy;
}

/** opts: { databaseUrl, dataDir, dbName }.
   DATABASE_URL (Supabase/Postgres) tanımlıysa Postgres, değilse yerel SQLite dosyası kullanılır. */
async function connect(opts = {}) {
  if (state.store) await disconnect();
  const url = (opts.databaseUrl !== undefined ? opts.databaseUrl : (process.env.DATABASE_URL || process.env.SUPABASE_DB_URL || '')).trim();
  const name = opts.dbName || process.env.DB_NAME || 'brawl-legends';
  let info;
  if (url) {
    const st = new PgStore(url, { name, ssl: opts.ssl, lock: opts.lock }); await st.open();
    state.store = st; info = { mode: 'postgres', driver: 'postgres', file: st.file, host: st.host, loaded: st.loaded };
  } else {
    const dir = path.resolve(opts.dataDir || process.env.DB_DIR || path.join(__dirname, '..', '..', 'data'));
    state.store = new Store(dir, name).open(); info = { mode: 'sqlite', driver: state.store.driver, file: state.store.file, dataDir: dir };
  }
  state.models = new Map(); state.gen++;
  for (const e of state.entries.values()) impl(e);   // populate için tüm modelleri bağla
  state.info = info; return info;
}
async function disconnect() { if (state.store) { await state.store.close(); } state.store = null; state.gen++; }
async function dropDatabase() {
  if (!state.store) return;
  // Güvenlik: gerçek (Postgres) veritabanını yalnızca testler (ALLOW_DB_DROP=1) silebilir
  if (state.info.mode === 'postgres' && process.env.ALLOW_DB_DROP !== '1') throw new Error('Postgres veritabanı silme engellendi (ALLOW_DB_DROP=1 gerekir).');
  await state.store.drop();
}
const isConnected = () => !!state.store && !state.store.closed;
const stats = () => (state.store ? state.store.stats() : null);

module.exports = { Schema, model, connect, disconnect, dropDatabase, isConnected, stats, newId, pluralize, mode: () => (state.store ? state.info.mode : null), getStore: () => state.store };
