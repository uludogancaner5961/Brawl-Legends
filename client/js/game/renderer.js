/* Harita katmanı (önbellekli), tema paletleri, nesne çizimleri. */
import { shade } from './player.js';
const T = 40;
const THEMES = {
  meadow: { a: '#7ccf52', b: '#72c449', wall: '#c2a27e', wallF: '#8a6e52', rock: '#a3adb5', bush: '#2f9e44', bushH: '#5fd06c', water: '#3fa7f0', waterD: '#2b86cc', deco: 'flower' },
  desert: { a: '#ecd392', b: '#e4c883', wall: '#d9985f', wallF: '#a8693a', rock: '#b98c68', bush: '#6a9a3a', bushH: '#98c85a', water: '#47b5c9', waterD: '#2f93a8', deco: 'pebble' },
  snow: { a: '#eef8ff', b: '#dfeefa', wall: '#a7c8e6', wallF: '#6f98bf', rock: '#9fb2c4', bush: '#3d8f78', bushH: '#6fc9a8', water: '#86d9ff', waterD: '#5db8e6', deco: 'snow' },
  lava: { a: '#5f3d3d', b: '#563636', wall: '#3a2a38', wallF: '#221620', rock: '#6a5560', bush: '#9a4a24', bushH: '#d9743a', water: '#ff6a1a', waterD: '#d9380d', deco: 'ember' },
  jungle: { a: '#43a14f', b: '#3b9747', wall: '#7a6642', wallF: '#53452c', rock: '#7d8a74', bush: '#1f7a34', bushH: '#46b85a', water: '#2fa8b0', waterD: '#1f8890', deco: 'flower' },
  night: { a: '#37437a', b: '#313c70', wall: '#6a72aa', wallF: '#41497c', rock: '#7d83b3', bush: '#1d6a5a', bushH: '#3fb59a', water: '#2f68c0', waterD: '#214c94', deco: 'star' },
  candy: { a: '#ffc7e2', b: '#ffb8d9', wall: '#ff7ab6', wallF: '#d94a8c', rock: '#c9a0ff', bush: '#5fd47a', bushH: '#9af0aa', water: '#a5e8ff', waterD: '#74cdee', deco: 'sprinkle' },
  autumn: { a: '#cfaa52', b: '#c6a14a', wall: '#a06a35', wallF: '#6f4520', rock: '#9a8068', bush: '#c0561f', bushH: '#f08a3a', water: '#52a8de', waterD: '#3987bd', deco: 'leaf' },
  ruins: { a: '#aea89e', b: '#a49e94', wall: '#837b6f', wallF: '#5a544a', rock: '#8e887c', bush: '#5f8a3a', bushH: '#8cbc5c', water: '#5eaaa4', waterD: '#468a85', deco: 'crack' },
  cyber: { a: '#272d52', b: '#222850', wall: '#4b5cc9', wallF: '#2b3794', rock: '#6a5acd', bush: '#00b873', bushH: '#3dffb0', water: '#00d9f5', waterD: '#009ab3', deco: 'grid' }
};
export const themeOf = id => THEMES[id] || THEMES.meadow;
const rnd = (seed) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };
const hashStr = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };

