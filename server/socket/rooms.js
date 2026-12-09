'use strict';
/* Özel odalar: oda kodu, takım seçimi, arkadaş daveti, maç başlatma. Maç bitince oda lobiye döner. */
const C = require('../../shared/constants');
const ctx = require('../context');

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function genCode(existing) { let c; do { c = Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join(''); } while (existing.has(c)); return c; }

class Rooms {
  constructor(io, manager) { this.io = io; this.manager = manager; this.rooms = new Map(); this.byUser = new Map(); }
  view(r) {
    return {
      code: r.code, host: r.host, mode: r.mode, state: r.state, teamSize: C.MODES[r.mode].teamSize,
      members: [...r.members.values()].map(m => ({ uid: m.uid, name: m.name, bid: m.bid, level: m.level, team: m.team, avatar: m.avatar, online: ctx.presence.has(m.uid) }))
    };
  }
  push(r) { this.io.to('room:' + r.code).emit('room:update', this.view(r)); }
  teamCount(r, t) { return [...r.members.values()].filter(m => m.team === t).length; }

  create(entry, mode) {
    if (!C.MODES[mode]) throw new Error('Geçersiz mod.');
    if (this.byUser.has(entry.uid)) throw new Error('Zaten bir odadasın.');
    const code = genCode(this.rooms);
    const r = { code, host: entry.uid, mode, state: 'lobby', members: new Map() };
    r.members.set(entry.uid, Object.assign({}, entry, { team: 'A' }));
    this.rooms.set(code, r); this.byUser.set(entry.uid, code);
    this.attach(entry.uid);
    this.push(r);
    return this.view(r);
  }
  attach(uid) { const s = ctx.presence.get(uid), code = this.byUser.get(uid); if (s && code) s.join('room:' + code); }
  join(entry, code) {
    const r = this.rooms.get(String(code).toUpperCase());
    if (!r) throw new Error('Oda bulunamadı.');
    if (this.byUser.has(entry.uid)) throw new Error('Zaten bir odadasın.');
    if (r.state !== 'lobby') throw new Error('Oda şu an maçta.');
    const ts = C.MODES[r.mode].teamSize;
    const a = this.teamCount(r, 'A'), b = this.teamCount(r, 'B');
    if (a >= ts && b >= ts) throw new Error('Oda dolu.');
    r.members.set(entry.uid, Object.assign({}, entry, { team: a <= b ? (a < ts ? 'A' : 'B') : (b < ts ? 'B' : 'A') }));
    this.byUser.set(entry.uid, r.code);
    this.attach(entry.uid);
    this.push(r);
    return this.view(r);
  }
  leave(uid) {
    const code = this.byUser.get(uid); if (!code) return;
    const r = this.rooms.get(code); this.byUser.delete(uid);
    const s = ctx.presence.get(uid); if (s) { s.leave('room:' + code); s.emit('room:closed', { code, reason: 'left' }); }
    if (!r) return;
    r.members.delete(uid);
    if (!r.members.size) { this.rooms.delete(code); return; }
    if (r.host === uid) r.host = r.members.keys().next().value;
    this.push(r);
  }
  roomOf(uid) { const c = this.byUser.get(uid); return c ? this.rooms.get(c) : null; }
  setMode(uid, mode) {
    const r = this.roomOf(uid); if (!r) throw new Error('Odada değilsin.');
    if (r.host !== uid) throw new Error('Sadece oda sahibi modu değiştirebilir.');
    if (r.state !== 'lobby') throw new Error('Maç sürerken değiştirilemez.');
    if (!C.MODES[mode]) throw new Error('Geçersiz mod.');
    r.mode = mode;
    const ts = C.MODES[mode].teamSize;
    // fazla oyuncuları diğer takıma kaydır; sığmıyorsa hata
    for (const t of ['A', 'B']) {
      const ms = [...r.members.values()].filter(m => m.team === t);
      while (ms.length > ts) { const m = ms.pop(); const o = t === 'A' ? 'B' : 'A'; if (this.teamCount(r, o) < ts) m.team = o; else throw new Error('Bu mod için oda çok kalabalık.'); }
    }
    this.push(r);
  }
  setTeam(uid, team) {
    const r = this.roomOf(uid); if (!r || r.state !== 'lobby') throw new Error('Odada değilsin.');
    if (team !== 'A' && team !== 'B') throw new Error('Geçersiz takım.');
    if (this.teamCount(r, team) >= C.MODES[r.mode].teamSize) throw new Error('Takım dolu.');
    r.members.get(uid).team = team; this.push(r);
  }
  setBrawler(uid, info) {
    const r = this.roomOf(uid); if (!r) return;
    Object.assign(r.members.get(uid), info); this.push(r);
  }
  kick(uid, target) {
    const r = this.roomOf(uid); if (!r || r.host !== uid) throw new Error('Yetkin yok.');
    if (target === uid) throw new Error('Kendini atamazsın.');
    if (!r.members.has(target)) throw new Error('Oyuncu odada değil.');
    this.leave(target);
  }
  start(uid) {
    const r = this.roomOf(uid); if (!r) throw new Error('Odada değilsin.');
    if (r.host !== uid) throw new Error('Sadece oda sahibi başlatabilir.');
    if (r.state !== 'lobby') throw new Error('Maç zaten başladı.');
    const ms = [...r.members.values()];
    const a = ms.filter(m => m.team === 'A').length, b = ms.filter(m => m.team === 'B').length;
    if (!a || !b) throw new Error('Her takımda en az 1 oyuncu olmalı.');
    for (const m of ms) if (!ctx.presence.has(m.uid)) throw new Error(m.name + ' çevrimdışı.');
    r.state = 'playing';
    try { this.manager.create({ mode: r.mode, participants: ms, ranked: false, friendly: true, roomCode: r.code }); }
    catch (e) { r.state = 'lobby'; throw e; }
    this.push(r);
  }
  matchEnded(code) {
    const r = this.rooms.get(code); if (!r) return;
    r.state = 'lobby';
    for (const m of [...r.members.values()]) if (!ctx.presence.has(m.uid)) this.leave(m.uid);
    const r2 = this.rooms.get(code); if (r2) this.push(r2);
  }
  invite(uid, friend) {
    const r = this.roomOf(uid); if (!r) throw new Error('Önce bir oda oluştur.');
    const s = ctx.presence.get(friend); if (!s) throw new Error('Arkadaşın çevrimdışı.');
    const me = r.members.get(uid);
    s.emit('invite', { code: r.code, from: me.name, mode: r.mode });
  }
}
module.exports = Rooms;
