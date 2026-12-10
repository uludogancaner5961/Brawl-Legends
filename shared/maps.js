/* Brawl Legends - harita tanımları (veri odaklı). 10 arena + 5 Savaş Topu sahası.
   Kodlar: '#' duvar, 'r' kaya, 'w' su/lav, 'b' çalı, '.' zemin, 'g' kale cebi, 'd' dekor
   Haritalar sol yarı için tanımlanır ve mirror ile otomatik yansıtılır.   */
(function () {
  const P = typeof require !== 'undefined' ? require('./physics') : window.BL.P;
  const T = P.T;
  const CODE = { '.': 0, '#': 1, 'r': 2, 'w': 3, 'b': 4, 'g': 5, 'd': 6 };   // d = dekor (çarpışması yok)

  const ARENA = { w: 30, h: 20 };
  const BALL = { w: 34, h: 18 };

  const DEFS = [
    // ---------- ARENALAR ----------
    { id: 'cicek_vadisi', name: 'Çiçek Vadisi', kind: 'arena', theme: 'meadow', mirror: 'x', ops: [
      ['b', 6, 2, 3, 2], ['b', 6, 16, 3, 2], ['#', 9, 5, 2, 2], ['#', 9, 13, 2, 2], ['b', 10, 8, 2, 4],
      ['r', 13, 3, 1, 1], ['r', 13, 16, 1, 1], ['#', 12, 0, 3, 1], ['#', 12, 19, 3, 1], ['b', 3, 8, 1, 4] ] },
    { id: 'col_kumul', name: 'Çöl Kumul', kind: 'arena', theme: 'desert', mirror: 'rot', ops: [
      ['r', 7, 3, 2, 2], ['#', 10, 4, 1, 4], ['#', 11, 4, 3, 1], ['b', 6, 7, 2, 3], ['r', 12, 11, 2, 2],
      ['#', 5, 14, 4, 1], ['b', 9, 15, 3, 2], ['r', 3, 3, 1, 1], ['r', 14, 7, 1, 1] ] },
    { id: 'buz_kanyon', name: 'Buz Kanyonu', kind: 'arena', theme: 'snow', mirror: 'x', ops: [
      ['w', 8, 2, 2, 5], ['w', 8, 13, 2, 5], ['w', 11, 0, 1, 3], ['w', 11, 17, 1, 3], ['b', 7, 8, 2, 4],
      ['#', 11, 6, 2, 1], ['#', 11, 13, 2, 1], ['r', 13, 9, 1, 2], ['b', 4, 3, 2, 2], ['b', 4, 15, 2, 2] ] },
    { id: 'lav_cukuru', name: 'Lav Çukuru', kind: 'arena', theme: 'lava', mirror: 'x', ops: [
      ['w', 11, 5, 4, 2], ['w', 11, 13, 4, 2], ['#', 9, 8, 1, 4], ['#', 6, 3, 3, 1], ['#', 6, 16, 3, 1],
      ['r', 4, 6, 1, 1], ['r', 4, 13, 1, 1], ['w', 7, 9, 1, 2], ['b', 12, 9, 2, 2] ] },
    { id: 'orman_gizem', name: 'Orman Gizemi', kind: 'arena', theme: 'jungle', mirror: 'rot', ops: [
      ['b', 5, 2, 4, 3], ['b', 9, 6, 3, 3], ['#', 7, 8, 1, 2], ['b', 3, 11, 3, 3], ['b', 10, 12, 4, 2],
      ['r', 12, 3, 2, 1], ['#', 6, 15, 3, 1], ['b', 13, 7, 2, 2], ['r', 8, 17, 1, 1] ] },
    { id: 'gece_mezar', name: 'Gece Mezarlığı', kind: 'arena', theme: 'night', mirror: 'x', ops: [
      ['r', 6, 4, 1, 2], ['r', 9, 4, 1, 2], ['r', 6, 14, 1, 2], ['r', 9, 14, 1, 2], ['#', 8, 8, 2, 1], ['#', 8, 11, 2, 1],
      ['b', 11, 2, 3, 3], ['b', 11, 15, 3, 3], ['b', 12, 8, 2, 4], ['#', 3, 3, 2, 1], ['#', 3, 16, 2, 1] ] },
    { id: 'seker_diyar', name: 'Şeker Diyarı', kind: 'arena', theme: 'candy', mirror: 'x', ops: [
      ['#', 7, 3, 2, 2], ['#', 7, 15, 2, 2], ['#', 11, 7, 1, 1], ['#', 11, 12, 1, 1], ['b', 5, 8, 2, 4],
      ['b', 11, 2, 3, 2], ['b', 11, 16, 3, 2], ['r', 9, 9, 1, 2], ['#', 13, 4, 1, 2], ['#', 13, 14, 1, 2] ] },
    { id: 'sonbahar_kopru', name: 'Sonbahar Köprüsü', kind: 'arena', theme: 'autumn', mirror: 'x', ops: [
      ['w', 12, 0, 3, 8], ['w', 12, 12, 3, 8], ['b', 8, 3, 2, 3], ['b', 8, 14, 2, 3], ['#', 8, 9, 1, 2],
      ['r', 5, 5, 1, 1], ['r', 5, 14, 1, 1], ['b', 3, 9, 1, 2], ['#', 10, 7, 1, 1], ['#', 10, 12, 1, 1] ] },
    { id: 'antik_harabe', name: 'Antik Harabe', kind: 'arena', theme: 'ruins', mirror: 'rot', ops: [
      ['#', 6, 2, 1, 5], ['#', 6, 2, 4, 1], ['#', 9, 5, 1, 3], ['r', 12, 3, 2, 2], ['#', 4, 10, 3, 1],
      ['b', 7, 11, 2, 3], ['#', 10, 12, 1, 4], ['r', 13, 14, 1, 1], ['b', 12, 7, 1, 2], ['r', 3, 16, 2, 1] ] },
    { id: 'neon_sehir', name: 'Neon Şehir', kind: 'arena', theme: 'cyber', mirror: 'x', ops: [
      ['#', 6, 3, 2, 2], ['#', 6, 15, 2, 2], ['#', 10, 3, 2, 2], ['#', 10, 15, 2, 2], ['#', 8, 8, 2, 4],
      ['b', 12, 7, 2, 1], ['b', 12, 12, 2, 1], ['w', 4, 9, 1, 2], ['r', 13, 9, 1, 2], ['b', 3, 3, 1, 3], ['b', 3, 14, 1, 3] ] },

    // ---------- SAVAŞ TOPU SAHALARI ----------
    { id: 'stadyum_klasik', name: 'Klasik Stadyum', kind: 'ball', theme: 'meadow', mirror: 'x', ops: [
      ['b', 8, 2, 3, 2], ['b', 8, 14, 3, 2], ['#', 10, 7, 1, 1], ['#', 10, 10, 1, 1], ['r', 13, 4, 1, 1], ['r', 13, 13, 1, 1] ] },
    { id: 'buz_arena', name: 'Buz Arenası', kind: 'ball', theme: 'snow', mirror: 'x', ops: [
      ['w', 9, 3, 3, 2], ['w', 9, 13, 3, 2], ['#', 12, 8, 1, 2], ['b', 6, 6, 1, 2], ['b', 6, 10, 1, 2], ['r', 15, 2, 1, 1], ['r', 15, 15, 1, 1] ] },
    { id: 'col_stadi', name: 'Çöl Stadı', kind: 'ball', theme: 'desert', mirror: 'rot', ops: [
      ['r', 8, 3, 2, 2], ['#', 11, 6, 1, 3], ['b', 6, 11, 3, 2], ['r', 14, 13, 1, 1], ['#', 7, 8, 1, 1], ['b', 13, 2, 3, 1] ] },
    { id: 'gece_maci', name: 'Gece Maçı', kind: 'ball', theme: 'night', mirror: 'x', ops: [
      ['b', 7, 6, 3, 2], ['b', 7, 10, 3, 2], ['#', 12, 3, 1, 2], ['#', 12, 13, 1, 2], ['r', 10, 8, 1, 2], ['b', 14, 7, 2, 4] ] },
    { id: 'lav_kalesi', name: 'Lav Kalesi', kind: 'ball', theme: 'lava', mirror: 'x', ops: [
      ['w', 8, 7, 1, 4], ['#', 5, 4, 2, 1], ['#', 5, 13, 2, 1], ['w', 11, 2, 2, 2], ['w', 11, 14, 2, 2], ['#', 14, 7, 1, 1], ['#', 14, 10, 1, 1], ['b', 12, 8, 1, 2] ] }
  ];

  function build(def) {
    const dims = def.kind === 'ball' ? BALL : ARENA;
    const w = dims.w, h = dims.h;
    const tiles = new Array(w * h).fill(0);
    const set = (c, x, y, rw, rh) => {
      for (let j = y; j < y + rh; j++) for (let i = x; i < x + rw; i++)
        if (i >= 0 && j >= 0 && i < w && j < h) tiles[j * w + i] = CODE[c];
    };
    // dış duvar
    set('#', 0, 0, w, 1); set('#', 0, h - 1, w, 1); set('#', 0, 0, 1, h); set('#', w - 1, 0, 1, h);
    const spawnClear = [];
    const spawnsA = [];
    if (def.kind === 'ball') {
      set('#', 0, 0, 3, h); set('#', w - 3, 0, 3, h);
      set('g', 1, 7, 2, 4); set('g', w - 3, 7, 2, 4);
      [[6, 5], [6, 9], [6, 12]].forEach(s => spawnsA.push(s));
    } else {
      [[3, 8], [3, 11], [2, 9]].forEach(s => spawnsA.push(s));
    }
    const ops = [];
    if (def.rows) {   // kullanıcı haritası: sol yarı ızgara (satır dizileri) -> yansıtma
      const hw = Math.floor(w / 2);
      for (let y = 0; y < h; y++) for (let x = 0; x < hw; x++) {
        const c = (def.rows[y] || '')[x] || '.'; if (c === '.' || !CODE.hasOwnProperty(c) || c === 'g') continue;
        if (def.kind === 'ball' && x < 3) continue;   // kale bölgesi sabit
        ops.push([c, x, y, 1, 1]);
        if (def.mirror === 'x') ops.push([c, w - 1 - x, y, 1, 1]); else if (def.mirror === 'rot') ops.push([c, w - 1 - x, h - 1 - y, 1, 1]);
      }
    }
    for (const [c, x, y, rw, rh] of (def.ops || [])) {
      ops.push([c, x, y, rw, rh]);
      if (def.mirror === 'x') ops.push([c, w - x - rw, y, rw, rh]);
      else if (def.mirror === 'rot') ops.push([c, w - x - rw, h - y - rh, rw, rh]);
    }
    if (def.mirror === 'rot') {
      // rot: A yukarıdan-sola; spawnlar da döner
    }
    for (const o of ops) set(...o);
    set('#', 0, 0, w, 1); set('#', 0, h - 1, w, 1); set('#', 0, 0, 1, h); set('#', w - 1, 0, 1, h);
    // spawn ve merkez güvenli alan
    const clear = (cx, cy, rad) => set('.', cx - rad, cy - rad, rad * 2 + 1, rad * 2 + 1);
    const spawnsB = spawnsA.map(([x, y]) => [w - 1 - x, def.mirror === 'rot' ? h - 1 - y : y]);
    spawnsA.concat(spawnsB).forEach(([x, y]) => clear(x, y, 1));
    const cx = w / 2, cy = h / 2;
    set('.', cx - 2, cy - 2, 4, 4);
    if (def.kind === 'ball') { set('.', cx - 2, cy - 2, 4, 4); }
    const px = ([x, y]) => ({ x: x * T + T / 2, y: y * T + T / 2 });
    const map = {
      id: def.id, name: def.name, kind: def.kind, theme: def.theme, w, h, pw: w * T, ph: h * T,
      tiles, spawns: { A: spawnsA.map(px), B: spawnsB.map(px) },
      center: { x: cx * T, y: cy * T },
      gem: { x: cx * T, y: cy * T },
      ball: { x: cx * T, y: cy * T }
    };
    if (def.custom) { map.custom = true; map.mirror = def.mirror; map.rows = def.rows; }
    if (def.kind === 'ball') {
      map.goals = {
        // A kalesi solda (B burada gol atar), B kalesi sağda
        A: { x0: 0, x1: 3 * T, y0: 7 * T, y1: 11 * T },
        B: { x0: (w - 3) * T, x1: w * T, y0: 7 * T, y1: 11 * T }
      };
    }
    return map;
  }

  const SIZE = { arena: ARENA, ball: BALL };
  /** Harita doğrulama: oynanabilirlik (kapalı alan, ulaşılamayan spawn/top, boş alan oranı). Sunucu ve editör aynı kodu kullanır. */
  function validate(map) {
    const errors = [], { w, h, tiles } = map;
    const t = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 1 : tiles[y * w + x]);
    const pass = tt => !P.blocksPlayer(tt);
    const flood = (sx, sy, ok) => { const seen = new Uint8Array(w * h); const q = [[sx, sy]]; seen[sy * w + sx] = 1; let n = 0;
      while (q.length) { const [x, y] = q.pop(); n++; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || ny < 0 || nx >= w || ny >= h || seen[ny * w + nx] || !ok(t(nx, ny))) continue; seen[ny * w + nx] = 1; q.push([nx, ny]); } }
      return { seen, n }; };
    const tl = p => [Math.floor(p.x / T), Math.floor(p.y / T)];
    for (const team of ['A', 'B']) for (const sp of map.spawns[team]) { const [x, y] = tl(sp); if (!pass(t(x, y))) errors.push(`Spawn noktası (${x},${y}) engelli bir karede.`); }
    const [ax, ay] = tl(map.spawns.A[0]);
    const fp = flood(ax, ay, pass);
    let passable = 0, unreachable = 0, obstacles = 0, firstBad = null;
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
      const tt = t(x, y); if (pass(tt)) { passable++; if (!fp.seen[y * w + x]) { unreachable++; firstBad = firstBad || [x, y]; } } else if (tt === 1 || tt === 2 || tt === 3) obstacles++;
    }
    for (const sp of map.spawns.B) { const [x, y] = tl(sp); if (!fp.seen[y * w + x]) { errors.push('Takımların başlangıç noktaları birbirine ulaşamıyor (yol kapalı).'); break; } }
    if (unreachable > 0) errors.push(`Kapalı/ulaşılamaz alan var (${unreachable} kare, örn. x=${firstBad[0]} y=${firstBad[1]}). Duvarlarla çevrili boşlukları aç veya doldur.`);
    const interior = (w - 2) * (h - 2);
    if (obstacles / interior > 0.4) errors.push('Çok fazla engel var (alanın %40\'ından fazlası). Daha açık bir harita yap.');
    if (map.kind === 'ball') {
      const bx = Math.floor(map.ball.x / T), by = Math.floor(map.ball.y / T);
      const fb = flood(bx, by, tt => !P.blocksBall(tt));
      const gA = fb.seen[8 * w + 1] || fb.seen[8 * w + 2], gB = fb.seen[8 * w + (w - 2)] || fb.seen[8 * w + (w - 3)];
      if (!gA || !gB) errors.push('Top kalelere ulaşamıyor: kale önünü engelleme.');
      if (P.blocksBall(t(bx, by))) errors.push('Top başlangıç noktası engelli.');
    }
    return { ok: errors.length === 0, errors, stats: { passable, unreachable, obstacles, interior } };
  }
  /** Kullanıcı haritası tanımından (kind, mirror, rows) oynanabilir harita üretir. */
  function fromDef(d) { return build({ id: d.id, name: d.name, kind: d.kind, theme: d.theme || 'meadow', mirror: d.mirror === 'rot' ? 'rot' : 'x', rows: d.rows, custom: true }); }
  const MAPS = DEFS.map(build);
  const byId = {};
  MAPS.forEach(m => { byId[m.id] = m; });
  const forMode = mode => MAPS.filter(m => (mode === 'brawlball') === (m.kind === 'ball'));
  const pick = (mode, rnd) => { const l = forMode(mode); return l[Math.floor((rnd || Math.random)() * l.length)]; };

  const API = { MAPS, byId, forMode, pick, DEFS, validate, fromDef, SIZE, CODE };
  if (typeof module !== 'undefined') module.exports = API;
  else (window.BL = window.BL || {}).MAPS = API;
})();
