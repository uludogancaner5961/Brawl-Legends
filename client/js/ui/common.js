import { esc } from '../api.js';
import { sfx } from '../audio.js';
import { drawPortrait } from '../game/player.js';
const { C, CH } = window.BL;
export { esc };
export function $(s, r = document) { return r.querySelector(s); }
export function $$(s, r = document) { return [...r.querySelectorAll(s)]; }
export function toast(msg, kind = '', ms = 3200, action) {
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.innerHTML = `<span>${esc(msg)}</span>`;
  if (action) { const b = document.createElement('button'); b.className = 'btn btn-sm btn-green'; b.textContent = action.label; b.onclick = () => { action.fn(); el.remove(); }; el.appendChild(b); }
  $('#toasts').appendChild(el); if (kind === 'err') sfx('error');
  setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 320); }, ms);
}
const stack = [];
export function modal(title, html, cls = '') {
  const root = $('#modal-root'); const el = document.createElement('div'); el.className = 'modal';
  el.innerHTML = `<div class="modal-card ${cls}"><div class="modal-head"><h2>${title}</h2><button class="x-btn">✕</button></div><div class="modal-body">${html}</div></div>`;
  root.appendChild(el); sfx('open');
  const m = { el, body: $('.modal-body', el), onClose: null, close() { if (!el.isConnected) return; el.remove(); const i = stack.indexOf(m); if (i >= 0) stack.splice(i, 1); sfx('back'); m.onClose && m.onClose(); } };
  $('.x-btn', el).onclick = () => m.close(); el.addEventListener('pointerdown', e => { if (e.target === el) m.close(); });
  stack.push(m); return m;
}
export function closeAllModals() { [...stack].forEach(m => m.close()); }
export function topModal() { return stack[stack.length - 1]; }
window.addEventListener('keydown', e => { if (e.key === 'Escape' && stack.length) stack[stack.length - 1].close(); });
document.addEventListener('pointerdown', e => { if (e.target.closest && e.target.closest('button')) sfx('click'); }, true);

const pcache = {};
export function portraitURL(bid, size = 120, colors) {
  const k = bid + size + (colors || ''); if (pcache[k]) return pcache[k];
  const cv = document.createElement('canvas'); cv.width = cv.height = size; drawPortrait(cv, bid, { colors, zoom: 2.15 }); return (pcache[k] = cv.toDataURL());
}
export function avatarHTML(av, cls = 'avatar') {
  if (av && av.startsWith('char:') && CH.byId[av.slice(5)]) return `<img class="${cls}" src="${portraitURL(av.slice(5), 64)}">`;
  return `<div class="${cls}">${esc(av && av.startsWith('icon:') ? av.slice(5) : '⭐')}</div>`;
}
export function leagueBadge(tr) { const l = C.leagueFor(tr); return `<span class="league-badge" style="background:${l.color}">${l.name}</span>`; }
export const num = n => Number(n || 0).toLocaleString('tr-TR');
export function rarityTag(r) { const x = C.RARITIES[r]; return `<span class="rarity" style="background:${x.color}">${x.name}</span>`; }
export const priceHTML = p => Object.entries(p || {}).map(([k, v]) => `<span class="price">${k === 'gold' ? '🪙' : '💎'} ${num(v)}</span>`).join(' ') || 'Ücretsiz';

/* ---- Kozmetik görünümü: isim efekti, çerçeve, savaş kartı ---- */
const COSM = () => window.BL.COS;
export function nameHTML(name, style) {
  const d = style && style.fx && COSM().byId[style.fx];
  return d ? `<span class="${d.css}" data-text="${esc(name)}">${esc(name)}</span>` : esc(name);
}
export function frameClass(style) { const d = style && style.frame && COSM().byId[style.frame]; return d ? d.css : ''; }
/** Savaş kartı: isim, profil resmi, kupa, seçili karakter, seviye, unvan (lig), klan, rozet. */
export function battleCardHTML(p, extra = '') {
  const st = p.style || {}, cd = COSM().byId[st.card] || COSM().byId['card:basic'], bd = st.badge && COSM().byId[st.badge];
  const lg = C.leagueFor(p.trophies || 0);
  return `<div class="bcard ${cd.css} ${extra}"><div class="bc-bg"></div><div class="bc-av ${frameClass(st)}">${p.bid ? `<img class="avatar" src="${portraitURL(p.bid, 72, p.colors)}">` : avatarHTML(p.avatar)}</div>
    <div class="bc-info"><div class="bc-name">${nameHTML(p.name || p.username, st)}${bd ? ` <span title="${esc(bd.name)}">${bd.emoji}</span>` : ''}</div>
    <div class="bc-sub">${p.clan ? `<b>[${esc(p.clan)}]</b> ` : ''}Sv.${p.level || 1} · <span style="color:${lg.color}">${lg.name}</span></div><div class="bc-tr">🏆 ${num(p.trophies)}</div></div></div>`;
}
