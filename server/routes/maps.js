const express = require('express');
const UserMap = require('../models/UserMap');
const MAPS = require('../../shared/maps');
const { wrap, fail, auth } = require('../util');
const router = express.Router();
router.use(auth);

const KINDS = ['arena', 'ball'], MIRRORS = ['x', 'rot', 'none'];
const ALLOWED = new Set(['.', '#', 'r', 'w', 'b', 'd']);   // 'g' (kale) kullanıcıdan kabul edilmez
const THEMES = ['meadow','desert','snow','lava','jungle','night','candy','autumn','ruins','cyber'];
const MAX_PER_USER = 20, REPORT_FLAG_AT = 3;
const dims = kind => MAPS.SIZE[kind];

/** İstemciden gelen haritayı kesin biçimde temizler ve doğrular (asla güvenme). */
function sanitize(b) {
  b = b || {};
  const kind = KINDS.includes(b.kind) ? b.kind : null; if (!kind) fail(400, 'Geçersiz harita türü.');
  const mirror = MIRRORS.includes(b.mirror) ? b.mirror : 'x';
  const theme = THEMES.includes(b.theme) ? b.theme : 'meadow';
  const name = String(b.name == null ? '' : b.name).trim().replace(/\s+/g, ' ');
  const description = String(b.description == null ? '' : b.description).trim().slice(0, 120);
  const d = dims(kind), hw = Math.floor(d.w / 2);
  if (!Array.isArray(b.rows) || b.rows.length !== d.h) fail(400, `Harita ${d.h} satır olmalı.`);
  const rows = b.rows.map(r => {
    r = String(r == null ? '' : r);
    if (r.length !== hw) fail(400, `Her satır ${hw} kare olmalı.`);
    for (const ch of r) if (!ALLOWED.has(ch)) fail(400, 'Haritada geçersiz kare türü var.');
    return r;
  });
  return { kind, mirror, theme, name, description, rows };
}
function check(m) {
  const map = MAPS.fromDef({ id: 'chk', name: m.name, kind: m.kind, mirror: m.mirror, theme: m.theme, rows: m.rows });
  const v = MAPS.validate(map);
  if (m.kind === 'ball' && m.mirror === 'rot') { /* top haritası dönel yansıtmayla da oynanabilir */ }
  return v;
}
const checkName = n => { if (n.length < 3 || n.length > 24) fail(400, 'Harita adı 3-24 karakter olmalı.'); if (/[<>]/.test(n)) fail(400, 'Harita adında < > kullanılamaz.'); };
const pub = (m, uid) => ({
  id: m._id, name: m.name, description: m.description, author: m.authorName, authorId: String(m.author), kind: m.kind, mirror: m.mirror, theme: m.theme, rows: m.rows,
  status: m.status, approved: m.approved, valid: m.valid, likes: m.likeCount, liked: m.likes.includes(String(uid)), plays: m.plays, mine: String(m.author) === String(uid),
  reports: m.reports.length, createdAt: m.createdAt, publishedAt: m.publishedAt
});
async function owned(req) {
  const m = await UserMap.findById(req.params.id); if (!m) fail(404, 'Harita bulunamadı.');
  if (String(m.author) !== String(req.user._id) && req.user.role !== 'admin') fail(403, 'Bu harita senin değil.');
  return m;
}

router.get('/', wrap(async (req, res) => {
  const q = { status: 'published' };
  if (KINDS.includes(req.query.kind)) q.kind = req.query.kind;
  const sort = req.query.sort === 'popular' ? { likeCount: -1, plays: -1 } : req.query.sort === 'approved' ? { approved: -1, publishedAt: -1 } : { publishedAt: -1 };
  const list = await UserMap.find(q).sort(sort).limit(60);
  res.json({ maps: list.map(m => pub(m, req.user._id)) });
}));
router.get('/mine', wrap(async (req, res) => {
  const list = await UserMap.find({ author: req.user._id }).sort({ updatedAt: -1 }).limit(MAX_PER_USER + 5);
  res.json({ maps: list.map(m => pub(m, req.user._id)), max: MAX_PER_USER, sizes: { arena: { w: 30, h: 20 }, ball: { w: 34, h: 18 } } });
}));
router.post('/validate', wrap(async (req, res) => { const m = sanitize(req.body); res.json(check(m)); }));
router.get('/:id', wrap(async (req, res) => {
  const m = await UserMap.findById(req.params.id); if (!m) fail(404, 'Harita bulunamadı.');
  if (m.status !== 'published' && String(m.author) !== String(req.user._id) && req.user.role !== 'admin') fail(404, 'Harita bulunamadı.');
  res.json({ map: pub(m, req.user._id) });
}));

