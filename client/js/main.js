import { api, setToken, getToken, esc } from './api.js';
import { S, setUser, onUser, refreshUser } from './state.js';
import { net } from './socket.js';
import { initAuth } from './auth.js';
import { settings, sfx, unlockAudio, applyMusic, stopMusic } from './audio.js';
import { $, $$, toast, modal, closeAllModals, portraitURL, num, leagueBadge } from './ui/common.js';
import { updateTopbar, startHero, openModePicker, updateMode } from './ui/menu.js';
import { openCharacters } from './ui/character-select.js';
import { openShop, openQuests } from './ui/shop.js';
import { openBoxes } from './ui/boxes.js';
import { openRoad } from './ui/road.js';
import { openMapHub } from './ui/mapeditor.js';
import { openPass } from './ui/pass.js';
import { battleCardHTML } from './ui/common.js';
import { showRewards } from './ui/rewards.js';
import { maybeShowWelcomeGift, maybeShowGift2, maybeShowGift3 } from './ui/gift.js';
import { openProfile, openSettings } from './ui/profile.js';
import { openLeaderboard } from './ui/leaderboard.js';
import { openFriends, openNotifications } from './ui/social.js';
import { openClan } from './ui/clan.js';
import { renderLobby, openSpectate } from './ui/lobby.js';
import { GameSession } from './game/engine.js';
const { C, CH } = window.BL;

const screens = ['boot', 'auth', 'menu', 'lobby', 'game', 'result'];
function show(name) { screens.forEach(s => $('#screen-' + s).classList.toggle('active', s === name)); S.screen = name; }
const home = () => { show(S.room ? 'lobby' : 'menu'); if (S.room) renderLobby(() => { S.room = null; show('menu'); }); applyMusicFor(); };
function applyMusicFor() { if (S.screen === 'game') stopMusic(); else applyMusic(); }

// ---------------------------------------------------------------- oturum
async function enter(user) {
  setUser(user);
  await net.connect();
  show('menu'); startHero(); applyMusic();
  setTimeout(() => { const w = () => { maybeShowWelcomeGift(S.user, () => maybeShowGift3(S.user)) || maybeShowGift3(S.user); }; if (!maybeShowGift2(S.user, w)) w(); }, 500);
  const n = (await api('/profile/notifications').catch(() => ({ notifications: [] }))).notifications; if (n.some(x => !x.read)) $('#notif-dot').classList.remove('hidden');
  api('/economy/quests').then(r => $('#quest-dot').classList.toggle('hidden', !r.quests.some(q => !q.done && q.progress > 0))).catch(() => {});
}
function logout() {
  if (S.session) endSession(); setToken(null); net.disconnect(); S.user = null; S.room = null; stopMusic(); show('auth');
}
async function boot() {
  initAuth(enter);
  onUser(updateTopbar);
  if (getToken()) { try { const r = await api('/auth/me'); await enter(r.user); return; } catch (e) { setToken(null); if (e.banned) toast(e.message, 'err', 6000); } }
  show('auth');
}
['pointerdown', 'keydown'].forEach(ev => window.addEventListener(ev, () => unlockAudio(), { once: true }));

// ---------------------------------------------------------------- menü bağlantıları
const panels = { characters: () => openCharacters(), shop: () => openShop(), chests: openBoxes, road: openRoad, maps: () => openMapHub(), quests: openQuests, friends: () => openFriends(() => home()), clan: openClan, pass: () => openPass(),  leaderboard: openLeaderboard, spectate: openSpectate };
window.BL.panels = panels;
$$('[data-open]').forEach(b => b.onclick = () => panels[b.dataset.open]());
$('#btn-profile').onclick = () => openProfile();
$('#btn-settings').onclick = () => openSettings(logout);
$('#btn-notif').onclick = () => openNotifications();
const handlers = {
  find: () => queue(),
  train: async () => { try { await net.emit('practice:start', { mode: S.mode, bid: S.user.selectedBrawler }); } catch (e) { toast(e.message, 'err'); } },
  room: async () => { try { const r = await net.emit('room:create', { mode: S.mode, bid: S.user.selectedBrawler }); S.room = r.room; home(); } catch (e) { toast(e.message, 'err'); } },
  join: async code => { try { const r = await net.emit('room:join', { code, bid: S.user.selectedBrawler }); S.room = r.room; home(); } catch (e) { toast(e.message, 'err'); } }
};
$('#btn-mode').onclick = () => openModePicker(handlers);
$('#btn-play').onclick = () => queue();

