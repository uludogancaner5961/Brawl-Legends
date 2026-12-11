'use strict';
/* Klan sohbeti: mesaj gönderme, geçmiş, tepkiler, silme, susturma, spam sınırı. Yetkiler yalnızca sunucuda denetlenir. */
const Clan = require('../models/Clan');
const ClanMessage = require('../models/ClanMessage');
const User = require('../models/User');
const COS = require('../../shared/cosmetics');
const ctx = require('../context');
const { publicStyle } = require('../util');

const RANK = { member: 0, elder: 1, coleader: 2, leader: 3 };
const QUICK = { gg: 'GG! 👏', hazir: 'Hazırım! 💪', oyna: 'Oynayalım mı? 🎮', yardim: 'Yardım lazım! 🆘', tebrik: 'Tebrikler! 🎉', tesekkur: 'Teşekkürler! 🙏', selam: 'Selam klan! 👋' };
const BASE_EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🔥', '👏', '🎉', '💪', '🛡️', '⚔️', '🏆', '👑', '🐺', '🦅', '🏰'];   // genel + klan temalı
const LIMITS = { minGapMs: 700, perWindow: 6, windowMs: 10000, maxLen: 200 };
const buckets = new Map();   // uid -> { times:[], lastText, lastAt }

function checkSpam(uid, text, now = Date.now()) {
  const b = buckets.get(uid) || { times: [], lastText: '', lastAt: 0 }; buckets.set(uid, b);
  b.times = b.times.filter(t => now - t < LIMITS.windowMs);
  if (b.times.length && now - b.times[b.times.length - 1] < LIMITS.minGapMs) return 'Çok hızlı yazıyorsun.';
  if (b.times.length >= LIMITS.perWindow) return 'Çok fazla mesaj gönderdin, biraz bekle.';
  if (text && text === b.lastText && now - b.lastAt < 5000) return 'Aynı mesajı tekrar gönderemezsin.';
  b.times.push(now); b.lastText = text; b.lastAt = now; return null;
}
const clean = t => String(t == null ? '' : t).replace(/[\u0000-\u001f\u007f​-‏‪-‮]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, LIMITS.maxLen);
const roleOf = (clan, uid) => (clan.members.find(m => String(m.user) === String(uid)) || {}).role || null;
const isMuted = (clan, uid, now = Date.now()) => clan.mutes.some(m => String(m.user) === String(uid) && new Date(m.until).getTime() > now);

function view(m) {
  return { id: String(m._id), uid: m.user ? String(m.user) : null, name: m.name, avatar: m.avatar, role: m.role, kind: m.kind, fx: m.fx || '', text: m.deleted ? '' : m.text, deleted: !!m.deleted, reactions: m.reactions || {}, at: m.createdAt };
}
const emit = (clanId, ev, data) => { if (ctx.io) ctx.io.to('clan:' + clanId).emit(ev, data); };

