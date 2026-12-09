'use strict';
/* Mongoose'a benzer şema tanımı. Hem yerel motor hem gerçek MongoDB (dönüştürülerek) için kullanılır. */
const crypto = require('crypto');

class Schema {
  constructor(def, options) { this.def = def || {}; this.options = options || {}; this._indexes = []; this.methods = {}; this.statics = {}; }
  index(spec, opts) { this._indexes.push([spec, opts || {}]); return this; }
  indexes() { return this._indexes; }
}
const ObjectIdType = Object.freeze({ __type: 'ObjectId' });
const MixedType = Object.freeze({ __type: 'Mixed' });
Schema.Types = { ObjectId: ObjectIdType, Mixed: MixedType };

// ---- ObjectId benzeri 24 haneli hex kimlik (zaman damgası + rastgele + sayaç)
let counter = crypto.randomBytes(3).readUIntBE(0, 3);
const procRand = crypto.randomBytes(5).toString('hex');
function newId() {
  const ts = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0');
  counter = (counter + 1) & 0xffffff;
  return ts + procRand + counter.toString(16).padStart(6, '0');
}

const OPT_KEYS = ['required', 'default', 'enum', 'min', 'max', 'minlength', 'maxlength', 'trim', 'lowercase', 'uppercase', 'unique', 'index', 'ref'];
function leafType(t) {
  if (t === String) return 'String'; if (t === Number) return 'Number'; if (t === Boolean) return 'Boolean'; if (t === Date) return 'Date';
  if (t === ObjectIdType) return 'ObjectId'; if (t === MixedType || t === Object) return 'Mixed';
  return null;
}
const isTypeish = t => typeof t === 'function' || Array.isArray(t) || t instanceof Schema || t === ObjectIdType || t === MixedType;
const mixedLeaf = () => ({ k: 'leaf', t: 'Mixed', o: {} });

function compileValue(v, isElem) {
  if (v instanceof Schema) return compileObj(v.def, v.options, isElem);
  if (Array.isArray(v)) return { k: 'arr', of: v.length ? compileValue(v[0], true) : mixedLeaf(), o: {} };
  if (v === Array) return { k: 'arr', of: mixedLeaf(), o: {} };
  const lt = leafType(v); if (lt) return { k: 'leaf', t: lt, o: {} };
  if (v && typeof v === 'object') {
    if (Object.prototype.hasOwnProperty.call(v, 'type') && isTypeish(v.type)) {
      const node = compileValue(v.type, isElem);
      const o = {}; for (const k of OPT_KEYS) if (v[k] !== undefined) o[k] = v[k];
      node.o = Object.assign(node.o || {}, o);
      return node;
    }
    return compileObj(v, {}, isElem);
  }
  return mixedLeaf();
}
function compileObj(def, options, isElem) {
  const f = {}; let noId = false;
  for (const key of Object.keys(def)) {
    if (key === '_id') { if (def[key] === false) noId = true; continue; }
    f[key] = compileValue(def[key], false);
  }
  if (options && options._id === false) noId = true;
  return { k: 'obj', f, hasId: !!isElem && !noId };
}
function compile(schema) {
  const root = compileObj(schema.def, schema.options, false); root.root = true;
  if (schema.options.timestamps) { root.f.createdAt = { k: 'leaf', t: 'Date', o: {} }; root.f.updatedAt = { k: 'leaf', t: 'Date', o: {} }; }
  const indexes = [], seen = new Set();
  const add = (fields, unique, name) => { if (seen.has(name)) return; seen.add(name); indexes.push({ name, fields, unique }); };
  for (const [k, n] of Object.entries(root.f)) if (n.o && n.o.unique) add([k], true, k + '_1');
  for (const [spec, opts] of schema._indexes) { const fields = Object.keys(spec); add(fields, !!opts.unique, opts.name || fields.map(f => f + '_' + spec[f]).join('_')); }
  return { root, indexes, timestamps: !!schema.options.timestamps };
}

// ---- tip dönüştürme / varsayılanlar
function valErr(path, message, kind) { return { message, path, kind: kind || 'user defined', name: 'ValidatorError' }; }
function validationError(errors) {
  const e = new Error('Validation failed: ' + Object.values(errors).map(x => x.path + ': ' + x.message).join(', '));
  e.name = 'ValidationError'; e.errors = errors; return e;
}
function castFail(path, t, v) { const m = `Cast to ${t} failed for value "${String(v)}" at path "${path}"`; return validationError({ [path]: valErr(path, m, 'cast') }); }
const clone = v => (v === undefined ? v : structuredClone(v));

