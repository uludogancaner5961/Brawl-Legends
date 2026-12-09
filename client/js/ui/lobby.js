import { api } from '../api.js';
import { S } from '../state.js';
import { net } from '../socket.js';
import { modal, esc, portraitURL, toast, num } from './common.js';
import { openCharacters } from './character-select.js';
const { C, CH, MAPS } = window.BL;

export function renderLobby(onLeave) {
  const r = S.room; const el = document.getElementById('lobby-body'); if (!r) return;
  const mode = C.MODES[r.mode], isHost = r.host === S.user.id, mine = r.members.find(x => x.uid === S.user.id);
  const slot = t => { const ms = r.members.filter(x => x.team === t); const out = ms.map(x => `<div class="slot"><img src="${portraitURL(x.bid, 64)}" style="width:48px;height:48px;border-radius:10px"><div class="grow"><b>${esc(x.name)}</b> ${x.uid === r.host ? '👑' : ''}<br><small>${esc(CH.byId[x.bid].name)} · Sv ${x.level}</small></div>${isHost && x.uid !== S.user.id ? `<button class="btn btn-sm btn-red" data-kick="${x.uid}">At</button>` : ''}</div>`); for (let i = ms.length; i < r.teamSize; i++) out.push('<div class="slot empty">Boş yer</div>'); return out.join(''); };
  el.innerHTML = `<div class="row wrap"><button class="btn btn-red" id="lb-leave">← Odadan Ayrıl</button><div class="spacer"></div><div style="text-align:center"><div class="muted">ODA KODU (arkadaşına gönder)</div><div class="room-code" id="rc" title="Kopyala">${esc(r.code)}</div></div><div class="spacer"></div><div style="width:130px"></div></div>
    <div class="row wrap"><b>Mod:</b> ${isHost ? `<select id="lb-mode">${Object.values(C.MODES).map(m => `<option value="${m.id}" ${m.id === r.mode ? 'selected' : ''}>${m.icon} ${m.name} (${m.teamSize}v${m.teamSize})</option>`).join('')}</select>` : `<span class="chip">${mode.icon} ${mode.name}</span>`}<span class="muted">${esc(mode.desc)}</span></div>
    <div class="row wrap" style="align-items:stretch"><div class="team-box A"><b>🔵 Mavi Takım</b>${slot('A')}<button class="btn btn-sm btn-blue" data-team="A" ${mine && mine.team === 'A' ? 'disabled' : ''}>Bu takıma geç</button></div><div class="team-box B"><b>🔴 Kırmızı Takım</b>${slot('B')}<button class="btn btn-sm btn-red" data-team="B" ${mine && mine.team === 'B' ? 'disabled' : ''}>Bu takıma geç</button></div></div>
    <div class="row wrap"><button class="btn btn-blue" id="lb-ch">🦸 Karakter Seç</button><button class="btn btn-green" id="lb-inv">👥 Arkadaş Davet Et</button><div class="spacer"></div>${isHost ? `<button class="btn btn-play btn-big" id="lb-start" ${r.state === 'lobby' ? '' : 'disabled'}>BAŞLAT</button>` : '<span class="chip">Oda sahibinin başlatması bekleniyor…</span>'}</div>
    <small class="muted">Özel oda maçları dostluk maçıdır: kupa değişmez, ödüller yarıdır. Her takımda en az 1 oyuncu olmalı.</small>`;
  const q = s => el.querySelector(s), say = (p) => p.catch(e => toast(e.message, 'err'));
  q('#lb-leave').onclick = async () => { await say(net.emit('room:leave')); onLeave(); };
  q('#rc').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(r.code); toast('Kod kopyalandı: ' + r.code, 'ok'); };
  if (isHost) { q('#lb-mode').onchange = e => say(net.emit('room:mode', { mode: e.target.value })); q('#lb-start').onclick = () => say(net.emit('room:start')); }
  el.querySelectorAll('[data-team]').forEach(b => b.onclick = () => say(net.emit('room:team', { team: b.dataset.team })));
  el.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => say(net.emit('room:kick', { uid: b.dataset.kick })));
  q('#lb-ch').onclick = () => openCharacters(() => say(net.emit('room:brawler', { bid: S.user.selectedBrawler })));
  q('#lb-inv').onclick = async () => {
    const m = modal('Arkadaş Davet Et', '<div class="spinner"></div>', 'small');
    const d = await api('/friends'); const on = d.friends.filter(f => f.online && !f.inMatch);
    m.body.innerHTML = on.length ? on.map(f => `<div class="friend-row"><b class="grow">${esc(f.username)}</b><button class="btn btn-sm btn-green" data-i="${f.id}">Davet</button></div>`).join('') : '<p class="muted">Çevrimiçi arkadaşın yok.</p>';
    m.body.querySelectorAll('[data-i]').forEach(b => b.onclick = async () => { try { await net.emit('room:invite', { friendId: b.dataset.i }); toast('Davet gönderildi', 'ok'); b.disabled = true; } catch (e) { toast(e.message, 'err'); } });
  };
}

export function openSpectate() {
  const m = modal('Canlı Maçlar', '<div class="spinner"></div>', 'med');
  const load = async () => {
    try {
      const { matches } = await net.emit('spectate:list');
      m.body.innerHTML = `<div class="row"><span class="muted grow">İzleyiciler maçı etkileyemez. Yayın 4 sn gecikmelidir.</span><button class="btn btn-sm btn-blue" id="rf">Yenile</button></div>` + (matches.length ? matches.map(x => `<div class="friend-row"><span style="font-size:26px">${C.MODES[x.mode].icon}</span><div class="grow"><b>${C.MODES[x.mode].name}</b> · ${esc(MAPS.byId[x.mapId].name)}<br><small class="muted">${x.players.filter(p => p.team === 'A').map(p => esc(p.name)).join(', ')} <b>vs</b> ${x.players.filter(p => p.team === 'B').map(p => esc(p.name)).join(', ')}</small></div><span class="chip">${x.score.A}-${x.score.B}</span><span class="chip">👁 ${x.watchers}</span><button class="btn btn-sm btn-green" data-w="${x.id}">İzle</button></div>`).join('') : '<p class="muted" style="margin-top:12px">Şu anda devam eden maç yok. Antrenman maçları listelenmez.</p>');
      m.body.querySelector('#rf').onclick = load;
      m.body.querySelectorAll('[data-w]').forEach(b => b.onclick = async () => { try { await net.emit('spectate:join', { id: b.dataset.w }); m.close(); } catch (e) { toast(e.message, 'err'); } });
    } catch (e) { m.body.textContent = e.message; }
  };
  load();
}
