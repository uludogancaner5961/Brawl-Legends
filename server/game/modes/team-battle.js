'use strict';
const C = require('../../../shared/constants');
const cfg = C.MODES.teambattle;
module.exports = {
  id: 'teambattle', respawns: true,
  init(m) { m.kills = { A: 0, B: 0 }; m.timeLeft = m.practice ? null : cfg.duration * 1000; },
  score(m) { return { A: m.kills.A, B: m.kills.B }; },
  onKill(m, v, k) {
    const team = k && k.team !== v.team ? k.team : (v.team === 'A' ? 'B' : 'A');
    if (k && k.team === v.team && k !== v) return;
    if (!k) return; // ayrılma nedeniyle ölüm skor vermez
    m.kills[team]++;
    if (!m.practice && m.kills[team] >= cfg.scoreLimit) m.finish(team, 'score');
  },
  tick() {},
  onTimeUp(m) { m.finish(m.kills.A === m.kills.B ? 'draw' : (m.kills.A > m.kills.B ? 'A' : 'B'), 'time'); },
  afterBreak() {}
};
