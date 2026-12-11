import { S, onUser } from '../state.js';
import { net } from '../socket.js';
import { $, esc, modal, avatarHTML, portraitURL, num, toast, nameHTML } from './common.js';
import { drawPortrait, drawBrawler } from '../game/player.js';
const { C, CH } = window.BL;

export function updateTopbar(u) {
  if (!u) return;
  $('#pp-name').innerHTML = nameHTML(u.username, u.style); { const pd = $('#pass-dot'); if (pd) pd.classList.toggle('hidden', !u.passClaimable); } $('#pp-level').textContent = 'Sv ' + u.level; $('#pp-xp').style.width = (u.xp / u.xpNeed * 100) + '%';
  $('#pp-trophies').textContent = num(u.trophies); const l = u.league; const sm = $('#pp-league'); sm.textContent = l.name; sm.style.color = l.color;
  $('#pp-gold').textContent = num(u.gold); $('#pp-gems').textContent = num(u.gems); $('#pp-power').textContent = num(u.power);
  const av = $('#top-avatar'), c = av.getContext('2d'); c.clearRect(0, 0, 56, 56);
  if (u.avatar.startsWith('char:')) drawPortrait(av, u.avatar.slice(5), { zoom: 2.4 }); else { c.fillStyle = '#0d0627'; c.fillRect(0, 0, 56, 56); c.font = '34px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(u.avatar.slice(5), 28, 30); }
  $('#chest-dot').classList.toggle('hidden', !(u.chests.small + u.chests.big + u.chests.legend));
  $('#road-dot').classList.toggle('hidden', !(u.road && u.road.claimable)); $('#road-dot').parentElement.classList.toggle('hot', !!(u.road && u.road.claimable));
  updateHero(u); updateMode();
}
let heroT = 0, heroRaf = 0, heroId = null;
export function updateHero(u) {
  const b = u.brawlers.find(x => x.id === u.selectedBrawler) || u.brawlers[0], ch = CH.byId[b.id], st = CH.stats(b.id, b.level);
  heroId = b.id; heroSkin = (u.selectedSkins || {})[b.id];
  $('#hero-name').textContent = ch.name; $('#hero-sub').textContent = `${ch.cls} · Seviye ${b.level} · 🏆 ${b.trophies}`;
  $('#hero-stats').innerHTML = `<span class="chip">❤️ ${num(st.hp)}</span><span class="chip">💥 ${num(Math.round(ch.attack.dmg * (ch.attack.count || 1) * st.dmgMul))}</span><span class="chip">🎯 ${ch.attack.range}</span><span class="chip">★ ${esc(ch.super.name)}</span>`;
}
let heroSkin = null;
export function startHero() {
  const cv = $('#hero-canvas'), c = cv.getContext('2d'); cancelAnimationFrame(heroRaf);
  const loop = () => { if (!document.getElementById('screen-menu').classList.contains('active')) { heroRaf = requestAnimationFrame(loop); return; } heroT += .016; c.clearRect(0, 0, 360, 360); if (heroId) { const colors = heroSkin && CH.skinById[heroSkin] ? CH.skinById[heroSkin].colors : null; drawBrawler(c, heroId, { x: 180, y: 250, s: 4.4, aim: .5 + Math.sin(heroT * 1.2) * .25, t: heroT, colors }); } heroRaf = requestAnimationFrame(loop); };
  loop();
}
export function updateMode() { const m = C.MODES[S.mode]; $('#mode-icon').textContent = m.icon; $('#mode-name').textContent = m.name; }

export function openModePicker(handlers) {
  const m = modal('Oyun Modu', '', 'med');
  const render = () => {
    m.body.innerHTML = `<div class="mode-grid">${Object.values(C.MODES).map(x => `<button class="mode-card ${x.id === S.mode ? 'sel' : ''}" data-m="${x.id}"><div class="mi">${x.icon}</div><b>${x.name}</b><small>${x.teamSize}v${x.teamSize} · ${esc(x.desc)}</small></button>`).join('')}</div>
      <div class="row wrap" style="margin-top:14px"><button class="btn btn-play grow" id="mp-find">🔍 EŞLEŞ</button><button class="btn btn-blue grow" id="mp-train">🎯 Antrenman</button><button class="btn btn-green grow" id="mp-room">👥 Oda Kur</button></div>
      <div class="row" style="margin-top:10px"><input id="mp-code" class="grow" placeholder="Oda kodu" maxlength="5" style="text-transform:uppercase"><button class="btn btn-blue" id="mp-join">Odaya Katıl</button></div>
      <p class="muted" style="font-size:12px">Eşleşme: gerçek oyuncularla (kupa bazlı). ${15} sn içinde yeterli oyuncu bulunamazsa eldekilerle (en az 2) başlar. Antrenman: tek kişilik, kupasız sunucu simülasyonu.</p>`;
    m.body.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { S.mode = b.dataset.m; localStorage.setItem('bl_mode', S.mode); updateMode(); render(); });
    const q = s => m.body.querySelector(s);
    q('#mp-find').onclick = () => { m.close(); handlers.find(); };
    q('#mp-train').onclick = () => { m.close(); handlers.train(); };
    q('#mp-room').onclick = () => { m.close(); handlers.room(); };
    q('#mp-join').onclick = () => { const c = q('#mp-code').value.trim().toUpperCase(); if (c.length < 4) return toast('Oda kodunu gir.', 'warn'); m.close(); handlers.join(c); };
  };
  render();
}
