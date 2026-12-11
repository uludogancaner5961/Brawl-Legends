/* Brawl Legends - yetkili (authoritative) sunucu simülasyonu.
   İstemci yalnızca girdi (hareket yönü, nişan, ateş) gönderir. Konum, hasar, top, skor, süre sunucuda hesaplanır. */
'use strict';
const C = require('../../shared/constants');
const CH = require('../../shared/characters');
const PH = require('../../shared/physics');
const MAPS = require('../../shared/maps');

const MODE_IMPL = {
  gemgrab: require('./modes/gem-grab'),
  brawlball: require('./modes/brawl-ball'),
  teambattle: require('./modes/team-battle'),
  duel: require('./modes/duel'),
  duosurvival: require('./modes/duo-survival')
};

const DT = 1 / C.TICK_RATE;
const DT_MS = 1000 / C.TICK_RATE;
const RAD = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
const r1 = v => Math.round(v * 10) / 10;

const C_T = PH.T;
class Match {
  /**
   * @param {object} o {id, mode, mapId?, players:[{uid,name,team,bid,level,skin,avatar}], practice, ranked}
   */
  constructor(o) {
    this.id = o.id;
    this.modeId = o.mode;
    this.mode = MODE_IMPL[o.mode];
    this.cfg = C.MODES[o.mode];
    if (!this.mode) throw new Error('Bilinmeyen mod: ' + o.mode);
    this.map = o.map && o.map.tiles ? o.map : (o.mapId && MAPS.byId[o.mapId] ? MAPS.byId[o.mapId] : MAPS.pick(o.mode, o.rng));
    this.practice = !!o.practice;
    this.ranked = !!o.ranked;
    this.time = 0;
    this.tick = 0;
    this.phase = 'countdown';
    this.phaseUntil = 3000;
    this.banner = 'HAZIR';
    this.events = [];
    this.projs = [];
    this.zones = [];
    this.nextId = 1;
    this.timeLeft = null;
    this.over = false;
    this.result = null;
    this.endedAt = 0;
    this.specQueue = [];
    this.players = [];
    const slot = { A: 0, B: 0 };
    o.players.forEach((pl, i) => {
      const ch = CH.byId[pl.bid] || CH.byId.granit;
      const st = CH.stats(ch.id, pl.level || 1);
      const team = pl.team === 'B' ? 'B' : 'A';
      const sp = this.map.spawns[team];
      const spawn = sp[slot[team]++ % sp.length];
      this.players.push({
        id: i, uid: String(pl.uid), name: pl.name, team, bid: ch.id, level: pl.level || 1, skin: pl.skin || null, avatar: pl.avatar || null, style: pl.style || null, trophies: pl.trophies || 0,
        spawn, x: spawn.x, y: spawn.y, hp: st.hp, maxHp: st.hp, dmgMul: st.dmgMul, speed: ch.speed,
        aim: team === 'A' ? 0 : Math.PI, alive: true, respawnAt: 0, input: { mx: 0, my: 0, aim: team === 'A' ? 0 : Math.PI, dist: 300, fire: false },
        seq: 0, atkReadyAt: 0, sup: 0, lastDamaged: -9999, slowUntil: 0, slowF: 0, stunUntil: 0, shieldUntil: 0, shieldReduce: 0,
        stealthUntil: 0, spawnShieldUntil: 0, revealUntil: 0, hasteUntil: 0, hasteMul: 1, rageUntil: 0, rageMul: 1, gems: 0, hasBall: false, connected: true, left: false, dash: null, discAt: 0,
        stats: { kills: 0, deaths: 0, damage: 0, heal: 0, goals: 0, gems: 0, supers: 0, assists: 0 }, dmgBy: {}
      });
    });
    this.teamBy = { A: this.players.filter(p => p.team === 'A'), B: this.players.filter(p => p.team === 'B') };
    this.mode.init(this);
    this.emit({ e: 'phase', ph: 'countdown' });
  }

