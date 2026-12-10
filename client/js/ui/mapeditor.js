/* Harita Editörü + Harita Galerisi. Doğrulama sunucuda da yapılır (istemciye güvenilmez). */
import { api } from '../api.js';
import { S } from '../state.js';
import { net } from '../socket.js';
import { modal, esc, num, toast } from './common.js';
import { sfx } from '../audio.js';
import { themeOf } from '../game/renderer.js';
const { C, MAPS } = window.BL;
const T = 40;

const TOOLS = [
  { id: '#', name: 'Duvar', col: '#8a6e52' }, { id: 'r', name: 'Kaya', col: '#a3adb5' }, { id: 'w', name: 'Su', col: '#3b9cff' },
  { id: 'b', name: 'Çalı', col: '#2f9e44' }, { id: 'd', name: 'Dekor', col: '#ff8fb8' }, { id: '.', name: 'Silgi', col: '#ffffff' }
];
const THEME_NAMES = { meadow: 'Çayır', desert: 'Çöl', snow: 'Kar', lava: 'Lav', jungle: 'Orman', night: 'Gece', candy: 'Şeker', autumn: 'Sonbahar', ruins: 'Harabe', cyber: 'Neon' };
const SIZES = { arena: { w: 30, h: 20 }, ball: { w: 34, h: 18 } };
const emptyRows = kind => Array.from({ length: SIZES[kind].h }, () => '.'.repeat(SIZES[kind].w / 2));

/** Küçük önizleme çizer (galeri/liste). */
export function drawThumb(cv, def) {
  const map = MAPS.fromDef(def), th = themeOf(def.theme), c = cv.getContext('2d');
  const s = cv.width / map.w; cv.height = Math.round(map.h * s);
  for (let y = 0; y < map.h; y++) for (let x = 0; x < map.w; x++) {
    const t = map.tiles[y * map.w + x];
    c.fillStyle = t === 1 ? th.wall : t === 2 ? th.rock : t === 3 ? '#3b9cff' : t === 4 ? th.bush : t === 5 ? (x < map.w / 2 ? '#1b4f9c' : '#a3243f') : (x + y) % 2 ? th.a : th.b;
    c.fillRect(x * s, y * s, s + .5, s + .5);
    if (t === 6) { c.fillStyle = '#ff8fb8'; c.fillRect(x * s + s * .3, y * s + s * .3, s * .4, s * .4); }
  }
}

