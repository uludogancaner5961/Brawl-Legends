/* Karakter çizimi (özgün, kodla çizilmiş). Hem oyun içinde hem portrelerde kullanılır. */
const CH = window.BL.CH;
const OUT = '#1a0f3a';
const SIZE = { granit: 1.2, mamut: 1.42, golge: .95, nisan: .95, sahin: .92, zehir: .96 };
const SKIN_TONE = { granit: '#e7b98f', alev: '#ffd1a1', nisan: '#f0c9a0', sifa: '#ffe0bd', golge: '#cbb6e8', tuzak: '#e8b887', mamut: '#d8cce8', firtina: '#ffd6b0', koruyucu: '#f5cfa6', sahin: '#e9b98e', zehir: '#b9e6a8', dondurucu: '#d6f3ff' };
const cache = {};
function hex(c) { if (cache[c]) return cache[c]; const n = parseInt(c.slice(1), 16); return (cache[c] = [n >> 16, (n >> 8) & 255, n & 255]); }
export function shade(c, k) { const [r, g, b] = hex(c); const f = v => Math.max(0, Math.min(255, Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k)))); return `rgb(${f(r)},${f(g)},${f(b)})`; }

function circ(ctx, x, y, r, fill, stroke = true) { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fillStyle = fill; ctx.fill(); if (stroke) ctx.stroke(); }
function ell(ctx, x, y, rx, ry, fill, stroke = true) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.2832); ctx.fillStyle = fill; ctx.fill(); if (stroke) ctx.stroke(); }
function poly(ctx, pts, fill, stroke = true) { ctx.beginPath(); ctx.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) ctx.lineTo(pts[i], pts[i + 1]); ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); if (stroke) ctx.stroke(); }
function rrect(ctx, x, y, w, h, r, fill, stroke = true) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fillStyle = fill; ctx.fill(); if (stroke) ctx.stroke(); }

