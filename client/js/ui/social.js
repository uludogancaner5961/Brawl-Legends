import { api } from '../api.js';
import { S } from '../state.js';
import { net } from '../socket.js';
import { modal, esc, avatarHTML, num, toast, nameHTML } from './common.js';
import { openProfile } from './profile.js';
const ROLE = { leader: 'Lider', coleader: 'Yardımcı Lider', elder: 'Kıdemli', member: 'Üye' };
const RANK = { member: 0, elder: 1, coleader: 2, leader: 3 };

export function openFriends(onRoom) {
  const m = modal('Arkadaşlar', '<div class="spinner"></div>', 'med');
  let tab = 'list';
  const load = async () => {
    let d; try { d = await api('/friends'); } catch (e) { m.body.textContent = e.message; return; }
    const tabs = `<div class="tabs"><button class="tab ${tab === 'list' ? 'active' : ''}" data-t="list">Arkadaşlar (${d.friends.length})</button><button class="tab ${tab === 'req' ? 'active' : ''}" data-t="req">İstekler (${d.incoming.length})</button><button class="tab ${tab === 'add' ? 'active' : ''}" data-t="add">Ekle</button></div>`;
    let body = '';
    if (tab === 'list') body = (d.friends.length ? d.friends.map(f => `<div class="friend-row">${avatarHTML(f.avatar)}<div class="grow"><span class="online ${f.online ? 'on' : ''}"></span><b>${nameHTML(f.username, f.style)}</b><br><small class="muted">🏆 ${num(f.trophies)} · Sv ${f.level} · ${f.inMatch ? 'Maçta' : f.online ? 'Çevrimiçi' : 'Çevrimdışı'}</small></div>
        <button class="btn btn-sm btn-blue" data-prof="${esc(f.username)}">Profil</button><button class="btn btn-sm btn-green" data-inv="${f.id}" ${f.online && !f.inMatch ? '' : 'disabled'}>Takıma Davet</button><button class="btn btn-sm btn-red" data-rm="${f.fid}">Sil</button></div>`).join('') : '<p class="muted">Henüz arkadaşın yok. "Ekle" sekmesinden kullanıcı adıyla ekleyebilirsin.</p>') + '<button class="btn btn-play" id="mkroom" style="margin-top:8px">👥 Takım Kur (Oda Oluştur)</button>';
    if (tab === 'req') body = (d.incoming.length ? d.incoming.map(f => `<div class="friend-row">${avatarHTML(f.avatar)}<b class="grow">${esc(f.username)}</b><button class="btn btn-sm btn-green" data-acc="${f.fid}">Kabul</button><button class="btn btn-sm btn-red" data-rej="${f.fid}">Reddet</button></div>`).join('') : '<p class="muted">Gelen istek yok.</p>') + (d.outgoing.length ? '<h3 class="sec">Gönderilenler</h3>' + d.outgoing.map(f => `<div class="friend-row">${avatarHTML(f.avatar)}<b class="grow">${esc(f.username)}</b><small class="muted">Bekliyor</small></div>`).join('') : '');
    if (tab === 'add') body = `<div class="row"><input id="fq" class="grow" placeholder="Kullanıcı adı ara…"><button class="btn btn-green" id="fadd">İstek Gönder</button></div><div id="fres" style="margin-top:8px"></div>`;
    m.body.innerHTML = tabs + body;
    m.body.querySelectorAll('.tab').forEach(b => b.onclick = () => { tab = b.dataset.t; load(); });
    const call = async (path, body, msg) => { try { await api(path, body); if (msg) toast(msg, 'ok'); load(); } catch (e) { toast(e.message, 'err'); } };
    m.body.querySelectorAll('[data-prof]').forEach(b => b.onclick = () => openProfile(b.dataset.prof));
    m.body.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => call('/friends/remove', { fid: b.dataset.rm }, 'Arkadaş silindi'));
    m.body.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => call('/friends/accept', { fid: b.dataset.acc }, 'Arkadaş eklendi'));
    m.body.querySelectorAll('[data-rej]').forEach(b => b.onclick = () => call('/friends/reject', { fid: b.dataset.rej }));
    m.body.querySelectorAll('[data-inv]').forEach(b => b.onclick = async () => { try { if (!S.room) { await net.emit('room:create', { mode: S.mode }); } await net.emit('room:invite', { friendId: b.dataset.inv }); toast('Davet gönderildi!', 'ok'); onRoom && onRoom(); } catch (e) { toast(e.message, 'err'); } });
    const mk = m.body.querySelector('#mkroom'); if (mk) mk.onclick = async () => { try { await net.emit('room:create', { mode: S.mode }); m.close(); onRoom && onRoom(); } catch (e) { toast(e.message, 'err'); } };
    const fa = m.body.querySelector('#fadd'); if (fa) {
      const q = m.body.querySelector('#fq');
      fa.onclick = () => call('/friends/request', { username: q.value.trim() }, 'İstek gönderildi');
      q.oninput = async () => { if (q.value.length < 2) return; const { users } = await api('/friends/search?q=' + encodeURIComponent(q.value)); m.body.querySelector('#fres').innerHTML = users.map(u => `<div class="friend-row" data-u="${esc(u.username)}" style="cursor:pointer">${avatarHTML(u.avatar)}<b class="grow">${esc(u.username)}</b><small>🏆 ${u.trophies}</small></div>`).join(''); m.body.querySelectorAll('[data-u]').forEach(r => r.onclick = () => { q.value = r.dataset.u; }); };
    }
  };
  load();
}

