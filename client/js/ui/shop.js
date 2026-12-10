import { api } from '../api.js';
import { S, setUser } from '../state.js';
import { modal, esc, portraitURL, num, priceHTML, toast, rarityTag } from './common.js';
import { sfx } from '../audio.js';
const { C, CH } = window.BL;

export async function openShop(startTab) {
  const m = modal('Mağaza', '<div class="spinner"></div>', 'wide');
  let tab = startTab || 'daily';
  const load = async () => {
    let d; try { d = await api('/economy/shop'); } catch (e) { toast(e.message, 'err'); return m.close(); }
    const left = Math.max(0, new Date(d.resetsAt) - Date.now()), hh = Math.floor(left / 3600000), mm = Math.floor(left % 3600000 / 60000);
    const u = S.user;
    const pic = o => o.type === 'skin' || o.type === 'char' ? `<img src="${portraitURL(o.charId, 84, o.colors)}">` : (o.emoji || o.icon || '🎁');
    const card = (o, cls = '') => `<div class="card offer ${cls}">${o.tag ? `<span class="tag">${esc(o.tag)}</span>` : ''}<div class="pic">${pic(o)}</div><div>${esc(o.name)}</div>${o.rarity ? rarityTag(o.rarity) : ''}${o.owned ? '<span class="chip">✔ Sahipsin</span>' : `<button class="btn btn-sm btn-green" data-sku="${esc(o.sku)}">${priceHTML(o.price)}</button>`}</div>`;
    const tabs = [['daily', '🔥 Günün Fırsatları'], ['boxes', '🎁 Kutular'], ['chars', '🦸 Karakterler'], ['gold', '🪙 Altın & Elmas'], ['icons', '⭐ İkonlar']];
    let body = '';
    if (tab === 'daily') body = `<div class="row wrap"><button class="btn btn-play" id="gift" ${d.giftAvailable ? '' : 'disabled'}>🎁 Günlük Hediye (🪙${d.gift.gold} + 💎${d.gift.gems})</button><span class="muted">Teklifler ${hh}s ${mm}dk sonra yenilenir</span></div><h3 class="sec">Günün Görünümleri</h3><div class="shop-grid">${d.daily.map(o => card(o, 'deal')).join('')}</div>`;
    if (tab === 'boxes') body = `<div class="shop-grid">${d.fixed.filter(o => o.type === 'box').map(o => card(o)).join('')}</div><p class="muted" style="font-size:12px">Kutuların içeriği ve kazanma oranları için <b>Kutular</b> menüsüne bak. Sahip olduğun kutular: ${Object.values(C.BOXES).map(b => `${b.icon} ${u.chests[b.id] || 0}`).join(' · ')}</p><button class="btn btn-blue" id="gobox">Kutularımı Aç</button>`;
    if (tab === 'chars') body = d.characters.length ? `<p class="muted">Karakterleri doğrudan satın alabilirsin; fiyatlar nadirliğe göre belirlenir. Yaygın karakterler ücretsizdir.</p><div class="shop-grid">${d.characters.sort((a, b) => C.RARITY_ORDER.indexOf(a.rarity) - C.RARITY_ORDER.indexOf(b.rarity)).map(o => card(o)).join('')}</div>` : '<p>🎉 Tüm karakterlere sahipsin!</p>';
    if (tab === 'gold') body = `<h3 class="sec">Altın Paketleri (elmasla)</h3><div class="shop-grid">${d.fixed.filter(o => o.type === 'gold').map(o => card(o)).join('')}</div><h3 class="sec">Elmas → Altın (1💎 = ${d.gemToGold}🪙)</h3><div class="row"><input id="ex" type="number" min="1" max="1000" value="5" style="width:100px"><button class="btn btn-blue" id="exb">Çevir</button></div><p class="muted" style="font-size:12px">Not: Bu sürümde gerçek para ile satın alma yoktur. Elmaslar hoş geldin hediyesi, Kupa Yolu, görevler, kutular ve günlük hediyeden kazanılır.</p>`;
    if (tab === 'icons') body = `<div class="shop-grid">${d.icons.filter(i => i.price).map(i => card({ sku: i.id, name: 'İkon ' + i.emoji, price: i.price, owned: i.owned, emoji: i.emoji })).join('')}</div>`;
    m.body.innerHTML = `<div class="row wrap" style="margin-bottom:6px"><span class="chip">🪙 ${num(u.gold)}</span><span class="chip">💎 ${num(u.gems)}</span></div><div class="mtabs">${tabs.map(([k, n]) => `<button class="mtab ${k === tab ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}</div>${body}`;
    m.body.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; load(); });
    m.body.querySelectorAll('[data-sku]').forEach(b => b.onclick = async () => {
      b.disabled = true;
      try { const sku = b.dataset.sku; const r = await api('/economy/shop/buy', { sku }); setUser(r.user); sfx('coin'); toast('Satın alındı!', 'ok'); if (r.result && r.result.unlocked) { sfx('reveal_epic'); toast(CH.byId[r.result.unlocked].name + ' kilidi açıldı!', 'ok'); } load(); }
      catch (e) { toast(e.message, 'err'); b.disabled = false; }
    });
    const g = m.body.querySelector('#gift'); if (g) g.onclick = async () => { try { const r = await api('/economy/shop/daily-gift', {}); setUser(r.user); sfx('coin'); toast('Günlük hediye alındı!', 'ok'); load(); } catch (e) { toast(e.message, 'err'); } };
    const ex = m.body.querySelector('#exb'); if (ex) ex.onclick = async () => { try { const r = await api('/economy/shop/exchange', { gems: +m.body.querySelector('#ex').value }); setUser(r.user); sfx('coin'); toast('Çevrildi!', 'ok'); load(); } catch (e) { toast(e.message, 'err'); } };
    const gb = m.body.querySelector('#gobox'); if (gb) gb.onclick = () => { m.close(); window.BL.panels.chests(); };
  };
  load();
}

export async function openQuests() {
  const m = modal('Görevler', '<div class="spinner"></div>');
  try {
    const { quests } = await api('/economy/quests');
    const rw = r => [r.gold && `🪙${r.gold}`, r.gems && `💎${r.gems}`, r.power && `⚡${r.power}`, r.chest && `🎁 ${C.BOXES[r.chest].name}`].filter(Boolean).join(' ');
    const part = (p, title) => `<h3 class="sec">${title}</h3>` + quests.filter(q => q.period === p).map(q => `<div class="card quest ${q.done ? 'done' : ''}" style="margin-bottom:8px"><div class="qi">${q.done ? '✅' : q.type === 'ball_goals' ? '⚽' : q.type === 'win_matches' ? '🏆' : q.type === 'kills' ? '☠️' : q.type === 'deal_damage' ? '💥' : '🎮'}</div><div class="grow"><b>${esc(q.desc)}</b><div class="bar y" style="margin-top:4px"><i style="width:${q.progress / q.target * 100}%"></i></div><small class="muted">${num(q.progress)} / ${num(q.target)} · Yenilenme: ${new Date(q.expiresAt).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' })}</small></div><div class="chip">${rw(q.reward || {})}</div></div>`).join('');
    m.body.innerHTML = part('daily', '📅 Günlük Görevler') + part('weekly', '🗓️ Haftalık Görevler') + '<p class="muted" style="font-size:12px">Görev tamamlanınca ödül otomatik olarak hesabına eklenir.</p>';
  } catch (e) { m.body.textContent = e.message; }
}
