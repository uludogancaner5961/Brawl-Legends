(function () {
  const $ = (s, r = document) => r.querySelector(s);
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let token = localStorage.getItem('bl_admin_token');
  async function api(path, body) {
    const opt = { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token } };
    if (body) opt.body = JSON.stringify(body);
    const r = await fetch('/api' + path, opt); const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'Hata ' + r.status); return d;
  }
  const view = $('#view'); let tab = 'stats', page = 0, q = '';
  async function enter() {
    try { const me = await api('/admin/me'); $('#login').classList.add('hidden'); $('#panel').classList.remove('hidden'); $('#who').textContent = me.username; render(); }
    catch (e) { $('#login').classList.remove('hidden'); $('#panel').classList.add('hidden'); if (token) $('#le').textContent = 'Yönetici yetkisi doğrulanamadı: ' + e.message; token = null; }
  }
  $('#lf').onsubmit = async e => {
    e.preventDefault(); $('#le').textContent = '';
    try { const f = Object.fromEntries(new FormData(e.target)); const r = await fetch('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(f) }); const d = await r.json(); if (!r.ok) throw new Error(d.error); token = d.token; localStorage.setItem('bl_admin_token', token); enter(); }
    catch (ex) { $('#le').textContent = ex.message; }
  };
  $('#out').onclick = () => { localStorage.removeItem('bl_admin_token'); token = null; location.reload(); };
  document.querySelectorAll('#nav button').forEach(b => b.onclick = () => { tab = b.dataset.t; document.querySelectorAll('#nav button').forEach(x => x.classList.toggle('active', x === b)); render(); });
  async function render() {
    view.innerHTML = '<p>Yükleniyor…</p>';
    try { await ({ stats, players, matches, maps, announce })[tab](); } catch (e) { view.innerHTML = '<p class="error">' + esc(e.message) + '</p>'; }
  }
  let mapFilter = 'flagged';
  async function maps() {
    const d = await api('/admin/maps?status=' + mapFilter);
    const ST = { draft: 'Taslak', published: 'Yayında', flagged: 'İncelemede', removed: 'Kaldırıldı' };
    view.innerHTML = `<div class="panel"><div style="margin-bottom:8px">${['flagged', 'published', 'removed', 'draft', ''].map(f => `<button class="btn btn-sm ${f === mapFilter ? 'btn-green' : ''}" data-f="${f}">${f ? ST[f] : 'Hepsi'}</button>`).join(' ')}</div>
      ${d.maps.length ? `<table><tr><th>Harita</th><th>Yazar</th><th>Tür</th><th>Durum</th><th>❤️</th><th>🚩</th><th>İşlem</th></tr>${d.maps.map(m => `<tr><td><b>${esc(m.name)}</b><br><small>${esc(m.description)}</small>${m.reportReasons.length ? '<br><small>Rapor: ' + m.reportReasons.map(esc).join(' | ') + '</small>' : ''}</td><td>${esc(m.author)}</td><td>${m.kind === 'ball' ? 'Savaş Topu' : 'Arena'}</td><td>${ST[m.status]}${m.approved ? ' ✔' : ''}</td><td>${m.likes}</td><td>${m.reports}</td><td>${m.status !== 'removed' ? `<button class="btn btn-sm btn-green" data-a="approve" data-id="${esc(m.id)}">Onayla</button> <button class="btn btn-sm btn-red" data-a="remove" data-id="${esc(m.id)}">Kaldır</button>` : `<button class="btn btn-sm" data-a="restore" data-id="${esc(m.id)}">Geri yükle</button>`}</td></tr>`).join('')}</table>` : '<p>Bu durumda harita yok.</p>'}</div>`;
    view.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { mapFilter = b.dataset.f; render(); });
    view.querySelectorAll('[data-a]').forEach(b => b.onclick = async () => { try { await api(`/admin/maps/${b.dataset.id}/${b.dataset.a}`, {}); render(); } catch (e) { alert(e.message); } });
  }
  async function stats() {
    const d = await api('/admin/stats');
    const up = s => Math.floor(s / 3600) + 's ' + Math.floor(s % 3600 / 60) + 'dk';
    view.innerHTML = `<div class="cards"><div class="stat"><b>${d.online}</b><span>Çevrimiçi oyuncu</span></div><div class="stat"><b>${d.live.matches || 0}</b><span>Canlı maç</span></div><div class="stat"><b>${d.live.playersInMatch || 0}</b><span>Maçtaki oyuncu</span></div><div class="stat"><b>${d.totals.users}</b><span>Toplam kayıt</span></div><div class="stat"><b>${d.totals.matches}</b><span>Toplam maç</span></div><div class="stat"><b>${d.totals.matches24}</b><span>Son 24 saat maç</span></div><div class="stat"><b>${d.totals.banned}</b><span>Yasaklı</span></div></div>
    <div class="panel"><b>Sunucu</b><p>Çalışma süresi: ${up(d.server.uptimeSec)} · Bellek: ${d.server.memoryMB} MB · CPU yükü: ${d.server.load.toFixed(2)} · Node ${esc(d.server.node)}</p></div>
    <div class="panel"><b>Eşleştirme kuyrukları</b><p>${Object.entries(d.queues).map(([k, v]) => `${esc(k)}: ${v}`).join(' · ')}</p><b>Canlı maçlar (mod)</b><p>${Object.entries(d.live.byMode || {}).map(([k, v]) => `${esc(k)}: ${v}`).join(' · ') || '—'}</p></div>
    <div class="panel"><b>Maç istatistikleri (mod bazında)</b><table><tr><th>Mod</th><th>Maç</th><th>Ort. süre (sn)</th></tr>${d.byMode.map(m => `<tr><td>${esc(m._id)}</td><td>${m.n}</td><td>${Math.round(m.avg || 0)}</td></tr>`).join('')}</table></div>
    <button class="btn btn-blue btn-sm" id="rf">Yenile</button>`;
    $('#rf').onclick = render;
  }
  async function players() {
    const d = await api('/admin/players?page=' + page + '&q=' + encodeURIComponent(q));
    view.innerHTML = `<div class="row" style="margin-bottom:10px"><input id="sq" placeholder="Kullanıcı adı / e-posta ara" value="${esc(q)}" class="grow"><button class="btn btn-blue btn-sm" id="sb">Ara</button></div>
    <div class="panel"><table><tr><th>Kullanıcı</th><th>E-posta</th><th>Kupa</th><th>G/M</th><th>Durum</th><th></th></tr>${d.players.map(p => `<tr><td><b>${esc(p.username)}</b> ${p.role === 'admin' ? '<span class="tag adm">ADMIN</span>' : ''}</td><td>${esc(p.email)}</td><td>${p.trophies}</td><td>${p.wins}/${p.losses}</td><td>${p.banned ? '<span class="tag ban">YASAKLI</span>' : p.online ? '<span class="tag on">ÇEVRİMİÇİ</span>' : '<span class="tag">çevrimdışı</span>'}</td>
    <td><button class="btn btn-sm btn-blue" data-v="${p.id}">Detay</button> ${p.role === 'admin' ? '' : p.banned ? `<button class="btn btn-sm btn-green" data-u="${p.id}">Banı Kaldır</button>` : `<button class="btn btn-sm btn-red" data-b="${p.id}" data-n="${esc(p.username)}">Banla</button>`}</td></tr>`).join('')}</table></div>
    <div class="row"><button class="btn btn-sm" id="pp" ${page ? '' : 'disabled'}>◀</button><span>Sayfa ${page + 1} / ${Math.max(1, Math.ceil(d.total / 20))} (${d.total} oyuncu)</span><button class="btn btn-sm" id="pn" ${(page + 1) * 20 < d.total ? '' : 'disabled'}>▶</button></div><div id="detail"></div>`;
    $('#sb').onclick = () => { q = $('#sq').value; page = 0; render(); }; $('#sq').onkeydown = e => { if (e.key === 'Enter') $('#sb').click(); };
    $('#pp').onclick = () => { page--; render(); }; $('#pn').onclick = () => { page++; render(); };
    view.querySelectorAll('[data-b]').forEach(b => b.onclick = async () => { const reason = prompt(b.dataset.n + ' için ban nedeni:', 'Kural ihlali'); if (reason === null) return; const h = prompt('Süre (saat). Boş bırakırsan kalıcı:', ''); try { await api('/admin/ban', { userId: b.dataset.b, reason, hours: h ? Number(h) : 0 }); render(); } catch (e) { alert(e.message); } });
    view.querySelectorAll('[data-u]').forEach(b => b.onclick = async () => { try { await api('/admin/unban', { userId: b.dataset.u }); render(); } catch (e) { alert(e.message); } });
    view.querySelectorAll('[data-v]').forEach(b => b.onclick = async () => {
      const p = await api('/admin/player/' + b.dataset.v), u = p.user;
      $('#detail').innerHTML = `<div class="panel"><h3>${esc(u.username)} <small>(${esc(u.email)})</small></h3><p>Seviye ${u.level} · 🏆 ${u.trophies} · Galibiyet ${u.wins} · Mağlubiyet ${u.losses} · Beraberlik ${u.draws} · 🪙 ${u.gold} · 💎 ${u.gems}</p><p>Öldürme ${u.stats.kills} · Hasar ${u.stats.damage} · Gol ${u.stats.goals} · Maç ${u.stats.matches}</p><p>Karakterler: ${u.brawlers.map(x => esc(x.id) + '(Sv' + x.level + ',🏆' + x.trophies + ')').join(', ')}</p>${p.banned ? `<p class="error">Yasaklı: ${esc(p.banReason)} (${new Date(p.bannedUntil).toLocaleString('tr-TR')} tarihine kadar)</p>` : ''}<p>Son maçlar: ${p.matches.map(m => esc(m.mode) + (m.winner ? ' (' + m.winner + ')' : '')).join(' · ') || '—'}</p></div>`;
    });
  }
  async function matches() {
    const d = await api('/admin/matches');
    view.innerHTML = `<div class="panel"><table><tr><th>Zaman</th><th>Mod</th><th>Harita</th><th>Skor</th><th>Süre</th><th>Oyuncular</th></tr>${d.matches.map(m => `<tr><td>${new Date(m.endedAt).toLocaleString('tr-TR')}</td><td>${esc(m.mode)}${m.ranked ? ' 🏆' : ''}</td><td>${esc(m.mapId)}</td><td>${m.score ? m.score.A + '-' + m.score.B : ''} (${esc(m.winner)})</td><td>${m.duration}s</td><td>${m.players.map(p => esc(p.username) + '[' + p.team + ']').join(', ')}</td></tr>`).join('')}</table></div>`;
  }
  async function announce() {
    view.innerHTML = `<div class="panel"><h3>Oyun içi duyuru</h3><p>Tüm çevrimiçi oyunculara anında gösterilir.</p><textarea id="at" maxlength="200" placeholder="Duyuru metni (en fazla 200 karakter)"></textarea><br><button class="btn btn-play" id="as">Gönder</button><div id="ar" class="muted"></div></div>`;
    $('#as').onclick = async () => { try { const r = await api('/admin/announce', { text: $('#at').value }); $('#ar').textContent = r.delivered + ' çevrimiçi oyuncuya gönderildi.'; $('#at').value = ''; } catch (e) { $('#ar').textContent = e.message; } };
  }
  if (token) enter();
})();
