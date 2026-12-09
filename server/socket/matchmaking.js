'use strict';
/* Otomatik eşleştirme: mod başına kuyruk, kupa aralığı bekledikçe genişler. */
const C = require('../../shared/constants');
const ctx = require('../context');

class Matchmaking {
  constructor(manager) {
    this.manager = manager;
    this.queues = {}; Object.keys(C.MODES).forEach(k => { this.queues[k] = []; });
    this.userMode = new Map();
    this.timer = null;
    this.partialAfterMs = Number(process.env.MM_PARTIAL_AFTER_MS) || 15000;
  }
  start() { if (!this.timer) this.timer = setInterval(() => this.tick(), 1000); }
  stop() { clearInterval(this.timer); this.timer = null; }
  sizes() { const o = {}; for (const k in this.queues) o[k] = this.queues[k].length; return o; }
  has(uid) { return this.userMode.has(uid); }
  join(entry, mode) {
    if (!this.queues[mode]) throw new Error('Geçersiz mod.');
    if (this.userMode.has(entry.uid)) throw new Error('Zaten kuyruktasın.');
    this.queues[mode].push(Object.assign({ since: Date.now() }, entry));
    this.userMode.set(entry.uid, mode);
    this.tick();
  }
  remove(uid) {
    const mode = this.userMode.get(uid); if (!mode) return false;
    this.queues[mode] = this.queues[mode].filter(e => e.uid !== uid);
    this.userMode.delete(uid); return true;
  }
  tick() {
    const now = Date.now();
    for (const mode of Object.keys(this.queues)) {
      const q = this.queues[mode];
      const need = C.MODES[mode].teamSize * 2;
      // bağlantısı kopan oyuncuları temizle
      for (const e of q.slice()) if (!ctx.presence.has(e.uid)) this.remove(e.uid);
      let guard = 0;
      while (this.queues[mode].length >= 2 && guard++ < 10) {
        const list = this.queues[mode];
        const oldest = list[0];
        const waited = now - oldest.since;
        const tol = 150 + (waited / 1000) * 50;
        const near = list.filter(e => Math.abs(e.trophies - oldest.trophies) <= tol).sort((a, b) => Math.abs(a.trophies - oldest.trophies) - Math.abs(b.trophies - oldest.trophies));
        let group = null;
        if (near.length >= need) group = near.slice(0, need);
        else if (waited >= this.partialAfterMs && near.length >= 2) group = near.slice(0, Math.min(need, near.length));
        if (!group) break;
        this.launch(mode, group);
      }
      for (const e of this.queues[mode]) {
        const s = ctx.presence.get(e.uid);
        if (s) s.emit('queue:status', { mode, waited: Math.round((now - e.since) / 1000), inQueue: this.queues[mode].length, need });
      }
    }
  }
  launch(mode, group) {
    group.forEach(e => { this.queues[mode] = this.queues[mode].filter(x => x.uid !== e.uid); this.userMode.delete(e.uid); });
    // kupaya göre dengeli takım dağıtımı (yılan düzeni)
    const sorted = group.slice().sort((a, b) => b.trophies - a.trophies);
    const order = ['A', 'B', 'B', 'A', 'A', 'B'];
    const participants = sorted.map((e, i) => Object.assign({}, e, { team: order[i % order.length] }));
    const a = participants.filter(p => p.team === 'A').length, b = participants.length - a;
    try {
      this.manager.create({ mode, participants, ranked: a === b && a >= 1 });
    } catch (err) {
      console.error('[mm] maç oluşturulamadı', err.message);
      participants.forEach(p => { const s = ctx.presence.get(p.uid); if (s) s.emit('queue:error', { error: err.message }); });
    }
  }
}
module.exports = Matchmaking;
