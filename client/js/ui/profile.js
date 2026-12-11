import { api } from '../api.js';
import { S, setUser } from '../state.js';
import { modal, esc, avatarHTML, portraitURL, leagueBadge, num, toast, nameHTML, battleCardHTML, frameClass } from './common.js';
import { settings, saveSettings, sfx, applyMusic } from '../audio.js';
const { C, CH } = window.BL;
const MODE_NAME = Object.fromEntries(Object.values(C.MODES).map(m => [m.id, m.name]));

export async function openProfile(username) {
  const mine = !username || username.toLowerCase() === S.user.username.toLowerCase();
  const m = modal(mine ? 'Profilim' : 'Oyuncu Profili', '<div class="spinner"></div>', 'med');
  try {
    const u = mine ? S.user : (await api('/profile/user/' + encodeURIComponent(username))).user;
    const matches = mine ? (await api('/profile/matches')).matches : [];
    const total = (u.wins || 0) + (u.losses || 0), next = C.LEAGUES.find(l => l.min > u.trophies);
    m.body.innerHTML = `<div class="row wrap"><div style="font-size:60px">${avatarHTML(u.avatar, 'avatar').replace('class="avatar"', 'class="avatar" style="width:84px;height:84px;font-size:50px"')}</div><div class="col"><div style="font-size:28px;font-weight:900">${nameHTML(u.username, u.style)}</div><div>${leagueBadge(u.trophies)} <span class="chip">Seviye ${u.level}</span>${u.clan ? ` <span class="chip">🛡️ [${esc(u.clan.tag)}] ${esc(u.clan.name)}</span>` : ''}</div>
      <div class="chip">🏆 ${num(u.trophies)} kupa${next ? ` · ${next.name} için ${next.min - u.trophies} kupa kaldı` : ' · En üst lig!'}</div></div></div>
      ${mine ? `<div class="card" style="margin-top:10px"><div class="row wrap"><div class="chip">✅ ${u.wins} galibiyet</div><div class="chip">❌ ${u.losses} mağlubiyet</div><div class="chip">🤝 ${u.draws || 0} beraberlik</div><div class="chip">%${total ? Math.round(u.wins / total * 100) : 0} kazanma</div><div class="chip">☠ ${num(u.stats.kills)} öldürme</div><div class="chip">⚽ ${num(u.stats.goals)} gol</div></div></div>
      <div style="margin-top:10px">${battleCardHTML({ name: u.username, avatar: u.avatar, level: u.level, trophies: u.trophies, style: u.style, clan: u.clan && u.clan.tag })}</div>
      ${mine ? '<div id="cosm"></div>' : ''}
      <h3 class="sec">Profil Resmi</h3><div class="row wrap" id="avs">${u.ownedIcons.map(i => `<button class="avatar-pick" data-av="${esc(i)}">${avatarHTML(i)}</button>`).join('')}${u.brawlers.map(b => `<button class="avatar-pick" data-av="char:${b.id}">${avatarHTML('char:' + b.id)}</button>`).join('')}</div>` : ''}
      <h3 class="sec">Karakterler (${u.brawlers.length}/${CH.CHARACTERS.length})</h3><div class="row wrap">${u.brawlers.map(b => `<div class="card" style="text-align:center;padding:6px;width:86px"><img src="${portraitURL(b.id, 72)}" style="width:100%;border-radius:8px"><small><b>${esc(CH.byId[b.id].name)}</b><br>Sv${b.level} · 🏆${b.trophies}</small></div>`).join('')}</div>
      ${mine ? `<h3 class="sec">Son Maçlar</h3>${matches.length ? matches.map(x => `<div class="friend-row"><span>${x.result === 'win' ? '🏆' : x.result === 'draw' ? '🤝' : '💀'}</span><b>${MODE_NAME[x.mode] || x.mode}</b><span class="muted grow">${esc((CH.byId[x.brawler] || {}).name || '')}${x.score ? ` · ${x.score.A}-${x.score.B}` : ''}</span><span class="chip" style="color:${x.trophyDelta > 0 ? '#7dffb0' : x.trophyDelta < 0 ? '#ff8da1' : '#fff'}">${x.trophyDelta > 0 ? '+' : ''}${x.trophyDelta || 0} 🏆</span></div>`).join('') : '<p class="muted">Henüz maç oynamadın.</p>'}` : ''}`;
    if (mine) {
      const COS = window.BL.COS, own = id => { const d = COS.byId[id]; return d && (d.free || u.cosmetics.includes(id)); };
      const slot = (title, key, list, none) => `<h3 class="sec">${title}</h3><div class="row wrap">${none ? `<button class="chip cos-pick ${!u.style[key] ? 'on' : ''}" data-slot="${key}" data-id="">Yok</button>` : ''}${list.map(d => own(d.id) ? `<button class="chip cos-pick ${u.style[key] === d.id ? 'on' : ''}" data-slot="${key}" data-id="${d.id}">${d.emoji || ''} ${esc(d.name)}</button>` : `<span class="chip" style="opacity:.4">🔒 ${esc(d.name)}</span>`).join('')}</div>`;
      m.body.querySelector('#cosm').innerHTML = '<h3 class="sec">Görünüm & Koleksiyon</h3>' + slot('Savaş Kartı', 'card', COS.CARDS, false) + slot('Çerçeve', 'frame', COS.FRAMES, true) + slot('İsim Efekti', 'fx', COS.NAME_FX, true) + slot('Rozet', 'badge', COS.BADGES, true) +
        `<h3 class="sec">Emoji Paketleri</h3><div class="row wrap">${COS.EMOJI_PACKS.map(d => own(d.id) ? `<span class="chip">${d.emojis.join(' ')}</span>` : `<span class="chip" style="opacity:.4">🔒 ${esc(d.name)}</span>`).join('')}</div><small class="muted">Kilitli öğeler Efsane Geçişi, klan ve etkinliklerden kazanılır.</small>`;
      m.body.querySelectorAll('.cos-pick').forEach(b => b.onclick = async () => { try { const r = await api('/pass/equip', { slot: b.dataset.slot, id: b.dataset.id }); setUser(r.user); openProfileRefresh(m); } catch (e) { toast(e.message, 'err'); } });
    }
    m.body.querySelectorAll('.avatar-pick').forEach(b => { b.style.cssText = 'background:none;border:3px solid transparent;border-radius:12px;padding:2px'; if (b.dataset.av === u.avatar) b.style.borderColor = '#ffd23f'; b.onclick = async () => { try { const r = await api('/profile/avatar', { avatar: b.dataset.av }); setUser(r.user); openProfileRefresh(m); } catch (e) { toast(e.message, 'err'); } }; });
  } catch (e) { m.body.textContent = e.message; }
}
function openProfileRefresh(m) { m.close(); openProfile(); }