  // ------------------------------------------------------------ yardımcılar
  emit(ev) { this.events.push(ev); }
  startInfo() {
    return {
      matchId: this.id, practice: this.practice, mode: this.modeId, mapId: this.map.id, customMap: this.map.custom ? { id: this.map.id, name: this.map.name, kind: this.map.kind, theme: this.map.theme, mirror: this.map.mirror, rows: this.map.rows } : undefined, practice: this.practice, ranked: this.ranked,
      players: this.players.map(p => ({ i: p.id, name: p.name, team: p.team, bid: p.bid, level: p.level, skin: p.skin, avatar: p.avatar, style: p.style, trophies: p.trophies, maxHp: p.maxHp }))
    };
  }
  playerByUid(uid) { return this.players.find(p => p.uid === String(uid)); }
  enemiesOf(p) { return this.players.filter(q => q.team !== p.team && q.alive); }
  setPhase(ph, ms, banner) { this.phase = ph; this.phaseUntil = this.time + ms; this.banner = banner || ''; this.emit({ e: 'phase', ph, b: banner || '' }); }
  startCountdown(ms, banner) { this.setPhase('countdown', ms, banner || 'HAZIR'); }

  resetPlayers() {
    const slot = { A: 0, B: 0 };
    for (const p of this.players) {
      const sp = this.map.spawns[p.team];
      p.spawn = sp[slot[p.team]++ % sp.length];
      if (p.left) { p.alive = false; continue; }
      p.x = p.spawn.x; p.y = p.spawn.y; p.hp = p.maxHp; p.alive = true; p.hasBall = false; p.gems = 0; p.dash = null;
      p.stunUntil = p.slowUntil = p.shieldUntil = p.stealthUntil = p.hasteUntil = p.rageUntil = 0; p.spawnShieldUntil = this.time + 600;
      p.aim = p.team === 'A' ? 0 : Math.PI; p.atkReadyAt = 0;
    }
    this.projs.length = 0; this.zones.length = 0;
  }

  // ------------------------------------------------------------ girdi
  setInput(p, inp) {
    if (!p || p.left) return;
    const mx = clamp(num(inp.mx), -1, 1), my = clamp(num(inp.my), -1, 1);
    const len = Math.hypot(mx, my);
    p.input.mx = len > 1 ? mx / len : mx; p.input.my = len > 1 ? my / len : my;
    p.input.aim = num(inp.aim, p.input.aim);
    p.input.dist = clamp(num(inp.dist, 300), 0, 1200);
    p.input.fire = !!inp.fire;
    p.seq = Math.max(p.seq, Math.floor(num(inp.seq, 0)));
  }
  action(p, type, data) {
    if (!p || p.left || !p.alive || this.phase !== 'play' || this.time < p.stunUntil) return false;
    if (data) { p.input.aim = num(data.aim, p.input.aim); p.input.dist = clamp(num(data.dist, p.input.dist), 0, 1200); }
    if (type === 'super') return this.useSuper(p);
    if (type === 'kick') return this.kickBall(p);
    return false;
  }
  leave(p) {
    if (!p || p.left) return;
    p.left = true; p.connected = false;
    if (p.alive) { p.alive = false; this.dropCarried(p); }
    p.input.fire = false; p.input.mx = p.input.my = 0;
    this.emit({ e: 'left', id: p.id });
  }