function castLeaf(t, v, o, path) {
  if (v === null || v === undefined) return v;
  switch (t) {
    case 'String': {
      if (typeof v === 'object' && !(v instanceof Date)) throw castFail(path, 'string', JSON.stringify(v));
      let s = typeof v === 'string' ? v : String(v);
      if (o.trim) s = s.trim(); if (o.lowercase) s = s.toLowerCase(); if (o.uppercase) s = s.toUpperCase();
      return s;
    }
    case 'Number': { const n = typeof v === 'number' ? v : (typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN); if (Number.isNaN(n)) throw castFail(path, 'Number', v); return n; }
    case 'Boolean': if (v === true || v === 'true' || v === 1 || v === '1') return true; if (v === false || v === 'false' || v === 0 || v === '0') return false; throw castFail(path, 'boolean', v);
    case 'Date': { const d = v instanceof Date ? v : new Date(v); if (isNaN(d.getTime())) throw castFail(path, 'date', v); return d; }
    case 'ObjectId': return typeof v === 'object' && v._id !== undefined ? String(v._id) : String(v);
    default: return v;   // Mixed
  }
}

/** Varsayılanları uygular ve tipleri dönüştürür. Bilinmeyen alanlar atılır. */
function build(node, v, path = '') {
  if (node.k === 'leaf') {
    if (v === undefined) { const d = node.o.default; v = d === undefined ? undefined : (typeof d === 'function' ? d() : clone(d)); }
    return castLeaf(node.t, v, node.o, path);
  }
  if (node.k === 'arr') {
    if (v === undefined || v === null) { const d = node.o.default; v = d === undefined ? [] : (typeof d === 'function' ? d() : clone(d)); }
    if (!Array.isArray(v)) v = [v];
    return v.map((e, i) => build(node.of, e, path + '.' + i)).filter(e => e !== undefined);
  }
  const src = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  const out = {};
  if (node.root || node.hasId) out._id = src._id !== undefined && src._id !== null ? String(src._id) : newId();
  for (const k in node.f) { const r = build(node.f[k], src[k], path ? path + '.' + k : k); if (r !== undefined) out[k] = r; }
  return out;
}

function validate(node, val, path, errors) {
  if (node.k === 'leaf') {
    const o = node.o;
    if (o.required && (val === undefined || val === null || (node.t === 'String' && val === ''))) { errors[path] = valErr(path, `Path \`${path}\` is required.`, 'required'); return; }
    if (val === undefined || val === null) return;
    if (o.enum && !o.enum.includes(val)) errors[path] = valErr(path, `\`${val}\` is not a valid enum value for path \`${path}\`.`, 'enum');
    if (node.t === 'Number') {
      if (o.min !== undefined && val < o.min) errors[path] = valErr(path, `Path \`${path}\` (${val}) is less than minimum allowed value (${o.min}).`, 'min');
      if (o.max !== undefined && val > o.max) errors[path] = valErr(path, `Path \`${path}\` (${val}) is more than maximum allowed value (${o.max}).`, 'max');
    }
    if (node.t === 'String') {
      if (o.minlength !== undefined && val.length < o.minlength) errors[path] = valErr(path, `Path \`${path}\` (\`${val}\`) is shorter than the minimum allowed length (${o.minlength}).`, 'minlength');
      if (o.maxlength !== undefined && val.length > o.maxlength) errors[path] = valErr(path, `Path \`${path}\` (\`${val}\`) is longer than the maximum allowed length (${o.maxlength}).`, 'maxlength');
    }
  } else if (node.k === 'arr') {
    (val || []).forEach((e, i) => validate(node.of, e, path + '.' + i, errors));
  } else {
    for (const k in node.f) validate(node.f[k], val ? val[k] : undefined, path ? path + '.' + k : k, errors);
  }
}
function nodeAt(root, parts) {
  let n = root;
  for (const p of parts) {
    if (!n) return null;
    if (n.k === 'obj') n = n.f[p];
    else if (n.k === 'arr') { if (/^\d+$/.test(p)) n = n.of; else if (n.of.k === 'obj') n = n.of.f[p]; else return null; }
    else return null;
  }
  return n || null;
}
module.exports = { Schema, compile, build, validate, validationError, newId, castLeaf, nodeAt, clone };
