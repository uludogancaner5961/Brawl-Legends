'use strict';
/* Sorgu dili ($or, $in, $gt... söz dizimi): eşleştirme, sıralama, seçim — bellek içi, MongoDB gerekmez */

const isPlain = v => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !(v instanceof RegExp);
const isOpObj = v => isPlain(v) && Object.keys(v).length > 0 && Object.keys(v).every(k => k[0] === '$');

function deepEq(a, b) {
  if (a === b) return true;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (a == null || b == null) return false;
  if (typeof a !== 'object' || typeof b !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  for (const k of ka) if (!Object.prototype.hasOwnProperty.call(b, k) || !deepEq(a[k], b[k])) return false;
  return true;
}
const idStr = v => (v != null && typeof v === 'object' && !(v instanceof Date) && v._id !== undefined && !Array.isArray(v) && Object.keys(v).length === 1 ? String(v._id) : v);
function eq(a, b) {
  a = idStr(a); b = idStr(b);
  if (a == null && b == null) return true;
  return deepEq(a, b);
}

/** Noktalı yoldaki tüm aday değerleri döndürür (diziler içinde gezer). */
function getVals(obj, parts, i = 0) {
  if (i === parts.length) return [obj];
  if (obj == null) return [undefined];
  if (Array.isArray(obj)) {
    const p = parts[i];
    if (/^\d+$/.test(p)) return getVals(obj[Number(p)], parts, i + 1);
    const out = []; for (const e of obj) if (e != null && typeof e === 'object') out.push(...getVals(e, parts, i)); return out.length ? out : [undefined];
  }
  if (typeof obj !== 'object') return [undefined];
  return getVals(obj[parts[i]], parts, i + 1);
}
const getPath = (obj, path) => { const v = getVals(obj, String(path).split('.')); return v[0]; };

function cmpVals(a, b) {
  if (a instanceof Date) a = a.getTime(); if (b instanceof Date) b = b.getTime();
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  if (typeof a === 'string' && typeof b === 'string') return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === 'boolean' && typeof b === 'boolean') return (a ? 1 : 0) - (b ? 1 : 0);
  return NaN;
}
const typeRank = v => (v == null ? 0 : typeof v === 'number' ? 1 : typeof v === 'string' ? 2 : typeof v === 'boolean' ? 4 : v instanceof Date ? 5 : Array.isArray(v) ? 3.5 : 3);
function sortCmp(a, b) {
  const ra = typeRank(a), rb = typeRank(b);
  if (ra !== rb) return ra - rb;
  const c = cmpVals(a, b); return Number.isNaN(c) ? 0 : c;
}

function expand(cands) { const out = []; for (const c of cands) { out.push(c); if (Array.isArray(c)) out.push(...c); } return out; }

