'use strict';
/* Düello ve İkili Hayatta Kalma için ortak tur mantığı */
module.exports = function makeRoundMode(id, cfg) {
  const mode = {
    id, respawns: false,
    init(m) { m.rounds = { A: 0, B: 0 }; m.roundNo = 1; m.timeLeft = m.practice ? null : cfg.roundTime * 1000; m.roundDone = false; },
    score(m) { return { A: m.rounds.A, B: m.rounds.B }; },
    onKill() {},
    tick(m) {
      if (m.practice || m.roundDone) return;
      const aliveA = m.teamBy.A.some(p => p.alive), aliveB = m.teamBy.B.some(p => p.alive);
      if (!aliveA || !aliveB) {
        mode.endRound(m, aliveA ? 'A' : (aliveB ? 'B' : 'draw'));
      }
    },
    hpOf(m, t) { return m.teamBy[t].reduce((s, p) => s + (p.alive ? p.hp / p.maxHp : 0), 0); },
    onTimeUp(m) {
      if (m.practice) return;
      const a = mode.hpOf(m, 'A'), b = mode.hpOf(m, 'B');
      mode.endRound(m, Math.abs(a - b) < 0.01 ? 'draw' : (a > b ? 'A' : 'B'));
    },
    endRound(m, winner) {
      m.roundDone = true;
      if (winner !== 'draw') m.rounds[winner]++;
      const need = cfg.roundsToWin;
      if (m.rounds.A >= need || m.rounds.B >= need) { m.finish(m.rounds.A > m.rounds.B ? 'A' : 'B', 'rounds'); return; }
      if (m.roundNo >= 5) { m.finish(m.rounds.A === m.rounds.B ? 'draw' : (m.rounds.A > m.rounds.B ? 'A' : 'B'), 'rounds'); return; }
      m.roundNo++;
      m.setPhase('break', 2500, winner === 'draw' ? 'BERABERE' : (winner === 'A' ? 'MAVİ TUR' : 'KIRMIZI TUR'));
      m.emit({ e: 'round', w: winner });
    },
    afterBreak(m) {
      m.resetPlayers(); m.roundDone = false; m.timeLeft = cfg.roundTime * 1000;
      m.startCountdown(3000, 'TUR ' + m.roundNo);
    },
    extraSnapshot(m, s) { s.rn = m.roundNo; }
  };
  return mode;
};