export function openMapHub(initialTab) {
  const m = modal('🗺️ Haritalar', '<div class="spinner"></div>', 'wide');
  let tab = initialTab || 'gallery', sort = 'new', kind = '';
  const render = async () => {
    const tabs = `<div class="mtabs"><button class="mtab ${tab === 'gallery' ? 'on' : ''}" data-t="gallery">🌍 Galeri</button><button class="mtab ${tab === 'mine' ? 'on' : ''}" data-t="mine">🛠️ Haritalarım</button></div>`;
    let data;
    try { data = tab === 'gallery' ? await api(`/maps?sort=${sort}${kind ? '&kind=' + kind : ''}`) : await api('/maps/mine'); } catch (e) { toast(e.message, 'err'); return m.close(); }
    const maps = data.maps;
    const card = mp => `<div class="card map-card"><canvas class="map-thumb" width="240" data-th="${mp.id}"></canvas><b>${esc(mp.name)}</b><small class="muted">${esc(mp.description || 'Açıklama yok')}</small>
      <div class="row wrap"><span class="chip">${mp.kind === 'ball' ? '⚽ Savaş Topu' : '⚔️ Arena'}</span><span class="chip">👤 ${esc(mp.author)}</span>${mp.approved ? '<span class="chip" style="background:#169955">✔ Onaylı</span>' : ''}${tab === 'mine' ? `<span class="chip">${{ draft: '📝 Taslak', published: '🌍 Yayında', flagged: '⚠️ İncelemede', removed: '⛔ Kaldırıldı' }[mp.status]}</span>${mp.valid ? '' : '<span class="chip" style="background:#b3203c">Oynanamaz</span>'}` : ''}</div>
      <div class="row wrap"><span class="chip">❤️ ${mp.likes}</span><span class="chip">🎮 ${mp.plays}</span></div>
      <div class="row wrap"><button class="btn btn-sm btn-play" data-play="${mp.id}" data-kind="${mp.kind}">▶ Dene</button>${tab === 'gallery' ? `${mp.mine ? '' : `<button class="btn btn-sm ${mp.liked ? 'btn-red' : 'btn-blue'}" data-like="${mp.id}">${mp.liked ? '💔' : '❤️'}</button><button class="btn btn-sm btn-ghost" data-rep="${mp.id}">🚩</button>`}` : `<button class="btn btn-sm btn-blue" data-edit="${mp.id}">Düzenle</button>${mp.status === 'published' ? `<button class="btn btn-sm btn-ghost" data-unpub="${mp.id}">Yayından kaldır</button>` : mp.status === 'draft' ? `<button class="btn btn-sm btn-green" data-pub="${mp.id}">Yayınla</button>` : ''}<button class="btn btn-sm btn-red" data-del="${mp.id}">Sil</button>`}</div></div>`;
    m.body.innerHTML = tabs + (tab === 'gallery'
      ? `<div class="row wrap" style="margin-bottom:8px"><select id="srt"><option value="new" ${sort === 'new' ? 'selected' : ''}>En yeni</option><option value="popular" ${sort === 'popular' ? 'selected' : ''}>En beğenilen</option><option value="approved" ${sort === 'approved' ? 'selected' : ''}>Onaylılar önce</option></select><select id="knd"><option value="">Tüm türler</option><option value="arena" ${kind === 'arena' ? 'selected' : ''}>Arena</option><option value="ball" ${kind === 'ball' ? 'selected' : ''}>Savaş Topu</option></select></div>`
      : `<div class="row wrap" style="margin-bottom:8px"><button class="btn btn-play" id="new-arena">➕ Yeni Arena Haritası</button><button class="btn btn-green" id="new-ball">➕ Yeni Savaş Topu Haritası</button><span class="muted">${maps.length}/${data.max} harita</span></div>`)
      + (maps.length ? `<div class="shop-grid" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">${maps.map(card).join('')}</div>` : `<p class="muted">${tab === 'gallery' ? 'Henüz yayınlanmış harita yok. İlk haritayı sen yap!' : 'Henüz haritan yok. Yukarıdan yeni bir harita oluştur.'}</p>`)
      + `<p class="muted" style="font-size:12px">Oyuncu haritaları Antrenman modunda denenebilir. Eşleşmeli ve odalı maçlar şimdilik yerleşik haritalarla oynanır.</p>`;
    m.body.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; render(); });
    maps.forEach(mp => { const cv = m.body.querySelector(`[data-th="${mp.id}"]`); if (cv) drawThumb(cv, mp); });
    const s1 = m.body.querySelector('#srt'); if (s1) s1.onchange = () => { sort = s1.value; render(); };
    const s2 = m.body.querySelector('#knd'); if (s2) s2.onchange = () => { kind = s2.value; render(); };
    const nb = (id, k) => { const b = m.body.querySelector(id); if (b) b.onclick = () => { m.close(); openEditor(null, k); }; }; nb('#new-arena', 'arena'); nb('#new-ball', 'ball');
    const on = (attr, fn) => m.body.querySelectorAll(`[${attr}]`).forEach(b => b.onclick = async () => { try { await fn(b.getAttribute(attr), b); } catch (e) { toast(e.message, 'err'); } });
    on('data-play', (id, b) => { m.close(); startTest(id, b.dataset.kind); });
    on('data-like', async id => { await api(`/maps/${id}/like`, {}); sfx('coin'); render(); });
    on('data-rep', async id => { await api(`/maps/${id}/report`, { reason: 'Uygunsuz içerik' }); toast('Rapor gönderildi. Teşekkürler!', 'ok'); render(); });
    on('data-edit', id => { const mp = maps.find(x => x.id === id); m.close(); openEditor(mp); });
    on('data-pub', async id => { try { await api(`/maps/${id}/publish`, {}); toast('Harita yayınlandı!', 'ok'); sfx('win'); } catch (e) { toast(e.message, 'err', 5000); } render(); });
    on('data-unpub', async id => { await api(`/maps/${id}/unpublish`, {}); render(); });
    on('data-del', async id => { if (!confirm('Bu haritayı silmek istediğine emin misin?')) return; await api(`/maps/${id}`, null, 'DELETE'); render(); });
  };
  render();
}

export async function startTest(id, kind) {
  const mode = kind === 'ball' ? 'brawlball' : (S.mode !== 'brawlball' ? S.mode : 'teambattle');
  try { await net.emit('practice:start', { mode, bid: S.user.selectedBrawler, userMapId: id }); } catch (e) { toast(e.message, 'err', 5000); }
}