function matchOps(ops, cands) {
  const ex = expand(cands);
  for (const op of Object.keys(ops)) {
    const val = ops[op];
    switch (op) {
      case '$eq': if (!ex.some(c => eq(c, val))) return false; break;
      case '$ne': if (ex.some(c => eq(c, val))) return false; break;
      case '$gt': if (!ex.some(c => c != null && cmpVals(c, val) > 0)) return false; break;
      case '$gte': if (!ex.some(c => c != null && cmpVals(c, val) >= 0)) return false; break;
      case '$lt': if (!ex.some(c => c != null && cmpVals(c, val) < 0)) return false; break;
      case '$lte': if (!ex.some(c => c != null && cmpVals(c, val) <= 0)) return false; break;
      case '$in': if (!ex.some(c => val.some(x => (x instanceof RegExp ? typeof c === 'string' && x.test(c) : eq(c, x))))) return false; break;
      case '$nin': if (ex.some(c => val.some(x => (x instanceof RegExp ? typeof c === 'string' && x.test(c) : eq(c, x))))) return false; break;
      case '$exists': if (cands.some(c => c !== undefined) !== !!val) return false; break;
      case '$size': if (!cands.some(c => Array.isArray(c) && c.length === val)) return false; break;
      case '$regex': { const re = val instanceof RegExp ? val : new RegExp(val, ops.$options || ''); if (!ex.some(c => typeof c === 'string' && re.test(c))) return false; break; }
      case '$options': break;
      case '$not': if (matchCond(val, cands)) return false; break;
      case '$elemMatch': if (!cands.some(c => Array.isArray(c) && c.some(el => (isOpObj(val) ? matchOps(val, [el]) : match(el, val))))) return false; break;
      case '$type': { const names = { string: v => typeof v === 'string', number: v => typeof v === 'number', bool: v => typeof v === 'boolean', object: v => isPlain(v), array: v => Array.isArray(v), date: v => v instanceof Date, null: v => v === null }; if (!cands.some(c => (names[val] || (() => false))(c))) return false; break; }
      default: throw new Error('Desteklenmeyen sorgu operatörü: ' + op);
    }
  }
  return true;
}
function matchCond(cond, cands) {
  if (cond instanceof RegExp) return expand(cands).some(c => typeof c === 'string' && (cond.lastIndex = 0, cond.test(c)));
  if (isOpObj(cond)) return matchOps(cond, cands);
  return expand(cands).some(c => eq(c, cond));
}
function match(doc, filter) {
  if (!filter) return true;
  for (const key of Object.keys(filter)) {
    const cond = filter[key];
    if (key === '$and') { if (!cond.every(f => match(doc, f))) return false; }
    else if (key === '$or') { if (!cond.some(f => match(doc, f))) return false; }
    else if (key === '$nor') { if (cond.some(f => match(doc, f))) return false; }
    else if (!matchCond(cond, getVals(doc, key.split('.')))) return false;
  }
  return true;
}

function parseSort(spec) {
  if (!spec) return [];
  if (typeof spec === 'string') return spec.split(/\s+/).filter(Boolean).map(s => (s[0] === '-' ? [s.slice(1), -1] : [s.replace(/^\+/, ''), 1]));
  return Object.entries(spec).map(([k, v]) => [k, (v === -1 || v === 'desc' || v === 'descending') ? -1 : 1]);
}
function sortDocs(docs, spec) {
  const keys = parseSort(spec); if (!keys.length) return docs;
  return docs.map((d, i) => [d, i]).sort((a, b) => {
    for (const [k, dir] of keys) { const c = sortCmp(getPath(a[0], k), getPath(b[0], k)); if (c) return c * dir; }
    return a[1] - b[1];
  }).map(x => x[0]);
}

/** select('a b -c') veya {a:1} -> yansıtma */
function parseSelect(sel) {
  if (!sel) return null;
  const obj = {};
  if (typeof sel === 'string') for (const s of sel.split(/\s+/).filter(Boolean)) { if (s[0] === '-') obj[s.slice(1)] = 0; else obj[s.replace(/^\+/, '')] = 1; }
  else Object.assign(obj, sel);
  return Object.keys(obj).length ? obj : null;
}
function project(doc, sel) {
  const s = parseSelect(sel); if (!s) return doc;
  const incl = Object.entries(s).filter(([k, v]) => v && k !== '_id'), excl = Object.entries(s).filter(([k, v]) => !v && k !== '_id');
  const out = {};
  if (incl.length) {
    if (s._id !== 0 && s._id !== false) out._id = doc._id;
    for (const [k] of incl) { const top = k.split('.')[0]; if (doc[top] !== undefined) { if (k.includes('.')) out[top] = doc[top]; else out[k] = doc[k]; } }
  } else {
    Object.assign(out, doc);
    for (const [k] of excl) delete out[k.split('.')[0]];
    if (s._id === 0 || s._id === false) delete out._id;
  }
  return out;
}
module.exports = { match, getPath, getVals, sortDocs, sortCmp, project, parseSelect, deepEq, eq, isPlain, isOpObj, parseSort };
