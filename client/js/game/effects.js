import { settings } from '../audio.js';
/* Parçacık ve görsel efekt sistemi (havuzlu - çöp üretmez). */
const MAX = 500;
const pool = Array.from({ length: MAX }, () => ({ on: false }));
let cursor = 0;
export const shake = { v: 0 };
const COL = (window.BL.CH.byId);
const colorOf = bid => (COL[bid] ? COL[bid].colors[0] : '#fff');
function get() { for (let i = 0; i < MAX; i++) { const p = pool[(cursor + i) % MAX]; if (!p.on) { cursor = (cursor + i + 1) % MAX; return p; } } return pool[cursor++ % MAX]; }
const Q = { scale: 1 };
export function setFxQuality(q) { Q.scale = q === 'low' ? .3 : q === 'medium' ? .65 : 1; }
setFxQuality(settings.quality); window.addEventListener('bl-quality', () => setFxQuality(settings.quality)); document.addEventListener('DOMContentLoaded', () => document.body.classList.toggle('q-low', settings.quality === 'low'));
function add(o) { if (Q.scale < 1 && o.type !== 't' && o.type !== 'ring' && Math.random() > Q.scale) return; const p = get(); p.on = true; p.type = 'c'; p.x = p.y = p.vx = p.vy = 0; p.g = 0; p.life = p.max = .5; p.size = 4; p.color = '#fff'; p.grow = 0; p.text = ''; p.layer = 1; p.fade = true; Object.assign(p, o); p.max = p.life; return p; }
export function clearFx() { pool.forEach(p => { p.on = false; }); shake.v = 0; }

export const fx = {
  hit(x, y, bid, heal) { const c = heal ? '#7dffb0' : colorOf(bid); for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, s = 60 + Math.random() * 120; add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .3, size: 3 + Math.random() * 3, color: i % 2 ? '#fff' : c }); } add({ type: 'ring', x, y, life: .25, size: 4, grow: 60, color: '#fff' }); },
  boom(x, y, r, bid, big, heal) { const c = heal ? '#7dffb0' : colorOf(bid); add({ type: 'ring', x, y, life: .45, size: 6, grow: r * 2.2, color: c, layer: 0, lw: 5 }); add({ type: 'disc', x, y, life: .35, size: r * .5, grow: r * 1.3, color: c, layer: 0 });
    const n = big ? 22 : 10; for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = (60 + Math.random() * r * 3); add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .5 + Math.random() * .3, size: 3 + Math.random() * 5, color: i % 3 ? c : '#fff', g: 120 }); }
    shake.v = Math.max(shake.v, big ? 7 : Math.min(5, r / 25)); },
  smoke(x, y) { add({ type: 'disc', x, y, vx: (Math.random() - .5) * 20, vy: -10 - Math.random() * 20, life: .5, size: 5, grow: 12, color: 'rgba(230,230,230,.5)', layer: 0 }); },
  dust(x, y) { add({ type: 'disc', x: x + (Math.random() - .5) * 8, y: y + 12, vx: (Math.random() - .5) * 20, vy: -8, life: .35, size: 3, grow: 8, color: 'rgba(255,255,255,.35)', layer: 0 }); },
  muzzle(x, y, a, bid) { const c = colorOf(bid); for (let i = 0; i < 4; i++) { const aa = a + (Math.random() - .5) * .8, s = 140 + Math.random() * 120; add({ x: x + Math.cos(a) * 22, y: y + Math.sin(a) * 22 - 4, vx: Math.cos(aa) * s, vy: Math.sin(aa) * s, life: .15, size: 3, color: i % 2 ? '#fff' : c }); } },
  trail(x, y, bid, size) { add({ type: 'disc', x, y, life: .22, size: size || 5, grow: -4, color: colorOf(bid), layer: 0 }); },
  text(x, y, txt, color, size) { add({ type: 't', x, y, vy: -46, life: .9, text: txt, color, size: size || 18, layer: 2 }); },
  dmg(x, y, n, heal) { fx.text(x + (Math.random() - .5) * 16, y, (heal ? '+' : '') + n, heal ? '#7dffb0' : '#ffe66b', Math.min(30, 16 + n / 140)); },
  skull(x, y) { add({ type: 't', x, y: y - 10, vy: -30, life: 1.1, text: '💀', size: 28, layer: 2 }); for (let i = 0; i < 14; i++) { const a = Math.random() * 6.28, s = 80 + Math.random() * 120; add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: .6, size: 4, color: '#ddd', g: 80 }); } shake.v = Math.max(shake.v, 4); },
  confetti(x, y, n) { const cols = ['#ff4d6d', '#ffc928', '#3ddc84', '#4cc9f0', '#c25bff']; for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (Math.random() - .5) * 2.4, s = 180 + Math.random() * 380; add({ type: 'sq', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1.6 + Math.random(), size: 5 + Math.random() * 4, color: cols[i % 5], g: 360, layer: 2, rot: Math.random() * 6 }); } shake.v = 9; },
  gem(x, y) { for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28; add({ x, y, vx: Math.cos(a) * 90, vy: Math.sin(a) * 90, life: .4, size: 3, color: '#ff7bd5' }); } fx.text(x, y - 14, '+💎', '#ff9be0', 16); },
  respawn(x, y) { add({ type: 'ring', x, y, life: .6, size: 40, grow: -40, color: '#9ad1ff', lw: 4 }); for (let i = 0; i < 10; i++) add({ x: x + (Math.random() - .5) * 30, y: y + 10, vy: -90 - Math.random() * 60, life: .6, size: 3, color: '#cfe8ff' }); },
  superRing(x, y, r, bid) { add({ type: 'ring', x, y, life: .5, size: 10, grow: r * 2, color: colorOf(bid), lw: 8, layer: 0 }); add({ type: 'ring', x, y, life: .7, size: 4, grow: r * 2.6, color: '#fff', lw: 3, layer: 0 }); }
};
export function updateFx(dt) {
  shake.v *= Math.pow(.02, dt);
  for (const p of pool) {
    if (!p.on) continue;
    p.life -= dt; if (p.life <= 0) { p.on = false; continue; }
    p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.size = Math.max(0, p.size + p.grow * dt);
  }
}
export function drawFx(ctx, layer) {
  for (const p of pool) {
    if (!p.on || p.layer !== layer) continue;
    const k = p.life / p.max;
    ctx.globalAlpha = p.fade ? Math.min(1, k * 1.6) : 1;
    if (p.type === 'c') { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (.4 + k * .6), 0, 6.28); ctx.fill(); }
    else if (p.type === 'disc') { ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0, p.size), 0, 6.28); ctx.fill(); }
    else if (p.type === 'ring') { ctx.strokeStyle = p.color; ctx.lineWidth = (p.lw || 3) * k; ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0, p.size), 0, 6.28); ctx.stroke(); }
    else if (p.type === 'sq') { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + p.life * 8); ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.restore(); }
    else if (p.type === 't') { ctx.font = `900 ${p.size}px "Trebuchet MS",sans-serif`; ctx.textAlign = 'center'; ctx.lineWidth = 4; ctx.strokeStyle = '#1a0f3a'; ctx.strokeText(p.text, p.x, p.y); ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y); }
  }
  ctx.globalAlpha = 1;
}