export function openEditor(existing, newKind) {
  const st = { id: existing ? existing.id : null, kind: existing ? existing.kind : newKind, mirror: existing ? existing.mirror : 'x', theme: existing ? (existing.theme || 'meadow') : 'meadow', name: existing ? existing.name : '', description: existing ? existing.description : '', rows: existing ? existing.rows.slice() : emptyRows(newKind) };
  const root = document.getElementById('modal-root'), el = document.createElement('div'); el.className = 'ed-screen';
  const m = { body: el, onClose: null, close() { if (!el.isConnected) return; window.removeEventListener('resize', resize); el.remove(); m.onClose && m.onClose(); } };
  let tool = '#', grid = true, sel = null, drag = null, undo = [], dirty = false, validation = null, cs = 24;
  const dims = () => SIZES[st.kind], hw = () => dims().w / 2;
  const grid2 = () => st.rows.map(r => r.split(''));
  const commit = g => { undo.push(st.rows.slice()); if (undo.length > 60) undo.shift(); st.rows = g.map(r => r.join('')); dirty = true; validation = null; draw(); };
  el.innerHTML = `<div class="ed-top"><b class="ed-title">${existing ? 'Haritayı Düzenle' : 'Yeni Harita'}</b><input id="ed-name" maxlength="24" value="${esc(st.name)}" placeholder="Harita adı (3-24)" style="width:170px;padding:6px 8px">
      <span class="grow"></span><button class="btn btn-sm btn-blue" id="ed-val">✔ Doğrula</button><button class="btn btn-sm btn-green" id="ed-save">💾 Kaydet</button><button class="btn btn-sm btn-play" id="ed-test">▶ Test</button><button class="btn btn-sm btn-play" id="ed-pub" style="filter:hue-rotate(60deg)">🌍 Yayınla</button><button class="x-btn" id="ed-close">✕</button></div>
    <div class="ed-main"><div class="ed-pal">${TOOLS.map(t => `<button class="tool ${t.id === tool ? 'on' : ''}" data-tool="${t.id}" title="${t.name}"><i style="background:${t.col}"></i><span>${t.name}</span></button>`).join('')}<button class="tool" data-tool="sel" title="Seç / Taşı / Sil"><i style="background:transparent;border-style:dashed;border-color:#fff"></i><span>Seç</span></button></div>
      <div class="ed-stage"><canvas id="ed-cv"></canvas></div>
      <div class="ed-side"><label>Açıklama<input id="ed-desc" maxlength="120" value="${esc(st.description)}" placeholder="İsteğe bağlı"></label>
        <label>Tema<select id="ed-theme">${Object.entries(THEME_NAMES).map(([k, n]) => `<option value="${k}" ${st.theme === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label>Yansıtma<select id="ed-mirror"><option value="x" ${st.mirror === 'x' ? 'selected' : ''}>Yatay (ayna)</option><option value="rot" ${st.mirror === 'rot' ? 'selected' : ''}>Dönel (180°)</option></select></label>
        <div class="row wrap"><button class="btn btn-sm btn-ghost" id="ed-undo">↶ Geri</button><button class="btn btn-sm btn-ghost" id="ed-grid">▦ Izgara</button><button class="btn btn-sm btn-ghost" id="ed-clear">Temizle</button></div>
        <div id="ed-selbar" class="row wrap hidden"><button class="btn btn-sm btn-red" id="s-del">Seçileni sil</button><button class="btn btn-sm btn-blue" data-mv="-1,0">←</button><button class="btn btn-sm btn-blue" data-mv="0,-1">↑</button><button class="btn btn-sm btn-blue" data-mv="0,1">↓</button><button class="btn btn-sm btn-blue" data-mv="1,0">→</button></div>
        <div class="muted" style="font-size:11px">${st.kind === 'ball' ? 'Kale bölgeleri (koyu) sabittir. ' : ''}Sol yarıyı çiz; sağ yarı otomatik yansır. Mavi/kırmızı noktalar takım başlangıcı, sarı nokta orta: bu alanlar otomatik açılır.</div>
        <div id="ed-msg" style="font-size:12px;font-weight:800"></div></div></div>`;
  root.appendChild(el);
  el.querySelector('#ed-close').onclick = () => m.close();
  const cv = m.body.querySelector('#ed-cv'), ctx = cv.getContext('2d'), q = s => m.body.querySelector(s);
  function resize() { const st2 = q('.ed-stage'); const aw = (st2.clientWidth || 600) - 8, ah = (st2.clientHeight || 400) - 8; cs = Math.max(10, Math.min(32, Math.floor(Math.min(aw / dims().w, ah / dims().h)))); cv.width = dims().w * cs; cv.height = dims().h * cs; draw(); }
  function draw() {
    const d = dims(), th = themeOf(st.theme), map = MAPS.fromDef({ id: 'ed', name: 'ed', kind: st.kind, mirror: st.mirror, theme: st.theme, rows: st.rows });
    for (let y = 0; y < d.h; y++) for (let x = 0; x < d.w; x++) {
      const t = map.tiles[y * d.w + x]; const px = x * cs, py = y * cs;
      ctx.fillStyle = (x + y) % 2 ? th.a : th.b; ctx.fillRect(px, py, cs, cs);
      if (t === 1) { ctx.fillStyle = th.wall; ctx.fillRect(px, py, cs, cs); ctx.fillStyle = th.wallF; ctx.fillRect(px, py + cs * .7, cs, cs * .3); }
      else if (t === 2) { ctx.fillStyle = th.rock; ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * .42, 0, 6.3); ctx.fill(); }
      else if (t === 3) { ctx.fillStyle = '#3b9cff'; ctx.fillRect(px, py, cs, cs); }
      else if (t === 4) { ctx.fillStyle = th.bush; ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * .46, 0, 6.3); ctx.fill(); }
      else if (t === 5) { ctx.fillStyle = x < d.w / 2 ? '#1b4f9c' : '#a3243f'; ctx.fillRect(px, py, cs, cs); }
      else if (t === 6) { ctx.fillStyle = '#ff8fb8'; ctx.beginPath(); ctx.arc(px + cs / 2, py + cs / 2, cs * .22, 0, 6.3); ctx.fill(); }
      if (st.kind === 'ball' && (x < 3 || x >= d.w - 3)) { ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.fillRect(px, py, cs, cs); }
    }
    if (grid) { ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 1; ctx.beginPath(); for (let x = 0; x <= d.w; x++) { ctx.moveTo(x * cs + .5, 0); ctx.lineTo(x * cs + .5, d.h * cs); } for (let y = 0; y <= d.h; y++) { ctx.moveTo(0, y * cs + .5); ctx.lineTo(d.w * cs, y * cs + .5); } ctx.stroke(); }
    ctx.strokeStyle = 'rgba(255,255,255,.8)'; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.moveTo(d.w / 2 * cs, 0); ctx.lineTo(d.w / 2 * cs, d.h * cs); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = `${Math.round(cs * .8)}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const [team, col] of [['A', '#3b9cff'], ['B', '#ff4d6d']]) for (const sp of map.spawns[team]) { ctx.fillStyle = col; ctx.beginPath(); ctx.arc(sp.x / T * cs, sp.y / T * cs, cs * .3, 0, 6.3); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke(); }
    ctx.fillStyle = '#ffd23f'; ctx.beginPath(); ctx.arc(map.center.x / T * cs, map.center.y / T * cs, cs * .25, 0, 6.3); ctx.fill();
    if (sel) { ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 3; ctx.strokeRect(sel.x0 * cs, sel.y0 * cs, (sel.x1 - sel.x0 + 1) * cs, (sel.y1 - sel.y0 + 1) * cs); }
    q('#ed-selbar').classList.toggle('hidden', !sel);
  }
  // fare/dokunma -> ızgara hücresi (sağ yarı, sol yarının aynasına çevrilir)
  const cell = e => { const r = cv.getBoundingClientRect(), d = dims(); return { x: Math.max(0, Math.min(d.w - 1, Math.floor((e.clientX - r.left) / r.width * d.w))), y: Math.max(0, Math.min(d.h - 1, Math.floor((e.clientY - r.top) / r.height * d.h))) }; };
  const toLeft = (x, y) => { const d = dims(); if (x < d.w / 2) return [x, y]; return st.mirror === 'rot' ? [d.w - 1 - x, d.h - 1 - y] : [d.w - 1 - x, y]; };
  let stroke = null;
  const paint = (x, y) => { const [lx, ly] = toLeft(x, y); if (st.kind === 'ball' && lx < 3) return; if (stroke.g[ly][lx] === tool) return; stroke.g[ly][lx] = tool; stroke.changed = true; st.rows = stroke.g.map(r => r.join('')); draw(); };
  cv.onpointerdown = e => {
    cv.setPointerCapture(e.pointerId); const c = cell(e);
    if (tool === 'sel') { drag = { x0: c.x, y0: c.y }; sel = { x0: c.x, y0: c.y, x1: c.x, y1: c.y }; draw(); return; }
    stroke = { g: grid2(), changed: false, before: st.rows.slice() }; paint(c.x, c.y);
  };
  cv.onpointermove = e => { const c = cell(e); if (drag) { sel = { x0: Math.min(drag.x0, c.x), y0: Math.min(drag.y0, c.y), x1: Math.max(drag.x0, c.x), y1: Math.max(drag.y0, c.y) }; draw(); } else if (stroke) paint(c.x, c.y); };
  const up = () => { drag = null; if (stroke) { if (stroke.changed) { undo.push(stroke.before); dirty = true; validation = null; } stroke = null; } };
  cv.onpointerup = up; cv.onpointercancel = up;
  const selCells = () => { const out = []; if (!sel) return out; const d = dims(); for (let y = sel.y0; y <= sel.y1; y++) for (let x = sel.x0; x <= sel.x1; x++) if (x < d.w / 2 && !(st.kind === 'ball' && x < 3)) out.push([x, y]); return out; };
  q('#s-del').onclick = () => { const g = grid2(); selCells().forEach(([x, y]) => g[y][x] = '.'); commit(g); };
  m.body.querySelectorAll('[data-mv]').forEach(b => b.onclick = () => {
    const [dx, dy] = b.dataset.mv.split(',').map(Number), d = dims(), g = grid2(), cells = selCells(), items = cells.map(([x, y]) => [x, y, g[y][x]]);
    const nx = i => i[0] + dx, ny = i => i[1] + dy;
    if (items.some(i => nx(i) < (st.kind === 'ball' ? 3 : 0) || nx(i) >= d.w / 2 || ny(i) < 0 || ny(i) >= d.h)) return toast('Seçim sol yarının dışına çıkamaz.', 'warn');
    items.forEach(i => g[i[1]][i[0]] = '.'); items.forEach(i => g[ny(i)][nx(i)] = i[2]);
    sel = { x0: sel.x0 + dx, y0: sel.y0 + dy, x1: sel.x1 + dx, y1: sel.y1 + dy }; commit(g);
  });
  m.body.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { tool = b.dataset.tool; if (tool !== 'sel') sel = null; m.body.querySelectorAll('[data-tool]').forEach(x => x.classList.toggle('on', x === b)); draw(); });
  q('#ed-undo').onclick = () => { const p = undo.pop(); if (p) { st.rows = p; validation = null; draw(); } };
  q('#ed-grid').onclick = () => { grid = !grid; draw(); };
  q('#ed-clear').onclick = () => { if (confirm('Tüm çizim temizlensin mi?')) { commit(emptyRows(st.kind).map(r => r.split(''))); sel = null; draw(); } };
  q('#ed-theme').onchange = e => { st.theme = e.target.value; dirty = true; draw(); };
  q('#ed-mirror').onchange = e => { st.mirror = e.target.value; dirty = true; validation = null; draw(); };
  q('#ed-name').oninput = e => { st.name = e.target.value; dirty = true; }; q('#ed-desc').oninput = e => { st.description = e.target.value; dirty = true; };
  const body = () => ({ id: st.id || undefined, name: st.name, description: st.description, kind: st.kind, mirror: st.mirror, theme: st.theme, rows: st.rows });
  const msg = (t, ok) => { const el = q('#ed-msg'); el.style.color = ok ? '#7dffb0' : '#ff8da1'; el.innerHTML = t; };
  const showVal = v => { validation = v; msg(v.ok ? '✔ Harita oynanabilir!' : v.errors.map(e => '✖ ' + esc(e)).join('<br>'), v.ok); };
  q('#ed-val').onclick = async () => { try { showVal(await api('/maps/validate', body())); } catch (e) { msg('✖ ' + esc(e.message)); } };
  const save = async () => { const r = await api('/maps', body()); st.id = r.map.id; dirty = false; showVal(r.validation); return r; };
  q('#ed-save').onclick = async () => { try { await save(); toast('Harita kaydedildi.', 'ok'); sfx('coin'); } catch (e) { msg('✖ ' + esc(e.message)); } };
  q('#ed-test').onclick = async () => { try { const r = await save(); if (!r.validation.ok) return toast('Önce haritadaki sorunları düzelt.', 'warn'); m.close(); startTest(st.id, st.kind); } catch (e) { msg('✖ ' + esc(e.message)); } };
  q('#ed-pub').onclick = async () => { try { await save(); const r = await api(`/maps/${st.id}/publish`, {}); toast('Harita yayınlandı!', 'ok'); sfx('win'); showVal(r.validation); } catch (e) { msg('✖ ' + esc(e.message)); if (e.message.startsWith('Harita yayınlanamaz')) { try { showVal(await api('/maps/validate', body())); } catch (_) {} } } };
  m.onClose = () => { if (dirty) toast('Kaydedilmemiş değişiklikler kapatıldı.', 'warn'); };
  setTimeout(resize, 30); window.addEventListener('resize', resize);
}
