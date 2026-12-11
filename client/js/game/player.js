/* Karakter çizimi (özgün, kodla çizilmiş). Hem oyun içinde hem portrelerde kullanılır. */
const CH = window.BL.CH;
const OUT = '#1a0f3a';
const SIZE = { granit: 1.2, mamut: 1.42, golge: .95, nisan: .95, sahin: .92, zehir: .96, bomba: 1.0, okcu: .94, ruzgar: .93, dikenli: 1.3, robo: 1.12, simsek: .95, bilge: .98, kaplan: .97, demirci: 1.38, cin: 1.0, hayalet: .96, ejder: 1.25, aurora: 1.05 };
const SKIN_TONE = { granit: '#e7b98f', alev: '#ffd1a1', nisan: '#f0c9a0', sifa: '#ffe0bd', golge: '#cbb6e8', tuzak: '#e8b887', mamut: '#d8cce8', firtina: '#ffd6b0', koruyucu: '#f5cfa6', sahin: '#e9b98e', zehir: '#b9e6a8', dondurucu: '#d6f3ff', bomba: '#e8b887', okcu: '#f0c9a0', ruzgar: '#d9f0e8', dikenli: '#a9d98f', robo: '#aab7c4', simsek: '#ffd9b0', bilge: '#e6c9a8', kaplan: '#f3c38a', demirci: '#d9a47a', cin: '#7fc4ff', hayalet: '#dfe6ee', ejder: '#f2a07b', aurora: '#d9f2ff' };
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
  dondurucu(c, a, b, f, t) { poly(c, [-11, -31, -9, -44, -4, -34, 0, -50, 4, -34, 9, -44, 11, -31], '#bdeeff'); circ(c, 0, -43, 2 + Math.sin(t * 5), '#fff', false); },
  bomba(c, a, b, f, t) { ell(c, 0, -31, 13, 6, '#4a3b2a'); rrect(c, -9, -39, 18, 9, 4, a); circ(c, 8, -40, 3, '#ff5a1f'); c.beginPath(); c.moveTo(6, -37); c.quadraticCurveTo(9, -42, 8, -44 + Math.sin(t * 12)); c.stroke(); },
  okcu(c, a, b, f) { poly(c, [-13, -29, 0, -45, 13, -29, 7, -26, -7, -26], a); poly(c, [4, -36, 10, -50, 12, -36], '#e74c3c'); rrect(c, -13, -29, 26, 3, 1, b); },
  ruzgar(c, a, b, f, t) { rrect(c, -12, -32, 24, 5, 2, '#fff'); poly(c, [-12, -30, -22 - Math.sin(t * 10) * 2, -34, -12, -26], a); poly(c, [-12, -27, -24 - Math.sin(t * 10) * 2, -24, -12, -23], shade(a, .3)); },
  dikenli(c, a, b, f) { for (let i = -2; i <= 2; i++) poly(c, [i * 5 - 3, -33 + Math.abs(i), i * 5, -46 + Math.abs(i) * 3, i * 5 + 3, -33 + Math.abs(i)], b); ell(c, 0, -30, 12, 4, a); },
  robo(c, a, b, f, t) { rrect(c, -13, -37, 26, 24, 5, '#7f8c9a'); rrect(c, -9, -30, 18, 6, 2, '#0b1d2a'); circ(c, -4 * f, -27, 2.4, b, false); circ(c, 5 * f, -27, 2.4, b, false); c.beginPath(); c.moveTo(0, -37); c.lineTo(0, -46); c.stroke(); circ(c, 0, -47, 3 + Math.sin(t * 8) * .8, b); },
  simsek(c, a, b, f, t) { poly(c, [-12, -30, -7, -45, -2, -33, 3, -47, 6, -33, 12, -42, 11, -29], a); poly(c, [-1, -44, 5, -36, 1, -36, 4, -30, -3, -38, 1, -38], '#fff', false); },
  bilge(c, a, b, f) { poly(c, [-13, -28, 0, -52, 13, -28], a); rrect(c, -15, -30, 30, 4, 2, b); circ(c, 0, -50, 3, '#ffe27a', false); },
  kaplan(c, a, b, f) { poly(c, [-12, -33, -9, -45, -3, -34], a); poly(c, [12, -33, 9, -45, 3, -34], a); for (let i = -1; i <= 1; i++) rrect(c, i * 6 - 1, -33, 2.5, 8, 1, b, false); poly(c, [-3, -17, 0, -13, 3, -17], '#fff', false); },
  demirci(c, a, b, f) { rrect(c, -12, -37, 24, 11, 5, '#9aa3ad'); rrect(c, -14, -29, 28, 4, 2, '#6c747e'); rrect(c, -9, -19, 18, 8, 3, '#5b3a29', false); },
  cin(c, a, b, f, t) { poly(c, [-8, -35, 0, -50 + Math.sin(t * 4) * 2, 8, -35], b); rrect(c, -13, -31, 26, 5, 2, '#ffd23f'); circ(c, 0, -29, 2.5, '#ff5bf0', false); },
  hayalet(c, a, b, f, t) { c.beginPath(); c.arc(0, -26, 14, 3.14, 6.28); c.lineTo(14, -8); for (let i = 3; i >= -3; i--) c.lineTo(i * 4.6, -8 + (i % 2 ? 5 + Math.sin(t * 6 + i) : 0)); c.closePath(); c.fillStyle = 'rgba(214,234,251,.92)'; c.fill(); c.stroke(); circ(c, -4, -27, 2.6, '#22314a', false); circ(c, 4, -27, 2.6, '#22314a', false); },
  aurora(c, a, b, f, t) { for (let i = -2; i <= 2; i++) poly(c, [i * 5 - 2, -34, i * 6, -50 - (2 - Math.abs(i)) * 3 - Math.sin(t * 4 + i) * 2, i * 5 + 2, -34], i % 2 ? a : b); circ(c, 0, -34, 3, '#fff', false); },
  ejder(c, a, b, f, t) { poly(c, [-11, -32, -14, -46, -5, -35], b); poly(c, [11, -32, 14, -46, 5, -35], b); poly(c, [-3, -37, 0, -47, 3, -37], '#fff', false); poly(c, [f * 8, -23, f * 20, -21, f * 8, -17], a); circ(c, f * 12, -21, 1.4, '#222', false); }
};
const BACK = {
  sahin(c, a, b, f, t) { const w = Math.sin(t * 8) * 3; poly(c, [-10, -8, -34, -20 + w, -26, 4], shade(a, -.2)); poly(c, [10, -8, 34, -20 + w, 26, 4], shade(a, -.2)); },
  tuzak(c, a, b) { rrect(c, -9, -14, 18, 20, 5, b); },
  golge(c, a, b) { poly(c, [-12, -8, 12, -8, 8, 16, -8, 16], shade(a, -.25)); },
  koruyucu(c) { poly(c, [-10, -10, 10, -10, 14, 14, -14, 14], '#c0392b'); },
  okcu(c, a, b) { rrect(c, -7, -12, 14, 22, 4, '#6d4c41'); for (let i = -1; i <= 1; i++) poly(c, [i * 3 - 1, -12, i * 3, -19, i * 3 + 1, -12], '#e74c3c', false); },
  ruzgar(c, a, b, f, t) { c.globalAlpha *= .6; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-14, -6 + i * 7); c.lineTo(-30 - Math.sin(t * 9 + i) * 4, -6 + i * 7); c.strokeStyle = '#e8fffb'; c.lineWidth = 2; c.stroke(); } c.lineWidth = 2.5; c.strokeStyle = OUT; c.globalAlpha /= .6; },
  dikenli(c, a, b) { for (let i = 0; i < 4; i++) poly(c, [-12 + i * 8, -10, -8 + i * 8, -20, -4 + i * 8, -10], b); },
  robo(c, a, b) { rrect(c, -9, -12, 18, 18, 3, '#46525e'); circ(c, 0, -3, 4, b, false); },
  simsek(c, a, b, f, t) { c.globalAlpha *= .5; poly(c, [-16, -4, -30 - Math.sin(t * 14) * 3, 0, -16, 6], b); c.globalAlpha /= .5; },
  bilge(c, a, b) { poly(c, [-12, -8, 12, -8, 14, 16, -14, 16], shade(a, -.2)); },
  kaplan(c, a, b, f, t) { c.beginPath(); c.moveTo(-10, 8); c.quadraticCurveTo(-30, 8 + Math.sin(t * 6) * 4, -28, -10); c.lineWidth = 6; c.strokeStyle = a; c.stroke(); c.lineWidth = 2.5; c.strokeStyle = OUT; },
  cin(c, a, b, f, t) { c.globalAlpha *= .75; poly(c, [-9, 4, 9, 4, 5, 22 + Math.sin(t * 5) * 2, -5, 24], b); c.globalAlpha /= .75; },
  hayalet(c, a, b, f, t) { c.globalAlpha *= .35; ell(c, 0, 4, 20, 22, '#bfe3ff', false); c.globalAlpha /= .35; },
  aurora(c, a, b, f, t) { c.globalAlpha *= .6; const w = Math.sin(t * 5) * 5; poly(c, [-8, -12, -34, -30 + w, -26, 2], a); poly(c, [8, -12, 34, -30 + w, 26, 2], b); c.globalAlpha /= .6; },
  ejder(c, a, b, f, t) { const w = Math.sin(t * 7) * 4; poly(c, [-10, -10, -36, -26 + w, -30, 2], shade(a, -.25)); poly(c, [10, -10, 36, -26 + w, 30, 2], shade(a, -.25)); poly(c, [-10, 6, -30, 20, -22, 24], a); }
};
const FRONT = {
  sifa(c, a, b) { rrect(c, -2.5, -9, 5, 15, 1, '#fff', false); rrect(c, -7.5, -4, 15, 5, 1, '#fff', false); },
  firtina(c, a, b) { poly(c, [3, -12, -4, 0, 1, 0, -3, 10, 6, -3, 1, -3], '#fff176', false); },
  alev(c, a, b) { poly(c, [0, -10, 6, 2, 0, 9, -6, 2], '#ffd23f', false); },
  dondurucu(c) { poly(c, [0, -11, 6, 0, 0, 10, -6, 0], '#fff', false); },
  bomba(c, a, b) { for (let i = -1; i <= 1; i++) circ(c, i * 8, 2, 3.2, '#2b2b2b'); rrect(c, -12, -4, 24, 3, 1, '#8d6e63', false); },
  dikenli(c, a, b) { poly(c, [-6, 0, 0, -9, 6, 0, 0, 9], b, false); },
  robo(c, a, b, f, t) { circ(c, 0, -2, 5, '#0b1d2a', false); circ(c, 0, -2, 3 + Math.sin(t * 6) * .8, b, false); },
  simsek(c, a, b) { poly(c, [3, -12, -4, 0, 1, 0, -3, 10, 6, -3, 1, -3], '#fff', false); },
  bilge(c, a, b) { circ(c, 0, 0, 5, b, false); circ(c, 0, 0, 2, a, false); },
  kaplan(c, a, b) { for (let i = -1; i <= 1; i++) rrect(c, i * 7 - 1.5, -10, 3, 8, 1, b, false); },
  demirci(c, a, b) { rrect(c, -12, 0, 24, 12, 3, '#5b3a29', false); },
  cin(c, a, b) { rrect(c, -11, 2, 22, 4, 2, '#ffd23f', false); },
  aurora(c, a, b) { ell(c, 0, -4, 9, 3, b, false); ell(c, 0, 2, 7, 2.5, a, false); },
  ejder(c, a, b) { for (let i = 0; i < 3; i++) ell(c, 0, -6 + i * 6, 8 - i, 2.5, '#f7c97a', false); }
};
function weapon(c, bid, aim, hx, hy, a, b, t, attacking) {
  const at = CH.byId[bid].attack;
  c.save(); c.translate(hx, hy); c.rotate(aim); if (attacking) c.translate(-3, 0);
  c.lineWidth = 2.5; c.strokeStyle = OUT;
  if (bid === 'sifa' || bid === 'koruyucu') { rrect(c, 0, -2, 24, 4, 2, '#8d6e63'); circ(c, 26, 0, 6 + Math.sin(t * 6), bid === 'sifa' ? '#7dffb0' : '#ffe27a'); }
  else if (bid === 'demirci') { rrect(c, 0, -2.5, 22, 5, 2, '#8d6e63'); rrect(c, 18, -9, 14, 18, 3, '#7b7f8a'); }
  else if (bid === 'kaplan') { for (let i = -1; i <= 1; i++) poly(c, [4, i * 4 - 1.5, 26, i * 4, 4, i * 4 + 1.5], '#f2ead0'); }
  else if (at.type === 'melee') { poly(c, [4, -6, 28, 0, 4, 6], bid === 'mamut' ? '#f2ead0' : '#cfd8e8'); }
  else if (at.type === 'lob') { rrect(c, 0, -5, 20, 10, 4, '#555'); circ(c, 22, 0, 6, '#e0a52b'); }
  else if (bid === 'okcu') { c.beginPath(); c.arc(8, 0, 16, -1.3, 1.3); c.lineWidth = 4; c.strokeStyle = '#8d5a2b'; c.stroke(); c.lineWidth = 1.2; c.strokeStyle = '#eee'; c.beginPath(); c.moveTo(8 + Math.cos(-1.3) * 16, Math.sin(-1.3) * 16); c.lineTo(attacking ? 0 : 6, 0); c.lineTo(8 + Math.cos(1.3) * 16, Math.sin(1.3) * 16); c.stroke(); c.lineWidth = 2.5; c.strokeStyle = OUT; }
  else if (bid === 'robo') { rrect(c, 0, -5, 22, 10, 3, '#46525e'); circ(c, 24, 0, 4.5, b); }
  else if (bid === 'hayalet') { rrect(c, 0, -2, 22, 4, 2, '#9fb7d0'); circ(c, 24, 0, 4, '#bfe3ff'); }
  else if (bid === 'aurora') { rrect(c, 0, -3, 22, 6, 3, '#5b4a9a'); circ(c, 25, 0, 5, '#7ff5ff'); circ(c, 25, 0, 2.5, '#fff', false); }
  else if (bid === 'ejder') { rrect(c, 0, -4, 18, 8, 3, '#7a2a1e'); poly(c, [18, -6, 28, 0, 18, 6], '#ff8a1f'); }
  else if (bid === 'ruzgar' || bid === 'simsek' || bid === 'dikenli') { rrect(c, 0, -3, 20, 6, 3, '#4a4a5a'); circ(c, 22, 0, 4.5, b); }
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
  const bigK = (SIZE[bid] || 1) > 1.15 ? .8 : .92;
  drawBrawler(c, bid, { x: w / 2, y: h * .7, s: (w / 120) * (opts.zoom || 2.1) * bigK, aim: opts.aim === undefined ? .5 : opts.aim, t: opts.t || 0, colors: opts.colors });
}