// Başa takılan aksesuarlar (kafa merkezi 0,-25)
const HEAD = {
  granit(c, a, b, f) { ell(c, 0, -29, 13, 8, '#7b7f8a'); rrect(c, -13, -30, 26, 5, 2, '#5e626e'); poly(c, [-11, -31, -17, -42, -7, -33], '#f2ead0'); poly(c, [11, -31, 17, -42, 7, -33], '#f2ead0'); },
  alev(c, a, b, f, t) { const w = Math.sin(t * 9) * 2; poly(c, [-10, -30, -8 + w, -44, -3, -32], '#ff4a1a'); poly(c, [-4, -31, 0 + w, -49, 5, -31], '#ff8a1f'); poly(c, [4, -31, 9 + w, -43, 11, -30], '#ffd23f'); },
  nisan(c, a, b, f) { ell(c, 0, -30, 13, 6, a); rrect(c, f * 2, -33, 15 * f + (f < 0 ? -2 : 2), 5, 2, shade(a, -.25)); circ(c, f * 6, -25, 5, 'rgba(180,230,255,.6)'); c.beginPath(); c.moveTo(f * 6, -20); c.lineTo(f * 6, -13); c.stroke(); },
  sifa(c, a, b, f) { for (let i = -1; i <= 1; i++) ell(c, i * 7, -35 + Math.abs(i) * 2, 4, 7, a); rrect(c, -12, -31, 24, 4, 2, b); ell(c, 0, -46, 9, 3, 'rgba(255,255,160,.75)', false); },
  golge(c, a, b, f, t) { c.beginPath(); c.arc(0, -25, 14, 3.5, 6.0); c.lineTo(0, -10); c.closePath(); c.fillStyle = a; c.fill(); c.stroke(); circ(c, -4 * f, -25, 2.2, '#ff5bf0', false); circ(c, 5 * f, -25, 2.2, '#ff5bf0', false); },
  tuzak(c, a, b, f) { circ(c, -5, -27, 6, '#6ed0ff'); circ(c, 5, -27, 6, '#6ed0ff'); rrect(c, -12, -29, 24, 3, 1, '#333'); circ(c, -5, -27, 2.5, '#fff', false); circ(c, 5, -27, 2.5, '#fff', false); },
  mamut(c, a, b, f) { ell(c, 0, -34, 14, 7, a); poly(c, [-10, -20, -15, -9, -7, -15], '#fffbe8'); poly(c, [10, -20, 15, -9, 7, -15], '#fffbe8'); },
  firtina(c, a, b, f) { poly(c, [-12, -29, -9, -43, -4, -32, 0, -46, 4, -32, 9, -43, 12, -29], '#f1c40f'); poly(c, [-2, -43, 4, -36, 0, -36, 3, -30, -4, -38, 0, -38], '#fff'); },
  koruyucu(c, a, b, f) { ell(c, 0, -29, 14, 10, '#bfc7d5'); rrect(c, -3, -33, 6, 9, 2, '#2a3340'); poly(c, [0, -39, 6, -52, 12, -38], '#e74c3c'); },
  sahin(c, a, b, f) { poly(c, [-3, -33, 0, -50, 3, -33], a); poly(c, [-8, -32, -9, -46, -3, -33], shade(a, .2)); poly(c, [3, -33, 9, -46, 8, -32], shade(a, .2)); poly(c, [f * 8, -24, f * 17, -22, f * 8, -20], '#f5b041'); },
  zehir(c, a, b, f) { poly(c, [-12, -30, -10, -43, -4, -33, 0, -46, 5, -33, 10, -43, 12, -30], b); rrect(c, -9, -23, 18, 8, 3, a); poly(c, [-4, -15, -2, -9, 0, -15], '#fff', false); poly(c, [4, -15, 2, -9, 0, -15], '#fff', false); },
  dondurucu(c, a, b, f, t) { poly(c, [-11, -31, -9, -44, -4, -34, 0, -50, 4, -34, 9, -44, 11, -31], '#bdeeff'); circ(c, 0, -43, 2 + Math.sin(t * 5), '#fff', false); }
};
const BACK = {
  sahin(c, a, b, f, t) { const w = Math.sin(t * 8) * 3; poly(c, [-10, -8, -34, -20 + w, -26, 4], shade(a, -.2)); poly(c, [10, -8, 34, -20 + w, 26, 4], shade(a, -.2)); },
  tuzak(c, a, b) { rrect(c, -9, -14, 18, 20, 5, b); },
  golge(c, a, b) { poly(c, [-12, -8, 12, -8, 8, 16, -8, 16], shade(a, -.25)); },
  koruyucu(c) { poly(c, [-10, -10, 10, -10, 14, 14, -14, 14], '#c0392b'); }
};
const FRONT = {
  sifa(c, a, b) { rrect(c, -2.5, -9, 5, 15, 1, '#fff', false); rrect(c, -7.5, -4, 15, 5, 1, '#fff', false); },
  firtina(c, a, b) { poly(c, [3, -12, -4, 0, 1, 0, -3, 10, 6, -3, 1, -3], '#fff176', false); },
  alev(c, a, b) { poly(c, [0, -10, 6, 2, 0, 9, -6, 2], '#ffd23f', false); },
  dondurucu(c) { poly(c, [0, -11, 6, 0, 0, 10, -6, 0], '#fff', false); }
};
function weapon(c, bid, aim, hx, hy, a, b, t, attacking) {
  const at = CH.byId[bid].attack;
  c.save(); c.translate(hx, hy); c.rotate(aim); if (attacking) c.translate(-3, 0);
  c.lineWidth = 2.5; c.strokeStyle = OUT;
  if (bid === 'sifa' || bid === 'koruyucu') { rrect(c, 0, -2, 24, 4, 2, '#8d6e63'); circ(c, 26, 0, 6 + Math.sin(t * 6), bid === 'sifa' ? '#7dffb0' : '#ffe27a'); }
  else if (at.type === 'melee') { poly(c, [4, -6, 28, 0, 4, 6], bid === 'mamut' ? '#f2ead0' : '#cfd8e8'); }
  else if (at.type === 'lob') { rrect(c, 0, -5, 20, 10, 4, '#555'); circ(c, 22, 0, 6, '#e0a52b'); }
  else if (bid === 'nisan' || bid === 'sahin') { rrect(c, 0, -2.5, 30, 5, 2, '#444'); rrect(c, 6, -5, 8, 3, 1, a); }
  else if (bid === 'granit') { rrect(c, 0, -5, 20, 10, 3, '#555'); rrect(c, 16, -6, 6, 12, 2, a); }
  else { rrect(c, 0, -3.5, 20, 7, 3, '#4a4a5a'); rrect(c, 16, -4, 5, 8, 2, b); }
  c.restore();
}

