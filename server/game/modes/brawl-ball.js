'use strict';
const C = require('../../../shared/constants');
const PH = require('../../../shared/physics');
const cfg = C.MODES.brawlball;
const R = C.BALL_R;
const FRICTION = 1.5;          // üstel sönümleme (1/sn)
const THROW_SPEED = 950;
const FAST = 520;

function reflect(b, nx, ny, e) {
  const dot = b.vx * nx + b.vy * ny;
  if (dot < 0) { b.vx -= (1 + e) * dot * nx; b.vy -= (1 + e) * dot * ny; }
}

const mode = {
  id: 'brawlball', respawns: true,
  init(m) {
    m.goals = { A: 0, B: 0 };
    m.timeLeft = m.practice ? null : cfg.duration * 1000;
    m.overtime = false;
    m.ball = { x: m.map.ball.x, y: m.map.ball.y, vx: 0, vy: 0, carrier: -1, lastTeam: null, lastPid: -1, noPickPid: -1, noPickUntil: 0 };
    m.scoring = false;
  },
  score(m) { return { A: m.goals.A, B: m.goals.B }; },
  extraSnapshot(m, s) {
    const b = m.ball;
    s.b = { x: Math.round(b.x * 10) / 10, y: Math.round(b.y * 10) / 10, vx: Math.round(b.vx), vy: Math.round(b.vy), c: b.carrier };
    s.ot = m.overtime ? 1 : 0;
  },
  resetBall(m) {
    const b = m.ball;
    b.x = m.map.ball.x; b.y = m.map.ball.y; b.vx = b.vy = 0; b.carrier = -1; b.lastTeam = null; b.lastPid = -1; b.noPickUntil = 0;
    for (const p of m.players) p.hasBall = false;
  },
  dropBall(m, p, src) {
    const b = m.ball;
    if (b.carrier !== p.id) return;
    b.carrier = -1; p.hasBall = false;
    let ang = Math.random() * Math.PI * 2;
    if (src) ang = Math.atan2(p.y - src.y, p.x - src.x) + (Math.random() - 0.5) * 1.2;
    b.vx = Math.cos(ang) * 260; b.vy = Math.sin(ang) * 260;
    b.noPickPid = p.id; b.noPickUntil = m.time + 700;
    m.emit({ e: 'balldrop', x: Math.round(b.x), y: Math.round(b.y) });
  },
  kick(m, p) {
    const b = m.ball;
    if (b.carrier !== p.id) return false;
    b.carrier = -1; p.hasBall = false;
    const a = p.input.aim;
    // topu oyuncunun önünden başlat; duvarın içine girmesin
    let nx = p.x + Math.cos(a) * (C.PLAYER_R + R + 2), ny = p.y + Math.sin(a) * (C.PLAYER_R + R + 2);
    const r = PH.resolveCircle(m.map, nx, ny, R, PH.blocksBall); b.x = r.x; b.y = r.y;
    b.vx = Math.cos(a) * THROW_SPEED; b.vy = Math.sin(a) * THROW_SPEED;
    b.lastTeam = p.team; b.lastPid = p.id; b.noPickPid = p.id; b.noPickUntil = m.time + 400;
    m.emit({ e: 'kick', x: Math.round(b.x), y: Math.round(b.y), a: Math.round(a * 100) / 100 });
    return true;
  },
  meleeBall(m, p, at) {
    const b = m.ball;
    if (b.carrier >= 0) return;
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d > at.range + R) return;
    const a = Math.atan2(b.y - p.y, b.x - p.x);
    b.vx = Math.cos(a) * 700; b.vy = Math.sin(a) * 700; b.lastTeam = p.team; b.lastPid = p.id;
  },
  onKill() {},
  tick(m, dt) {
    const b = m.ball;
    if (b.carrier >= 0) {
      const p = m.players[b.carrier];
      if (!p || !p.alive) { b.carrier = -1; }
      else {
        const a = p.input.aim, off = C.PLAYER_R + R + 2;
        let nx = p.x + Math.cos(a) * off, ny = p.y + Math.sin(a) * off;
        const hit = PH.resolveCircle(m.map, nx, ny, R, PH.blocksBall);
        b.x = hit.hit ? p.x : nx; b.y = hit.hit ? p.y : ny; b.vx = b.vy = 0;
        b.lastTeam = p.team; b.lastPid = p.id;
      }
    }
    if (b.carrier < 0) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      const k = Math.exp(-FRICTION * dt); b.vx *= k; b.vy *= k;
      if (Math.hypot(b.vx, b.vy) < 6) b.vx = b.vy = 0;
      const r = PH.resolveCircle(m.map, b.x, b.y, R, PH.blocksBall);
      if (r.hit) {
        let nx = r.x - b.x, ny = r.y - b.y; const l = Math.hypot(nx, ny);
        if (l > 1e-6) { nx /= l; ny /= l; reflect(b, nx, ny, 0.82); }
        b.x = r.x; b.y = r.y;
        if (Math.hypot(b.vx, b.vy) > 140) m.emit({ e: 'ballwall', x: Math.round(b.x), y: Math.round(b.y) });
      }
      // oyuncularla etkileşim
      for (const p of m.players) {
        if (!p.alive || b.carrier >= 0) continue;
        const dx = b.x - p.x, dy = b.y - p.y, d = Math.hypot(dx, dy);
        if (d > C.PLAYER_R + R + 2) continue;
        if (b.noPickPid === p.id && m.time < b.noPickUntil) continue;
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > FAST && b.lastTeam && p.team !== b.lastTeam) {
          // hızlı top rakibe çarpar: sekme + küçük hasar
          const n = d > 0.01 ? [dx / d, dy / d] : [1, 0];
          reflect(b, n[0], n[1], 0.7); b.vx *= 0.7; b.vy *= 0.7;
          b.x = p.x + n[0] * (C.PLAYER_R + R + 3); b.y = p.y + n[1] * (C.PLAYER_R + R + 3);
          const src = m.players[b.lastPid];
          m.damage(p, 220 * (src ? src.dmgMul : 1), src && src.team !== p.team ? src : null);
          m.emit({ e: 'ballhit', x: Math.round(b.x), y: Math.round(b.y) });
          b.lastTeam = p.team;
        } else {
          b.carrier = p.id; p.hasBall = true; b.vx = b.vy = 0; b.lastTeam = p.team; b.lastPid = p.id;
          m.emit({ e: 'pickup', id: p.id });
        }
      }
    }
    // gol kontrolü (top çizgiyi geçti mi)
    if (m.scoring) return;
    const gA = m.map.goals.A, gB = m.map.goals.B;
    if (b.y > gA.y0 && b.y < gA.y1) {
      if (b.x < gA.x1 - 4) mode.goal(m, 'B');
      else if (b.x > gB.x0 + 4) mode.goal(m, 'A');
    }
  },
  goal(m, team) {
    m.scoring = true;
    m.goals[team]++;
    const scorer = m.players[m.ball.lastPid];
    if (scorer && scorer.team === team) scorer.stats.goals++;
    m.emit({ e: 'goal', t: team, by: scorer ? scorer.id : -1, x: Math.round(m.ball.x), y: Math.round(m.ball.y) });
    m.ball.vx = m.ball.vy = 0;
    if (!m.practice && (m.goals[team] >= cfg.goalsToWin || m.overtime)) { m.finish(team, m.overtime ? 'golden' : 'score'); return; }
    m.setPhase('break', 3200, 'GOL!');
  },
  afterBreak(m) {
    m.resetPlayers(); mode.resetBall(m); m.scoring = false;
    m.startCountdown(3000, 'HAZIR');
  },
  onTimeUp(m) {
    if (m.goals.A !== m.goals.B) { m.finish(m.goals.A > m.goals.B ? 'A' : 'B', 'time'); return; }
    if (!m.overtime) {
      m.overtime = true; m.timeLeft = cfg.overtime * 1000;
      m.resetPlayers(); mode.resetBall(m); m.scoring = false;
      m.emit({ e: 'overtime' });
      m.startCountdown(3000, 'UZATMA - ALTIN GOL');
    } else m.finish('draw', 'time');
  }
};
module.exports = mode;
