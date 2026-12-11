/* İstemci oyun oturumu: snapshot arabelleği, enterpolasyon, tahmin (prediction), çizim, HUD. */
import { net } from '../socket.js';
import { settings, sfx, sfxAttack, sfxSuper } from '../audio.js';
import { drawBrawler, shade } from './player.js';
import { buildMapLayer, drawWaterShimmer, bushSprite, drawShadow, drawBall, drawGem, drawProjectile, drawBar, bannerText, themeOf } from './renderer.js';
import { fx, updateFx, drawFx, shake, clearFx } from './effects.js';
import { Controls } from './controls.js';
const { C, CH, P, MAPS } = window.BL;
const T = C.TILE, R = C.PLAYER_R;
const INTERP = 100;
const TEAM_COL = { A: '#4cb0ff', B: '#ff6d86' };
const lerp = (a, b, k) => a + (b - a) * k;
const lerpAng = (a, b, k) => { let d = b - a; d = Math.atan2(Math.sin(d), Math.cos(d)); return a + d * k; };

/** RGB isim efekti (tuval): yumuşak renk geçişi; Plus daha hızlı/parlak. Düşük kalitede sabit renk. */
function rgbFill(ctx, fx, cx, w, nowMs) {
  const plus = fx === 'fx:rgb_plus', sp = plus ? 0.18 : 0.07, base = (nowMs * sp) % 360, wd = Math.max(30, w);
  const g = ctx.createLinearGradient(cx - wd / 2, 0, cx + wd / 2, 0);
  for (let i = 0; i <= 4; i++) g.addColorStop(i / 4, `hsl(${(base + i * 70) % 360},${plus ? 100 : 90}%,${plus ? 68 : 62}%)`);
  return g;
}

