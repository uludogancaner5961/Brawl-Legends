'use strict';
/* SQLite tabanlı model katmanı (Mongoose benzeri arayüz, harici bağımlılık yok) */
const { compile, build, validate, validationError, nodeAt, clone, newId } = require('../schema');
const Q = require('./query');
const { applyUpdate, setPath } = require('./update');
const { aggregate } = require('./aggregate');

const POP = Symbol.for('bl.populated');
const STATE = Symbol.for('bl.state');

function pluralize(n) {
  n = n.toLowerCase();
  if (/(s|x|z|ch|sh)$/.test(n)) return n + 'es';
  if (/[^aeiou]y$/.test(n)) return n.slice(0, -1) + 'ies';
  return n + 's';
}
function cloneDepop(v) {
  if (v === null || typeof v !== 'object') return v;
  if (v instanceof Date) return new Date(v.getTime());
  if (Array.isArray(v)) return v.map(cloneDepop);
  if (v[POP]) return String(v._id);
  const o = {}; for (const k of Object.keys(v)) o[k] = cloneDepop(v[k]); return o;
}
function notFound() { const e = new Error('No document found for query'); e.name = 'DocumentNotFoundError'; return e; }
function versionError(name, id) { const e = new Error(`No matching document found for id "${id}" version for model "${name}"`); e.name = 'VersionError'; return e; }