// ---------------------------------------------------------------- eşleştirme
let mmTimer = null, mmSeq = 0;
// Eşleşme durumu: idle -> searching -> (match:start) -> in-game. match:start, queue:join onayından ÖNCE gelebilir
// (kuyruğa son giren oyuncuda eşleşme anında kurulur); bu yüzden onay geldiğinde oyunda isek ekran asla açılmaz.
async function queue() {
  if (S.inGame || S.session) return toast('Zaten bir maçtasın.', 'warn');
  const seq = ++mmSeq, t0 = Date.now();
  let res;
  try { res = await net.emit('queue:join', { mode: S.mode, bid: S.user.selectedBrawler }); } catch (e) { return toast(e.message, 'err'); }
  if (seq !== mmSeq || S.inGame || S.session || (res && res.matched)) return;   // maç zaten başladı / iptal edildi
  $('#mm-overlay').classList.remove('hidden'); $('#mm-title').textContent = C.MODES[S.mode].icon + ' ' + C.MODES[S.mode].name + ' - rakipler aranıyor…'; $('#mm-info').textContent = 'Kuyrukta bekleniyor';
  clearInterval(mmTimer); mmTimer = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); $('#mm-time').textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }, 500);
}
function closeMM() { mmSeq++; $('#mm-overlay').classList.add('hidden'); clearInterval(mmTimer); mmTimer = null; }
$('#btn-mm-cancel').onclick = async () => { try { await net.emit('queue:leave'); } catch (e) {} closeMM(); };
net.on('queue:status', d => { if (S.inGame || $('#mm-overlay').classList.contains('hidden')) return; $('#mm-info').textContent = `Kuyruktaki oyuncu: ${d.inQueue} · Gereken: ${d.need} (${d.waited >= 15 ? 'yeterli oyuncu yoksa eldekilerle başlar' : 'dengeli eşleşme aranıyor'})`; });
net.on('queue:error', d => { closeMM(); toast(d.error, 'err'); });

// ---------------------------------------------------------------- maç
function startGame(info) {
  closeMM(); closeAllModals(); if (S.session) endSession();
  show('game'); stopMusic(); S.inGame = true;
  $('#spec-bar').classList.toggle('hidden', !info.spectator); $('#btn-leave-game').classList.toggle('hidden', !!info.spectator);
  S.session = new GameSession({ info, canvas: $('#game-canvas') }); S.session.start();
  if (info.resume) toast('Maça geri döndün!', 'ok');
  else if (!info.spectator && !info.practice && info.players && info.players.length > 1) showVs(info);
}
/** Maç yükleme ekranı: savaş kartlarıyla takımlar (kısa, dokunarak geçilebilir). */
function showVs(info) {
  const mk = t => info.players.filter(p => p.team === t).map(p => battleCardHTML({ name: p.name, avatar: p.avatar, bid: p.bid, level: p.level, trophies: p.trophies, style: p.style })).join('');
  const el = document.createElement('div'); el.className = 'vs-screen';
  el.innerHTML = `<div class="vs-t" style="color:#4cb0ff">${C.MODES[info.mode].icon} ${esc(C.MODES[info.mode].name)}</div><div class="vs-teams"><div class="vs-col">${mk('A')}</div><div class="vs-mid">VS</div><div class="vs-col b">${mk('B')}</div></div>`;
  document.body.appendChild(el); sfx('reveal');
  const done = () => { el.style.transition = 'opacity .3s'; el.style.opacity = 0; setTimeout(() => el.remove(), 320); };
  el.onclick = done; setTimeout(done, 2400);
}
function endSession() { if (S.session) { S.session.stop(); S.session = null; } S.inGame = false; }
net.on('match:start', info => { if (S.session && S.session.info.matchId === info.matchId) return; startGame(info); });
net.on('spectate:start', info => startGame(info));
net.on('spectate:end', () => { toast('Maç bitti.', 'warn'); leaveToMenu(); });
net.on('match:aborted', d => { toast(d.reason || 'Maç iptal edildi.', 'warn'); leaveToMenu(); });
function leaveToMenu() { endSession(); refreshUser().catch(() => {}); home(); }
$('#btn-leave-game').onclick = () => {
  const m = modal('Maçtan ayrıl?', `<p>${S.session && S.session.info.practice ? 'Antrenman sona erecek.' : 'Maçtan ayrılırsan <b>mağlubiyet</b> sayılır ve kupa kaybedebilirsin.'}</p><div class="row"><button class="btn btn-red grow" id="lv-yes">Ayrıl</button><button class="btn btn-green grow" id="lv-no">Devam et</button></div>`, 'small');
  m.body.querySelector('#lv-no').onclick = () => m.close();
  m.body.querySelector('#lv-yes').onclick = async () => { m.close(); try { await net.emit('g:leave'); } catch (e) {} leaveToMenu(); };
};
$('#btn-spec-exit').onclick = async () => { try { await net.emit('spectate:leave'); } catch (e) {} leaveToMenu(); };

