import { api } from '../api.js';
import { S, setUser } from '../state.js';
import { modal, esc, portraitURL, num, priceHTML, toast } from './common.js';
import { sfx } from '../audio.js';
const { C, CH } = window.BL;

export async function openShop() {
  const m = modal('Mağaza', '<div class="spinner"></div>');
  const load = async () => {
    let d; try { d = await api('/economy/shop'); } catch (e) { toast(e.message, 'err'); return m.close(); }
    const left = Math.max(0, new Date(d.resetsAt) - Date.now()), hh = Math.floor(left / 3600000), mm = Math.floor(left % 3600000 / 60000);
    const pic = o => o.type === 'skin' ? `<img src="${portraitURL(o.charId, 84, o.colors)}">` : o.type === 'shards' ? `<img src="${portraitURL(o.charId, 84)}">` : (o.emoji || o.icon || '🎁');
    const card = o => `<div class="card offer"><div class="pic">${pic(o)}</div><div>${esc(o.name)}</div>${o.owned ? '<span class="chip">✔ Sahipsin</span>' : `<button class="btn btn-sm btn-green" data-sku="${esc(o.sku)}">${priceHTML(o.price)}</button>`}</div>`;
    m.body.innerHTML = `<div class="row wrap"><button class="btn btn-play" id="gift" ${d.giftAvailable ? '' : 'disabled'}>🎁 Günlük Hediye (🪙100 + 💎3)</button><span class="muted">Teklifler ${hh}s ${mm}dk sonra yenilenir</span></div>
      <h3 class="sec">Günün Teklifleri</h3><div class="shop-grid">${d.daily.map(card).join('')}</div>
      <h3 class="sec">Sandıklar & Altın</h3><div class="shop-grid">${d.fixed.map(card).join('')}</div>
      <h3 class="sec">Profil İkonları</h3><div class="shop-grid">${d.icons.filter(i => i.price).map(i => card({ sku: i.id, name: 'İkon ' + i.emoji, price: i.price, owned: i.owned, emoji: i.emoji })).join('')}</div>
      <h3 class="sec">Elmas → Altın (1💎 = ${C.GEM_TO_GOLD}🪙)</h3><div class="row"><input id="ex" type="number" min="1" max="1000" value="5" style="width:100px"><button class="btn btn-blue" id="exb">Çevir</button></div>
      <p class="muted" style="font-size:12px">Not: Bu sürümde gerçek para ile satın alma yoktur. Elmaslar görev, sandık ve günlük hediyeden kazanılır.</p>`;
    m.body.querySelectorAll('[data-sku]').forEach(b => b.onclick = async () => { try { const r = await api('/economy/shop/buy', { sku: b.dataset.sku }); setUser(r.user); sfx('coin'); toast('Satın alındı!', 'ok'); if (r.result && r.result.unlocked) toast(CH.byId[r.result.unlocked].name + ' kilidi açıldı!', 'ok'); load(); } catch (e) { toast(e.message, 'err'); } });
    const g = m.body.querySelector('#gift'); g.onclick = async () => { try { const r = await api('/economy/shop/daily-gift', {}); setUser(r.user); sfx('coin'); toast('Günlük hediye alındı!', 'ok'); load(); } catch (e) { toast(e.message, 'err'); } };
    m.body.querySelector('#exb').onclick = async () => { try { const r = await api('/economy/shop/exchange', { gems: +m.body.querySelector('#ex').value }); setUser(r.user); sfx('coin'); toast('Çevrildi!', 'ok'); } catch (e) { toast(e.message, 'err'); } };
  };
  load();
}