function createModel(name, schema, store, models) {
  const compiled = compile(schema);
  const coll = store.collection(pluralize(name));
  coll.ensureIndexes(compiled.indexes);
  const ts = compiled.timestamps;

  function Model(data) {
    const d = build(compiled.root, data || {});
    Object.assign(this, d);
    Object.defineProperty(this, STATE, { value: { isNew: true, snap: null }, writable: true, enumerable: false });
  }
  const proto = Model.prototype;
  const hide = (k, v) => Object.defineProperty(proto, k, { value: v, writable: true, configurable: true, enumerable: false });
  for (const [k, fn] of Object.entries(schema.methods || {})) hide(k, fn);
  Object.defineProperty(proto, 'id', { get() { return this._id == null ? undefined : String(this._id); }, enumerable: false, configurable: true });
  Object.defineProperty(proto, 'isNew', { get() { return this[STATE].isNew; }, enumerable: false, configurable: true });
  hide('markModified', function () { /* fark tabanlı kaydetme: gerek yok */ });
  hide('toObject', function () { return cloneDepop(this); });
  hide('toJSON', function () { return cloneDepop(this); });
  hide('isModified', function (p) { const st = this[STATE]; if (st.isNew) return true; const cur = cloneDepop(this); const keys = p ? [String(p).split('.')[0]] : Object.keys({ ...cur, ...st.snap }); return keys.some(k => !Q.deepEq(cur[k], st.snap[k])); });
  hide('save', async function () {
    const st = this[STATE]; const cur = cloneDepop(this); const now = new Date();
    if (st.isNew) {
      const errors = {}; validate(compiled.root, cur, '', errors);
      if (Object.keys(errors).length) throw validationError(errors);
      if (ts) { cur.createdAt = cur.createdAt || now; cur.updatedAt = now; }
      if (cur.__v === undefined) cur.__v = 0;
      coll.commit(cur._id, cur);
      if (ts) { this.createdAt = cur.createdAt; this.updatedAt = cur.updatedAt; } this.__v = cur.__v;
      st.isNew = false; st.snap = clone(cur); return this;
    }
    const snap = st.snap; const keys = new Set([...Object.keys(cur), ...Object.keys(snap)]);
    keys.delete('_id'); keys.delete('__v'); keys.delete('createdAt'); keys.delete('updatedAt');
    const changed = [...keys].filter(k => !Q.deepEq(cur[k], snap[k]));
    if (!changed.length) return this;
    // şema tipleri/varsayılanlar: değişen alanları yeniden kur (alt belgelere _id, default, cast)
    const errors = {};
    for (const k of changed) {
      const node = compiled.root.f[k];
      if (node && cur[k] !== undefined) { cur[k] = build(node, cur[k], k); validate(node, cur[k], k, errors); }
    }
    if (Object.keys(errors).length) throw validationError(errors);
    const stored = coll.get(cur._id);
    if (!stored) throw notFound();
    const arrayChanged = changed.some(k => Array.isArray(cur[k]) || Array.isArray(snap[k]));
    if (arrayChanged && (stored.__v || 0) !== (snap.__v || 0)) throw versionError(name, cur._id);
    const next = clone(stored);
    for (const k of changed) { if (cur[k] === undefined) delete next[k]; else next[k] = cur[k]; }
    if (arrayChanged) next.__v = (stored.__v || 0) + 1;
    if (ts) next.updatedAt = now;
    coll.commit(next._id, next);
    for (const k of changed) if (cur[k] !== undefined && !Array.isArray(this[k]) && typeof cur[k] !== 'object') this[k] = cur[k];
    // yeni alt belgelerin _id/default değerlerini canlı belgeye yansıt (populate edilmiş alanlara dokunmadan)
    for (const k of changed) if (cur[k] !== undefined && typeof cur[k] === 'object' && !hasPopulated(this[k])) this[k] = clone(cur[k]);
    this.__v = next.__v; if (ts) this.updatedAt = next.updatedAt;
    st.snap = clone(Object.assign({}, snap, Object.fromEntries(changed.map(k => [k, cur[k]])), { __v: next.__v, updatedAt: next.updatedAt }));
    for (const k of changed) if (cur[k] === undefined) delete st.snap[k];
    return this;
  });
  hide('deleteOne', async function () { coll.commit(this._id, null); return { acknowledged: true, deletedCount: 1 }; });
  hide('remove', proto.deleteOne);
  hide('populate', async function (path, select) { await populateDocs([this], path, select); return this; });

  function hasPopulated(v) { if (v === null || typeof v !== 'object') return false; if (v[POP]) return true; return Array.isArray(v) ? v.some(hasPopulated) : Object.values(v).some(hasPopulated); }

  function hydrate(raw) {
    const d = Object.create(proto); Object.assign(d, clone(raw));
    // eski kayıtlarda sonradan eklenen alanlar yoksa şema varsayılanlarını doldur (anlık görüntü ham kalır; veri yalnızca kaydedilirse yazılır)
    for (const k of Object.keys(compiled.root.f)) {
      const node = compiled.root.f[k];
      if (raw[k] === undefined) { const v = build(node, undefined, k); if (v !== undefined) d[k] = v; }
      else if (node.k === 'obj' && raw[k] !== null && typeof raw[k] === 'object' && !Array.isArray(raw[k])) d[k] = build(node, raw[k], k);
    }
    Object.defineProperty(d, STATE, { value: { isNew: false, snap: clone(raw) }, writable: true, enumerable: false });
    return d;
  }

  // ---- populate
  function refModelOf(node) { const n = node.k === 'arr' ? node.of : node; return n.k === 'leaf' && n.o && n.o.ref ? models.get(n.o.ref) : null; }
  async function populateDocs(docs, path, select) {
    const paths = typeof path === 'object' && path ? [{ p: path.path, s: path.select }] : String(path).split(/\s+/).filter(Boolean).map(p => ({ p, s: select }));
    for (const { p, s } of paths) {
      const parts = p.split('.'); const node = nodeAt(compiled.root, parts); const RM = node && refModelOf(node);
      if (!RM) continue;
      const fetch = id => {
        if (id == null) return null;
        if (typeof id === 'object' && id[POP]) return id;
        const raw = RM.__coll.get(id); if (!raw) return null;
        const out = clone(Q.project(raw, s)); Object.defineProperty(out, POP, { value: true, enumerable: false }); return out;
      };
      const walk = (obj, i) => {
        if (obj == null) return;
        if (Array.isArray(obj)) { obj.forEach(e => walk(e, i)); return; }
        if (typeof obj !== 'object') return;
        const k = parts[i];
        if (i === parts.length - 1) {
          if (Array.isArray(obj[k])) obj[k] = obj[k].map(fetch).filter(x => x !== null);
          else if (obj[k] !== undefined) obj[k] = fetch(obj[k]);
        } else walk(obj[k], i + 1);
      };
      for (const d of docs) walk(d, 0);
    }
  }

  // ---- sorgular
  const isId = v => typeof v === 'string' || typeof v === 'number';
  function candidates(filter) {
    if (filter && filter._id !== undefined && isId(filter._id)) { const d = coll.get(filter._id); return d ? [d] : []; }
    if (filter) for (const k of Object.keys(filter)) {
      if (k[0] === '$' || !isId(filter[k])) continue;
      const hit = coll.findUnique(k, filter[k]);
      if (hit !== undefined) return hit ? [hit] : [];
    }
    return coll.all();
  }
  function matching(filter) { const out = []; for (const d of candidates(filter)) if (Q.match(d, filter)) out.push(d); return out; }

  class Query {
    constructor(kind, filter, update, opts) { this.kind = kind; this.filter = filter || {}; this.update = update; this.opts = opts || {}; this._pop = []; }
    sort(s) { this._sort = s; return this; }
    limit(n) { this._limit = n; return this; }
    skip(n) { this._skip = n; return this; }
    select(s) { this._select = s; return this; }
    lean() { this._lean = true; return this; }
    populate(p, s) { this._pop.push([p, s]); return this; }
    setOptions(o) { Object.assign(this.opts, o); return this; }
    exec() { return this._run(); }
    then(a, b) { return this._run().then(a, b); }
    catch(b) { return this._run().catch(b); }
    finally(f) { return this._run().finally(f); }
    async _out(rows) {
      let out = this._select ? rows.map(r => Q.project(r, this._select)) : rows;
      if (this._lean) out = out.map(r => clone(r)); else out = out.map(hydrate);
      for (const [p, s] of this._pop) await populateDocs(out, p, s);
      return out;
    }
    _find(limit) {
      let rows = matching(this.filter);
      if (this._sort) rows = Q.sortDocs(rows, this._sort);
      if (this._skip) rows = rows.slice(this._skip);
      const lim = limit !== undefined ? limit : this._limit;
      if (lim) rows = rows.slice(0, lim);
      return rows;
    }
    async _run() {
      const { kind, filter, update, opts } = this;
      switch (kind) {
        case 'find': return this._out(this._find());
        case 'findOne': return (await this._out(this._find(1)))[0] || null;
        case 'count': return matching(filter).length;
        case 'deleteOne': case 'deleteMany': {
          const rows = matching(filter).slice(0, kind === 'deleteOne' ? 1 : undefined);
          for (const r of rows) coll.commit(r._id, null);
          return { acknowledged: true, deletedCount: rows.length };
        }
        case 'findOneAndDelete': { const r = matching(filter)[0]; if (!r) return null; const o = clone(r); coll.commit(r._id, null); return this._out([o]).then(x => x[0]); }
        case 'updateOne': case 'updateMany': case 'findOneAndUpdate': {
          let rows = matching(filter);
          if (kind !== 'updateMany') rows = (this._sort ? Q.sortDocs(rows, this._sort) : rows).slice(0, 1);
          const res = { acknowledged: true, matchedCount: rows.length, modifiedCount: 0, upsertedCount: 0, upsertedId: null };
          let before = null, after = null;
          for (const prev of rows) {
            const next = clone(prev); applyUpdate(next, update, compiled, false);
            if (!Q.deepEq(prev, next)) { if (ts) next.updatedAt = new Date(); coll.commit(prev._id, next); res.modifiedCount++; }
            before = before || prev; after = after || next;
          }
          if (!rows.length && opts.upsert) {
            const base = {};
            for (const k of Object.keys(filter)) if (k[0] !== '$' && !Q.isOpObj(filter[k]) && !(filter[k] instanceof RegExp)) setPath(base, k.split('.'), filter[k]);
            applyUpdate(base, update, compiled, true);
            const doc = build(compiled.root, base); const now = new Date();
            if (ts) { doc.createdAt = now; doc.updatedAt = now; } doc.__v = 0;
            coll.commit(doc._id, doc); res.upsertedCount = 1; res.upsertedId = doc._id; after = doc;
          }
          if (kind === 'findOneAndUpdate') { const r = opts.new ? after : before; return r ? (await this._out([clone(r)]))[0] : null; }
          return res;
        }
      }
      throw new Error('Bilinmeyen sorgu türü ' + kind);
    }
  }

  Model.modelName = name; Model.schema = schema; Model.collectionName = coll.name; Model.__coll = coll; Model.__local = true;
  Model.find = (f, sel) => { const q = new Query('find', f); if (sel) q.select(sel); return q; };
  Model.findOne = (f, sel) => { const q = new Query('findOne', f); if (sel) q.select(sel); return q; };
  Model.findById = (id, sel) => { const q = new Query('findOne', { _id: id == null ? '__none__' : String(id) }); if (sel) q.select(sel); return q; };
  Model.countDocuments = f => new Query('count', f);
  Model.estimatedDocumentCount = () => new Query('count', {});
  Model.exists = async f => { const r = matching(f)[0]; return r ? { _id: r._id } : null; };
  Model.updateOne = (f, u, o) => new Query('updateOne', f, u, o);
  Model.updateMany = (f, u, o) => new Query('updateMany', f, u, o);
  Model.deleteOne = f => new Query('deleteOne', f);
  Model.deleteMany = f => new Query('deleteMany', f);
  Model.findOneAndUpdate = (f, u, o) => new Query('findOneAndUpdate', f, u, o);
  Model.findByIdAndUpdate = (id, u, o) => new Query('findOneAndUpdate', { _id: String(id) }, u, o);
  Model.findOneAndDelete = f => new Query('findOneAndDelete', f);
  Model.findByIdAndDelete = id => new Query('findOneAndDelete', { _id: String(id) });
  Model.distinct = async (field, f) => { const seen = []; for (const d of matching(f)) for (const v of Q.getVals(d, field.split('.'))) for (const x of (Array.isArray(v) ? v : [v])) if (x !== undefined && !seen.some(s => Q.deepEq(s, x))) seen.push(x); return seen; };
  Model.create = async function (data, ...rest) {
    if (Array.isArray(data)) { const out = []; for (const d of data) out.push(await Model.create(d)); return out; }
    const d = new Model(data); await d.save(); return d;
  };
  Model.insertMany = async arr => Model.create(arr);
  Model.aggregate = pipeline => { const p = Promise.resolve().then(() => aggregate([...coll.all()], pipeline)); return { exec: () => p, then: (a, b) => p.then(a, b), catch: b => p.catch(b) }; };
  Model.syncIndexes = Model.createIndexes = Model.init = Model.ensureIndexes = async () => undefined;
  Model.hydrate = hydrate;
  for (const [k, fn] of Object.entries(schema.statics || {})) Model[k] = fn;
  models.set(name, Model);
  return Model;
}
module.exports = { createModel, pluralize };