net.on('match:result', r => {
  setTimeout(() => {
    if (!S.session) return; endSession();
    show('result'); sfx(r.mine.result === 'win' ? 'win' : r.mine.result === 'loss' ? 'lose' : 'beep');
    const m = r.mine, titles = { win: 'ZAFER!', loss: 'YENİLGİ', draw: 'BERABERE' };
    const sc = r.score, mode = C.MODES[r.mode];
    $('#result-body').innerHTML = `<div class="result-title ${m.result}">${titles[m.result]}</div><div class="chip" style="font-size:18px">${mode.icon} ${mode.name} · ${sc.A} - ${sc.B}${!r.ranked && !r.practice ? ' · Dostluk maçı' : ''}</div>
      <div class="card" style="min-width:min(92vw,460px)"><div class="row wrap" style="justify-content:center;font-size:22px;font-weight:900"><span style="color:${m.trophyDelta > 0 ? '#7dffb0' : m.trophyDelta < 0 ? '#ff8da1' : '#fff'}">🏆 ${m.trophyDelta > 0 ? '+' : ''}${m.trophyDelta || 0}</span><span>⭐ +${m.xp || 0} XP</span><span>🪙 +${m.gold || 0}</span><span>⚡ +${m.power || 0}</span>${m.chest ? `<span>🎁 ${C.CHESTS[m.chest].name}!</span>` : ''}</div>${m.levelUp ? '<div style="text-align:center;color:#ffd23f;font-weight:900;margin-top:6px">🎉 SEVİYE ATLADIN!</div>' : ''}</div>
      <div class="card" style="min-width:min(92vw,460px)"><table><tr><th>Oyuncu</th><th>Karakter</th><th>☠</th><th>💥</th><th>⚽</th></tr>${r.players.map(p => `<tr style="color:${p.team === 'A' ? '#8fc9ff' : '#ff9bb0'}"><td><b>${esc(p.name)}</b> ${p.result === 'win' ? '🏆' : ''}</td><td>${esc(CH.byId[p.bid].name)}</td><td>${p.kills}</td><td>${num(p.damage)}</td><td>${p.goals}</td></tr>`).join('')}</table></div>
      <button class="btn btn-play btn-big" id="res-ok">DEVAM</button>`;
    (m.quests || []).forEach(q => toast('Görev tamamlandı: ' + q.desc, 'ok', 4500));
    if (m.pass && m.pass.xp) { const el = document.createElement('div'); el.className = 'chip'; el.style.cssText = 'font-size:16px;margin:6px'; el.innerHTML = `🌟 Geçiş +${m.pass.xp} XP${m.pass.tierUp ? ` · <b>${m.pass.tierUp} kademe atladın! (Kademe ${m.pass.tier})</b>` : ''}`; $('#result-body').insertBefore(el, $('#res-ok')); }
    const cqs = m.cquests || []; if (cqs.length) { sfx('claim'); cqs.forEach(q => toast('Karakter görevi tamamlandı: ' + q.desc, 'ok', 5000)); setTimeout(() => showRewards(cqs.flatMap(q => q.rewards), { title: 'KARAKTER GÖREVİ TAMAMLANDI!' }), 600); }
    $('#res-ok').onclick = () => { refreshUser().catch(() => {}); home(); };
  }, 1800);
});

// ---------------------------------------------------------------- oda / sosyal / sistem olayları
net.on('room:update', r => { S.room = r; if (S.screen === 'lobby') renderLobby(() => { S.room = null; show('menu'); }); else if (r.state === 'lobby' && S.screen === 'menu' && !S.session && !$('#modal-root').children.length) { /* menüde kal */ } });
net.on('room:closed', () => { S.room = null; if (S.screen === 'lobby') show('menu'); });
net.on('invite', d => toast(`${d.from} seni "${C.MODES[d.mode].name}" odasına davet etti!`, 'warn', 12000, { label: 'Katıl', fn: () => { if (S.inGame) return toast('Önce maçı bitir.', 'warn'); handlers.join(d.code); } }));
net.on('notify', d => { toast('🔔 ' + d.text, '', 5000); $('#notif-dot').classList.remove('hidden'); if (d.type === 'clan_invite' || d.type.startsWith('friend')) sfx('coin'); });
net.on('announcement', d => { toast('📢 ' + d.text, 'warn', 8000); const a = $('#announce'); a.textContent = '📢 ' + d.text; a.classList.remove('hidden'); setTimeout(() => a.classList.add('hidden'), 15000); });
net.on('kicked', d => { toast(d.reason, 'err', 6000); logout(); });
net.on('banned', d => { toast('Yasaklandın: ' + d.reason, 'err', 8000); logout(); });
net.on('disconnected', () => { if (S.inGame) $('#conn-warn').classList.remove('hidden'); });
net.on('connected', () => $('#conn-warn').classList.add('hidden'));
net.on('connect_error', e => { if (e && e.message === 'banned') logout(); });
window.addEventListener('error', e => console.error('[client]', e.message));

boot();
window.BLDebug = { S };
