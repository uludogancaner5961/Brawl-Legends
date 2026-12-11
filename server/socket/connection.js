'use strict';
/* Socket.IO: kimlik doğrulama, varlık (presence), olay yönlendirme, hız sınırlama. */
const { publicStyle } = require('../util');
const User = require('../models/User');
const UserMap = require('../models/UserMap');
const MAPS = require('../../shared/maps');
const Friend = require('../models/Friend');
const C = require('../../shared/constants');
const CH = require('../../shared/characters');
const { verify } = require('../util');
const ctx = require('../context');
const Clan = require('../models/Clan');
const chat = require('../game/clanchat');

async function loadParticipant(uid, bid) {
  const user = await User.findById(uid);
  if (!user) throw new Error('Kullanıcı bulunamadı.');
  if (user.isBanned()) throw new Error('Hesabın yasaklı.');
  const id = bid || user.selectedBrawler;
  const b = user.brawler(id);
  if (!b) throw new Error('Bu karaktere sahip değilsin.');   // sahip olunmayan karakter kullanılamaz
  let skin = (user.selectedSkins || {})[id] || null;
  if (skin && !user.ownedSkins.includes(skin)) skin = null;
  return { uid: String(user._id), name: user.username, bid: id, level: b.level, trophies: b.trophies, skin, avatar: user.avatar, style: publicStyle(user) };
}

