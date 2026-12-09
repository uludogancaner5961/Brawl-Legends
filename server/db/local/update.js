'use strict';
const { clone, nodeAt, castLeaf, build } = require('../schema');
const { match, getPath, deepEq, eq, isPlain, isOpObj } = require('./query');

function setPath(doc, parts, val) {
  let o = doc;
  for (let i = 0; i < parts.length - 1; i++) {
    const p = parts[i];
    if (o[p] == null || typeof o[p] !== 'object') o[p] = /^\d+$/.test(parts[i + 1]) ? [] : {};
    o = o[p];
  }
  o[parts[parts.length - 1]] = val;
}
function unsetPath(doc, parts) {
  let o = doc;
  for (let i = 0; i < parts.length - 1; i++) { o = o && o[parts[i]]; if (o == null || typeof o !== 'object') return; }
  if (Array.isArray(o)) o[Number(parts[parts.length - 1])] = null; else delete o[parts[parts.length - 1]];
}
function castAt(ctx, path, val) {
  if (!ctx || !ctx.root) return val;
  const parts = path.split('.'); const node = nodeAt(ctx.root, parts);
  if (!node) return val;
  if (node.k === 'leaf') return castLeaf(node.t, val, node.o, path);
  if (node.k === 'arr') return Array.isArray(val) ? build(node, val, path) : val;
  if (node.k === 'obj' && isPlain(val)) return build(node, val, path);
  return val;
}
function castElem(ctx, path, val) {
  if (!ctx || !ctx.root) return val;
  const node = nodeAt(ctx.root, path.split('.'));
  if (node && node.k === 'arr') return build(node.of, val, path);
  return val;
}
const toDocs = u => u;

/** Güncelleme belgesini `doc` üzerinde (yerinde) uygular. */
function applyUpdate(doc, update, ctx, isInsert) {
  const keys = Object.keys(update || {});
  const hasOps = keys.some(k => k[0] === '$');
  if (!hasOps) update = { $set: update };
  for (const op of Object.keys(update)) {
    const spec = update[op];
    for (const path of Object.keys(spec)) {
      const parts = path.split('.'); const v = spec[path];
      switch (op) {
        case '$set': setPath(doc, parts, castAt(ctx, path, v)); break;
        case '$setOnInsert': if (isInsert) setPath(doc, parts, castAt(ctx, path, v)); break;
        case '$unset': unsetPath(doc, parts); break;
        case '$inc': { const cur = getPath(doc, path); if (cur != null && typeof cur !== 'number') throw new Error(`Cannot apply $inc to a value of non-numeric type at '${path}'`); setPath(doc, parts, (cur || 0) + Number(v)); break; }
        case '$mul': { const cur = getPath(doc, path); setPath(doc, parts, (cur || 0) * Number(v)); break; }
        case '$min': { const cur = getPath(doc, path); if (cur === undefined || v < cur) setPath(doc, parts, v); break; }
        case '$max': { const cur = getPath(doc, path); if (cur === undefined || v > cur) setPath(doc, parts, v); break; }
        case '$push': case '$addToSet': {
          let arr = getPath(doc, path); if (!Array.isArray(arr)) { arr = []; setPath(doc, parts, arr); }
          const items = isPlain(v) && v.$each ? v.$each : [v];
          for (const it of items) {
            const c = castElem(ctx, path, it);
            if (op === '$addToSet' && arr.some(x => eq(x, c))) continue;
            arr.push(c);
          }
          if (isPlain(v) && v.$slice !== undefined) { const n = v.$slice; const cut = n >= 0 ? arr.slice(0, n) : arr.slice(n); arr.length = 0; arr.push(...cut); }
          break;
        }
        case '$pull': {
          const arr = getPath(doc, path); if (!Array.isArray(arr)) break;
          const keep = arr.filter(el => !(isOpObj(v) ? match({ x: el }, { x: v }) : isPlain(v) ? (isPlain(el) ? match(el, v) : false) : eq(el, v)));
          arr.length = 0; arr.push(...keep); break;
        }
        case '$pullAll': { const arr = getPath(doc, path); if (!Array.isArray(arr)) break; const keep = arr.filter(el => !v.some(x => eq(el, x))); arr.length = 0; arr.push(...keep); break; }
        case '$pop': { const arr = getPath(doc, path); if (Array.isArray(arr)) { if (v === -1) arr.shift(); else arr.pop(); } break; }
        case '$currentDate': setPath(doc, parts, new Date()); break;
        default: throw new Error('Desteklenmeyen güncelleme operatörü: ' + op);
      }
    }
  }
  return doc;
}
module.exports = { applyUpdate, setPath };
