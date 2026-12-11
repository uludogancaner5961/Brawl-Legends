/* Ödül açılış ekranı: kartlar sırayla çevrilir, nadirliğe göre renk/ses/konfeti. Yalnızca sunucudan gelen sonucu gösterir. */
import { sfx } from '../audio.js';
import { esc, portraitURL, num } from './common.js';
const { C, CH } = window.BL;

const GOLDEN = { common: '#9aa8c4', rare: '#4cc9f0', superrare: '#3ddc84', epic: '#c86bff', legendary: '#ffb02e', mythic: '#ff4f7a' };
export function describeReward(r) {
  switch (r.kind) {
    case 'gold': return { icon: '🪙', title: `+${num(r.amount)} Altın`, sub: r.note || '', rarity: 'common' };
    case 'gems': return { icon: '💎', title: `+${num(r.amount)} Elmas`, sub: r.note || '', rarity: r.amount >= 100 ? 'epic' : 'rare' };
    case 'power': return { icon: '⚡', title: `+${num(r.amount)} Geliştirme Puanı`, sub: '', rarity: 'common' };
    case 'box': { const b = C.BOXES[r.id]; return { icon: b.icon, title: `${r.amount > 1 ? r.amount + '× ' : ''}${b.name}`, sub: 'Kutular menüsünden aç', rarity: r.id === 'legend' ? 'legendary' : r.id === 'big' ? 'epic' : 'rare' }; }
    case 'skin': { const s = CH.skinById[r.id]; return { img: portraitURL(s.charId, 120, s.colors), title: s.name, sub: 'Yeni görünüm · ' + CH.byId[s.charId].name, rarity: 'epic' }; }
    case 'char': { const c = CH.byId[r.id]; return { img: portraitURL(r.id, 120), title: c.name, sub: 'YENİ KARAKTER! · ' + C.RARITIES[c.rarity].name, rarity: c.rarity, big: true }; }
    case 'dupe': { const c = CH.byId[r.id]; return { img: portraitURL(r.id, 120), title: `+${num(r.amount)} Altın`, sub: `${c.name} zaten sende — altına çevrildi`, rarity: 'common' }; }
    case 'icon': return { icon: r.id.slice(5), title: 'Profil İkonu', sub: 'Yeni ikon', rarity: 'epic' };
    case 'cos': { const d = window.BL.COS.byId[r.id]; return { icon: d ? (d.emoji || ({ frame: '🖼️', card: '🃏', emoji: '😎', fx: '🌈', badge: '🏅' }[window.BL.COS.KIND(r.id)])) : '🎁', title: d ? d.name : 'Kozmetik', sub: 'Yeni kozmetik · Profil > Görünüm', rarity: d && d.rarity || 'epic' }; }
    default: return { icon: '🎁', title: 'Ödül', sub: '', rarity: 'common' };
  }
}
export function confetti(host, n = 60, colors = ['#ffc928', '#ff4fa3', '#4cc9f0', '#3ddc84', '#c86bff']) {
  for (let i = 0; i < n; i++) {
    const e = document.createElement('i'); e.className = 'confetti';
    e.style.cssText = `left:${Math.random() * 100}%;background:${colors[i % colors.length]};animation-delay:${Math.random() * .5}s;animation-duration:${1.6 + Math.random() * 1.6}s;transform:rotate(${Math.random() * 360}deg)`;
    host.appendChild(e); setTimeout(() => e.remove(), 3800);
  }
}
/** rewards: sunucu ödül dizisi. opts: {title, icon, onDone} */
export function showRewards(rewards, opts = {}) {
  const root = document.getElementById('modal-root');
  const el = document.createElement('div'); el.className = 'reward-screen';
  const items = rewards.map(describeReward);
  el.innerHTML = `<div class="rs-title">${esc(opts.title || 'Ödüller')}</div><div class="rs-cards">${items.map((d, i) => `<div class="rs-card r-${d.rarity} ${d.big ? 'big' : ''}" data-i="${i}" style="--rc:${GOLDEN[d.rarity]};animation-delay:${.35 + i * .45}s"><div class="rs-in"><div class="rs-pic">${d.img ? `<img src="${d.img}">` : d.icon}</div><b>${esc(d.title)}</b><small>${esc(d.sub)}</small></div></div>`).join('')}</div><button class="btn btn-play rs-ok hidden">TAMAM</button>`;
  root.appendChild(el);
  const ok = el.querySelector('.rs-ok'); let done = false;
  const finish = () => { if (done) return; done = true; el.remove(); opts.onDone && opts.onDone(); };
  ok.onclick = finish;
  const rank = d => C.RARITY_ORDER.indexOf(d.rarity);
  items.forEach((d, i) => setTimeout(() => {
    if (done) return;
    const r = rank(d); sfx(r >= 5 || r === 4 ? 'reveal_legend' : r >= 3 ? 'reveal_epic' : 'reveal');
    el.querySelector(`[data-i="${i}"]`).classList.add('shown');
    if (r >= 3) confetti(el, r >= 4 ? 90 : 40, [GOLDEN[d.rarity], '#fff', '#ffc928']);
  }, 450 + i * 450));
  setTimeout(() => ok.classList.remove('hidden'), 700 + items.length * 450);
  el.addEventListener('pointerdown', e => { if (e.target === el && !ok.classList.contains('hidden')) finish(); });
  return { close: finish };
}

/** Geçiş/kozmetik hücreleri için kısa ödül etiketi ({t,v,n} biçimi). */
export function passLabel(r) {
  const COS = window.BL.COS;
  switch (r.t) {
    case 'gold': return { icon: '🪙', text: num(r.v) };
    case 'gems': return { icon: '💎', text: num(r.v) };
    case 'power': return { icon: '⚡', text: num(r.v) };
    case 'box': return { icon: C.BOXES[r.v].icon, text: (r.n > 1 ? r.n + '× ' : '') + C.BOXES[r.v].name.replace(' Kutu', ''), img: null };
    case 'skin': { const sk = CH.skinById[r.v]; return { icon: '🎭', text: sk ? sk.name : 'Kostüm', img: sk ? portraitURL(sk.charId, 56, sk.colors) : null }; }
    case 'char': return { icon: '🦸', text: CH.byId[r.v].name, img: portraitURL(r.v, 56) };
    case 'icon': return { icon: r.v.slice(5), text: 'İkon' };
    case 'cos': { const d = COS.byId[r.v]; return { icon: ({ frame: '🖼️', card: '🃏', emoji: '😎', fx: '🌈', badge: (d && d.emoji) || '🏅' })[COS.KIND(r.v)], text: d ? d.name.replace(' (Efsane)', '').replace(' (Plus)', '') : r.v }; }
  }
  return { icon: '🎁', text: '?' };
}