function deco(c, th, x, y, r) {
  const px = x * T + r() * 30 + 5, py = y * T + r() * 30 + 5;
  switch (th.deco) {
    case 'flower': { const col = ['#fff', '#ffd23f', '#ff7aa8', '#c9a0ff'][Math.floor(r() * 4)]; c.fillStyle = shade(th.a, -.18); c.fillRect(px - 1, py, 2, 5); c.fillStyle = col; for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(px + Math.cos(i * 1.57) * 2.5, py - 2 + Math.sin(i * 1.57) * 2.5, 2, 0, 6.3); c.fill(); } c.fillStyle = '#ffb400'; c.beginPath(); c.arc(px, py - 2, 1.4, 0, 6.3); c.fill(); break; }
    case 'pebble': c.fillStyle = shade(th.a, -.15); c.beginPath(); c.ellipse(px, py, 4, 2.4, 0, 0, 6.3); c.fill(); c.fillStyle = shade(th.a, .2); c.fillRect(px - 2, py - 2, 2, 1); break;
    case 'snow': c.fillStyle = '#fff'; c.beginPath(); c.arc(px, py, 2.4, 0, 6.3); c.fill(); c.fillStyle = 'rgba(150,200,240,.5)'; c.beginPath(); c.arc(px + 2, py + 2, 2, 0, 6.3); c.fill(); break;
    case 'ember': c.fillStyle = r() > .5 ? '#ff8a1f' : '#ffd23f'; c.fillRect(px, py, 2, 2); c.strokeStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.moveTo(px, py); c.lineTo(px + 8, py + 4); c.lineTo(px + 12, py + 1); c.stroke(); break;
    case 'star': c.fillStyle = r() > .5 ? '#e8ecff' : '#9fb0ff'; c.fillRect(px, py, 2, 2); c.fillRect(px - 1.5, py + .5, 5, 1); c.fillRect(px + .5, py - 1.5, 1, 5); break;
    case 'sprinkle': c.fillStyle = ['#fff', '#7ee0ff', '#fff27a', '#b58cff'][Math.floor(r() * 4)]; c.save(); c.translate(px, py); c.rotate(r() * 3); c.fillRect(-4, -1.2, 8, 2.4); c.restore(); break;
    case 'leaf': c.fillStyle = ['#e0561f', '#f2a33a', '#b8431a'][Math.floor(r() * 3)]; c.beginPath(); c.ellipse(px, py, 5, 2.6, r() * 3, 0, 6.3); c.fill(); break;
    case 'crack': c.strokeStyle = 'rgba(0,0,0,.18)'; c.beginPath(); c.moveTo(px, py); c.lineTo(px + 7, py + 3); c.lineTo(px + 9, py + 9); c.stroke(); break;
    case 'grid': c.fillStyle = r() > .5 ? 'rgba(0,229,255,.5)' : 'rgba(255,0,170,.45)'; c.fillRect(px, py, 6, 1.5); break;
  }
}

function drawWallTile(c, th, x, y, below) {
  const px = x * T, py = y * T;
  c.fillStyle = th.wallF; c.fillRect(px, py + 4, T, T - 4);
  const h = below ? T : T - 9;
  c.fillStyle = th.wall; c.fillRect(px, py - 0, T, h);
  c.fillStyle = shade(th.wall, .22); c.fillRect(px, py, T, 4);
  c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 1;
  for (let j = 0; j < 2; j++) { const yy = py + 10 + j * 14; if (yy > py + h - 2) break; c.beginPath(); c.moveTo(px, yy); c.lineTo(px + T, yy); c.stroke(); const o = j % 2 ? 0 : 13; c.beginPath(); c.moveTo(px + 13 + o, yy); c.lineTo(px + 13 + o, yy + 14); c.stroke(); c.beginPath(); c.moveTo(px + 33 + o - 20, yy); c.lineTo(px + 33 + o - 20, yy + 14); c.stroke(); }
  c.strokeStyle = 'rgba(10,5,30,.55)'; c.lineWidth = 1.5; c.strokeRect(px + .5, py + .5, T - 1, T - 1);
}
function drawRockTile(c, th, x, y) {
  const px = x * T + T / 2, py = y * T + T / 2;
  c.fillStyle = 'rgba(0,0,0,.28)'; c.beginPath(); c.ellipse(px + 2, py + 12, 17, 7, 0, 0, 6.3); c.fill();
  const g = c.createRadialGradient(px - 6, py - 8, 3, px, py, 22); g.addColorStop(0, shade(th.rock, .35)); g.addColorStop(1, shade(th.rock, -.3));
  c.fillStyle = g; c.strokeStyle = '#1a0f3a'; c.lineWidth = 2; c.beginPath(); c.moveTo(px - 17, py + 8); c.lineTo(px - 14, py - 8); c.lineTo(px - 2, py - 17); c.lineTo(px + 13, py - 11); c.lineTo(px + 18, py + 6); c.lineTo(px + 6, py + 14); c.closePath(); c.fill(); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.moveTo(px - 8, py - 8); c.lineTo(px, py - 12); c.stroke();
}
function drawWaterTile(c, th, map, x, y) {
  const px = x * T, py = y * T;
  const g = c.createLinearGradient(0, py, 0, py + T); g.addColorStop(0, th.water); g.addColorStop(1, th.waterD);
  c.fillStyle = g; c.fillRect(px, py, T, T);
  const isW = (i, j) => map.tiles[j * map.w + i] === 3;
  c.fillStyle = 'rgba(255,255,255,.55)';
  if (!isW(x, y - 1)) c.fillRect(px, py, T, 3); if (!isW(x, y + 1)) c.fillRect(px, py + T - 3, T, 3);
  if (!isW(x - 1, y)) c.fillRect(px, py, 3, T); if (!isW(x + 1, y)) c.fillRect(px + T - 3, py, 3, T);
}

