import { api } from '../api.js';
import { S, setUser } from '../state.js';
import { openCharQuests } from './cquests.js';
import { modal, esc, portraitURL, rarityTag, num, toast, priceHTML } from './common.js';
import { sfx } from '../audio.js';
const { C, CH } = window.BL;
const bar = (v, max, cls = '') => `<div class="bar ${cls}"><i style="width:${Math.min(100, v / max * 100)}%"></i></div>`;

const require_tier = ch => (window.BL.PASS.seasonAt().charId === ch.id ? window.BL.PASS.seasonAt().charTier : (window.BL.PASS.SEASONS.find(x => x.charId === ch.id) || {}).charTier || '?');
export async function openCharacters(onSelect) {
  const m = modal('Karakterler', '<div class="spinner"></div>', 'wide');
  const flt = { cls: '', rar: '', own: '' };
  let info; try { info = (await api('/profile/brawlers')).brawlers; } catch (e) { toast(e.message, 'err'); return m.close(); }
  let sel = S.user.selectedBrawler;
  const render = () => {
    const u = S.user, own = u.brawlers.find(b => b.id === sel), ch = CH.byId[sel], inf = info.find(i => i.id === sel);
    const lvl = own ? own.level : 1, st = CH.stats(sel, lvl), at = ch.attack, sp = ch.super;
    const dmg = Math.round((at.dmg || 0) * (at.count || 1) * st.dmgMul);
    const upG = own && own.level < C.MAX_LEVEL ? C.UPGRADE_GOLD[own.level - 1] : 0, upP = own && own.level < C.MAX_LEVEL ? C.UPGRADE_POWER[own.level - 1] : 0;
    const skins = CH.SKINS.filter(s => s.charId === sel && (!s.passOnly || S.user.ownedSkins.includes(s.id)));
    const classes = [...new Set(CH.CHARACTERS.map(c => c.cls))];
    const list = CH.CHARACTERS.filter(c => (!flt.cls || c.cls === flt.cls) && (!flt.rar || c.rarity === flt.rar) && (!flt.own || (flt.own === 'own') === !!u.brawlers.find(b => b.id === c.id)));
    const priceTxt = p => (p && (p.gold || p.gems)) ? priceHTML(p) : 'ÜCRETSİZ';
    const canPay = p => !p || ((p.gold || 0) <= u.gold && (p.gems || 0) <= u.gems);
    m.body.innerHTML = `<div class="ch-layout"><div><div class="ch-filters"><select id="f-cls"><option value="">Tüm sınıflar</option>${classes.map(c => `<option ${flt.cls === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><select id="f-rar"><option value="">Tüm nadirlikler</option>${C.RARITY_ORDER.map(r => `<option value="${r}" ${flt.rar === r ? 'selected' : ''}>${C.RARITIES[r].name}</option>`).join('')}</select><select id="f-own"><option value="">Hepsi</option><option value="own" ${flt.own === 'own' ? 'selected' : ''}>Sahip olduklarım</option><option value="lock" ${flt.own === 'lock' ? 'selected' : ''}>Kilitliler</option></select><span class="chip">${u.brawlers.length}/${CH.CHARACTERS.length}</span></div><div class="ch-grid">${list.map(c => {
      const o = u.brawlers.find(b => b.id === c.id), ip = info.find(i => i.id === c.id);
      return `<div class="ch-card ${c.id === sel ? 'sel' : ''} ${o ? '' : 'locked'} ${CH.CHARACTERS.indexOf(c) >= 12 ? 'new' : ''}" data-id="${c.id}" style="border-color:${C.RARITIES[c.rarity].color}"><img src="${portraitURL(c.id, 96)}" style="width:100%;border-radius:10px;display:block">${o ? `<div class="lv">Sv ${o.level}</div>` : '<div class="lock">🔒</div>'}${!o && ip && ip.price ? `<div class="pr">${(ip.price.gold || ip.price.gems) ? (ip.price.gold ? '🪙' + num(ip.price.gold) : '💎' + num(ip.price.gems)) : 'ÜCRETSİZ'}</div>` : ''}${esc(c.name)}</div>`;
    }).join('') || '<p class="muted">Bu filtreye uyan karakter yok.</p>'}</div></div>
    <div class="ch-detail"><div class="row"><img src="${portraitURL(sel, 120)}" style="width:110px;border-radius:14px;border:3px solid ${C.RARITIES[ch.rarity].color}"><div class="col"><div style="font-size:26px;font-weight:900;font-style:italic">${esc(ch.name)}</div><div>${rarityTag(ch.rarity)} <span class="chip">${esc(ch.cls)}</span></div><div class="muted" style="font-size:13px">${esc(ch.desc)}</div>${own ? `<div class="chip">🏆 ${own.trophies} · Seviye ${own.level}</div>` : ''}</div></div>
      <div class="card col" style="gap:6px"><div class="stat-row"><span>❤️ Can</span>${bar(st.hp, 14000)}<b>${num(st.hp)}</b></div><div class="stat-row"><span>👟 Hız</span>${bar(ch.speed, 260, 'b')}<b>${ch.speed}</b></div><div class="stat-row"><span>💥 Hasar</span>${bar(dmg, 2200, 'r')}<b>${num(dmg)}</b></div><div class="stat-row"><span>🎯 Menzil</span>${bar(at.range, 700, 'y')}<b>${at.range}</b></div><div class="stat-row"><span>⏱ Bekleme</span>${bar(1500 - at.cd, 1200, 'y')}<b>${(at.cd / 1000).toFixed(2)}s</b></div></div>
      <div class="card"><b>Saldırı:</b> <span class="muted">${{ shot: 'Mermi', melee: 'Yakın dövüş', lob: 'Havan' }[at.type]}${at.heal ? ' · Dostları iyileştirir' : ''}${at.pierce ? ' · Delici' : ''}${at.slow ? ' · Yavaşlatır' : ''}${at.stun ? ' · Sersemletir' : ''}</span><br><b>★ Süper - ${esc(sp.name)}:</b> <span class="muted">${esc(sp.desc)}</span></div>
      ${own ? `<div class="row wrap"><button class="btn btn-green grow" data-act="select" ${sel === u.selectedBrawler ? 'disabled' : ''}>${sel === u.selectedBrawler ? '✔ Seçili' : 'SEÇ'}</button>
        <button class="btn btn-play grow" data-act="upgrade" ${own.level >= C.MAX_LEVEL ? 'disabled' : ''}>${own.level >= C.MAX_LEVEL ? 'MAKSİMUM SEVİYE' : `GELİŞTİR (Sv ${own.level + 1}) · 🪙${num(upG)} ⚡${num(upP)}`}</button></div>
        <button class="btn btn-blue" data-act="cq">🎯 Karakter Görevleri</button>
        <div class="muted" style="font-size:12px">Sahip olduğun: 🪙 ${num(u.gold)} · ⚡ ${num(u.power)}</div>
        <div><b>Görünümler</b><div class="skin-row" style="margin-top:6px"><div class="skin ${!u.selectedSkins[sel] ? 'sel' : ''}" data-skin="" style="background:linear-gradient(135deg,${ch.colors[0]},${ch.colors[1]});display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:900">Varsayılan</div>${skins.map(s => `<div class="skin ${u.ownedSkins.includes(s.id) ? '' : 'locked'} ${u.selectedSkins[sel] === s.id ? 'sel' : ''}" data-skin="${s.id}" title="${esc(s.name)}" style="background:linear-gradient(135deg,${s.colors[0]},${s.colors[1]})">${u.ownedSkins.includes(s.id) ? '' : '🔒'}</div>`).join('')}</div></div>`
      : ch.season ? `<div class="card"><b>🌟 Sezon karakteri</b> <span class="muted">Efsane Geçişi'nin ${require_tier(ch)}. kademesinde (Efsane/Plus) açılır.</span><button class="btn btn-play" data-act="pass" style="margin-top:8px">Geçişi Aç</button></div>` : `<div class="card"><b>🔒 Kilitli</b> <span class="muted">Bu karakteri satın alarak açabilirsin; kutulardan ve Kupa Yolu'ndan da çıkabilir.</span><div style="margin:10px 0">Fiyat: <b>${priceTxt(inf.price)}</b></div><button class="btn btn-green" data-act="unlock" ${canPay(inf.price) ? '' : 'disabled'}>${canPay(inf.price) ? 'SATIN AL & AÇ' : 'Yetersiz bakiye'}</button><div class="muted" style="font-size:12px;margin-top:6px">Bakiyen: 🪙 ${num(u.gold)} · 💎 ${num(u.gems)}</div></div>`}
    </div></div>`;
    m.body.querySelectorAll('.ch-card').forEach(c => c.onclick = () => { sel = c.dataset.id; render(); });
    [['f-cls', 'cls'], ['f-rar', 'rar'], ['f-own', 'own']].forEach(([id, k]) => { m.body.querySelector('#' + id).onchange = e => { flt[k] = e.target.value; render(); }; });
    m.body.querySelectorAll('[data-skin]').forEach(c => c.onclick = async () => { const sk = c.dataset.skin; if (sk && !u.ownedSkins.includes(sk)) return toast('Bu görünümü Mağaza\'dan satın al.', 'warn'); await act('/profile/skin', { charId: sel, skinId: sk || null }); });
    m.body.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
      const a = b.dataset.act;
      if (a === 'cq') return openCharQuests(sel);
      if (a === 'pass') { m.close(); return window.BL.panels.pass(); }
      if (a === 'select') { await act('/profile/brawlers/select', { id: sel }); onSelect && onSelect(); }
      if (a === 'upgrade') { await act('/profile/brawlers/upgrade', { id: sel }); sfx('win'); toast(ch.name + ' geliştirildi!', 'ok'); }
      if (a === 'unlock') { await act('/profile/brawlers/unlock', { id: sel }); sfx('reveal_epic'); toast(ch.name + ' kilidi açıldı!', 'ok'); }
    });
  };
  async function act(path, body) { try { const r = await api(path, body); setUser(r.user); info = (await api('/profile/brawlers')).brawlers; render(); onSelect && onSelect(); } catch (e) { toast(e.message, 'err'); } }
  render();
}