export function openClan() {
  const m = modal('Klan', '<div class="spinner"></div>', 'med');
  const post = async (path, body, msg) => { try { await api(path, body); if (msg) toast(msg, 'ok'); load(); } catch (e) { toast(e.message, 'err'); } };
  const load = async () => {
    let d; try { d = await api('/clans/mine'); } catch (e) { m.body.textContent = e.message; return; }
    if (!d.clan) {
      const list = (await api('/clans/search')).clans;
      m.body.innerHTML = `${d.invites && d.invites.length ? '<h3 class="sec">Davetlerin</h3>' + d.invites.map(c => `<div class="friend-row"><b class="grow">🛡️ ${esc(c.name)} [${esc(c.tag)}]</b><button class="btn btn-sm btn-green" data-join="${c.id}">Katıl</button><button class="btn btn-sm btn-red" data-decl="${c.id}">Reddet</button></div>`).join('') : ''}
        <h3 class="sec">Klan Kur (🪙100)</h3><div class="row wrap"><input id="cn" placeholder="Klan adı" maxlength="20"><input id="ct" placeholder="ETİKET" maxlength="5" style="width:100px"><input id="cd" class="grow" placeholder="Açıklama" maxlength="200"></div>
        <label class="row" style="margin:8px 0;color:#fff"><input type="checkbox" id="co" checked> Herkese açık (kapalıysa sadece davetle)</label><button class="btn btn-play" id="ccreate">KLAN KUR</button>
        <h3 class="sec">Klan Ara</h3><div class="row"><input id="cq" class="grow" placeholder="Ad veya etiket"><button class="btn btn-blue" id="cs">Ara</button></div><div id="cl">${renderList(list)}</div>`;
      m.body.querySelector('#ccreate').onclick = () => post('/clans/create', { name: m.body.querySelector('#cn').value, tag: m.body.querySelector('#ct').value, description: m.body.querySelector('#cd').value, open: m.body.querySelector('#co').checked }, 'Klan kuruldu!').then(() => import('../state.js').then(s => s.refreshUser()));
      m.body.querySelector('#cs').onclick = async () => { m.body.querySelector('#cl').innerHTML = renderList((await api('/clans/search?q=' + encodeURIComponent(m.body.querySelector('#cq').value))).clans); bindJoin(); };
      const bindJoin = () => m.body.querySelectorAll('[data-join]').forEach(b => b.onclick = () => post('/clans/join', { id: b.dataset.join }, 'Klana katıldın!').then(() => import('../state.js').then(s => s.refreshUser())));
      bindJoin(); m.body.querySelectorAll('[data-decl]').forEach(b => b.onclick = () => post('/clans/invite/decline', { id: b.dataset.decl }));
      return;
    }
    const c = d.clan, my = RANK[c.myRole];
    m.body.innerHTML = `<div class="row wrap"><div style="font-size:50px">🛡️</div><div class="col grow"><div style="font-size:26px;font-weight:900">${esc(c.name)} <span class="chip">[${esc(c.tag)}]</span></div><div class="muted">${esc(c.description || 'Açıklama yok')}</div><div><span class="chip">🏆 ${num(c.trophies)}</span> <span class="chip">👥 ${c.members.length}/${c.maxMembers}</span> <span class="chip">${c.open ? 'Açık' : 'Davetle'}</span> <span class="chip">Min 🏆 ${c.minTrophies}</span></div></div></div>
      ${my >= 2 ? `<div class="card row wrap" style="margin-top:8px"><input id="ed" class="grow" value="${esc(c.description)}" maxlength="200"><label class="row" style="color:#fff"><input type="checkbox" id="eo" ${c.open ? 'checked' : ''}> Açık</label><input id="em" type="number" min="0" value="${c.minTrophies}" style="width:90px"><button class="btn btn-sm btn-blue" id="esv">Kaydet</button></div>` : ''}
      ${my >= 1 ? `<div class="row" style="margin-top:8px"><input id="iu" class="grow" placeholder="Davet edilecek kullanıcı adı"><button class="btn btn-green btn-sm" id="ib">Davet Et</button></div>` : ''}
      <h3 class="sec">Üyeler</h3>${c.members.map(mem => { const r = RANK[mem.role], self = mem.id === S.user.id;
        return `<div class="friend-row">${avatarHTML(mem.avatar)}<div class="grow"><b>${esc(mem.username)}</b> <span class="role ${mem.role}">${ROLE[mem.role]}</span><br><small class="muted">🏆 ${num(mem.trophies)}</small></div>
        ${!self && my >= 2 && r < my && r < 2 ? `<button class="btn btn-sm btn-green" data-pro="${mem.id}">Terfi</button>` : ''}${!self && my === 3 && r > 0 ? `<button class="btn btn-sm btn-blue" data-dem="${mem.id}">Düşür</button>` : ''}${!self && my === 3 ? `<button class="btn btn-sm btn-play" data-tr="${mem.id}">Lider Yap</button>` : ''}${!self && my >= 2 && r < my ? `<button class="btn btn-sm btn-red" data-kick="${mem.id}">At</button>` : ''}</div>`; }).join('')}
      <button class="btn btn-red" id="leave" style="margin-top:10px">Klandan Ayrıl</button>`;
    const q = (s, fn) => m.body.querySelectorAll(s).forEach(fn);
    q('[data-pro]', b => b.onclick = () => post('/clans/promote', { userId: b.dataset.pro }, 'Terfi edildi'));
    q('[data-dem]', b => b.onclick = () => post('/clans/demote', { userId: b.dataset.dem }, 'Rütbe düşürüldü'));
    q('[data-tr]', b => b.onclick = () => post('/clans/transfer', { userId: b.dataset.tr }, 'Liderlik devredildi'));
    q('[data-kick]', b => b.onclick = () => post('/clans/kick', { userId: b.dataset.kick }, 'Üye atıldı'));
    const sv = m.body.querySelector('#esv'); if (sv) sv.onclick = () => post('/clans/update', { description: m.body.querySelector('#ed').value, open: m.body.querySelector('#eo').checked, minTrophies: +m.body.querySelector('#em').value }, 'Kaydedildi');
    const ib = m.body.querySelector('#ib'); if (ib) ib.onclick = () => post('/clans/invite', { username: m.body.querySelector('#iu').value }, 'Davet gönderildi');
    m.body.querySelector('#leave').onclick = () => post('/clans/leave', {}, 'Klandan ayrıldın').then(() => import('../state.js').then(s => s.refreshUser()));
  };
  const renderList = l => l.length ? l.map(c => `<div class="friend-row"><div class="grow"><b>🛡️ ${esc(c.name)}</b> <span class="chip">[${esc(c.tag)}]</span><br><small class="muted">${esc(c.description || '')} · 👥 ${c.count} · 🏆 ${num(c.trophies)} · Min ${c.minTrophies}</small></div><button class="btn btn-sm btn-green" data-join="${c.id}" ${c.open ? '' : 'disabled'}>${c.open ? 'Katıl' : 'Davetli'}</button></div>`).join('') : '<p class="muted">Klan bulunamadı.</p>';
  load();
}

export async function openNotifications() {
  const m = modal('Bildirimler', '<div class="spinner"></div>', 'small');
  try {
    const { notifications } = await api('/profile/notifications');
    m.body.innerHTML = notifications.length ? notifications.map(n => `<div class="friend-row" style="opacity:${n.read ? .6 : 1}">🔔 <div class="grow">${esc(n.text)}<br><small class="muted">${new Date(n.createdAt).toLocaleString('tr-TR')}</small></div></div>`).join('') : '<p class="muted">Bildirim yok.</p>';
    await api('/profile/notifications/read', {});
    document.getElementById('notif-dot').classList.add('hidden');
  } catch (e) { m.body.textContent = e.message; }
}