function drawDecorTile(c, th, x, y, r) {   // dekor: çarpışması olmayan süs (çiçek öbeği + minik taşlar)
  const px = x * T, py = y * T;
  c.fillStyle = 'rgba(0,0,0,.12)'; c.beginPath(); c.ellipse(px + 20, py + 28, 14, 5, 0, 0, 6.3); c.fill();
  for (let i = 0; i < 4; i++) { const dx = px + 8 + (i % 2) * 22 + r() * 4, dy = py + 12 + Math.floor(i / 2) * 16 + r() * 3; c.fillStyle = shade(th.bush, -.1); c.fillRect(dx - 1, dy, 2, 7); c.fillStyle = ['#ffd23f', '#ff7aa8', '#fff', '#c9a0ff'][i]; c.beginPath(); c.arc(dx, dy, 3.4, 0, 6.3); c.fill(); c.fillStyle = '#ffb400'; c.beginPath(); c.arc(dx, dy, 1.3, 0, 6.3); c.fill(); }
}
export function buildMapLayer(map, scale) {
  const th = themeOf(map.theme), r = rnd(hashStr(map.id));
  const cv = document.createElement('canvas'); cv.width = Math.ceil(map.pw * scale); cv.height = Math.ceil(map.ph * scale);
  const c = cv.getContext('2d'); c.scale(scale, scale);
  const t = (x, y) => (x < 0 || y < 0 || x >= map.w || y >= map.h) ? 1 : map.tiles[y * map.w + x];
  const water = [];
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const tt = map.tiles[y * map.w + x];
    c.fillStyle = (x + y) % 2 ? th.a : th.b; c.fillRect(x * T, y * T, T, T);
    if (tt === 0 || tt === 4 || tt === 2) { if (r() < .22) deco(c, th, x, y, r); }
    if (th.deco === 'grid') { c.strokeStyle = 'rgba(0,229,255,.07)'; c.strokeRect(x * T + .5, y * T + .5, T - 1, T - 1); }
  }
  // saha çizgileri (Savaş Topu)
  if (map.kind === 'ball') {
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(map.pw / 2, T * 1); c.lineTo(map.pw / 2, map.ph - T); c.stroke();
    c.beginPath(); c.arc(map.pw / 2, map.ph / 2, 72, 0, 6.3); c.stroke();
    c.beginPath(); c.arc(map.pw / 2, map.ph / 2, 5, 0, 6.3); c.fillStyle = 'rgba(255,255,255,.7)'; c.fill();
    c.strokeRect(T * 3, T * 5, T * 3.5, T * 8); c.strokeRect(map.pw - T * 6.5, T * 5, T * 3.5, T * 8);
    c.fillStyle = 'rgba(59,156,255,.14)'; c.fillRect(T * 3, T, map.pw / 2 - T * 3, map.ph - T * 2);
    c.fillStyle = 'rgba(255,77,109,.14)'; c.fillRect(map.pw / 2, T, map.pw / 2 - T * 3, map.ph - T * 2);
  }
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const tt = map.tiles[y * map.w + x];
    if (tt === 3) { drawWaterTile(c, th, map, x, y); water.push([x, y]); }
    else if (tt === 5) {
      const left = x < map.w / 2; c.fillStyle = left ? '#1b4f9c' : '#a3243f'; c.fillRect(x * T, y * T, T, T);
      c.strokeStyle = 'rgba(255,255,255,.3)'; c.lineWidth = 1; for (let i = 0; i <= T; i += 8) { c.beginPath(); c.moveTo(x * T + i, y * T); c.lineTo(x * T + i, y * T + T); c.moveTo(x * T, y * T + i); c.lineTo(x * T + T, y * T + i); c.stroke(); }
    }
  }
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const tt = map.tiles[y * map.w + x];
    if (tt === 1) drawWallTile(c, th, x, y, t(x, y + 1) === 1);
    else if (tt === 2) drawRockTile(c, th, x, y);
    else if (tt === 6) drawDecorTile(c, th, x, y, r);
  }
  if (map.kind === 'ball') {   // kale direkleri
    for (const [gx, col] of [[3 * T, '#4cb0ff'], [map.pw - 3 * T, '#ff6d86']]) for (const gy of [7 * T, 11 * T]) { c.fillStyle = '#fff'; c.strokeStyle = '#1a0f3a'; c.lineWidth = 2; c.beginPath(); c.arc(gx, gy, 7, 0, 6.3); c.fill(); c.stroke(); c.fillStyle = col; c.beginPath(); c.arc(gx, gy, 3.5, 0, 6.3); c.fill(); }
  }
  return { canvas: cv, scale, water, th };
}

