import { api } from '../api.js';
import { S, setUser } from '../state.js';
import { modal, esc, num, toast, portraitURL } from './common.js';
import { sfx } from '../audio.js';
import { showRewards, passLabel } from './rewards.js';
const { C, CH } = window.BL;

/** Efsane Geçişi: 30 kademe; Ücretsiz / Efsane (169💎) / Efsane Plus (259💎) kolları. Tüm kural kontrolü sunucudadır. */
export async function openPass() {
  const m = modal('Efsane Geçişi', '<div class="spinner"></div>', 'wide pass-modal');
  let timer = null, skew = 0;
  const load = async (scrollTo) => {
    let d; try { d = await api('/pass'); } catch (e) { toast(e.message, 'err'); return m.close(); }
    skew = d.serverNow - Date.now(); const p = d.pass, se = p.season;
    const left = () => Math.max(0, p.season.endsAt - (Date.now() + skew)), fmt = ms => `${Math.floor(ms / 86400000)}g ${Math.floor(ms % 86400000 / 3600000)}s ${Math.floor(ms % 3600000 / 60000)}dk`;
    const lvlName = ['Ücretsiz', 'Efsane', 'Efsane Plus'][p.level];
    const cell = (row, track, t) => {
      const reached = t.tier <= p.tier, has = track === 'free' || (track === 'legend' && p.level >= 1) || (track === 'plus' && p.level >= 2);
      const got = p.claimed[track].includes(t.tier), can = reached && has && !got;
      return `<div class="pc ${track} ${got ? 'got' : ''} ${can ? 'can' : ''} ${has ? '' : 'locked'}" ${can ? `data-claim="${track}:${t.tier}"` : ''}>${row.map(r => { const l = passLabel(r); return `<div class="pr">${l.img ? `<img src="${l.img}">` : `<span class="pi">${l.icon}</span>`}<small>${esc(l.text)}</small></div>`; }).join('')}${got ? '<i class="ck">✔</i>' : !has ? '<i class="lk">🔒</i>' : ''}</div>`;
    };
    const cols = p.tiers.map(t => `<div class="pcol ${t.tier <= p.tier ? 'reach' : ''}"><div class="pt ${t.tier === p.tier ? 'cur' : ''}">${t.tier}</div>${cell(t.plus, 'plus', t)}${cell(t.legend, 'legend', t)}${cell(t.free, 'free', t)}</div>`).join('');
    const ch = se.charId ? CH.byId[se.charId] : null;
    m.body.innerHTML = `<div class="pass-head" style="--c1:${se.color};--c2:${se.color2}"><div><div class="pass-title">${se.emoji} ${esc(se.name)}</div><div class="muted">Sezon ${se.n} · bitmesine <b id="pass-cd">${fmt(left())}</b> · Seviyen: <b>${lvlName}</b></div></div>
      ${ch ? `<div class="pass-char"><img src="${portraitURL(ch.id, 84)}"><small>${esc(ch.name)}<br>Kademe ${se.charTier} (Efsane)</small></div>` : ''}</div>
      <div class="pass-prog"><div class="row" style="justify-content:space-between"><b>Kademe ${p.tier}/30</b><small>${p.tier >= 30 ? 'Tamamlandı!' : `${p.into}/${p.tierXp} XP`} · toplam ${num(p.xp)} XP</small></div><div class="bar y"><i style="width:${p.tier >= 30 ? 100 : p.into / p.tierXp * 100}%"></i></div><small class="muted">XP: maç oynayarak (kazanma/kupa), görev ve karakter görevi tamamlayarak kazanılır.</small></div>
      <div class="row wrap" style="margin:8px 0">${p.level < 1 ? `<button class="btn btn-green grow" data-buy="legend">⭐ Efsane Geçişi · 💎${p.price.legend}</button>` : ''}${p.level < 2 ? `<button class="btn btn-play grow" data-buy="plus">👑 Efsane Plus · 💎${p.level === 1 ? p.price.plus - p.price.legend : p.price.plus}${p.level === 1 ? ' (fark)' : ''}</button>` : ''}<button class="btn btn-blue" id="pass-all">Hepsini Al</button><span class="chip">💎 ${num(S.user.gems)}</span></div>
      <div class="pass-grid"><div class="plabels"><div class="pt">&nbsp;</div><div class="pl plus">👑 Plus</div><div class="pl legend">⭐ Efsane</div><div class="pl free">Ücretsiz</div></div><div class="pscroll" id="pscroll">${cols}</div></div>
      <small class="muted">Efsane: her kademede premium ödül, çerçeve, kart, emoji, RGB isim, özel görünüm ve Sezon karakteri. Plus: Efsane'nin tüm ödülleri + ilk 5 kademe otomatik açılır + ek ödüller, gelişmiş RGB isim ve Plus kart/çerçeve. Sezon bitince ilerleme arşivlenir; alınmamış ödüller yeni sezona taşınmaz.</small>`;
    const sc = m.body.querySelector('#pscroll'); sc.scrollLeft = scrollTo != null ? scrollTo : Math.max(0, (p.tier - 2) * 86);
    m.body.querySelectorAll('[data-buy]').forEach(b => b.onclick = async () => { b.disabled = true; try { const r = await api('/pass/buy', { which: b.dataset.buy }); setUser(r.user); sfx('reveal_legend'); toast(b.dataset.buy === 'plus' ? 'Efsane Plus aktif! İlk 5 kademe açıldı.' : 'Efsane Geçişi aktif!', 'ok'); load(); } catch (e) { toast(e.message, 'err'); b.disabled = false; } });
    m.body.querySelectorAll('[data-claim]').forEach(c => c.onclick = async () => { const [track, tier] = c.dataset.claim.split(':'); try { const r = await api('/pass/claim', { track, tier: +tier }); setUser(r.user); sfx('claim'); const keep = sc.scrollLeft; showRewards(r.rewards, { title: 'KADEME ' + tier + ' ÖDÜLÜ!', onDone: () => load(keep) }); } catch (e) { toast(e.message, 'err'); load(); } });
    m.body.querySelector('#pass-all').onclick = async () => { try { const r = await api('/pass/claim-all', {}); setUser(r.user); sfx('claim'); showRewards(r.rewards, { title: 'GEÇİŞ ÖDÜLLERİ!', onDone: () => load() }); } catch (e) { toast(e.message, 'err'); } };
    clearInterval(timer); timer = setInterval(() => { const el = m.body.querySelector('#pass-cd'); if (!el) return clearInterval(timer); el.textContent = fmt(left()); }, 30000);
  };
  m.onClose = () => clearInterval(timer);
  load();
}
