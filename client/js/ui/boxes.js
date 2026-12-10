import { api } from '../api.js';
import { S, setUser } from '../state.js';
import { modal, esc, num, priceHTML, toast, rarityTag } from './common.js';
import { sfx } from '../audio.js';
import { showRewards, confetti } from './rewards.js';
const { C } = window.BL;

export async function openBoxes() {
  const m = modal('Kutular', '<div class="spinner"></div>');
  let info; try { info = (await api('/economy/boxes')).boxes; } catch (e) { toast(e.message, 'err'); return m.close(); }
  const showOdds = new Set(); let busy = false;
  const render = () => {
    const u = S.user;
    m.body.innerHTML = `<div class="box-grid">${info.map(b => {
      const own = u.chests[b.id] || 0;
      return `<div class="card box-card" style="--bc:${b.color}"><div class="box-ico" data-ico="${b.id}">${b.icon}</div><b style="font-size:18px">${esc(b.name)}</b><div class="chip">Sahip: ${num(own)} · ${b.rolls} ödül</div>
        <button class="btn btn-play" data-open="${b.id}" ${own > 0 && !busy ? '' : 'disabled'}>AÇ</button>
        <button class="btn btn-sm btn-green" data-buy="box_${b.id}">Satın al ${priceHTML(b.price)}</button>
        <button class="btn btn-sm btn-ghost" data-odds="${b.id}">${showOdds.has(b.id) ? 'Oranları gizle' : '📊 Kazanma oranları'}</button>
        ${showOdds.has(b.id) ? `<table class="odds"><tr><td colspan="2"><b>Her ödül çekilişinde:</b></td></tr>${b.categories.map(c => `<tr><td>${{ gold: '🪙 Altın', power: '⚡ Geliştirme puanı', gems: '💎 Elmas', skin: '🎨 Kostüm', char: '🦸 Karakter' }[c.kind]}${c.min ? ` (${c.min}-${c.max})` : ''}</td><td>%${c.pct}</td></tr>`).join('')}<tr><td colspan="2"><b>Karakter çıkarsa nadirlik:</b></td></tr>${b.rarities.filter(r => r.pct > 0).map(r => `<tr><td>${esc(r.name)} <small>(${r.count} karakter)</small></td><td>%${r.pct}</td></tr>`).join('')}<tr><td colspan="2" class="muted">${esc(b.dupeNote)}</td></tr></table>` : ''}</div>`;
    }).join('')}</div><p class="muted" style="font-size:12px">Ödüller sunucuda rastgele belirlenir; istemci sonucu etkileyemez. Maç kazanınca kutu düşebilir. Kupa Yolu'ndan da kutu kazanırsın.</p>`;
    m.body.querySelectorAll('[data-odds]').forEach(b => b.onclick = () => { const k = b.dataset.odds; showOdds.has(k) ? showOdds.delete(k) : showOdds.add(k); render(); });
    m.body.querySelectorAll('[data-buy]').forEach(b => b.onclick = async () => { try { const r = await api('/economy/shop/buy', { sku: b.dataset.buy }); setUser(r.user); sfx('coin'); toast('Kutu satın alındı!', 'ok'); render(); } catch (e) { toast(e.message, 'err'); } });
    m.body.querySelectorAll('[data-open]').forEach(b => b.onclick = () => openOne(b.dataset.open));
  };
  async function openOne(id) {
    if (busy) return; busy = true;
    const ico = m.body.querySelector(`[data-ico="${id}"]`); ico.classList.add('shake'); sfx('rumble');
    m.body.querySelectorAll('button').forEach(x => x.disabled = true);
    try {
      const [r] = await Promise.all([api('/economy/boxes/open', { type: id }), new Promise(r => setTimeout(r, 1300))]);
      ico.classList.remove('shake'); ico.classList.add('burst'); sfx('flash');
      const f = document.createElement('div'); f.className = 'flash'; document.body.appendChild(f); setTimeout(() => f.remove(), 700);
      setUser(r.user);
      setTimeout(() => { busy = false; showRewards(r.rewards, { title: info.find(x => x.id === id).name + ' açıldı!', onDone: render }); }, 450);
    } catch (e) { busy = false; toast(e.message, 'err'); render(); }
  }
  render();
}