export function openSettings(onLogout) {
  const m = modal('Ayarlar', '', 'small');
  m.body.innerHTML = `<div class="col" style="gap:14px"><label class="row" style="color:#fff;font-size:16px"><input type="checkbox" id="s-sound" ${settings.sound ? 'checked' : ''}> 🔊 Ses efektleri</label>
    <label class="row" style="color:#fff;font-size:16px"><input type="checkbox" id="s-music" ${settings.music ? 'checked' : ''}> 🎵 Müzik</label>
    <label>Ses seviyesi<input type="range" id="s-vol" min="0" max="1" step="0.05" value="${settings.volume}"></label>
    <label>Grafik kalitesi (düşük = daha akıcı)<select id="s-q"><option value="high" ${settings.quality === 'high' ? 'selected' : ''}>Yüksek (gölge, atmosfer, tam efekt)</option><option value="medium" ${settings.quality === 'medium' ? 'selected' : ''}>Orta (mobil önerilen)</option><option value="low" ${settings.quality === 'low' ? 'selected' : ''}>Düşük (zayıf cihazlar)</option></select></label>
    <button class="btn btn-red" id="s-out">Çıkış Yap</button></div>`;
  const upd = () => { settings.sound = m.body.querySelector('#s-sound').checked; settings.music = m.body.querySelector('#s-music').checked; settings.volume = +m.body.querySelector('#s-vol').value; settings.quality = m.body.querySelector('#s-q').value; saveSettings(); };
  m.body.querySelectorAll('input,select').forEach(i => i.onchange = () => { upd(); sfx('click'); });
  m.body.querySelector('#s-out').onclick = () => { m.close(); onLogout(); };
}