export function drawWaterShimmer(ctx, layer, t) {
  ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 1.5;
  for (const [x, y] of layer.water) {
    const o = Math.sin(t * 1.6 + x * .9 + y * .7) * 6;
    ctx.beginPath(); ctx.moveTo(x * T + 8 + o * .3, y * T + 14); ctx.quadraticCurveTo(x * T + 16, y * T + 10, x * T + 24 + o * .3, y * T + 14); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x * T + 12, y * T + 28 + o * .2); ctx.quadraticCurveTo(x * T + 20, y * T + 24, x * T + 30, y * T + 28 + o * .2); ctx.stroke();
  }
}

const bushCache = {};
export function bushSprite(th, v) {
  const key = th.bush + v; if (bushCache[key]) return bushCache[key];
  const cv = document.createElement('canvas'); cv.width = cv.height = 48; const c = cv.getContext('2d'); c.translate(4, 6);
  c.lineWidth = 2; c.strokeStyle = shade(th.bush, -.6);
  const blobs = [[12, 22, 14], [28, 22, 14], [20, 12, 15], [20, 26, 13]].map(([x, y, r], i) => [x + ((v + i) % 3) - 1, y, r]);
  for (const [x, y, r] of blobs) { c.fillStyle = th.bush; c.beginPath(); c.arc(x, y, r, 0, 6.3); c.fill(); c.stroke(); }
  for (const [x, y, r] of blobs) { c.fillStyle = th.bushH; c.beginPath(); c.arc(x - 3, y - 4, r * .45, 0, 6.3); c.fill(); }
  return (bushCache[key] = cv);
}

export function drawShadow(ctx, x, y, r, a = .3) { ctx.fillStyle = `rgba(0,0,0,${a})`; ctx.beginPath(); ctx.ellipse(x, y + 12, r, r * .42, 0, 0, 6.3); ctx.fill(); }