export class GameSession {
  constructor({ info, canvas, onLeave }) {
    this.info = info; this.canvas = canvas; this.ctx = canvas.getContext('2d');
    this.spectator = !!info.spectator; this.me = info.you; this.onLeave = onLeave;
    this.map = info.customMap ? MAPS.fromDef(info.customMap) : MAPS.byId[info.mapId]; this.mode = C.MODES[info.mode];
    this.meta = {}; info.players.forEach(p => { this.meta[p.i] = p; });
    this.myTeam = this.spectator ? 'A' : this.meta[this.me].team;
    this.buf = []; this.offset = null; this.latest = null;
    this.pred = null; this.hist = [{ t: 0, mx: 0, my: 0 }]; this.seq = 0; this.lastSent = { t: 0, mx: 9, my: 9, aim: 9, fire: null };
    this.prev = {}; this.flash = {}; this.shotAt = {}; this.slashes = []; this.feed = [];
    this.ballRot = 0; this.lastBall = null; this.lastAim = this.myTeam === 'A' ? 0 : Math.PI; this.aim = { a: this.lastAim, d: 300 };
    this.cam = { x: this.map.pw / 2, y: this.map.ph / 2 }; this.vs = 1; this.dpr = 1; this.layer = null;
    this.banner = { text: '', t0: 0, color: '#fff', size: 80 }; this.lastCount = -1; this.phase = 'countdown'; this.phaseT0 = performance.now(); this.redFlash = 0;
    this.running = false; this.fps = 60; this._ft = performance.now(); this.lastFrame = performance.now();
    this.myCh = this.spectator ? null : CH.byId[this.meta[this.me].bid];
    this.controls = new Controls(canvas);
    this.controls.attackRange = this.myCh ? Math.max(this.myCh.attack.range, this.myCh.super.range || 0, 300) : 300;
    this.onSnap = s => this.pushSnap(s);
    this.onResize = () => this.resize();
    this.touchSuper = document.getElementById('btn-super'); this.touchKick = document.getElementById('btn-kick'); this.superFill = document.getElementById('super-fill');
  }
  start() {
    clearFx(); this.resize(); window.addEventListener('resize', this.onResize); net.on('g:s', this.onSnap);
    if (!this.spectator) {
      this.controls.onSuper = vec => this.doSuper(vec); this.controls.onKick = () => this.doKick(); this.controls.attach();
      this.touchKick.classList.add('hidden');
    }
    this.running = true; this.lastFrame = performance.now(); this.raf = requestAnimationFrame(t => this.frame(t));
  }
  stop() {
    this.running = false; cancelAnimationFrame(this.raf); window.removeEventListener('resize', this.onResize); net.off('g:s', this.onSnap);
    this.controls.detach(); clearFx(); this.buf = []; this.layer = null;
  }
  resize() {
    const c = this.canvas; this.dpr = settings.quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, settings.quality === 'medium' ? 1.5 : 2);
    this.cw = c.clientWidth; this.ch = c.clientHeight; c.width = Math.round(this.cw * this.dpr); c.height = Math.round(this.ch * this.dpr);
    this.vs = this.spectator ? Math.min(this.cw / this.map.pw, this.ch / this.map.ph) * 0.98 : Math.max(this.cw / (T * 17), this.ch / (T * 10.5));
    const want = Math.min(2, Math.max(1, Math.round(this.vs * this.dpr * 2) / 2));
    if (!this.layer || this.layer.scale !== want) this.layer = buildMapLayer(this.map, want);
  }

  // ---------------------------------------------------------------- ağ
  pushSnap(s) {
    const now = performance.now();
    const d = now - s.st;
    this.offset = this.offset === null || d < this.offset ? d : this.offset * 0.98 + d * 0.02;
    this.buf.push({ s, at: now }); if (this.buf.length > 14) this.buf.shift();
    this.latest = { s, at: now };
    if (s.ph !== this.phase) { this.phase = s.ph; this.phaseT0 = now; }
    for (const e of s.ev || []) this.handleEvent(e, s);
    if (!this.spectator) this.reconcile(s);
    if (s.ph === 'over' && !this.overSeen) { this.overSeen = true; sfx('end'); }
  }
  reconcile(s) {
    const mine = s.p.find(p => p.i === this.me); if (!mine) return;
    this.mineState = mine;
    const canMove = s.ph === 'play' && mine.al && !(mine.fl & 1) && !(mine.fl & 32);
    if (!this.pred || !canMove) { this.pred = { x: mine.x, y: mine.y }; return; }
    // sunucu konumundan başla, onaylanmamış girdileri (RTT penceresi) yeniden oynat
    let x = mine.x, y = mine.y; const now = performance.now(), W = Math.min(350, net.rtt + 30);
    const spd = this.myCh.speed * ((mine.fl & 2) ? 0.55 : 1);
    for (let tau = now - W; tau < now; tau += 25) {
      let inp = this.hist[0]; for (const h of this.hist) if (h.t <= tau) inp = h; else break;
      if (inp.mx || inp.my) { const r = P.movePlayer(this.map, x, y, R, inp.mx * spd * 0.025, inp.my * spd * 0.025); x = r.x; y = r.y; }
    }
    const dx = x - this.pred.x, dy = y - this.pred.y;
    if (Math.hypot(dx, dy) > 90) { this.pred.x = x; this.pred.y = y; } else { this.pred.x += dx * 0.3; this.pred.y += dy * 0.3; }
  }
  pos(id) { const p = this.cur && this.cur.p[id]; return p || null; }
  sample() {
    const b = this.buf; if (!b.length) return null;
    const rt = performance.now() - (this.offset || 0) - INTERP;
    let i = b.length - 1; while (i > 0 && b[i - 1].s.st > rt) i--;
    const a = b[Math.max(0, i - 1)].s, c = b[i].s;
    const out = { p: {}, s: c };
    const k = c.st === a.st ? 1 : Math.max(0, Math.min(1, (rt - a.st) / (c.st - a.st)));
    const am = {}; a.p.forEach(p => { am[p.i] = p; });
    for (const p of c.p) { const q = am[p.i]; out.p[p.i] = q && q.al && p.al ? { ...p, x: lerp(q.x, p.x, k), y: lerp(q.y, p.y, k), a: lerpAng(q.a, p.a, k) } : p; }
    if (c.b) { const q = a.b; out.b = q ? { ...c.b, x: lerp(q.x, c.b.x, k), y: lerp(q.y, c.b.y, k) } : c.b; }
    return out;
  }

  // ---------------------------------------------------------------- eylemler
  doSuper(vec) {
    if (!this.latest || this.phase !== 'play') return;
    let a = this.aim.a, d = this.aim.d;
    if (vec) { a = Math.atan2(vec.y, vec.x); d = Math.min(1, vec.l / 70) * this.controls.attackRange; }
    else if (this.controls.isTouch && !this.controls.mouse.active) { const au = this.autoAim(); if (au) { a = au.a; d = au.d; } }
    net.sendReliable('g:act', { type: 'super', aim: a, dist: d });
  }
  doKick() {
    if (!this.latest || this.phase !== 'play') return;
    const m = this.controls.move; let a = this.aim.a; if (this.controls.isTouch && (m.x || m.y)) a = Math.atan2(m.y, m.x);
    net.sendReliable('g:act', { type: 'kick', aim: a, dist: 300 });
  }
  autoAim() {
    if (!this.cur || !this.pred) return null; let best = null, bd = 1e9;
    for (const id in this.cur.p) { const p = this.cur.p[id]; if (!p.al || this.meta[p.i].team === this.myTeam) continue; const d = Math.hypot(p.x - this.pred.x, p.y - this.pred.y); if (d < bd) { bd = d; best = p; } }
    return best ? { a: Math.atan2(best.y - this.pred.y, best.x - this.pred.x), d: bd } : null;
  }
  computeInput(now) {
    const c = this.controls, mv = c.move, pos = this.pred || { x: this.map.pw / 2, y: this.map.ph / 2 };
    let a = this.aim.a, d = this.aim.d;
    if (c.aimVec && c.isTouch) { a = Math.atan2(c.aimVec.y, c.aimVec.x); d = Math.max(60, Math.min(1, c.aimVec.l / 70) * c.attackRange); }
    else if (c.mouse.active && !c.isTouch || (c.mouse.active && !c.touchAiming && !c.touch.joy)) { const wx = (c.mouse.x - this.cw / 2) / this.vs + this.cam.x, wy = (c.mouse.y - this.ch / 2) / this.vs + this.cam.y; a = Math.atan2(wy - pos.y, wx - pos.x); d = Math.hypot(wx - pos.x, wy - pos.y); }
    else if (c.touchAiming) { const au = this.autoAim(); if (au) { a = au.a; d = au.d; } }
    else if (mv.x || mv.y) { a = Math.atan2(mv.y, mv.x); }
    this.aim.a = a; this.aim.d = d; this.lastAim = a;
    return { mx: mv.x, my: mv.y, aim: a, dist: d, fire: c.firing };
  }
  sendInput(now) {
    if (this.spectator || now - this.lastSent.t < 25) return;
    const i = this.computeInput(now), L = this.lastSent;
    const changed = Math.abs(i.mx - L.mx) > .01 || Math.abs(i.my - L.my) > .01 || Math.abs(i.aim - L.aim) > .02 || i.fire !== L.fire;
    if (!changed && now - L.t < 250) return;
    i.seq = ++this.seq; net.send('g:in', i);
    if (Math.abs(i.mx - L.mx) > .01 || Math.abs(i.my - L.my) > .01) { this.hist.push({ t: now, mx: i.mx, my: i.my }); while (this.hist.length > 2 && now - this.hist[1].t > 700) this.hist.shift(); }
    this.lastSent = { t: now, mx: i.mx, my: i.my, aim: i.aim, fire: i.fire };
  }

  // ---------------------------------------------------------------- olaylar
  handleEvent(e, s) {
    const pl = id => this.cur && this.cur.p[id];
    switch (e.e) {
      case 'shot': { const p = pl(e.id); const b = this.meta[e.id]; if (p) fx.muzzle(p.x, p.y, e.a, b.bid); this.shotAt[e.id] = performance.now(); const at = CH.byId[b.bid].attack; sfxAttack(b.bid, CH.byId[b.bid].cls, at.type === 'lob' ? 'lob' : 'shot'); break; }
      case 'melee': { const p = pl(e.id); if (p) this.slashes.push({ x: p.x, y: p.y, a: e.a, r: e.r, arc: e.arc, t: performance.now(), bid: this.meta[e.id].bid }); this.shotAt[e.id] = performance.now(); sfxAttack(this.meta[e.id].bid, CH.byId[this.meta[e.id].bid].cls, 'melee'); break; }
      case 'dmg': fx.dmg(e.x, e.y, e.n, e.h); this.flash[e.id] = performance.now(); if (e.id === this.me && !e.h) { this.redFlash = Math.min(.45, .15 + e.n / 6000); shake.v = Math.max(shake.v, 4); } break;
      case 'hit': fx.hit(e.x, e.y, e.c, e.h); sfx('hit'); break;
      case 'boom': fx.boom(e.x, e.y, e.r, e.c, e.big, e.h); if (!e.s) sfx('boom'); break;
      case 'super': fx.superRing(e.x, e.y, Math.max(80, e.r || 0), e.c); sfxSuper(e.c, CH.byId[e.c] && CH.byId[e.c].cls); shake.v = Math.max(shake.v, 6); this.banner = { text: '', t0: 0 }; break;
      case 'kill': { fx.skull(e.x, e.y); sfx('kill'); this.feed.push({ k: e.k, v: e.v, t: performance.now() }); if (this.feed.length > 4) this.feed.shift(); break; }
      case 'respawn': fx.respawn(e.x, e.y); if (e.id === this.me) { sfx('respawn'); if (this.pred) { this.pred.x = e.x; this.pred.y = e.y; } } break;
      case 'goal': fx.confetti(e.x, e.y, 90); sfx('goal'); this.banner = { text: 'GOL!', t0: performance.now(), color: e.t === 'A' ? '#4cb0ff' : '#ff6d86', size: 120 }; break;
      case 'gem': fx.gem(e.x, e.y); sfx('gem'); break;
      case 'gemspawn': fx.boom(e.x, e.y, 30, 'alev', false); this.lastGemSpawn = performance.now(); sfx('pickup'); break;
      case 'gemcd': this.banner = { text: 'GERİ SAYIM BAŞLADI!', t0: performance.now(), color: e.t === 'A' ? '#4cb0ff' : '#ff6d86', size: 54 }; sfx('beep'); break;
      case 'kick': fx.hit(e.x, e.y, 'granit'); sfx('kick'); break;
      case 'ballwall': sfx('wall'); break;
      case 'ballhit': fx.hit(e.x, e.y, 'alev'); sfx('hit'); break;
      case 'pickup': sfx('pickup'); break;
      case 'balldrop': fx.smoke(e.x, e.y); break;
      case 'phase': if (e.ph === 'play') { this.banner = { text: 'BAŞLA!', t0: performance.now(), color: '#ffd23f', size: 96 }; sfx('start'); } else if (e.b && e.ph === 'break') this.banner = { text: e.b, t0: performance.now(), color: '#ffd23f', size: 80 }; break;
      case 'overtime': this.banner = { text: 'UZATMA!', t0: performance.now(), color: '#ff9f1a', size: 100 }; break;
      case 'round': break;
      case 'over': this.banner = { text: '', t0: 0 }; break;
    }
  }

  // ---------------------------------------------------------------- çizim
  frame(tNow) {
    if (!this.running) return;
    const now = performance.now(), dt = Math.min(0.05, (now - this.lastFrame) / 1000); this.lastFrame = now;
    this.fps = this.fps * .95 + (1 / Math.max(dt, .001)) * .05;
    this.cur = this.sample();
    if (this.cur) this.update(dt, now);
    this.sendInput(now);
    updateFx(dt);
    this.draw(now / 1000, now);
    this.raf = requestAnimationFrame(t => this.frame(t));
  }
  update(dt, now) {
    const s = this.latest.s, mine = this.mineState;
    // yerel hareket tahmini
    if (!this.spectator && this.pred && mine && s.ph === 'play' && mine.al && !(mine.fl & 1) && !(mine.fl & 32)) {
      const mv = this.controls.move;
      if (mv.x || mv.y) { const spd = this.myCh.speed * ((mine.fl & 2) ? 0.55 : 1); const r = P.movePlayer(this.map, this.pred.x, this.pred.y, R, mv.x * spd * dt, mv.y * spd * dt); this.pred.x = r.x; this.pred.y = r.y; }
    } else if (!this.spectator && mine && this.pred) { const dx = mine.x - this.pred.x, dy = mine.y - this.pred.y; this.pred.x += dx * .35; this.pred.y += dy * .35; }
    // kamera
    let tx, ty;
    if (this.spectator) { tx = this.map.pw / 2; ty = this.map.ph / 2; }
    else { tx = this.pred ? this.pred.x : this.map.pw / 2; ty = this.pred ? this.pred.y : this.map.ph / 2; }
    const hw = this.cw / this.vs / 2, hh = this.ch / this.vs / 2;
    tx = this.map.pw <= hw * 2 ? this.map.pw / 2 : Math.max(hw, Math.min(this.map.pw - hw, tx));
    ty = this.map.ph <= hh * 2 ? this.map.ph / 2 : Math.max(hh, Math.min(this.map.ph - hh, ty));
    const k = this.spectator ? 1 : 1 - Math.pow(0.0005, dt);
    this.cam.x += (tx - this.cam.x) * k; this.cam.y += (ty - this.cam.y) * k;
    this.redFlash = Math.max(0, this.redFlash - dt * 1.5);
    // dokunmatik buton durumları
    if (!this.spectator && mine) {
      const ready = mine.sp >= 100; this.touchSuper.classList.toggle('ready', ready); this.superFill.style.height = Math.min(100, mine.sp) + '%';
      const carrying = !!mine.hb; this.touchKick.classList.toggle('hidden', !carrying || !this.controls.isTouch);
    }
    // geri sayım bip
    if (s.ph === 'countdown') { const n = Math.ceil(s.pu / 1000); const cn = n + '|' + this.phaseT0; if (n <= 3 && this.lastCount !== cn) { this.lastCount = cn; sfx('beep'); } }
  }

  draw(t, nowMs) {
    const ctx = this.ctx, cw = this.cw, ch = this.ch, vs = this.vs, d = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = themeOf(this.map.theme).wallF; ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    if (!this.cur) { this.drawHudWait(ctx); return; }
    const sx = (Math.random() - .5) * shake.v * 2, sy = (Math.random() - .5) * shake.v * 2;
    ctx.setTransform(d * vs, 0, 0, d * vs, d * (cw / 2 - this.cam.x * vs + sx), d * (ch / 2 - this.cam.y * vs + sy));
    const map = this.map, snap = this.cur.s, latest = this.latest.s;
    ctx.drawImage(this.layer.canvas, 0, 0, map.pw, map.ph);
    if (settings.quality !== 'low') drawWaterShimmer(ctx, this.layer, t);
    // alanlar (Diken Alanı vb.)
    for (const z of latest.z) { const col = shade(CH.byId[z.c].colors[0], 0); ctx.globalAlpha = .25 + Math.sin(t * 5) * .05; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(z.x, z.y, z.r, 0, 6.3); ctx.fill(); ctx.globalAlpha = .8; ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.lineDashOffset = -t * 20; ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
    drawFx(ctx, 0);
    this.drawAimGuide(ctx);
    // nesneler
    const ents = [];
    const me = this.me;
    for (const id in this.cur.p) {
      const p = this.cur.p[id]; if (!p.al) continue;
      let x = p.x, y = p.y, a = p.a;
      if (!this.spectator && p.i === me && this.pred) { x = this.pred.x; y = this.pred.y; a = this.aim.a; }
      const pv = this.prev[p.i]; const moving = pv ? Math.hypot(x - pv.x, y - pv.y) > 0.25 : false; this.prev[p.i] = { x, y };
      if (moving && Math.random() < .25) fx.dust(x, y);
      ents.push({ y, k: 'p', p, x, y0: y, a, moving });
    }
    for (const g of latest.gm || []) ents.push({ y: g.y, k: 'g', x: g.x, y0: g.y });
    for (const pr of latest.pr) {
      const age = Math.min(0.12, (nowMs - this.latest.at) / 1000), v = pr.v || 600; const x = pr.l ? pr.x : pr.x + Math.cos(pr.a) * v * age, y = pr.l ? pr.y : pr.y + Math.sin(pr.a) * v * age;
      if (Math.random() < .5 && !pr.l) fx.trail(x, y, pr.c, pr.r * (pr.s ? 1.1 : .8));
      ents.push({ y, k: 'b', pr: { ...pr, x, y, lt: (nowMs / 400) % 3.14 } });
    }
    let ball = this.cur.b, carrierEnt = null;
    if (ball) {
      let bx = ball.x, by = ball.y;
      if (ball.c >= 0) { const c = ents.find(e => e.k === 'p' && e.p.i === ball.c); if (c) { bx = c.x + Math.cos(c.a) * (R + C.BALL_R + 2); by = c.y + Math.sin(c.a) * (R + C.BALL_R + 2); carrierEnt = c; } }
      if (this.lastBall) this.ballRot += Math.hypot(bx - this.lastBall.x, by - this.lastBall.y) / 12 * (Math.cos(Math.atan2(by - this.lastBall.y, bx - this.lastBall.x)) >= 0 ? 1 : -1);
      this.lastBall = { x: bx, y: by };
      ents.push({ y: by + (carrierEnt && Math.sin(carrierEnt.a) < 0 ? -30 : 1), k: 'ball', x: bx, y0: by });
    }
    if (this.info.mode === 'gemgrab' && this.map.gem) this.drawReserve(ctx, this.map.gem.x, this.map.gem.y, t, latest.gp != null ? latest.gp : 29);
    ents.sort((a, b) => a.y - b.y);
    for (const e of ents) {
      if (e.k === 'g') drawGem(ctx, e.x, e.y0, t);
      else if (e.k === 'ball') drawBall(ctx, e.x, e.y0, this.ballRot);
      else if (e.k === 'b') drawProjectile(ctx, e.pr, CH.byId[e.pr.c].colors[0], t);
      else this.drawPlayer(ctx, e, t, nowMs);
    }
    // çalılar
    this.drawBushes(ctx, t, ents);
    for (const sl of this.slashes) { const k = (nowMs - sl.t) / 180; if (k >= 1) continue; ctx.save(); ctx.translate(sl.x, sl.y); ctx.globalAlpha = 1 - k; ctx.strokeStyle = CH.byId[sl.bid].colors[1]; ctx.lineWidth = 10 * (1 - k) + 2; ctx.lineCap = 'round'; ctx.beginPath(); const h = sl.arc * Math.PI / 360; ctx.arc(0, 0, sl.r * (.7 + k * .3), sl.a - h, sl.a + h); ctx.stroke(); ctx.restore(); }
    this.slashes = this.slashes.filter(s => nowMs - s.t < 180);
    drawFx(ctx, 1); this.drawAmbient(ctx, t); drawFx(ctx, 2);
    this.drawBars(ctx, ents);
    // ekran uzayı
    ctx.setTransform(d, 0, 0, d, 0, 0);
    if (this.redFlash > 0) { const g = ctx.createRadialGradient(cw / 2, ch / 2, Math.min(cw, ch) * .3, cw / 2, ch / 2, Math.max(cw, ch) * .75); g.addColorStop(0, 'rgba(255,0,40,0)'); g.addColorStop(1, `rgba(255,0,40,${this.redFlash})`); ctx.fillStyle = g; ctx.fillRect(0, 0, cw, ch); }
    this.drawHud(ctx, nowMs, ball, ents);
  }
  drawPlayer(ctx, e, t, nowMs) {
    const p = e.p, m = this.meta[p.i], ally = m.team === this.myTeam, isMe = p.i === this.me;
    const colors = m.skin && CH.skinById[m.skin] ? CH.skinById[m.skin].colors : null;
    drawShadow(ctx, e.x, e.y0, 16 * (m.bid === 'mamut' ? 1.4 : 1));
    let alpha = 1; if (p.fl & 8) alpha = ally ? .4 : 1; if ((p.fl & 16) && Math.floor(nowMs / 90) % 2) alpha = .5; if (p.fl & 128) alpha = .45;
    const f = this.flash[p.i] && nowMs - this.flash[p.i] < 110 ? .7 : 0;
    if (p.fl & 4) { ctx.strokeStyle = 'rgba(120,200,255,.9)'; ctx.fillStyle = 'rgba(120,200,255,.2)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e.x, e.y0 - 6, 26, 0, 6.3); ctx.fill(); ctx.stroke(); }
    if (p.fl & 2) { ctx.strokeStyle = 'rgba(120,180,255,.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(e.x, e.y0 + 12, 20, 8, 0, 0, 6.3); ctx.stroke(); }
    if (p.fl & 64) { ctx.strokeStyle = 'rgba(120,255,230,.85)'; ctx.lineWidth = 2; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(e.x - 18 - i * 6, e.y0 - 14 + i * 8); ctx.lineTo(e.x - 34 - i * 6 - Math.sin(t * 20 + i) * 3, e.y0 - 14 + i * 8); ctx.stroke(); } }
    if (p.fl & 256) { ctx.fillStyle = 'rgba(255,60,60,.22)'; ctx.strokeStyle = 'rgba(255,90,60,.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(e.x, e.y0 - 8, 24 + Math.sin(t * 14) * 2, 0, 6.3); ctx.fill(); ctx.stroke(); }
    const ring = isMe ? '#ffd23f' : TEAM_COL[m.team]; ctx.strokeStyle = ring; ctx.lineWidth = 3; ctx.globalAlpha = .9; ctx.beginPath(); ctx.ellipse(e.x, e.y0 + 12, 19, 8, 0, 0, 6.3); ctx.stroke(); ctx.globalAlpha = 1;
    drawBrawler(ctx, m.bid, { x: e.x, y: e.y0 - 4, aim: e.a, t: t + p.i, moving: e.moving, colors, flash: f, alpha, attacking: nowMs - (this.shotAt[p.i] || 0) < 120 });
    if (p.fl & 1) { for (let i = 0; i < 3; i++) { const a = t * 6 + i * 2.1; ctx.fillStyle = '#ffe66b'; ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('★', e.x + Math.cos(a) * 14, e.y0 - 46 + Math.sin(a) * 4); } }
    if (p.fl & 128) { ctx.font = '14px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('📵', e.x, e.y0 - 52); }
  }
  drawBars(ctx, ents) {
    for (const e of ents) {
      if (e.k !== 'p') continue; const p = e.p, m = this.meta[p.i], isMe = p.i === this.me, ally = m.team === this.myTeam;
      const col = isMe ? '#58f09a' : ally ? '#4cb0ff' : '#ff4d6d';
      const y = e.y0 - 56 - (m.bid === 'mamut' ? 12 : 0);
      drawBar(ctx, e.x, y, 46, p.hp / m.maxHp, col, 7);
      ctx.font = '900 11px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = '#1a0f3a'; ctx.fillStyle = isMe ? '#ffd23f' : '#fff';
      ctx.strokeText(m.name, e.x, y - 5); if (m.style && m.style.fx && !isMe) ctx.fillStyle = rgbFill(ctx, m.style.fx, e.x, ctx.measureText(m.name).width, performance.now()); ctx.fillText(m.name, e.x, y - 5);
      if (p.g > 0) { ctx.font = '900 12px sans-serif'; ctx.strokeText('💎' + p.g, e.x + 36, y + 7); ctx.fillStyle = '#ff9be0'; ctx.fillText('💎' + p.g, e.x + 36, y + 7); }
    }
  }
  drawBushes(ctx, t, ents) {
    const th = themeOf(this.map.theme), map = this.map; const mates = ents.filter(e => e.k === 'p' && this.meta[e.p.i].team === this.myTeam);
    const x0 = Math.max(0, Math.floor((this.cam.x - this.cw / this.vs / 2) / T) - 1), x1 = Math.min(map.w - 1, Math.ceil((this.cam.x + this.cw / this.vs / 2) / T) + 1);
    const y0 = Math.max(0, Math.floor((this.cam.y - this.ch / this.vs / 2) / T) - 1), y1 = Math.min(map.h - 1, Math.ceil((this.cam.y + this.ch / this.vs / 2) / T) + 1);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (map.tiles[y * map.w + x] !== 4) continue;
      let a = 1; for (const m of mates) { if (Math.abs(m.x - (x * T + T / 2)) < T * .8 && Math.abs(m.y0 - (y * T + T / 2)) < T * .8) { a = .5; break; } }
      ctx.globalAlpha = a; ctx.drawImage(bushSprite(th, (x * 7 + y * 3) % 3), x * T - 4 + Math.sin(t * 1.5 + x + y) * 1.2, y * T - 6, 48, 48);
    }
    ctx.globalAlpha = 1;
  }
  drawAimGuide(ctx) {
    if (this.spectator || !this.pred || !this.mineState || !this.mineState.al || this.latest.s.ph !== 'play') return;
    const c = this.controls; if (c.isTouch && !c.touchAiming) return; if (!c.isTouch && !c.mouse.active) return;
    const at = this.myCh.attack, x = this.pred.x, y = this.pred.y, a = this.aim.a;
    if (this.mineState.hb) return;
    ctx.save(); ctx.translate(x, y); ctx.globalAlpha = .28; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff';
    if (at.type === 'melee') { const h = at.arc * Math.PI / 360; ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, at.range, a - h, a + h); ctx.fill(); }
    else if (at.type === 'lob') { const d = Math.max(90, Math.min(at.range, this.aim.d)); ctx.setLineDash([6, 8]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d); ctx.stroke(); ctx.setLineDash([]); ctx.beginPath(); ctx.arc(Math.cos(a) * d, Math.sin(a) * d, at.splash, 0, 6.3); ctx.fill(); }
    else { const sp = (at.spread || 0) * Math.PI / 360; if (sp) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, at.range, a - sp, a + sp); ctx.fill(); } else { ctx.save(); ctx.rotate(a); ctx.fillRect(18, -2.5, at.range - 18, 5); ctx.restore(); } }
    ctx.restore();
  }

  /** Harita atmosferi: temaya göre süzülen yaprak/kar/kıvılcım/ışık (düşük kalitede kapalı, orta kalitede yarım). */
  drawAmbient(ctx, t) {
    const q = settings.quality; if (q === 'low') return;
    const n = q === 'medium' ? 10 : 22, th = this.map.theme, map = this.map;
    const kind = { snow: 'snow', lava: 'ember', ruins: 'dust', desert: 'dust', night: 'glow', cyber: 'glow', candy: 'spark' }[th] || 'leaf';
    const col = { snow: '#fff', ember: '#ff9a3c', dust: '#e9d9b0', glow: '#9fe8ff', spark: '#fff6a8', leaf: '#8fdc6a' }[kind];
    ctx.save(); ctx.fillStyle = col;
    for (let i = 0; i < n; i++) {
      const sp = .018 + (i % 5) * .006, ph = (t * sp + i * .137) % 1;
      const x = ((i * 7919) % 1000) / 1000 * map.pw + Math.sin(t * .7 + i) * 28, y = kind === 'ember' || kind === 'glow' ? map.ph - ph * map.ph : ph * map.ph;
      ctx.globalAlpha = (kind === 'glow' ? .35 + .35 * Math.sin(t * 2 + i) : .55) * Math.sin(ph * Math.PI);
      const r = kind === 'leaf' ? 3.2 : 2 + (i % 3) * .7; ctx.beginPath(); if (kind === 'leaf') ctx.ellipse(x, y, r * 1.5, r, t + i, 0, 6.3); else ctx.arc(x, y, r, 0, 6.3); ctx.fill();
    }
    ctx.restore();
  }
  drawHudWait(ctx) { ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); bannerText(ctx, 'Bağlanıyor…', this.cw / 2, this.ch / 2, 40, '#fff'); }
  drawReserve(ctx, x, y, t, left) {
    const pulse = 1 + Math.sin(t * 2.2) * .06, full = left / 29, since = (performance.now() - (this.lastGemSpawn || 0)) / 1000;
    ctx.save(); ctx.translate(x, y);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 70 * pulse); g.addColorStop(0, 'rgba(120,255,230,' + (.35 * (.3 + full * .7) + (since < .6 ? .35 * (1 - since / .6) : 0)) + ')'); g.addColorStop(1, 'rgba(120,255,230,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 70 * pulse, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#2a2147'; ctx.beginPath(); ctx.ellipse(0, 10, 34, 15, 0, 0, 6.3); ctx.fill();
    ctx.strokeStyle = '#5d4b9a'; ctx.lineWidth = 3; ctx.stroke();
    const n = left > 0 ? 5 : 2;
    for (let i = 0; i < n; i++) { const a = i / n * 6.28 + .4, h = 16 + (i % 3) * 7, cx = Math.cos(a) * 16, cy = Math.sin(a) * 6; ctx.fillStyle = left > 0 ? (i % 2 ? '#7ff5e0' : '#b69cff') : '#4a4268'; ctx.beginPath(); ctx.moveTo(cx - 5, cy + 4); ctx.lineTo(cx, cy - h); ctx.lineTo(cx + 5, cy + 4); ctx.closePath(); ctx.fill(); }
    ctx.restore();
  }
  drawGemBars(ctx, s, nowMs, top) {
    const cw = this.cw, mid = cw / 2, sc = s.sc, narrow = cw < 640, w = Math.min(narrow ? cw / 2 - 62 : 230, 230), h = narrow ? 34 : 42, goal = this.mode.gemsToWin;
    this.gbPop = this.gbPop || { A: 0, B: 0, a: -1, b: -1 };
    if (this.gbPop.a !== sc.A) { if (this.gbPop.a >= 0 && sc.A > this.gbPop.a) this.gbPop.A = nowMs; this.gbPop.a = sc.A; }
    if (this.gbPop.b !== sc.B) { if (this.gbPop.b >= 0 && sc.B > this.gbPop.b) this.gbPop.B = nowMs; this.gbPop.b = sc.B; }
    const draw = (x, team, col, val, popT, lead) => {
      const k = Math.min(1, (nowMs - popT) / 350), sz = 1 + (popT ? .25 * (1 - k) : 0);
      ctx.save(); if (lead) { ctx.shadowColor = col; ctx.shadowBlur = 14 + Math.sin(nowMs / 150) * 5; }
      ctx.fillStyle = 'rgba(10,5,35,.82)'; ctx.beginPath(); ctx.roundRect(x, top, w, h, 12); ctx.fill(); ctx.restore();
      ctx.fillStyle = col; ctx.globalAlpha = .85; ctx.beginPath(); ctx.roundRect(x + 3, top + h - 9, Math.max(6, (w - 6) * Math.min(1, val / goal)), 6, 3); ctx.fill(); ctx.globalAlpha = 1;
      ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(x, top, w, h, 12); ctx.stroke();
      ctx.textAlign = 'center'; ctx.font = '900 ' + Math.round(22 * sz) + 'px "Trebuchet MS",sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#1a0f3a';
      const t = '💎 ' + val; ctx.strokeText(t, x + w / 2, top + h - 13); ctx.fillStyle = '#fff'; ctx.fillText(t, x + w / 2, top + h - 13);
    };
    const mine = this.myTeam === 'A';
    draw(mid - 56 - w, 'A', '#4cb0ff', sc.A, this.gbPop.A, sc.A > sc.B); draw(mid + 56, 'B', '#ff6d86', sc.B, this.gbPop.B, sc.B > sc.A);
    if (s.cd) {
      const sec = Math.ceil(s.cd.l / 1000), col = s.cd.t ? '#ff6d86' : '#4cb0ff', urgent = sec <= 5;
      if (this.lastCdSec !== sec) { this.lastCdSec = sec; sfx(urgent ? 'cdwarn' : (sec % 5 === 0 ? 'cdtick' : null)); }
      const bw = Math.min(260, cw - 20), by = top + h + 16, k = s.cd.l / (this.mode.countdown * 1000);
      ctx.fillStyle = 'rgba(10,5,35,.85)'; ctx.beginPath(); ctx.roundRect(mid - bw / 2, by, bw, 34, 10); ctx.fill();
      ctx.fillStyle = urgent && Math.floor(nowMs / 250) % 2 ? '#ffd23f' : col; ctx.beginPath(); ctx.roundRect(mid - bw / 2 + 2, by + 2, Math.max(4, (bw - 4) * k), 30, 8); ctx.fill();
      ctx.textAlign = 'center'; ctx.fillStyle = '#fff'; ctx.font = '900 16px sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = '#1a0f3a';
      const tx = (s.cd.t ? 'KIRMIZI' : 'MAVİ') + ' KAZANIYOR · ' + sec + ' sn'; ctx.strokeText(tx, mid, by + 23); ctx.fillText(tx, mid, by + 23);
    } else this.lastCdSec = null;
  }
  drawHud(ctx, nowMs, ball, ents) {
    const s = this.latest.s, cw = this.cw, ch = this.ch, mode = this.info.mode;
    const sc = s.sc, mid = cw / 2, top = 8;
    const box = (x, w, col, txt, sub) => { ctx.fillStyle = 'rgba(10,5,35,.78)'; ctx.beginPath(); ctx.roundRect(x, top, w, 38, 10); ctx.fill(); ctx.fillStyle = col; ctx.beginPath(); ctx.roundRect(x, top, w, 6, [10, 10, 0, 0]); ctx.fill(); ctx.font = '900 24px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#1a0f3a'; ctx.strokeText(txt, x + w / 2, top + 31); ctx.fillStyle = '#fff'; ctx.fillText(txt, x + w / 2, top + 31); };
    const icon = mode === 'gemgrab' ? '💎 ' : mode === 'brawlball' ? '⚽ ' : mode === 'teambattle' ? '☠ ' : '🏆 ';
    if (mode === 'gemgrab') this.drawGemBars(ctx, s, nowMs, top); else { box(mid - 140, 80, '#4cb0ff', icon + sc.A); box(mid + 60, 80, '#ff6d86', icon + sc.B); }
    // süre
    let tm = '';
    if (s.tl >= 0) { const sec = Math.ceil(s.tl / 1000); tm = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
    else tm = this.info.practice ? 'ANTRENMAN' : '--';
    ctx.fillStyle = 'rgba(10,5,35,.78)'; ctx.beginPath(); ctx.roundRect(mid - 52, top, 104, 38, 10); ctx.fill();
    ctx.font = '900 ' + (tm.length > 5 ? 14 : 22) + 'px "Trebuchet MS",sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = s.tl >= 0 && s.tl < 10000 ? '#ff6d86' : '#fff'; ctx.fillText(tm, mid, top + 26);
    ctx.font = '800 11px sans-serif'; ctx.fillStyle = '#c9bdf5';
    let sub = this.mode.name; if (mode === 'brawlball' && s.ot) sub = 'ALTIN GOL!'; if ((mode === 'duel' || mode === 'duosurvival') && s.rn) sub = 'TUR ' + s.rn;
    ctx.fillText(sub, mid, top + 52);
    if (s.cd && mode !== 'gemgrab') { const w = 220, k = s.cd.l / (this.mode.countdown * 1000); ctx.fillStyle = 'rgba(10,5,35,.8)'; ctx.beginPath(); ctx.roundRect(mid - w / 2, top + 58, w, 22, 8); ctx.fill(); ctx.fillStyle = s.cd.t ? '#ff6d86' : '#4cb0ff'; ctx.beginPath(); ctx.roundRect(mid - w / 2 + 2, top + 60, Math.max(4, (w - 4) * k), 18, 6); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '900 13px sans-serif'; ctx.fillText('ZAFERE ' + Math.ceil(s.cd.l / 1000) + ' sn', mid, top + 74); }
    // takım paneli
    let y = 54; ctx.textAlign = 'left';
    for (const id in this.meta) { const m = this.meta[id]; if (m.team !== this.myTeam || +id === this.me) continue; const p = s.p.find(q => q.i === +id); ctx.fillStyle = 'rgba(10,5,35,.7)'; ctx.beginPath(); ctx.roundRect(8, y, 120, 26, 8); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '800 11px sans-serif'; if (m.style && m.style.fx) ctx.fillStyle = rgbFill(ctx, m.style.fx, 14 + 30, 60, nowMs); ctx.fillText(m.name.slice(0, 12) + (p && !p.al ? ' 💀' : ''), 14, y + 11); drawBar(ctx, 70, y + 15, 108, p ? p.hp / m.maxHp : 0, '#4cb0ff', 6); y += 30; }
    // öldürme akışı
    this.feed = this.feed.filter(f => nowMs - f.t < 4500); let fy = 54; ctx.textAlign = 'right';
    for (const f of this.feed) { const k = this.meta[f.k], v = this.meta[f.v]; const txt = (k ? k.name : '—') + '  ⚔  ' + (v ? v.name : '?'); ctx.font = '800 12px sans-serif'; ctx.fillStyle = 'rgba(10,5,35,.75)'; const w = ctx.measureText(txt).width + 16; ctx.beginPath(); ctx.roundRect(cw - 10 - w, fy, w, 22, 8); ctx.fill(); ctx.fillStyle = k && v && k.team === this.myTeam ? '#7dffb0' : '#ff8da1'; ctx.fillText(txt, cw - 18, fy + 15); fy += 26; }
    // süper göstergesi (masaüstü)
    const mine = this.mineState;
    if (!this.spectator && mine && !this.controls.isTouch) {
      const x = cw - 62, yy = ch - 62, r = 34, k = Math.min(1, mine.sp / 100);
      ctx.fillStyle = 'rgba(10,5,35,.8)'; ctx.beginPath(); ctx.arc(x, yy, r + 4, 0, 6.3); ctx.fill();
      ctx.strokeStyle = k >= 1 ? '#ffd23f' : '#ff9f1a'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(x, yy, r, -Math.PI / 2, -Math.PI / 2 + k * 6.283); ctx.stroke();
      ctx.font = '900 22px sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = k >= 1 ? '#ffd23f' : '#aaa'; ctx.fillText('★', x, yy + 8);
      ctx.font = '800 11px sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(k >= 1 ? 'SAĞ TIK' : Math.floor(mine.sp) + '%', x, yy + r + 18);
      if (mine.hb && mode === 'brawlball') { ctx.font = '900 16px sans-serif'; ctx.lineWidth = 4; ctx.strokeStyle = '#1a0f3a'; ctx.strokeText('E / Boşluk: TOPU AT', cw / 2, ch - 30); ctx.fillStyle = '#7dffb0'; ctx.fillText('E / Boşluk: TOPU AT', cw / 2, ch - 30); }
    }
    // top oku
    if (ball && !this.spectator) { const bx = (ball.x - this.cam.x) * this.vs + cw / 2, by = (ball.y - this.cam.y) * this.vs + ch / 2; if (bx < 20 || bx > cw - 20 || by < 20 || by > ch - 20) { const a = Math.atan2(by - ch / 2, bx - cw / 2), ex = Math.max(34, Math.min(cw - 34, bx)), ey = Math.max(70, Math.min(ch - 34, by)); ctx.save(); ctx.translate(ex, ey); ctx.rotate(a); ctx.fillStyle = '#fff'; ctx.strokeStyle = '#1a0f3a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-8, -12); ctx.lineTo(-8, 12); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); ctx.font = '16px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('⚽', ex - Math.cos(a) * 26, ey - Math.sin(a) * 26 + 6); } }
    // yeniden doğma
    if (!this.spectator && mine && !mine.al && s.ph === 'play' && mine.rs > 0) { bannerText(ctx, 'Yeniden doğuyorsun', cw / 2, ch / 2 - 20, 30, '#fff'); bannerText(ctx, (mine.rs / 1000).toFixed(1), cw / 2, ch / 2 + 26, 46, '#ffd23f'); }
    if (!this.spectator && mine && !mine.al && (mode === 'duel' || mode === 'duosurvival') && s.ph === 'play') bannerText(ctx, 'Elendin - takımını izle', cw / 2, ch - 50, 22, '#ff8da1');
    // afiş
    if (s.ph === 'countdown') {
      const n = Math.ceil(s.pu / 1000);
      if (n <= 3 && n >= 1) { const k = 1 + (s.pu % 1000) / 1000 * .6; bannerText(ctx, String(n), cw / 2, ch / 2, 140, '#ffd23f', k); }
      if (s.bn) bannerText(ctx, s.bn, cw / 2, ch / 2 - 110, 40, '#fff');
    } else if (s.ph === 'break') {
      const k = Math.min(1, (nowMs - this.phaseT0) / 250); bannerText(ctx, s.bn || '', cw / 2, ch / 2 - 40, 120, this.banner.color || '#ffd23f', .5 + k * .5);
      if (s.bn === 'GOL!') { bannerText(ctx, sc.A + '  -  ' + sc.B, cw / 2, ch / 2 + 60, 64, '#fff'); }
    } else if (this.banner.text && nowMs - this.banner.t0 < 1400) {
      const k = (nowMs - this.banner.t0) / 1400; bannerText(ctx, this.banner.text, cw / 2, ch * .32, this.banner.size, this.banner.color, 1 + Math.max(0, .3 - k * 1.2)); }
    if (s.ph === 'over') { ctx.fillStyle = 'rgba(0,0,0,.4)'; ctx.fillRect(0, 0, cw, ch); bannerText(ctx, 'MAÇ BİTTİ', cw / 2, ch / 2, 90, '#ffd23f'); }
    // ping / fps
    ctx.font = '700 10px sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillText(Math.round(net.rtt) + ' ms · ' + Math.round(this.fps) + ' fps', 8, ch - 8);
  }
}