// oluştur / güncelle (taslak olarak kaydeder; yayındaki harita düzenlenirse tekrar taslağa döner)
router.post('/', wrap(async (req, res) => {
  const b = req.body || {}, data = sanitize(b); checkName(data.name);
  const v = check(data);
  let m;
  if (b.id) {
    m = await owned({ params: { id: String(b.id) }, user: req.user });
    if (m.status === 'removed') fail(403, 'Bu harita yönetici tarafından kaldırıldı.');
    Object.assign(m, data);
    if (m.status !== 'draft') { m.status = 'draft'; m.approved = false; m.publishedAt = null; }
  } else {
    const n = await UserMap.countDocuments({ author: req.user._id });
    if (n >= MAX_PER_USER) fail(400, `En fazla ${MAX_PER_USER} haritan olabilir. Birini sil.`);
    m = new UserMap(Object.assign(data, { author: req.user._id, authorName: req.user.username }));
  }
  m.valid = v.ok;
  await m.save();
  res.json({ map: pub(m, req.user._id), validation: v });
}));
router.delete('/:id', wrap(async (req, res) => { const m = await owned(req); await UserMap.deleteOne({ _id: m._id }); res.json({ ok: true }); }));

router.post('/:id/publish', wrap(async (req, res) => {
  const m = await owned(req);
  if (m.status === 'removed') fail(403, 'Bu harita yönetici tarafından kaldırıldı.');
  if (m.status === 'flagged') fail(403, 'Bu harita inceleme bekliyor.');
  const v = check(m);
  if (!v.ok) { m.valid = false; await m.save(); return res.status(400).json({ error: 'Harita yayınlanamaz: ' + v.errors[0], validation: v }); }
  m.valid = true; m.status = 'published'; m.publishedAt = m.publishedAt || new Date(); await m.save();
  res.json({ map: pub(m, req.user._id), validation: v });
}));
router.post('/:id/unpublish', wrap(async (req, res) => { const m = await owned(req); if (m.status === 'published') { m.status = 'draft'; m.approved = false; await m.save(); } res.json({ map: pub(m, req.user._id) }); }));

router.post('/:id/like', wrap(async (req, res) => {
  const m = await UserMap.findById(req.params.id); if (!m || m.status !== 'published') fail(404, 'Harita bulunamadı.');
  if (String(m.author) === String(req.user._id)) fail(400, 'Kendi haritanı beğenemezsin.');
  const uid = String(req.user._id), i = m.likes.indexOf(uid);
  if (i >= 0) m.likes.splice(i, 1); else m.likes.push(uid);
  m.likeCount = m.likes.length; await m.save();
  res.json({ liked: i < 0, likes: m.likeCount });
}));
router.post('/:id/report', wrap(async (req, res) => {
  const m = await UserMap.findById(req.params.id); if (!m || m.status !== 'published') fail(404, 'Harita bulunamadı.');
  if (String(m.author) === String(req.user._id)) fail(400, 'Kendi haritanı raporlayamazsın.');
  const uid = String(req.user._id);
  if (m.reports.includes(uid)) fail(400, 'Bu haritayı zaten raporladın.');
  m.reports.push(uid); m.reportReasons.push(String((req.body || {}).reason || '').slice(0, 100));
  if (m.reports.length >= REPORT_FLAG_AT) m.status = 'flagged';   // yönetici incelemesine düşer
  await m.save();
  res.json({ ok: true, flagged: m.status === 'flagged' });
}));

module.exports = router;
module.exports.sanitize = sanitize;
module.exports.check = check;