export function openChests() {
  const m = modal('Sandıklar', '');
  const render = (rewards) => {
    const u = S.user;
    m.body.innerHTML = `<div class="chest-grid">${Object.values(C.CHESTS).map(c => `<div class="card chest-card"><div class="chest-ico" style="color:${c.color}">${{ small: '📦', big: '🎁', legend: '👑' }[c.id]}</div><b>${c.name}</b><div class="chip">Sahip: ${u.chests[c.id] || 0}</div>
      <button class="btn btn-play" data-open="${c.id}" ${u.chests[c.id] > 0 ? '' : 'disabled'}>AÇ</button><button class="btn btn-sm btn-green" data-buy="chest_${c.id}">${priceHTML(c.price)}</button></div>`).join('')}</div>
      <p class="muted" style="font-size:12px">Maç kazanınca sandık düşebilir. Sandıklardan altın, geliştirme puanı ve karakter parçaları çıkar. İçerik sunucuda belirlenir.</p><div id="rw"></div>`;
    m.body.querySelectorAll('[data-open]').forEach(b => b.onclick = async () => {
      const ico = b.closest('.chest-card').querySelector('.chest-ico'); ico.classList.add('shake'); sfx('chest'); b.disabled = true;
      try { const [r] = await Promise.all([api('/economy/chests/open', { type: b.dataset.open }), new Promise(r => setTimeout(r, 900))]); setUser(r.user); render(r.rewards); sfx('win'); } catch (e) { toast(e.message, 'err'); render(); }
    });
    m.body.querySelectorAll('[data-buy]').forEach(b => b.onclick = async () => { try { const r = await api('/economy/shop/buy', { sku: b.dataset.buy }); setUser(r.user); sfx('coin'); render(); } catch (e) { toast(e.message, 'err'); } });
    if (rewards) m.body.querySelector('#rw').innerHTML = `<h3 class="sec">Kazandıkların</h3><div class="reward-list">${rewards.map((r, i) => {
      const t = r.kind === 'gold' ? `🪙 +${num(r.amount)} Altın` : r.kind === 'power' ? `⚡ +${num(r.amount)} Geliştirme Puanı` : r.kind === 'gems' ? `💎 +${r.amount} Elmas` : r.kind === 'shards' ? `🧩 ${CH.byId[r.charId].name} parçası +${r.amount} (${r.total}/${r.need})` : `🎉 ${CH.byId[r.charId].name} KİLİDİ AÇILDI!`;
      return `<div class="reward" style="animation-delay:${i * .15}s">${t}</div>`;
    }).join('')}</div>`;
  };
  render();
}

export async function openQuests() {
  const m = modal('Görevler', '<div class="spinner"></div>');
  try {
    const { quests } = await api('/economy/quests');
    const rw = r => [r.gold && `🪙${r.gold}`, r.gems && `💎${r.gems}`, r.power && `⚡${r.power}`, r.chest && `🎁 ${C.CHESTS[r.chest].name}`].filter(Boolean).join(' ');
    const part = (p, title) => `<h3 class="sec">${title}</h3>` + quests.filter(q => q.period === p).map(q => `<div class="card quest ${q.done ? 'done' : ''}" style="margin-bottom:8px"><div class="qi">${q.done ? '✅' : q.type === 'ball_goals' ? '⚽' : q.type === 'win_matches' ? '🏆' : q.type === 'kills' ? '☠️' : q.type === 'deal_damage' ? '💥' : '🎮'}</div><div class="grow"><b>${esc(q.desc)}</b><div class="bar y" style="margin-top:4px"><i style="width:${q.progress / q.target * 100}%"></i></div><small class="muted">${num(q.progress)} / ${num(q.target)} · Yenilenme: ${new Date(q.expiresAt).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })}</small></div><div class="chip">${rw(q.reward || {})}</div></div>`).join('');
    m.body.innerHTML = part('daily', '📅 Günlük Görevler') + part('weekly', '🗓️ Haftalık Görevler') + '<p class="muted" style="font-size:12px">Görev tamamlanınca ödül otomatik olarak hesabına eklenir.</p>';
  } catch (e) { m.body.textContent = e.message; }
}