  // ------------------------------------------------------------ hasar
  damage(target, amount, src, opts) {
    if (!target.alive || this.over) return false;
    if (this.time < target.spawnShieldUntil || (target.dash && target.dash.invuln)) return false;
    let a = amount;
    if (this.time < target.shieldUntil) a *= 1 - target.shieldReduce;
    a = Math.round(a);
    if (a <= 0) return false;
    target.hp -= a; target.lastDamaged = this.time;
    if (src && src !== target && src.team !== target.team) target.dmgBy[src.id] = this.time;
    if (src) { src.stats.damage += a; src.sup = Math.min(100, src.sup + a * C.SUPER_PER_DAMAGE); }
    if (this.time < target.stealthUntil) target.stealthUntil = 0;
    this.emit({ e: 'dmg', id: target.id, n: a, x: r1(target.x), y: r1(target.y - 18) });
    if (target.hasBall && this.modeId === 'brawlball') this.mode.dropBall(this, target, src);
    if (target.hp <= 0) { target.hp = 0; this.kill(target, src); return true; }
    return false;
  }
  heal(target, amount, src, quiet) {
    if (!target.alive || target.hp >= target.maxHp) return 0;
    const a = Math.min(amount, target.maxHp - target.hp);
    target.hp += a;
    if (src) { src.stats.heal += a; if (src !== target) src.sup = Math.min(100, src.sup + a * C.SUPER_PER_DAMAGE * 0.5); }
    if (!quiet) this.emit({ e: 'dmg', id: target.id, n: Math.round(a), h: 1, x: r1(target.x), y: r1(target.y - 18) });
    return a;
  }
  kill(v, k) {
    v.alive = false; v.stats.deaths++; v.dash = null;
    if (k && k !== v && k.team !== v.team) {
      k.stats.kills++;
      for (const id in v.dmgBy) { const o = this.players[+id]; if (o && o !== k && o.team === k.team && this.time - v.dmgBy[id] <= 6000) o.stats.assists++; }
    }
    v.dmgBy = {};
    this.dropCarried(v);
    if (this.mode.respawns) v.respawnAt = this.time + C.RESPAWN_MS;
    this.emit({ e: 'kill', v: v.id, k: k ? k.id : -1, x: r1(v.x), y: r1(v.y) });
    this.mode.onKill(this, v, k);
  }
  dropCarried(p) {
    if (p.hasBall) this.mode.dropBall && this.mode.dropBall(this, p, null);
    if (p.gems > 0 && this.mode.dropGems) this.mode.dropGems(this, p);
  }
  respawn(p) {
    const sp = this.map.spawns[p.team];
    const s = sp[p.id % sp.length];
    p.x = s.x; p.y = s.y; p.hp = p.maxHp; p.alive = true; p.spawnShieldUntil = this.time + C.SPAWN_SHIELD_MS;
    p.stunUntil = p.slowUntil = p.stealthUntil = p.hasteUntil = p.rageUntil = 0; p.dash = null; p.atkReadyAt = this.time + 300;
    this.emit({ e: 'respawn', id: p.id, x: s.x, y: s.y });
  }

