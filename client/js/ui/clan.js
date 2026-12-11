import { api } from '../api.js';
import { S, refreshUser } from '../state.js';
import { net } from '../socket.js';
import { modal, esc, avatarHTML, num, toast, nameHTML } from './common.js';
import { sfx } from '../audio.js';
import { showRewards } from './rewards.js';
const { C } = window.BL;
const EMB = window.BL.EMB;
const RANK = { member: 0, elder: 1, coleader: 2, leader: 3 }, ROLE = { member: 'Üye', elder: 'Kıdemli', coleader: 'Yardımcı Lider', leader: 'Lider' };
export const emblemHTML = (e, size = 40) => EMB.svg(e, size);
const rewardTxt = r => r.map(x => ({ gold: `🪙${num(x.v)}`, gems: `💎${x.v}`, power: `⚡${num(x.v)}`, box: `${C.BOXES[x.v] ? C.BOXES[x.v].icon : '🎁'}×${x.n || 1}`, cos: '🖼️' })[x.t] || '').join(' ');
const fmtLeft = ms => { ms = Math.max(0, ms); return `${Math.floor(ms / 86400000)}g ${Math.floor(ms % 86400000 / 3600000)}s`; };

/** Klan: sohbet, üyeler, etkinlikler, sıralama, yönetim (amblem editörü dahil). Yetki/ödül/sıralama kuralları sunucudadır. */
export function openClan() {
  const m = modal('Klan', '<div class="spinner"></div>', 'wide clan-modal');
  let tab = 'chat', cleanup = () => {}; const off = [];
  m.onClose = () => { cleanup(); off.forEach(([e, f]) => net.off(e, f)); };
  const post = async (path, body, msg) => { try { const r = await api(path, body); if (msg) toast(msg, 'ok'); await load(); return r; } catch (e) { toast(e.message, 'err'); } };
  const load = async () => {
    cleanup(); cleanup = () => {};
    let d; try { d = await api('/clans/mine'); } catch (e) { m.body.textContent = e.message; return; }
    if (!d.clan) return renderNoClan(d);
    renderClan(d.clan);
  };
  async function renderNoClan(d) {
    const list = (await api('/clans/search')).clans;
    const row = c => `<div class="friend-row">${emblemHTML(c.emblem, 38)}<div class="grow"><b>${esc(c.name)}</b> <span class="chip">[${esc(c.tag)}]</span><br><small class="muted">${esc(c.description || '')} · 👥 ${c.count}/30 · 🏆 ${num(c.trophies)} · ${c.open ? 'Açık' : 'Başvuru/davet'}${c.minTrophies ? ' · min ' + c.minTrophies : ''}</small></div>${c.open ? `<button class="btn btn-sm btn-green" data-join="${c.id}">Katıl</button>` : `<button class="btn btn-sm btn-blue" data-apply="${c.id}">Başvur</button>`}</div>`;
    m.body.innerHTML = `${d.invites && d.invites.length ? '<h3 class="sec">Davetlerin</h3>' + d.invites.map(c => `<div class="friend-row"><b class="grow">🛡️ ${esc(c.name)} [${esc(c.tag)}]</b><button class="btn btn-sm btn-green" data-join="${c.id}">Kabul</button><button class="btn btn-sm btn-red" data-decl="${c.id}">Reddet</button></div>`).join('') : ''}
      <h3 class="sec">Klan Kur (🪙100)</h3><div class="row wrap"><input id="cn" placeholder="Klan adı" maxlength="20"><input id="ct" placeholder="ETİKET" maxlength="5" style="width:100px"><input id="cd" class="grow" placeholder="Açıklama" maxlength="200"></div>
      <label class="row" style="margin:8px 0;color:#fff"><input type="checkbox" id="co" checked> Herkese açık (kapalıysa başvuru/davetle)</label><button class="btn btn-play" id="ccreate">KLAN KUR</button>
      <h3 class="sec">Klan Ara</h3><div class="row"><input id="cq" class="grow" placeholder="Ad veya etiket"><button class="btn btn-blue" id="cs">Ara</button></div><div id="cl">${list.map(row).join('') || '<p class="muted">Klan yok.</p>'}</div>`;
    const bind = () => {
      m.body.querySelectorAll('[data-join]').forEach(b => b.onclick = async () => { await post('/clans/join', { id: b.dataset.join }, 'Klana katıldın!'); refreshUser().catch(() => {}); });
      m.body.querySelectorAll('[data-apply]').forEach(b => b.onclick = () => post('/clans/apply', { id: b.dataset.apply }, 'Başvuru gönderildi'));
      m.body.querySelectorAll('[data-decl]').forEach(b => b.onclick = () => post('/clans/invite/decline', { id: b.dataset.decl }));
    }; bind();
    m.body.querySelector('#ccreate').onclick = async () => { await post('/clans/create', { name: m.body.querySelector('#cn').value, tag: m.body.querySelector('#ct').value, description: m.body.querySelector('#cd').value, open: m.body.querySelector('#co').checked }, 'Klan kuruldu!'); refreshUser().catch(() => {}); };
    m.body.querySelector('#cs').onclick = async () => { m.body.querySelector('#cl').innerHTML = (await api('/clans/search?q=' + encodeURIComponent(m.body.querySelector('#cq').value))).clans.map(row).join(''); bind(); };
  }

  function renderClan(c) {
    const my = RANK[c.myRole];
    const tabs = [['chat', '💬 Sohbet'], ['members', '👥 Üyeler'], ['events', '🎯 Etkinlik'], ['rank', '🏅 Sıralama'], ...(my >= 1 ? [['manage', '⚙️ Yönet' + (c.applications.length ? ` (${c.applications.length})` : '')]] : [])];
    m.body.innerHTML = `<div class="clan-head">${emblemHTML(c.emblem, 54)}<div class="grow"><div class="clan-name">${esc(c.name)} <span class="chip">[${esc(c.tag)}]</span></div><div class="muted">👥 ${c.members.length}/${c.maxMembers} · 🟢 ${c.online} çevrimiçi · 🏆 ${num(c.trophies)} · ⭐ ${num(c.points)} sezon puanı</div></div></div>
      ${c.announcement ? `<div class="clan-ann">📢 ${esc(c.announcement.text)} <small>— ${esc(c.announcement.by)}</small></div>` : ''}
      <div class="mtabs">${tabs.map(([k, n]) => `<button class="mtab ${k === tab ? 'on' : ''}" data-ctab="${k}">${n}</button>`).join('')}</div><div id="ctab"></div>`;
    m.body.querySelectorAll('[data-ctab]').forEach(b => b.onclick = () => { tab = b.dataset.ctab; load(); });
    const host = m.body.querySelector('#ctab');
    ({ chat: () => chatTab(host, c, my), members: () => membersTab(host, c, my), events: () => eventsTab(host, c), rank: () => rankTab(host, c), manage: () => manageTab(host, c, my) })[tab]();
  }

  // ---------------------------------------------------------------- sohbet
  async function chatTab(host, c, my) {
    host.innerHTML = '<div class="spinner"></div>';
    let o; try { o = await net.emit('clan:open'); } catch (e) { host.textContent = e.message; return; }
    const reactions = new Map(); let pinned = o.pinned;
    host.innerHTML = `<div id="cpin"></div><div class="chat-box" id="cbox"></div><div class="chat-quick">${Object.entries(o.quick).map(([k, v]) => `<button class="chip" data-q="${k}">${esc(v)}</button>`).join('')}</div>
      <div class="chat-in"><button class="btn btn-sm btn-blue" id="cemo">😀</button><input id="ctext" class="grow" maxlength="200" placeholder="Mesaj yaz…" autocomplete="off"><button class="btn btn-green" id="csend">Gönder</button></div><div id="cemopanel" class="emo-panel hidden">${o.emoji.map(e => `<button data-e="${e}">${e}</button>`).join('')}</div>`;
    const box = host.querySelector('#cbox'), input = host.querySelector('#ctext');
    const renderPin = () => { host.querySelector('#cpin').innerHTML = pinned ? `<div class="clan-pin">📌 <b>${esc(pinned.name)}:</b> ${esc(pinned.text)}${my >= 2 ? ' <button class="chip" id="unpin">Kaldır</button>' : ''}</div>` : ''; const u = host.querySelector('#unpin'); if (u) u.onclick = () => api('/clans/pin', {}).catch(e => toast(e.message, 'err')); };
    const msgEl = x => {
      const mine = x.uid === S.user.id, can = !x.deleted && (mine || (my >= 1 && x.kind !== 'sys' && RANK[x.role] < my) || (my >= 1 && !x.uid));
      const rx = Object.entries(x.reactions || {}).map(([e, l]) => `<button class="rx ${l.includes(S.user.id) ? 'me' : ''}" data-rx="${e}">${e} ${l.length}</button>`).join('');
      if (x.kind === 'sys' || x.kind === 'announce') return `<div class="cm sys ${x.kind}" data-id="${x.id}">${esc(x.text)}</div>`;
      return `<div class="cm ${mine ? 'mine' : ''}" data-id="${x.id}">${avatarHTML(x.avatar, 'avatar sm')}<div class="cm-b"><div class="cm-h"><b>${nameHTML(x.name, { fx: x.fx })}</b> <span class="role ${x.role}">${ROLE[x.role] || ''}</span> <small class="muted">${new Date(x.at).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })}</small></div>
        <div class="cm-t ${x.deleted ? 'del' : ''}">${x.deleted ? '🚫 Mesaj silindi' : esc(x.text)}</div>${x.deleted ? '' : `<div class="cm-a">${rx}<button class="rx add" data-add="1">＋</button>${can ? '<button class="rx" data-del="1">🗑</button>' : ''}${my >= 2 ? '<button class="rx" data-pin="1">📌</button>' : ''}${my >= 2 && !mine && x.uid && RANK[x.role] < my ? '<button class="rx" data-mute="1">🔇</button>' : ''}</div>`}</div></div>`;
    };
    const store = new Map();
    const draw = x => { store.set(x.id, x); const ex = box.querySelector(`[data-id="${x.id}"]`); const tmp = document.createElement('div'); tmp.innerHTML = msgEl(x); if (ex) ex.replaceWith(tmp.firstChild); else { const near = box.scrollHeight - box.scrollTop - box.clientHeight < 80; box.appendChild(tmp.firstChild); if (near) box.scrollTop = box.scrollHeight; } };
    o.messages.forEach(draw); box.scrollTop = box.scrollHeight; renderPin();
    const on = (e, f) => { net.on(e, f); off.push([e, f]); };
    on('clan:msg', x => { draw(x); if (x.uid !== S.user.id) sfx('pickup'); });
    on('clan:del', ({ id }) => { const x = store.get(id); if (x) draw({ ...x, deleted: true, text: '' }); });
    on('clan:react', ({ id, reactions }) => { const x = store.get(id); if (x) draw({ ...x, reactions }); });
    on('clan:pin', ({ pinned: p }) => { pinned = p; renderPin(); });
    const send = async body => { try { await net.emit('clan:msg', body); input.value = ''; } catch (e) { toast(e.message, 'warn', 2200); } };
    host.querySelector('#csend').onclick = () => send({ text: input.value }); input.onkeydown = e => { if (e.key === 'Enter') send({ text: input.value }); };
    host.querySelectorAll('[data-q]').forEach(b => b.onclick = () => send({ quick: b.dataset.q }));
    let target = null; const panel = host.querySelector('#cemopanel');
    host.querySelector('#cemo').onclick = () => { target = null; panel.classList.toggle('hidden'); };
    panel.querySelectorAll('[data-e]').forEach(b => b.onclick = async () => { panel.classList.add('hidden'); if (target) { try { await net.emit('clan:react', { id: target, emoji: b.dataset.e }); } catch (e) { toast(e.message, 'err'); } target = null; } else input.value += b.dataset.e; input.focus(); });
    box.onclick = async e => {
      const el = e.target.closest('.cm'); if (!el) return; const id = el.dataset.id, x = store.get(id);
      try {
        if (e.target.closest('[data-rx]')) await net.emit('clan:react', { id, emoji: e.target.closest('[data-rx]').dataset.rx });
        else if (e.target.closest('[data-add]')) { target = id; panel.classList.remove('hidden'); }
        else if (e.target.closest('[data-del]')) await net.emit('clan:del', { id });
        else if (e.target.closest('[data-pin]')) await api('/clans/pin', { id });
        else if (e.target.closest('[data-mute]')) { if (confirm(`${x.name} 15 dakika susturulsun mu?`)) { await api('/clans/chat/mute', { userId: x.uid, minutes: 15 }); toast('Susturuldu', 'ok'); } }
      } catch (er) { toast(er.message, 'err'); }
    };
  }

  // ---------------------------------------------------------------- üyeler
  function membersTab(host, c, my) {
    host.innerHTML = c.members.map(mem => { const r = RANK[mem.role], self = String(mem.id) === String(S.user.id);
      return `<div class="friend-row"><span class="online ${mem.online ? 'on' : ''}"></span>${avatarHTML(mem.avatar)}<div class="grow"><b>${nameHTML(mem.username, mem.style)}</b> <span class="role ${mem.role}">${ROLE[mem.role]}</span>${mem.muted ? ' 🔇' : ''}<br><small class="muted">🏆 ${num(mem.trophies)} · ⭐ ${num(mem.points)} katkı · bu hafta ${num(mem.weekPts)}</small></div>
        ${!self && mem.online ? `<button class="btn btn-sm btn-blue" data-play="${mem.id}">🎮 Oyna</button>` : ''}
        ${!self && my >= 2 && r < my && r < 2 ? `<button class="btn btn-sm btn-green" data-pro="${mem.id}">Terfi</button>` : ''}${!self && my === 3 && r > 0 ? `<button class="btn btn-sm btn-blue" data-dem="${mem.id}">Düşür</button>` : ''}${!self && my === 3 ? `<button class="btn btn-sm btn-yellow" data-tr="${mem.id}">Lider yap</button>` : ''}${!self && my >= 2 && r < my ? `<button class="btn btn-sm btn-red" data-kick="${mem.id}">At</button>` : ''}</div>`; }).join('') +
      `<button class="btn btn-red" id="leave" style="margin-top:10px">Klandan Ayrıl${my === 3 ? ' (liderlik otomatik devredilir)' : ''}</button>`;
    const q = (s, fn) => host.querySelectorAll(s).forEach(fn);
    q('[data-pro]', b => b.onclick = () => post('/clans/promote', { userId: b.dataset.pro }, 'Terfi edildi'));
    q('[data-dem]', b => b.onclick = () => post('/clans/demote', { userId: b.dataset.dem }, 'Rütbe düşürüldü'));
    q('[data-tr]', b => b.onclick = () => { if (confirm('Liderliği devretmek istediğine emin misin?')) post('/clans/transfer', { userId: b.dataset.tr }, 'Liderlik devredildi'); });
    q('[data-kick]', b => b.onclick = () => post('/clans/kick', { userId: b.dataset.kick }, 'Üye atıldı'));
    q('[data-play]', b => b.onclick = async () => { try { if (!S.room) { await net.emit('room:create', { mode: S.mode, bid: S.user.selectedBrawler }); } await net.emit('room:invite', { friendId: b.dataset.play }); toast('Oyun daveti gönderildi!', 'ok'); } catch (e) { toast(e.message, 'err'); } });
    host.querySelector('#leave').onclick = async () => { if (!confirm('Klandan ayrılmak istiyor musun?')) return; await post('/clans/leave', {}, 'Klandan ayrıldın'); refreshUser().catch(() => {}); };
  }

  // ---------------------------------------------------------------- etkinlik
  async function eventsTab(host, c) {
    host.innerHTML = '<div class="spinner"></div>';
    try {
      const q = await api('/clans/quests');
      host.innerHTML = `<h3 class="sec">Haftalık Klan Görevleri <small class="muted">· ${fmtLeft(q.weekEndsAt - Date.now())} kaldı</small></h3>` + q.quests.map(x => `<div class="card quest" style="margin-bottom:8px"><div class="qi">${x.done ? '✅' : '🎯'}</div><div class="grow"><b>${esc(x.desc)}</b><div class="bar y" style="margin-top:4px"><i style="width:${x.progress / x.target * 100}%"></i></div><small class="muted">${num(x.progress)} / ${num(x.target)} · tüm klan üyeleri ortak ilerletir (dostluk maçları sayılmaz)</small></div><div class="col"><span class="chip">${rewardTxt(x.reward)}</span>${x.done ? (x.claimed ? '<span class="chip">✔ Alındı</span>' : `<button class="btn btn-sm btn-green" data-qc="${x.qid}">Ödülü Al</button>`) : ''}</div></div>`).join('') +
        `<h3 class="sec">Klan Sezonu <small class="muted">· bitişe ${fmtLeft(q.season.endsAt - Date.now())}</small></h3><div class="card"><b>⭐ ${num(q.season.points)} puan</b> <small class="muted">(maç oynayarak katkı sağlanır: galibiyet +10, mağlubiyet +4, öldürme +1)</small>${q.season.claimable ? '<div style="margin-top:8px"><button class="btn btn-play" id="sclaim">🏆 Geçen Sezon Ödülünü Al</button></div>' : ''}<div class="muted" style="font-size:12px;margin-top:6px">Sezon ödülleri: ${q.rewards.map(r => `İlk ${r.max}: ${rewardTxt(r.rewards)}`).join(' · ')}</div></div>
        <h3 class="sec">Birlikte Oyna</h3><p class="muted">Üyeler sekmesindeki <b>🎮 Oyna</b> düğmesiyle çevrimiçi klan üyelerini odaya davet edebilirsin.</p>`;
      host.querySelectorAll('[data-qc]').forEach(b => b.onclick = async () => { try { const r = await api('/clans/quests/claim', { qid: b.dataset.qc }); sfx('claim'); showRewards(r.rewards, { title: 'KLAN GÖREVİ ÖDÜLÜ!', onDone: load }); refreshUser().catch(() => {}); } catch (e) { toast(e.message, 'err'); load(); } });
      const sc = host.querySelector('#sclaim'); if (sc) sc.onclick = async () => { try { const r = await api('/clans/season/claim', {}); sfx('claim'); showRewards(r.rewards, { title: `KLAN SEZONU #${r.rank}`, onDone: load }); refreshUser().catch(() => {}); } catch (e) { toast(e.message, 'err'); } };
    } catch (e) { host.textContent = e.message; }
  }
  async function rankTab(host, c) {
    host.innerHTML = '<div class="spinner"></div>'; let type = 'points';
    const draw = async () => {
      const r = await api('/clans/ranking/top?type=' + type);
      host.innerHTML = `<div class="row" style="margin-bottom:6px"><button class="chip ${type === 'points' ? 'on' : ''}" data-t="points">⭐ Sezon Puanı</button><button class="chip ${type === 'trophies' ? 'on' : ''}" data-t="trophies">🏆 Kupa</button></div>` +
        r.clans.map(x => `<div class="lb-row ${x.mine ? 'me' : ''}"><div class="rank">${x.rank <= 3 ? ['🥇', '🥈', '🥉'][x.rank - 1] : x.rank}</div>${emblemHTML(x.emblem, 34)}<b class="grow">${esc(x.name)} <small class="muted">[${esc(x.tag)}] · 👥 ${x.count}</small></b><b>${num(type === 'points' ? x.points : x.trophies)}</b></div>`).join('') +
        `<h3 class="sec">Klan İçi Katkı</h3>` + [...c.members].sort((a, b) => b.points - a.points).map((x, i) => `<div class="lb-row"><div class="rank">${i + 1}</div>${avatarHTML(x.avatar)}<b class="grow">${nameHTML(x.username, x.style)}</b><b>⭐ ${num(x.points)}</b></div>`).join('');
      host.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { type = b.dataset.t; draw(); });
    }; draw().catch(e => { host.textContent = e.message; });
  }

  // ---------------------------------------------------------------- yönetim + amblem editörü
  function manageTab(host, c, my) {
    const em = { ...c.emblem }; const col = (id, k) => `<label class="ed-col">${id}<input type="color" data-ek="${k}" value="${em[k]}"></label>`;
    const opt = (list, k) => list.map(v => `<button class="chip ${em[k] === v ? 'on' : ''}" data-ev="${k}:${v}">${k === 'symbol' ? EMB.SYMBOLS[v] : v}</button>`).join('');
    host.innerHTML = `${c.applications.length ? `<h3 class="sec">Başvurular</h3>${c.applications.map(a => `<div class="friend-row">${avatarHTML(a.avatar)}<div class="grow"><b>${esc(a.username)}</b> <small class="muted">🏆 ${num(a.trophies)} ${a.message ? '· ' + esc(a.message) : ''}</small></div><button class="btn btn-sm btn-green" data-acc="${a.id}">Kabul</button><button class="btn btn-sm btn-red" data-rej="${a.id}">Reddet</button></div>`).join('')}` : ''}
      ${my >= 1 ? `<div class="row" style="margin:8px 0"><input id="iu" class="grow" placeholder="Davet edilecek kullanıcı adı"><button class="btn btn-green btn-sm" id="ib">Davet Et</button></div>` : ''}
      ${my >= 2 ? `<h3 class="sec">Duyuru</h3><div class="row"><input id="an" class="grow" maxlength="200" placeholder="Klan duyurusu (boş = kaldır)" value="${esc(c.announcement ? c.announcement.text : '')}"><button class="btn btn-blue btn-sm" id="anb">Yayınla</button></div>
      <h3 class="sec">Klan Bilgileri</h3><div class="row wrap"><input id="en" value="${esc(c.name)}" maxlength="20" placeholder="Ad"><input id="et" value="${esc(c.tag)}" maxlength="5" style="width:90px" placeholder="Etiket"><input id="ed" class="grow" value="${esc(c.description)}" maxlength="200" placeholder="Açıklama"></div>
      <div class="row wrap" style="margin-top:6px"><label class="row" style="color:#fff"><input type="checkbox" id="eo" ${c.open ? 'checked' : ''}> Herkese açık</label><label class="row" style="color:#fff">Min. kupa <input type="number" id="em" min="0" value="${c.minTrophies}" style="width:90px"></label></div>
      <h3 class="sec">Amblem Editörü</h3><div class="emb-ed"><div class="emb-prev" id="eprev">${emblemHTML(em, 110)}</div><div class="grow">
        <div class="ed-row"><b>Şekil</b>${opt(EMB.SHAPES, 'shape')}</div><div class="ed-row"><b>Sembol</b>${opt(Object.keys(EMB.SYMBOLS), 'symbol')}</div><div class="ed-row"><b>Desen</b>${opt(EMB.PATTERNS, 'pattern')}</div><div class="ed-row"><b>Çerçeve</b>${opt(EMB.FRAMES, 'frame')}</div>
        <div class="ed-row">${col('Arka plan', 'bg')}${col('Alt renk', 'bg2')}${col('Sembol/Çerçeve', 'fg')}</div></div></div>
      <button class="btn btn-play" id="esv" style="margin-top:8px">KAYDET</button>` : '<p class="muted">Düzenleme için Yardımcı Lider olmalısın.</p>'}`;
    const q = (s, fn) => host.querySelectorAll(s).forEach(fn);
    q('[data-acc]', b => b.onclick = () => post('/clans/applications/accept', { userId: b.dataset.acc }, 'Kabul edildi'));
    q('[data-rej]', b => b.onclick = () => post('/clans/applications/reject', { userId: b.dataset.rej }, 'Reddedildi'));
    const ib = host.querySelector('#ib'); if (ib) ib.onclick = () => post('/clans/invite', { username: host.querySelector('#iu').value }, 'Davet gönderildi');
    if (my < 2) return;
    const prev = () => { host.querySelector('#eprev').innerHTML = emblemHTML(em, 110); q('[data-ev]', b => { const [k, v] = b.dataset.ev.split(':'); b.classList.toggle('on', em[k] === v); }); };
    q('[data-ev]', b => b.onclick = () => { const [k, v] = b.dataset.ev.split(':'); em[k] = v; prev(); });
    q('[data-ek]', i => i.oninput = () => { em[i.dataset.ek] = i.value; host.querySelector('#eprev').innerHTML = emblemHTML(em, 110); });
    host.querySelector('#anb').onclick = () => post('/clans/announce', { text: host.querySelector('#an').value }, 'Duyuru güncellendi');
    host.querySelector('#esv').onclick = () => post('/clans/update', { name: host.querySelector('#en').value, tag: host.querySelector('#et').value, description: host.querySelector('#ed').value, open: host.querySelector('#eo').checked, minTrophies: +host.querySelector('#em').value, emblem: em }, 'Klan güncellendi');
  }
  load();
}