module.exports = function setup(io) {
  const { manager, matchmaking, rooms } = ctx;

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth && socket.handshake.auth.token;
      if (!token) return next(new Error('auth'));
      const p = verify(token);
      const u = await User.findById(p.id).select('username bannedUntil role');
      if (!u) return next(new Error('auth'));
      if (u.isBanned()) return next(new Error('banned'));
      socket.data.uid = String(u._id); socket.data.username = u.username;
      next();
    } catch (e) { next(new Error('auth')); }
  });

  io.on('connection', socket => {
    const uid = socket.data.uid;
    const old = ctx.presence.get(uid);
    ctx.presence.set(uid, socket);
    if (old && old.id !== socket.id) { old.emit('kicked', { reason: 'Hesabına başka bir yerden giriş yapıldı.' }); old.disconnect(true); }

    // yeniden bağlanma: aktif maç / oda varsa geri dön
    if (rooms.byUser.has(uid)) { rooms.attach(uid); const r = rooms.roomOf(uid); if (r) socket.emit('room:update', rooms.view(r)); }
    manager.reconnected(uid, socket);
    socket.emit('ready', { uid, online: ctx.presence.size });
    User.findById(uid).select('clan').then(u => { if (u && u.clan) socket.join('clan:' + u.clan); }).catch(() => {});

    // basit hız sınırlayıcı (saniyede olay sayısı)
    let bucket = { t: Date.now(), n: 0, g: 0 };
    const allow = (isGame) => {
      const now = Date.now();
      if (now - bucket.t >= 1000) bucket = { t: now, n: 0, g: 0 };
      if (isGame) return ++bucket.g <= 90;
      return ++bucket.n <= 25;
    };
    const on = (evt, fn) => socket.on(evt, async (data, cb) => {
      if (typeof data === 'function') { cb = data; data = {}; }
      if (!allow(false)) return typeof cb === 'function' && cb({ ok: false, error: 'Çok hızlı istek.' });
      try { const r = await fn(data && typeof data === 'object' ? data : {}) || {}; typeof cb === 'function' && cb(Object.assign({ ok: true }, r)); }
      catch (e) { typeof cb === 'function' && cb({ ok: false, error: e.message || 'Hata' }); }
    });
    const busy = () => { if (manager.byUser.has(uid)) throw new Error('Zaten bir maçtasın.'); };

    // --- oyun girdileri (sunucu yalnızca niyeti alır; konumu kendisi hesaplar)
    socket.on('g:in', d => { if (allow(true) && d && typeof d === 'object') manager.input(uid, d); });
    socket.on('g:act', d => { if (allow(true) && d && typeof d === 'object' && (d.type === 'super' || d.type === 'kick')) manager.action(uid, d.type, d); });
    socket.on('g:ping', (t, cb) => { if (typeof cb === 'function') cb(t); });
    on('g:leave', async () => { manager.leave(uid); return {}; });

    // --- antrenman (tek kişilik, kupasız; gerçek sunucu simülasyonu)
    on('practice:start', async d => {
      busy(); matchmaking.remove(uid); rooms.leave(uid);
      if (!C.MODES[d.mode]) throw new Error('Geçersiz mod.');
      let map;
      if (d.userMapId) {   // oyuncu haritasında antrenman: sahibi veya yayınlanmış harita
        const um = await UserMap.findById(String(d.userMapId));
        if (!um || (um.status !== 'published' && String(um.author) !== uid)) throw new Error('Harita bulunamadı.');
        if ((um.kind === 'ball') !== (d.mode === 'brawlball')) throw new Error(um.kind === 'ball' ? 'Bu harita yalnızca Savaş Topu modunda oynanır.' : 'Bu harita Savaş Topu dışındaki modlarda oynanır.');
        const v = require('./../routes/maps').check(um); if (!v.ok) throw new Error('Harita oynanabilir değil: ' + v.errors[0]);
        map = MAPS.fromDef({ id: 'u_' + um._id, name: um.name, kind: um.kind, mirror: um.mirror, theme: um.theme, rows: um.rows });
        if (String(um.author) !== uid) { um.plays = (um.plays || 0) + 1; await um.save(); }
      }
      matchmaking.remove(uid);
      const p = await loadParticipant(uid, d.bid);
      manager.create({ mode: d.mode, participants: [Object.assign(p, { team: 'A' })], practice: true, map });
    });

    // --- eşleştirme
    on('queue:join', async d => {
      busy(); if (rooms.byUser.has(uid)) throw new Error('Önce odadan ayrıl.');
      if (!C.MODES[d.mode]) throw new Error('Geçersiz mod.');
      matchmaking.join(await loadParticipant(uid, d.bid), d.mode);
      return { matched: manager.byUser.has(uid) };   // eşleşme anında kurulduysa istemci arama ekranını açmaz
    });
    on('queue:leave', async () => ({ removed: matchmaking.remove(uid) }));

    // --- odalar
    on('room:create', async d => { busy(); matchmaking.remove(uid); return { room: rooms.create(await loadParticipant(uid, d.bid), d.mode || 'brawlball') }; });
    on('room:join', async d => { busy(); matchmaking.remove(uid); return { room: rooms.join(await loadParticipant(uid, d.bid), String(d.code || '')) }; });
    on('room:leave', async () => { rooms.leave(uid); return {}; });
    on('room:mode', async d => { rooms.setMode(uid, d.mode); return {}; });
    on('room:team', async d => { rooms.setTeam(uid, d.team); return {}; });
    on('room:brawler', async d => { const p = await loadParticipant(uid, d.bid); rooms.setBrawler(uid, { bid: p.bid, level: p.level, skin: p.skin, trophies: p.trophies }); return {}; });
    on('room:kick', async d => { rooms.kick(uid, String(d.uid)); return {}; });
    on('room:start', async () => { rooms.start(uid); return {}; });
    on('room:invite', async d => {
      const fid = String(d.friendId);
      const ok = await Friend.findOne({ status: 'accepted', $or: [{ requester: uid, recipient: fid }, { requester: fid, recipient: uid }] });
      if (!ok) {   // arkadaş değilse aynı klandaki üyeye davet edilebilir
        const [a, b] = await Promise.all([User.findById(uid).select('clan'), User.findById(fid).select('clan')]);
        if (!(a && b && a.clan && b.clan && String(a.clan) === String(b.clan))) throw new Error('Bu oyuncu arkadaşın veya klan üyen değil.');
      }
      rooms.invite(uid, fid);
    });

    // --- klan sohbeti (gerçek zamanlı; üyelik ve yetki her olayda sunucuda doğrulanır)
    const clanOf = async () => { const u = await User.findById(uid); if (!u || !u.clan) throw new Error('Bir klanda değilsin.'); const c = await Clan.findById(u.clan); if (!c) throw new Error('Klan bulunamadı.'); return { u, c }; };
    on('clan:open', async () => { const { c } = await clanOf(); socket.join('clan:' + c._id); return { messages: await chat.history(c._id), pinned: c.pinned, announcement: c.announcement, quick: chat.QUICK, emoji: chat.BASE_EMOJI }; });
    on('clan:close', async () => ({}));
    on('clan:msg', async d => { const { u, c } = await clanOf(); socket.join('clan:' + c._id); return { message: await chat.post(u, c, d) }; });
    on('clan:react', async d => { const { u, c } = await clanOf(); return chat.react(u, c, String(d.id), String(d.emoji)); });
    on('clan:del', async d => { const { u, c } = await clanOf(); return chat.remove(u, c, String(d.id)); });

    // --- izleyici (salt okunur)
    on('spectate:list', async () => ({ matches: manager.listLive() }));
    on('spectate:join', async d => { if (manager.byUser.has(uid)) throw new Error('Maç oynarken izleyemezsin.'); manager.unspectate(socket); manager.spectate(uid, socket, String(d.id)); });
    on('spectate:leave', async () => { manager.unspectate(socket); });

    socket.on('disconnect', () => {
      manager.unspectate(socket);
      if (ctx.presence.get(uid) !== socket) return;       // yerine yenisi bağlandı
      ctx.presence.delete(uid);
      matchmaking.remove(uid);
      if (manager.byUser.has(uid)) manager.disconnected(uid);   // yeniden bağlanma süresi başlar
      else rooms.leave(uid);
    });
  });
};
module.exports.loadParticipant = loadParticipant;