  // ------------------------------------------------------------ saldırı
  spawnProj(p, ang, at, over) {
    const ox = p.x + Math.cos(ang) * 20, oy = p.y + Math.sin(ang) * 20;
    const o = Object.assign({
      id: this.nextId++, owner: p.id, team: p.team, x: ox, y: oy, a: ang, vx: Math.cos(ang), vy: Math.sin(ang),
      speed: at.speed, range: at.range, dmg: at.dmg * p.dmgMul, heal: (at.heal || 0) * p.dmgMul, r: at.radius || 7,
      pierce: !!at.pierce, slow: at.slow || 0, stun: at.stun || 0, travelled: 0, hit: null, lob: false, sup: false, bid: p.bid
    }, over || {});
    this.projs.push(o);
    return o;
  }
  attack(p) {
    const ch = CH.byId[p.bid], at = ch.attack, aim = p.input.aim;
    p.atkReadyAt = this.time + at.cd / (this.time < p.rageUntil ? p.rageMul : 1);
    if (this.time < p.stealthUntil) p.stealthUntil = 0;
    p.revealUntil = this.time + 800;
    if (at.type === 'shot') {
      for (let i = 0; i < at.count; i++) {
        const off = at.count > 1 ? (i / (at.count - 1) - 0.5) * at.spread * RAD : 0;
        this.spawnProj(p, aim + off, at);
      }
      this.emit({ e: 'shot', id: p.id, a: r1(aim * 100) / 100 });
    } else if (at.type === 'melee') {
      const arc = at.arc * RAD / 2;
      for (const q of this.enemiesOf(p)) {
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
        if (d > at.range + C.PLAYER_R) continue;
        let da = Math.atan2(dy, dx) - aim; da = Math.atan2(Math.sin(da), Math.cos(da));
        if (Math.abs(da) <= arc || d < C.PLAYER_R + 12) this.damage(q, at.dmg * p.dmgMul, p);
      }
      this.emit({ e: 'melee', id: p.id, a: r1(aim * 100) / 100, r: at.range, arc: at.arc });
      if (this.mode.meleeBall) this.mode.meleeBall(this, p, at);
    } else if (at.type === 'lob') {
      const dist = clamp(p.input.dist, 90, at.range);
      const tx = clamp(p.x + Math.cos(aim) * dist, C_T, this.map.w * C_T - C_T), ty = clamp(p.y + Math.sin(aim) * dist, C_T, this.map.h * C_T - C_T);
      const la = Math.atan2(ty - p.y, tx - p.x);
      this.spawnProj(p, la, at, { lob: true, tx, ty, range: Math.max(1, Math.hypot(tx - p.x, ty - p.y) - 20), splash: at.splash });
      this.emit({ e: 'shot', id: p.id, a: r1(aim * 100) / 100 });
    }
  }
  explode(pr) {
    const owner = this.players[pr.owner];
    const R = pr.splash || 60;
    this.emit({ e: 'boom', x: r1(pr.x), y: r1(pr.y), r: R, c: pr.bid });
    if (!owner) return;
    for (const q of this.players) {
      if (!q.alive) continue;
      if (Math.hypot(q.x - pr.x, q.y - pr.y) > R + C.PLAYER_R) continue;
      if (q.team !== pr.team) {
        this.damage(q, pr.dmg, owner);
        if (pr.slow) { q.slowUntil = this.time + 1200; q.slowF = pr.slow; }
        if (pr.stun) q.stunUntil = Math.max(q.stunUntil, this.time + pr.stun);
      } else if (pr.heal && q !== owner) this.heal(q, pr.heal, owner);
    }
  }
  updateProjectiles() {
    const map = this.map;
    for (let i = this.projs.length - 1; i >= 0; i--) {
      const pr = this.projs[i];
      const step = pr.speed * DT;
      const n = Math.max(1, Math.ceil(step / 10)), sub = step / n;
      let dead = false;
      for (let k = 0; k < n && !dead; k++) {
        pr.x += pr.vx * sub; pr.y += pr.vy * sub; pr.travelled += sub;
        if (pr.lob) { if (pr.travelled >= pr.range) { pr.x = pr.tx; pr.y = pr.ty; this.explode(pr); dead = true; } continue; }
        if (PH.bulletHitsWall(map, pr.x, pr.y, pr.r)) { this.emit({ e: 'boom', x: r1(pr.x), y: r1(pr.y), r: 14, c: pr.bid, s: 1 }); dead = true; break; }
        for (const q of this.players) {
          if (!q.alive || q.id === pr.owner) continue;
          if (pr.hit && pr.hit.has(q.id)) continue;
          const dx = q.x - pr.x, dy = q.y - pr.y, rr = C.PLAYER_R + pr.r;
          if (dx * dx + dy * dy > rr * rr) continue;
          const owner = this.players[pr.owner];
          if (q.team !== pr.team) {
            this.damage(q, pr.dmg, owner);
            if (pr.slow) { q.slowUntil = this.time + 1200; q.slowF = pr.slow; }
            if (pr.stun && q.alive) q.stunUntil = Math.max(q.stunUntil, this.time + pr.stun);
            this.emit({ e: 'hit', x: r1(pr.x), y: r1(pr.y), c: pr.bid });
            if (pr.pierce) { (pr.hit = pr.hit || new Set()).add(q.id); } else { dead = true; break; }
          } else if (pr.heal > 0 && q.hp < q.maxHp) {
            this.heal(q, pr.heal, owner); this.emit({ e: 'hit', x: r1(pr.x), y: r1(pr.y), c: pr.bid, h: 1 });
            dead = true; break;
          }
        }
        if (!dead && pr.travelled >= pr.range) dead = true;
      }
      if (dead) { this.projs[i] = this.projs[this.projs.length - 1]; this.projs.pop(); }
    }
  }

