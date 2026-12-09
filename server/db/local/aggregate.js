'use strict';
const { match, getPath, sortDocs, project, isPlain, sortCmp, deepEq } = require('./query');
const { clone } = require('../schema');

function evalExpr(e, doc) {
  if (typeof e === 'string' && e[0] === '$') return getPath(doc, e.slice(1));
  if (isPlain(e)) {
    const [k] = Object.keys(e);
    if (k && k[0] === '$') {
      const a = e[k];
      switch (k) {
        case '$toLower': return String(evalExpr(a, doc) ?? '').toLowerCase();
        case '$toUpper': return String(evalExpr(a, doc) ?? '').toUpperCase();
        case '$literal': return a;
        case '$add': return a.reduce((s, x) => s + Number(evalExpr(x, doc) || 0), 0);
        case '$multiply': return a.reduce((s, x) => s * Number(evalExpr(x, doc) || 0), 1);
        case '$size': { const v = evalExpr(a, doc); return Array.isArray(v) ? v.length : 0; }
        default: throw new Error('Desteklenmeyen ifade: ' + k);
      }
    }
    const out = {}; for (const kk of Object.keys(e)) out[kk] = evalExpr(e[kk], doc); return out;
  }
  return e;
}

function group(docs, spec) {
  const groups = new Map();
  for (const d of docs) {
    const id = evalExpr(spec._id === undefined ? null : spec._id, d);
    const key = JSON.stringify(id === undefined ? null : id);
    let g = groups.get(key); if (!g) { g = { id: id === undefined ? null : id, rows: [] }; groups.set(key, g); }
    g.rows.push(d);
  }
  return [...groups.values()].map(g => {
    const out = { _id: g.id };
    for (const f of Object.keys(spec)) {
      if (f === '_id') continue;
      const [op] = Object.keys(spec[f]); const arg = spec[f][op];
      const vals = g.rows.map(r => evalExpr(arg, r));
      const nums = vals.filter(v => typeof v === 'number');
      switch (op) {
        case '$sum': out[f] = nums.reduce((s, v) => s + v, 0); break;
        case '$avg': out[f] = nums.length ? nums.reduce((s, v) => s + v, 0) / nums.length : null; break;
        case '$min': out[f] = vals.filter(v => v != null).sort(sortCmp)[0] ?? null; break;
        case '$max': out[f] = vals.filter(v => v != null).sort(sortCmp).pop() ?? null; break;
        case '$push': out[f] = vals; break;
        case '$addToSet': out[f] = vals.filter((v, i) => vals.findIndex(x => deepEq(x, v)) === i); break;
        case '$first': out[f] = vals[0]; break;
        case '$last': out[f] = vals[vals.length - 1]; break;
        default: throw new Error('Desteklenmeyen biriktirici: ' + op);
      }
    }
    return out;
  });
}
function projectStage(docs, spec) {
  return docs.map(d => {
    const out = {}; const incl = Object.entries(spec).filter(([k, v]) => k !== '_id' && v);
    if (spec._id === undefined || spec._id) out._id = d._id;
    if (!incl.length) { const o2 = { ...d }; for (const [k, v] of Object.entries(spec)) if (!v) delete o2[k]; return o2; }
    for (const [k, v] of incl) out[k] = v === 1 || v === true ? getPath(d, k) : evalExpr(v, d);
    return out;
  });
}
function aggregate(docs, pipeline) {
  let rows = docs.map(clone);
  for (const st of pipeline) {
    const [op] = Object.keys(st); const a = st[op];
    switch (op) {
      case '$match': rows = rows.filter(d => match(d, a)); break;
      case '$group': rows = group(rows, a); break;
      case '$sort': rows = sortDocs(rows, a); break;
      case '$limit': rows = rows.slice(0, a); break;
      case '$skip': rows = rows.slice(a); break;
      case '$count': rows = [{ [a]: rows.length }]; break;
      case '$project': rows = projectStage(rows, a); break;
      case '$addFields': case '$set': rows = rows.map(d => { const o = { ...d }; for (const k of Object.keys(a)) o[k] = evalExpr(a[k], d); return o; }); break;
      case '$unwind': {
        const path = (typeof a === 'string' ? a : a.path).replace(/^\$/, ''); const out = [];
        for (const d of rows) { const arr = getPath(d, path); if (!Array.isArray(arr)) continue; for (const el of arr) { const c = { ...d }; c[path] = el; out.push(c); } }
        rows = out; break;
      }
      default: throw new Error('Desteklenmeyen aggregate aşaması: ' + op);
    }
  }
  return rows;
}
module.exports = { aggregate };
