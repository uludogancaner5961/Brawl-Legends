'use strict';
/* Canlı maçların yaşam döngüsü: oluşturma, tick döngüsü, snapshot yayını, sonuç, izleyiciler. */
const { Match, DT_MS } = require('./simulation');
const C = require('../../shared/constants');
const persist = require('./persist');
const ctx = require('../context');

class GameManager {
  constructor(io) {
    this.io = io;
    this.entries = new Map();   // matchId -> {m, meta, deleteAt, finalizing, spectators:Set}
    this.byUser = new Map();    // uid -> matchId
    this.seq = 1;
    this.acc = 0; this.last = performance.now();
    this.timer = null;
  }
  start() { if (!this.timer) { this.last = performance.now(); this.timer = setInterval(() => this.pump(), 8); } }
  stop() { clearInterval(this.timer); this.timer = null; }

  create({ mode, participants, practice = false, ranked = false, friendly = false, roomCode = null, mapId, map }) {
    for (const p of participants) if (this.byUser.has(String(p.uid))) throw new Error('Oyuncu zaten bir maçta.');
    const id = 'M' + (this.seq++).toString(36) + Date.now().toString(36).slice(-4);
    const m = new Match({ id, mode, mapId, map, players: participants, practice, ranked });
    const entry = { m, meta: { friendly, roomCode }, deleteAt: 0, finalizing: false, spectators: new Set(), createdAt: Date.now() };
    this.entries.set(id, entry);
    for (const p of participants) this.byUser.set(String(p.uid), id);
    for (const p of m.players) {
      const s = ctx.presence.get(p.uid);
      if (s) { s.emit('match:start', Object.assign(m.startInfo(), { you: p.id })); }
    }
    return entry;
  }
  entryOf(uid) { const id = this.byUser.get(String(uid)); return id ? this.entries.get(id) : null; }

  pump() {
    const now = performance.now();
    this.acc += now - this.last; this.last = now;
    if (this.acc > 250) this.acc = 250;
    while (this.acc >= DT_MS) {
      this.acc -= DT_MS;
      for (const [id, e] of this.entries) this.stepEntry(id, e);
    }
  }
  stepEntry(id, e) {
    const m = e.m;
    if (e.deleteAt) { if (Date.now() >= e.deleteAt) this.remove(id); return; }
    try { m.step(); } catch (err) { console.error('[sim] hata, maç kapatılıyor', id, err); this.abort(id, 'Sunucu hatası'); return; }
    if (m.tick % C.SNAP_EVERY === 0) this.broadcast(e);
    if (m.over && !e.finalizing) this.finalize(id, e);
  }
  broadcast(e) {
    const m = e.m;
    const snaps = m.buildSnapshots();
    for (const p of m.players) {
      if (p.left) continue;
      const s = ctx.presence.get(p.uid);
      if (s) s.volatile.emit('g:s', snaps[p.team]);
    }
    if (e.spectators.size) {
      for (const f of m.popSpectatorFrames()) this.io.to('spec:' + m.id).volatile.emit('g:s', f);
    }
  }
  async finalize(id, e) {
    e.finalizing = true;
    const m = e.m;
    // son snapshot'ın istemciye ulaşması için kısa gecikme, sonra sonuç
    let results;
    try { results = await persist.finalizeMatch(m, e.meta); } catch (err) { console.error('[finalize]', err); results = new Map(); }
    for (const p of m.players) {
      const s = ctx.presence.get(p.uid);
      if (this.byUser.get(p.uid) === id) this.byUser.delete(p.uid);
      if (s && !p.left) {
        const mine = results.get(p.uid) || {};
        s.emit('match:result', Object.assign({ matchId: m.id, mode: m.modeId, winner: m.result.winner, reason: m.result.reason, score: m.result.score, duration: m.result.duration, practice: m.practice, ranked: m.ranked && !e.meta.friendly, players: m.result.players }, { mine }));
      }
    }
    this.io.to('spec:' + id).emit('spectate:end', { matchId: id, winner: m.result.winner });
    e.deleteAt = Date.now() + 2500;
    if (ctx.rooms && e.meta.roomCode) ctx.rooms.matchEnded(e.meta.roomCode);
  }
  abort(id, reason) {
    const e = this.entries.get(id); if (!e) return;
    for (const p of e.m.players) { const s = ctx.presence.get(p.uid); if (s) s.emit('match:aborted', { reason }); if (this.byUser.get(p.uid) === id) this.byUser.delete(p.uid); }
    e.deleteAt = Date.now();
    if (ctx.rooms && e.meta.roomCode) ctx.rooms.matchEnded(e.meta.roomCode);
  }
  remove(id) {
    const e = this.entries.get(id); if (!e) return;
    this.io.in('spec:' + id).socketsLeave('spec:' + id);
    for (const p of e.m.players) if (this.byUser.get(p.uid) === id) this.byUser.delete(p.uid);
    this.entries.delete(id);
  }