  // ------------------------------------------------------------ süper yetenek
  useSuper(p) {
    if (p.sup < 100) return false;
    const ch = CH.byId[p.bid], s = ch.super, aim = p.input.aim;
    p.sup = 0; p.revealUntil = this.time + 900; p.stats.supers++;
    this.emit({ e: 'super', id: p.id, t: s.type, x: r1(p.x), y: r1(p.y), a: r1(aim * 100) / 100, r: s.radius || 0, c: p.bid });
    switch (s.type) {
      case 'dash': {
        const dur = 260;
        p.dash = { vx: Math.cos(aim) * s.dist / (dur / 1000), vy: Math.sin(aim) * s.dist / (dur / 1000), until: this.time + dur, hit: new Set(), dmg: s.dmg * p.dmgMul, radius: s.radius, stun: s.stun || 0, invuln: false };
        break;
      }
      case 'nova':
        for (const q of this.enemiesOf(p)) {
          if (Math.hypot(q.x - p.x, q.y - p.y) <= s.radius + C.PLAYER_R) {
            this.damage(q, s.dmg * p.dmgMul, p);
            if (s.stun) q.stunUntil = this.time + s.stun;
            if (s.push && q.alive) this.knockback(q, p, s.push);
          }
        }
        this.emit({ e: 'boom', x: r1(p.x), y: r1(p.y), r: s.radius, c: p.bid, big: 1 });
        break;
      case 'haste':
        for (const q of this.players) if (q.team === p.team && q.alive && (q === p || Math.hypot(q.x - p.x, q.y - p.y) <= s.radius)) { q.hasteUntil = this.time + s.duration; q.hasteMul = s.mult; }
        this.emit({ e: 'boom', x: r1(p.x), y: r1(p.y), r: s.radius, c: p.bid, big: 1, h: 1 });
        break;
      case 'rage':
        p.rageUntil = this.time + s.duration; p.rageMul = s.mult; p.atkReadyAt = Math.min(p.atkReadyAt, this.time + 100);
        this.emit({ e: 'boom', x: r1(p.x), y: r1(p.y), r: 60, c: p.bid, big: 1 });
        break;
      case 'volley':
      case 'shot':
        for (let i = 0; i < s.count; i++) {
          const off = s.ring ? (i / s.count) * Math.PI * 2 : (s.count > 1 ? (i / (s.count - 1) - 0.5) * s.spread * RAD : 0);
          this.spawnProj(p, aim + off, s, { sup: true });
        }
        break;
      case 'heal':
        for (const q of this.players) {
          if (q.team === p.team && q.alive && Math.hypot(q.x - p.x, q.y - p.y) <= s.radius) this.heal(q, s.heal * p.dmgMul, p);
        }
        this.emit({ e: 'boom', x: r1(p.x), y: r1(p.y), r: s.radius, c: p.bid, big: 1, h: 1 });
        break;
      case 'zone': {
        const d = clamp(p.input.dist, 60, s.range);
        this.zones.push({ id: this.nextId++, x: p.x + Math.cos(aim) * d, y: p.y + Math.sin(aim) * d, r: s.radius, until: this.time + s.duration, team: p.team, owner: p.id, dps: s.dps * p.dmgMul, heal: (s.heal || 0) * p.dmgMul, slow: s.slow, bid: p.bid });
        break;
      }
      case 'shield':
        for (const q of this.players) {
          if (!q.alive) continue;
          const inR = s.radius > 0 ? (q.team === p.team && Math.hypot(q.x - p.x, q.y - p.y) <= s.radius) : q === p;
          if (inR) { q.shieldUntil = this.time + s.duration; q.shieldReduce = s.reduce; }
        }
        break;
      case 'blink': {
        const res = PH.movePlayer(this.map, p.x, p.y, C.PLAYER_R, Math.cos(aim) * s.dist, Math.sin(aim) * s.dist);
        p.x = res.x; p.y = res.y; p.stealthUntil = this.time + s.stealth;
        this.emit({ e: 'boom', x: r1(p.x), y: r1(p.y), r: 40, c: p.bid });
        break;
      }
    }
    return true;
  }

