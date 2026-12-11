/* Efsane Geçişi, karakter görevleri ve kozmetik seçimi. Fiyat/ödül/ilerleme yalnızca sunucuda. */
const express = require('express');
const User = require('../models/User');
const COS = require('../../shared/cosmetics');
const { wrap, fail, auth, me, withUserLock } = require('../util');
const pass = require('../game/pass');
const cq = require('../game/cquests');
const router = express.Router();
router.use(auth);

async function tx(req, fn) {
  return withUserLock(req.user._id, async () => { const u = await User.findById(req.user._id); const out = await fn(u); await u.save(); req.user = u; return out; });
}
router.get('/', wrap(async (req, res) => {
  if (pass.ensureSeason(req.user)) await req.user.save();
  res.json({ pass: pass.view(req.user), serverNow: Date.now() });
}));
router.post('/buy', wrap(async (req, res) => {
  const which = String((req.body || {}).which || '');
  let r;
  await tx(req, async u => { r = pass.buy(u, which); if (r.error) fail(400, r.error); });
  res.json({ ok: true, cost: r.cost, pass: pass.view(req.user), user: await me(req.user) });
}));
router.post('/claim', wrap(async (req, res) => {
  const { track, tier } = req.body || {}; let r;
  await tx(req, async u => { r = pass.claim(u, String(track), Math.floor(Number(tier))); if (r.error) fail(400, r.error); });
  res.json({ ok: true, rewards: r.rewards, pass: pass.view(req.user), user: await me(req.user) });
}));
router.post('/claim-all', wrap(async (req, res) => {
  let all = [];
  await tx(req, async u => { all = pass.claimAll(u); if (!all.length) fail(400, 'Alınacak ödül yok.'); });
  res.json({ ok: true, rewards: all, pass: pass.view(req.user), user: await me(req.user) });
}));

// karakter görevleri
router.get('/cquests', wrap(async (req, res) => {
  if (cq.ensure(req.user)) await req.user.save();
  const cid = req.query.cid ? String(req.query.cid) : null;
  res.json({ quests: cq.view(req.user, cid), done: req.user.cquestDone || {} });
}));

// kozmetik seçimi (yalnızca sahip olunanlar)
router.post('/equip', wrap(async (req, res) => {
  const { slot, id } = req.body || {};
  if (!COS.SLOT[slot]) fail(400, 'Geçersiz yuva.');
  await tx(req, async u => {
    if (id) {
      const d = COS.byId[String(id)];
      if (!d || COS.KIND(d.id) !== slot) fail(400, 'Geçersiz öğe.');
      if (!d.free && !(u.cosmetics || []).includes(d.id)) fail(400, 'Bu öğeye sahip değilsin.');
    }
    u.style = { ...(u.style || {}), [slot]: id ? String(id) : (slot === 'card' ? 'card:basic' : '') };
  });
  res.json({ ok: true, user: await me(req.user) });
}));
module.exports = router;