/** o: {x,y,s,aim,t,moving,colors,flash,alpha,attacking} */
export function drawBrawler(ctx, bid, o) {
  const ch = CH.byId[bid]; if (!ch) return;
  const col = o.colors || ch.colors;
  const A = o.flash ? shade(col[0], o.flash) : col[0], B = o.flash ? shade(col[1], o.flash) : col[1];
  const sz = (SIZE[bid] || 1) * (o.s || 1);
  const t = o.t || 0, aim = o.aim || 0, f = Math.cos(aim) >= 0 ? 1 : -1;
  const bob = o.moving ? Math.sin(t * 16) * 1.8 : Math.sin(t * 3) * .7, sw = o.moving ? Math.sin(t * 16) * 5 : 0;
  const skin = o.flash ? shade(SKIN_TONE[bid] || '#ffd1a1', o.flash) : (SKIN_TONE[bid] || '#ffd1a1');
  ctx.save(); ctx.translate(o.x, o.y + (o.lift || 0)); ctx.scale(sz, sz);
  if (o.alpha !== undefined) ctx.globalAlpha = o.alpha;
  ctx.lineWidth = 2.5; ctx.strokeStyle = OUT; ctx.lineJoin = 'round';
  if (BACK[bid]) BACK[bid](ctx, A, B, f, t);
  // bacaklar
  ell(ctx, -6, 11 + sw * .35, 5.5, 4.5, shade(A, -.35)); ell(ctx, 6, 11 - sw * .35, 5.5, 4.5, shade(A, -.35));
  ctx.translate(0, bob);
  // gövde
  const g = ctx.createLinearGradient(0, -14, 0, 12); g.addColorStop(0, shade(A, .25)); g.addColorStop(1, A);
  rrect(ctx, -13, -13, 26, 25, 9, g);
  rrect(ctx, -8, -2, 16, 11, 5, B, false);
  if (FRONT[bid]) FRONT[bid](ctx, A, B);
  // silah eli arkada kalıyorsa önce çiz
  const hx = f * 12, hy = -3;
  if (o.hasBall) { /* top taşırken eller önde */ }
  weapon(ctx, bid, aim, hx, hy, A, B, t, o.attacking);
  circ(ctx, hx, hy, 4.5, skin);
  circ(ctx, -f * 13, 0 + sw * .15, 4.5, skin);
  // kafa
  circ(ctx, 0, -25, 12, skin);
  // yüz
  const ex = f * 3.2 + Math.cos(aim) * 1.5, ey = -25 + Math.sin(aim) * 1.2;
  circ(ctx, ex - 3.5, ey, 3, '#fff', false); circ(ctx, ex + 3.5, ey, 3, '#fff', false);
  circ(ctx, ex - 3.5 + Math.cos(aim) * 1.2, ey + Math.sin(aim) * 1.2, 1.6, '#1a0f3a', false); circ(ctx, ex + 3.5 + Math.cos(aim) * 1.2, ey + Math.sin(aim) * 1.2, 1.6, '#1a0f3a', false);
  ctx.beginPath(); ctx.arc(ex, -20, 3, .2, 2.9); ctx.lineWidth = 1.6; ctx.stroke(); ctx.lineWidth = 2.5;
  if (HEAD[bid]) HEAD[bid](ctx, A, B, f, t);
  ctx.restore();
}

/** Portre: kare tuvale karakter çizer (menü, kart, avatar). */
export function drawPortrait(canvas, bid, opts = {}) {
  const c = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  c.clearRect(0, 0, w, h);
  if (opts.bg !== false) {
    const rar = window.BL.C.RARITIES[(CH.byId[bid] || {}).rarity] || { color: '#9ad1ff' };
    const g = c.createRadialGradient(w / 2, h * .45, 5, w / 2, h / 2, w * .75); g.addColorStop(0, shade(rar.color, .1)); g.addColorStop(1, shade(rar.color, -.6));
    c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.08)'; for (let i = -h; i < w; i += 22) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i + 10, 0); c.lineTo(i + 10 + h, h); c.lineTo(i + h, h); c.fill(); }
  }
  ell(c, w / 2, h * .86, w * .22, w * .06, 'rgba(0,0,0,.4)', false);
  drawBrawler(c, bid, { x: w / 2, y: h * .66, s: (w / 120) * (opts.zoom || 2.1), aim: opts.aim === undefined ? .5 : opts.aim, t: opts.t || 0, colors: opts.colors });
}