async function post(user, clan, { text, quick }) {
  const role = roleOf(clan, user._id); if (!role) throw new Error('Klan üyesi değilsin.');
  if (isMuted(clan, user._id)) throw new Error('Susturuldun; bir süre yazamazsın.');
  let kind = 'text', body;
  if (quick) { if (!QUICK[quick]) throw new Error('Geçersiz hızlı mesaj.'); body = QUICK[quick]; kind = 'quick'; }
  else { body = clean(text); if (!body) throw new Error('Mesaj boş.'); }
  const spam = checkSpam(String(user._id), body); if (spam) throw new Error(spam);
  const m = await ClanMessage.create({ clan: clan._id, user: user._id, name: user.username, avatar: user.avatar, role, kind, text: body, fx: publicStyle(user).fx });
  const v = view(m); emit(clan._id, 'clan:msg', v);
  if (Math.random() < 0.02) prune(clan._id).catch(() => {});
  return v;
}
async function system(clan, text, kind = 'sys') {
  const m = await ClanMessage.create({ clan: clan._id, user: null, name: 'Klan', kind, text: clean(text) });
  const v = view(m); emit(clan._id, 'clan:msg', v); return v;
}
async function history(clanId, before, limit = 50) {
  const q = { clan: clanId }; if (before) q.createdAt = { $lt: new Date(before) };
  const rows = await ClanMessage.find(q).sort({ createdAt: -1 }).limit(Math.min(100, limit));
  return rows.reverse().map(view);
}
async function prune(clanId, keep = 500) {
  const rows = await ClanMessage.find({ clan: clanId }).sort({ createdAt: -1 }).skip(keep).select('_id');
  for (const r of rows) await ClanMessage.deleteOne({ _id: r._id });
}
async function remove(user, clan, id) {
  const m = await ClanMessage.findById(id); if (!m || String(m.clan) !== String(clan._id)) throw new Error('Mesaj bulunamadı.');
  const my = RANK[roleOf(clan, user._id)]; const own = m.user && String(m.user) === String(user._id);
  if (!own && !(my >= RANK.elder && (!m.user || RANK[m.role] < my))) throw new Error('Bu mesajı silme yetkin yok.');
  m.deleted = true; m.deletedBy = String(user._id); await m.save();
  if (clan.pinned && clan.pinned.id === String(m._id)) { clan.pinned = null; await clan.save(); emit(clan._id, 'clan:pin', { pinned: null }); }
  emit(clan._id, 'clan:del', { id: String(m._id) }); return { id: String(m._id) };
}
async function react(user, clan, id, emoji) {
  if (!roleOf(clan, user._id)) throw new Error('Klan üyesi değilsin.');
  const packs = COS.EMOJI_PACKS.filter(p => (user.cosmetics || []).includes(p.id)).flatMap(p => p.emojis);   // gelecekte yeni paketler buraya eklenir
  if (!BASE_EMOJI.includes(emoji) && !packs.includes(emoji)) throw new Error('Bu emoji kullanılamaz.');
  const m = await ClanMessage.findById(id); if (!m || String(m.clan) !== String(clan._id) || m.deleted) throw new Error('Mesaj bulunamadı.');
  const r = { ...(m.reactions || {}) }; const list = new Set(r[emoji] || []); const uid = String(user._id);
  if (list.has(uid)) list.delete(uid); else list.add(uid);
  if (list.size) r[emoji] = [...list]; else delete r[emoji];
  if (Object.keys(r).length > 12) throw new Error('Bu mesaja çok fazla farklı tepki var.');
  m.reactions = r; m.markModified('reactions'); await m.save();
  emit(clan._id, 'clan:react', { id: String(m._id), reactions: r }); return { reactions: r };
}
async function mute(user, clan, targetId, minutes) {
  const my = RANK[roleOf(clan, user._id)]; if (my < RANK.coleader) throw new Error('Susturma yetkin yok.');
  const t = clan.members.find(m => String(m.user) === String(targetId)); if (!t) throw new Error('Üye bulunamadı.');
  if (RANK[t.role] >= my) throw new Error('Eşit veya üst rütbeli üyeyi susturamazsın.');
  const mins = Math.max(0, Math.min(1440, Math.floor(Number(minutes) || 0)));
  clan.mutes = clan.mutes.filter(x => String(x.user) !== String(targetId) && new Date(x.until).getTime() > Date.now());
  if (mins > 0) clan.mutes.push({ user: targetId, until: new Date(Date.now() + mins * 60000) });
  await clan.save(); return { minutes: mins };
}
async function pin(user, clan, id) {
  if (RANK[roleOf(clan, user._id)] < RANK.coleader) throw new Error('Sabitleme yetkin yok.');
  if (!id) { clan.pinned = null; await clan.save(); emit(clan._id, 'clan:pin', { pinned: null }); return { pinned: null }; }
  const m = await ClanMessage.findById(id); if (!m || String(m.clan) !== String(clan._id) || m.deleted) throw new Error('Mesaj bulunamadı.');
  clan.pinned = { id: String(m._id), text: m.text, name: m.name, by: user.username, at: new Date() }; await clan.save();
  emit(clan._id, 'clan:pin', { pinned: clan.pinned }); return { pinned: clan.pinned };
}
module.exports = { post, system, history, remove, react, mute, pin, view, QUICK, BASE_EMOJI, LIMITS, checkSpam, clean, isMuted, roleOf, RANK, emit };