export function drawBall(ctx, x, y, rot, lift = 0) {
  drawShadow(ctx, x, y - 2, 11, .3);
  ctx.save(); ctx.translate(x, y - lift); ctx.rotate(rot);
  const g = ctx.createRadialGradient(-3, -4, 1, 0, 0, 13); g.addColorStop(0, '#fff'); g.addColorStop(1, '#cfd3e6');
  ctx.fillStyle = g; ctx.strokeStyle = '#1a0f3a'; ctx.lineWidth = 2.2; ctx.beginPath(); ctx.arc(0, 0, 12, 0, 6.3); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#2a2a3a'; const pent = (cx, cy, s) => { ctx.beginPath(); for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; ctx.lineTo(cx + Math.cos(a) * s, cy + Math.sin(a) * s); } ctx.closePath(); ctx.fill(); };
  pent(0, 0, 4.2); for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 1.57; pent(Math.cos(a) * 9.2, Math.sin(a) * 9.2, 2.2); }
  ctx.restore();
}
export function drawGem(ctx, x, y, t) {
  const b = Math.sin(t * 4 + x) * 2.5;
  drawShadow(ctx, x, y + 4, 7, .25);
  ctx.save(); ctx.translate(x, y - 4 + b);
  ctx.shadowColor = '#ff6bd6'; ctx.shadowBlur = 12;
  ctx.fillStyle = '#ff7bd5'; ctx.strokeStyle = '#1a0f3a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(9, -3); ctx.lineTo(6, 8); ctx.lineTo(-6, 8); ctx.lineTo(-9, -3); ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
  ctx.fillStyle = '#ffd1f3'; ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(-9, -3); ctx.lineTo(0, 0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c23fa6'; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(9, -3); ctx.lineTo(6, 8); ctx.lineTo(-6, 8); ctx.closePath(); ctx.globalAlpha = .55; ctx.fill(); ctx.globalAlpha = 1;
  ctx.restore();
}
export function drawProjectile(ctx, p, color, t) {
  const r = p.r + (p.s ? 3 : 0);
  if (p.l) { // havan: yay çizen bomba
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + 6, 8, 4, 0, 0, 6.3); ctx.fill();
    ctx.fillStyle = '#333'; ctx.strokeStyle = '#1a0f3a'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(p.x, p.y - 12 - Math.sin(p.lt || 0) * 10, 8, 0, 6.3); ctx.fill(); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(p.x - 2, p.y - 14 - Math.sin(p.lt || 0) * 10, 3, 0, 6.3); ctx.fill(); return;
  }
  ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
  ctx.shadowColor = color; ctx.shadowBlur = 10;
  ctx.fillStyle = color; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(0, 0, r * 1.7, r, 0, 0, 6.3); ctx.fill(); ctx.shadowBlur = 0; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(r * .4, 0, r * .8, r * .4, 0, 0, 6.3); ctx.fill();
  ctx.restore();
}
export function drawBar(ctx, x, y, w, ratio, color, h = 7) {
  ctx.fillStyle = '#1a0f3a'; ctx.beginPath(); ctx.roundRect(x - w / 2 - 2, y - 2, w + 4, h + 4, 4); ctx.fill();
  ctx.fillStyle = '#4a3a6a'; ctx.beginPath(); ctx.roundRect(x - w / 2, y, w, h, 3); ctx.fill();
  if (ratio > 0) { ctx.fillStyle = color; ctx.beginPath(); ctx.roundRect(x - w / 2, y, Math.max(2, w * ratio), h, 3); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(x - w / 2 + 2, y + 1, Math.max(0, w * ratio - 4), 2); }
}
export function bannerText(ctx, text, cx, cy, size, color, k = 1) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k); ctx.font = `900 italic ${size}px "Trebuchet MS",sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round'; ctx.lineWidth = size / 5; ctx.strokeStyle = '#1a0f3a'; ctx.strokeText(text, 0, size / 14 * 3);
  ctx.fillStyle = 'rgba(0,0,0,.5)'; ctx.fillText(text, 0, size / 8); ctx.lineWidth = size / 6; ctx.strokeText(text, 0, 0); ctx.fillStyle = color; ctx.fillText(text, 0, 0); ctx.restore();
}
