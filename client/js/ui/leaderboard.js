import { api } from '../api.js';
import { modal, esc, avatarHTML, num, toast, nameHTML } from './common.js';
const { CH } = window.BL;
const TABS = [['trophies', '🏆 Kupa'], ['level', '⭐ Seviye'], ['wins', '✅ Galibiyet'], ['brawlers', '🦸 Karakterler'], ['clans', '🛡️ Klanlar']];
export function openLeaderboard() {
  const m = modal('Liderlik Tablosu', '<div class="tabs" id="lbt"></div><div id="lbb"></div>', 'med');
  const tabs = m.body.querySelector('#lbt'), body = m.body.querySelector('#lbb');
  const load = async t => {
    tabs.innerHTML = TABS.map(([k, n]) => `<button class="tab ${k === t ? 'active' : ''}" data-t="${k}">${n}</button>`).join('');
    tabs.querySelectorAll('.tab').forEach(b => b.onclick = () => load(b.dataset.t));
    body.innerHTML = '<div class="spinner"></div>';
    try {
      const { rows } = await api('/leaderboard?type=' + t);
      const unit = { trophies: '🏆', level: 'Sv', wins: '✅', brawlers: '🏆', clans: '🏆' }[t];
      body.innerHTML = rows.length ? rows.map(r => `<div class="lb-row ${r.me ? 'me' : ''}"><div class="rank">${r.rank <= 3 ? ['🥇', '🥈', '🥉'][r.rank - 1] : r.rank}</div>${avatarHTML(r.avatar)}<div><b>${nameHTML(r.username, r.style)}</b>${r.brawler ? `<br><small class="muted">${esc(CH.byId[r.brawler] ? CH.byId[r.brawler].name : r.brawler)}</small>` : ''}${t === 'clans' ? `<br><small class="muted">${r.level} üye</small>` : ''}</div><b>${unit} ${num(r.value)}</b></div>`).join('') : '<p class="muted">Henüz kayıt yok.</p>';
    } catch (e) { body.textContent = e.message; toast(e.message, 'err'); }
  };
  load('trophies');
}