  /** Düşmanı kaynaktan uzağa iter; duvarlardan geçemez (movePlayer çarpışma çözer). */
  knockback(q, from, dist) {
    const dx = q.x - from.x, dy = q.y - from.y, d = Math.hypot(dx, dy) || 1;
    const res = PH.movePlayer(this.map, q.x, q.y, C.PLAYER_R, dx / d * dist, dy / d * dist);
    q.x = res.x; q.y = res.y;
  }

  kickBall(p) { return this.mode.kick ? this.mode.kick(this, p) : false; }

  // ------------------------------------------------------------ ana döngü
  step() {
    this.tick++;
    this.time += DT_MS;
    if (this.over) return;

    if ((this.phase === 'countdown' || this.phase === 'break') && this.time >= this.phaseUntil) {
      if (this.phase === 'break') { this.mode.afterBreak(this); }
      else this.setPhase('play', 0, 'BAŞLA!');
    }
    const playing = this.phase === 'play';

    // yeniden doğma + yenilenme + hareket
    for (const p of this.players) {
      if (!p.connected && !p.left && this.time - p.discAt > C.DISCONNECT_GRACE_MS) { this.leave(p); this.emit({ e: 'forfeit', id: p.id }); }
      if (p.left) continue;
      if (!p.alive) {
        if (playing && this.mode.respawns && p.respawnAt && this.time >= p.respawnAt) { p.respawnAt = 0; this.respawn(p); }
        continue;
      }
      if (this.time - p.lastDamaged > C.REGEN_DELAY_MS && p.hp < p.maxHp && playing) p.hp = Math.min(p.maxHp, p.hp + p.maxHp * C.REGEN_PCT_PER_SEC * DT);
      if (!playing) continue;
      const stunned = this.time < p.stunUntil;
      if (p.dash) {
        const res = PH.movePlayer(this.map, p.x, p.y, C.PLAYER_R, p.dash.vx * DT, p.dash.vy * DT);
        const blocked = Math.abs(res.x - (p.x + p.dash.vx * DT)) + Math.abs(res.y - (p.y + p.dash.vy * DT)) > 1.5;
        p.x = res.x; p.y = res.y;
        for (const q of this.enemiesOf(p)) {
          if (p.dash.hit.has(q.id)) continue;
          if (Math.hypot(q.x - p.x, q.y - p.y) <= C.PLAYER_R * 2 + p.dash.radius * 0.5) {
            p.dash.hit.add(q.id); this.damage(q, p.dash.dmg, p);
            if (p.dash.stun) q.stunUntil = this.time + p.dash.stun;
            this.emit({ e: 'boom', x: r1(q.x), y: r1(q.y), r: 36, c: p.bid });
          }
        }
        if (this.time >= p.dash.until || blocked) { this.emit({ e: 'boom', x: r1(p.x), y: r1(p.y), r: 46, c: p.bid }); p.dash = null; }
      } else if (!stunned) {
        let spd = p.speed;
        if (this.time < p.slowUntil) spd *= 1 - p.slowF;
        if (this.time < p.hasteUntil) spd *= p.hasteMul;
        if (this.time < p.shieldUntil && CH.byId[p.bid].super.type === 'shield' && CH.byId[p.bid].super.radius === 0) spd *= 1.2;
        const mx = p.input.mx, my = p.input.my;
        if (mx || my) {
          const res = PH.movePlayer(this.map, p.x, p.y, C.PLAYER_R, mx * spd * DT, my * spd * DT);
          p.x = res.x; p.y = res.y;
        }
        p.aim = p.input.aim;
        // otomatik atış
        if (p.input.fire && this.time >= p.atkReadyAt && !p.hasBall) this.attack(p);
      }
    }
    // oyuncu-oyuncu itme
    const pl = this.players;
    for (let i = 0; i < pl.length; i++) {
      const a = pl[i]; if (!a.alive || a.dash) continue;
      for (let j = i + 1; j < pl.length; j++) {
        const b = pl[j]; if (!b.alive || b.dash) continue;
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), min = C.PLAYER_R * 2;
        if (d > 0.01 && d < min) {
          const push = (min - d) / 2, nx = dx / d, ny = dy / d;
          const ra = PH.resolveCircle(this.map, a.x - nx * push, a.y - ny * push, C.PLAYER_R, PH.blocksPlayer);
          const rb = PH.resolveCircle(this.map, b.x + nx * push, b.y + ny * push, C.PLAYER_R, PH.blocksPlayer);
          a.x = ra.x; a.y = ra.y; b.x = rb.x; b.y = rb.y;
        }
      }
    }
    if (playing) {
      this.updateProjectiles();
      // bölgeler
      for (let i = this.zones.length - 1; i >= 0; i--) {
        const z = this.zones[i];
        if (this.time >= z.until) { this.zones.splice(i, 1); continue; }
        const owner = this.players[z.owner];
        if (z.heal) for (const q of this.players) { if (q.alive && q.team === z.team && Math.hypot(q.x - z.x, q.y - z.y) <= z.r) this.heal(q, z.heal * DT, owner, true); }
        for (const q of this.players) {
          if (!q.alive || q.team === z.team) continue;
          if (Math.hypot(q.x - z.x, q.y - z.y) <= z.r + C.PLAYER_R * 0.5) {
            q.slowUntil = this.time + 200; q.slowF = z.slow;
            this.damage(q, z.dps * DT, owner);
          }
        }
      }
      if (this.timeLeft != null) {
        this.timeLeft -= DT_MS;
        if (this.timeLeft <= 0) { this.timeLeft = 0; this.mode.onTimeUp(this); }
      }
      if (!this.over) this.mode.tick(this, DT);
      if (!this.over && !this.practice) this.checkForfeit();
    }
  }

  checkForfeit() {
    const alive = t => this.teamBy[t].some(p => !p.left);
    const a = alive('A'), b = alive('B');
    if (!a && !b) this.finish('draw', 'abandoned');
    else if (!a) this.finish('B', 'forfeit');
    else if (!b) this.finish('A', 'forfeit');
  }

  finish(winner, reason) {
    if (this.over) return;
    this.over = true; this.endedAt = this.time;
    this.phase = 'over';
    const score = this.mode.score(this);
    this.result = {
      winner, reason, score, duration: Math.round(this.time / 1000),
      players: this.players.map(p => ({
        i: p.id, uid: p.uid, name: p.name, team: p.team, bid: p.bid, left: p.left,
        kills: p.stats.kills, deaths: p.stats.deaths, damage: Math.round(p.stats.damage), heal: Math.round(p.stats.heal), goals: p.stats.goals, gems: p.stats.gems, supers: p.stats.supers, assists: p.stats.assists, survived: p.alive,
        result: winner === 'draw' ? 'draw' : (p.left ? 'loss' : (p.team === winner ? 'win' : 'loss'))
      }))
    };
    this.emit({ e: 'over', winner });
  }

  // ------------------------------------------------------------ görünürlük & snapshot
  visibleTo(team, q) {
    if (q.team === team) return true;
    if (!q.alive) return true;
    const mates = this.teamBy[team];
    const near = d => mates.some(m => m.alive && Math.hypot(m.x - q.x, m.y - q.y) <= d);
    if (this.time < q.stealthUntil) return near(70);
    if (this.time < q.revealUntil) return true;
    if (PH.isBush(this.map, q.x, q.y)) return near(C.BUSH_REVEAL_DIST);
    return true;
  }
  playerState(p) {
    let fl = 0;
    if (this.time < p.hasteUntil) fl |= 64;
    if (this.time < p.rageUntil) fl |= 256;
    if (this.time < p.stunUntil) fl |= 1;
    if (this.time < p.slowUntil) fl |= 2;
    if (this.time < p.shieldUntil) fl |= 4;
    if (this.time < p.stealthUntil) fl |= 8;
    if (this.time < p.spawnShieldUntil) fl |= 16;
    if (p.dash) fl |= 32;
    if (!p.connected) fl |= 128;
    return {
      i: p.id, x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, hp: Math.round(p.hp), a: Math.round(p.aim * 100) / 100, al: p.alive ? 1 : 0,
      sp: Math.floor(p.sup), g: p.gems, hb: p.hasBall ? 1 : 0, fl, q: p.seq, rs: p.alive ? 0 : Math.max(0, Math.round(p.respawnAt - this.time)),
      ar: Math.max(0, Math.round(p.atkReadyAt - this.time))
    };
  }
  /** team: 'A' | 'B' | null (tümü: izleyici) */
  snapshot(team, withEvents) {
    const pl = [];
    for (const p of this.players) if (!team || this.visibleTo(team, p)) pl.push(this.playerState(p));
    const s = {
      st: Math.round(this.time), ph: this.phase, pu: Math.max(0, Math.round(this.phaseUntil - this.time)), bn: this.banner,
      tl: this.timeLeft == null ? -1 : Math.round(this.timeLeft), sc: this.mode.score(this), p: pl,
      pr: this.projs.map(q => ({ i: q.id, x: Math.round(q.x), y: Math.round(q.y), a: Math.round(q.a * 100) / 100, o: q.owner, t: q.team === 'A' ? 0 : 1, c: q.bid, s: q.sup ? 1 : 0, r: q.r, l: q.lob ? 1 : 0, v: Math.round(q.speed) })),
      z: this.zones.map(z => ({ i: z.id, x: Math.round(z.x), y: Math.round(z.y), r: z.r, l: Math.round(z.until - this.time), t: z.team === 'A' ? 0 : 1, c: z.bid }))
    };
    this.mode.extraSnapshot && this.mode.extraSnapshot(this, s);
    s.ev = withEvents;
    return s;
  }
  /** Her snapshot döngüsünde çağrılır: {A, B, all} üretir ve olay kuyruğunu temizler. */
  buildSnapshots() {
    const ev = this.events; this.events = [];
    // Gizli düşman olaylarını (ör. çalıdaki atış) takıma özel filtrele
    const filt = team => ev.filter(e => {
      if (e.id === undefined || !team) return true;
      const q = this.players[e.id]; if (!q) return true;
      return this.visibleTo(team, q);
    });
    const out = { A: this.snapshot('A', filt('A')), B: this.snapshot('B', filt('B')), all: this.snapshot(null, ev) };
    this.specQueue.push(out.all);
    if (this.specQueue.length > 400) this.specQueue.shift();
    return out;
  }
  popSpectatorFrames() {
    const out = [];
    while (this.specQueue.length && this.specQueue[0].st <= this.time - C.SPECTATE_DELAY_MS) out.push(this.specQueue.shift());
    return out;
  }
}

module.exports = { Match, DT, DT_MS };
