'use strict';
const C = require('../../../shared/constants');
const PH = require('../../../shared/physics');
const cfg = C.MODES.gemgrab;
const gemsOf = (m, t) => m.teamBy[t].reduce((s, p) => s + (p.alive ? p.gems : 0), 0);

module.exports = {
  id: 'gemgrab', respawns: true,
  init(m) { m.gemList = []; m.gemTimer = 0; m.gemCd = null; m.timeLeft = m.practice ? null : cfg.duration * 1000; },
  score(m) { return { A: gemsOf(m, 'A'), B: gemsOf(m, 'B') }; },
  extraSnapshot(m, s) {
    s.gm = m.gemList.map(g => ({ i: g.id, x: Math.round(g.x), y: Math.round(g.y) }));
    s.cd = m.gemCd ? { t: m.gemCd.team === 'A' ? 0 : 1, l: Math.round(m.gemCd.left) } : null;
  },
  addGem(m, x, y, ang, speed) {
    if (m.gemList.length >= 30) return;
    m.gemList.push({ id: m.nextId++, x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed });
  },
  dropGems(m, p) {
    const n = p.gems; p.gems = 0;
    for (let i = 0; i < n; i++) module.exports.addGem(m, p.x, p.y, Math.random() * Math.PI * 2, 120 + Math.random() * 120);
  },
  onKill() {},
  tick(m, dt) {
    // elmas üretimi
    m.gemTimer += dt;
    if (m.gemTimer >= cfg.gemEvery) {
      m.gemTimer = 0;
      const ang = Math.random() * Math.PI * 2;
      module.exports.addGem(m, m.map.gem.x, m.map.gem.y, ang, 140);
      m.emit({ e: 'gemspawn', x: m.map.gem.x, y: m.map.gem.y });
    }
    // elmas fiziği + toplama
    for (let i = m.gemList.length - 1; i >= 0; i--) {
      const g = m.gemList[i];
      g.x += g.vx * dt; g.y += g.vy * dt;
      const k = Math.pow(0.04, dt); g.vx *= k; g.vy *= k;
      const r = PH.resolveCircle(m.map, g.x, g.y, C.GEM_R, PH.blocksBall); g.x = r.x; g.y = r.y;
      for (const p of m.players) {
        if (!p.alive) continue;
        if (Math.hypot(p.x - g.x, p.y - g.y) <= C.GEM_PICK_R) {
          p.gems++; p.stats.gems++; m.gemList.splice(i, 1);
          m.emit({ e: 'gem', id: p.id, x: Math.round(g.x), y: Math.round(g.y) });
          break;
        }
      }
    }
    if (m.practice) return;
    // geri sayım
    const a = gemsOf(m, 'A') >= cfg.gemsToWin, b = gemsOf(m, 'B') >= cfg.gemsToWin;
    let hold = null;
    if (a && b) hold = m.gemCd && gemsOf(m, m.gemCd.team) >= cfg.gemsToWin ? m.gemCd.team : 'A';
    else if (a) hold = 'A'; else if (b) hold = 'B';
    if (!hold) m.gemCd = null;
    else {
      if (!m.gemCd || m.gemCd.team !== hold) { m.gemCd = { team: hold, left: cfg.countdown * 1000 }; m.emit({ e: 'gemcd', t: hold }); }
      m.gemCd.left -= dt * 1000;
      if (m.gemCd.left <= 0) m.finish(hold, 'gems');
    }
  },
  onTimeUp(m) {
    const s = module.exports.score(m);
    m.finish(s.A === s.B ? 'draw' : (s.A > s.B ? 'A' : 'B'), 'time');
  },
  afterBreak() {}
};
