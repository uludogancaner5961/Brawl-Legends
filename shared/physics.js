/* Paylaşılan fizik: çarpışma çözümü (sunucu ve istemci tahmini aynı kodu kullanır) */
(function () {
  const T = 40;
  // Tile kodları: 0 zemin, 1 duvar, 2 kaya, 3 su, 4 çalı, 5 kale(gol cebi), 6 dekor (çarpışmasız)
  const TILE = { FLOOR: 0, WALL: 1, ROCK: 2, WATER: 3, BUSH: 4, GOAL: 5, DECOR: 6 };

  function tileAt(map, tx, ty) {
    if (tx < 0 || ty < 0 || tx >= map.w || ty >= map.h) return TILE.WALL;
    return map.tiles[ty * map.w + tx];
  }
  const blocksPlayer = t => t === 1 || t === 2 || t === 3 || t === 5;
  const blocksBullet = t => t === 1 || t === 2;
  const blocksBall = t => t === 1 || t === 2;

  // Daire-kare itme. Dönüş: {x,y,hit}
  function resolveCircle(map, x, y, r, blocks) {
    let hit = false;
    const x0 = Math.floor((x - r) / T), x1 = Math.floor((x + r) / T);
    const y0 = Math.floor((y - r) / T), y1 = Math.floor((y + r) / T);
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        if (!blocks(tileAt(map, tx, ty))) continue;
        const cx = Math.max(tx * T, Math.min(x, tx * T + T));
        const cy = Math.max(ty * T, Math.min(y, ty * T + T));
        let dx = x - cx, dy = y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < r * r) {
          hit = true;
          if (d2 > 1e-6) {
            const d = Math.sqrt(d2), push = r - d;
            x += (dx / d) * push; y += (dy / d) * push;
          } else {
            // merkez karenin içinde: en yakın kenara it
            const l = x - tx * T, rr = tx * T + T - x, tp = y - ty * T, bt = ty * T + T - y;
            const m = Math.min(l, rr, tp, bt);
            if (m === l) x = tx * T - r; else if (m === rr) x = tx * T + T + r;
            else if (m === tp) y = ty * T - r; else y = ty * T + T + r;
          }
        }
      }
    }
    return { x, y, hit };
  }

  // Oyuncu hareketi: eksen ayrımlı adım + itme (tünelleme olmaması için alt adımlara böler)
  function movePlayer(map, x, y, r, dx, dy) {
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / 8));
    const sx = dx / steps, sy = dy / steps;
    for (let i = 0; i < steps; i++) {
      x += sx; y += sy;
      const res = resolveCircle(map, x, y, r, blocksPlayer);
      x = res.x; y = res.y;
    }
    return { x, y };
  }

  function isBush(map, x, y) { return tileAt(map, Math.floor(x / T), Math.floor(y / T)) === TILE.BUSH; }
  // Segment tile duvarına çarpıyor mu (mermi için)
  function bulletHitsWall(map, x, y, r) {
    const tx = Math.floor(x / T), ty = Math.floor(y / T);
    return blocksBullet(tileAt(map, tx, ty));
  }

  const P = { T, TILE, tileAt, blocksPlayer, blocksBullet, blocksBall, resolveCircle, movePlayer, isBush, bulletHitsWall };
  if (typeof module !== 'undefined') module.exports = P;
  else (window.BL = window.BL || {}).P = P;
})();