  // ---- oyuncu girdileri
  input(uid, data) {
    const e = this.entryOf(uid); if (!e || e.m.over) return;
    const p = e.m.playerByUid(uid); if (!p) return;
    e.m.setInput(p, data);
  }
  action(uid, type, data) {
    const e = this.entryOf(uid); if (!e || e.m.over) return;
    const p = e.m.playerByUid(uid); if (!p) return;
    e.m.action(p, type, data);
  }
  leave(uid) {
    const e = this.entryOf(uid); if (!e) return false;
    const m = e.m, p = m.playerByUid(uid);
    if (m.practice) { this.abort(m.id, 'Antrenman bitti'); this.entries.delete(m.id); return true; }
    if (!m.over) { m.leave(p); if (m.over === false && m.players.every(q => q.left)) m.finish('draw', 'abandoned'); }
    this.byUser.delete(String(uid));
    return true;
  }
  disconnected(uid) {
    const e = this.entryOf(uid); if (!e) return;
    const p = e.m.playerByUid(uid);
    if (e.m.practice) { this.abort(e.m.id, 'Bağlantı koptu'); this.entries.delete(e.m.id); return; }
    if (p && !p.left && p.connected) { p.connected = false; p.discAt = e.m.time; p.input.mx = p.input.my = 0; p.input.fire = false; }
  }
  reconnected(uid, socket) {
    const e = this.entryOf(uid); if (!e || e.m.over) return false;
    const p = e.m.playerByUid(uid); if (!p || p.left) return false;
    p.connected = true;
    socket.emit('match:start', Object.assign(e.m.startInfo(), { you: p.id, resume: true }));
    return true;
  }

  // ---- izleyici
  listLive() {
    const out = [];
    for (const [id, e] of this.entries) {
      const m = e.m;
      if (m.practice || m.over || e.deleteAt) continue;
      out.push({ id, mode: m.modeId, mapId: m.map.id, score: m.mode.score(m), watchers: e.spectators.size, seconds: Math.round(m.time / 1000), players: m.players.map(p => ({ name: p.name, team: p.team, bid: p.bid })) });
    }
    return out.sort((a, b) => b.seconds - a.seconds).slice(0, 30);
  }
  spectate(uid, socket, id) {
    const e = this.entries.get(id);
    if (!e || e.m.practice || e.m.over) throw new Error('Maç bulunamadı veya bitti.');
    if (e.m.playerByUid(uid)) throw new Error('Kendi maçını izleyemezsin.');
    if (e.spectators.size >= C.MAX_SPECTATORS) throw new Error('İzleyici limiti doldu.');
    socket.join('spec:' + id); e.spectators.add(socket.id);
    // izleyiciye geciktirilmiş akış başlar (rakip bilgisi sızmasın diye)
    e.m.specQueue.length = Math.min(e.m.specQueue.length, 400);
    socket.emit('spectate:start', Object.assign(e.m.startInfo(), { you: -1, spectator: true }));
  }
  unspectate(socket) {
    for (const [id, e] of this.entries) if (e.spectators.delete(socket.id)) socket.leave('spec:' + id);
  }
  stats() {
    const byMode = {}; let players = 0;
    for (const e of this.entries.values()) { if (e.m.over) continue; byMode[e.m.modeId] = (byMode[e.m.modeId] || 0) + 1; players += e.m.players.filter(p => p.connected && !p.left).length; }
    return { matches: [...this.entries.values()].filter(e => !e.m.over).length, byMode, playersInMatch: players };
  }
}
module.exports = GameManager;
