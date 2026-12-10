import { api } from '../api.js';
import { S, setUser } from '../state.js';
import { modal, num, portraitURL, toast } from './common.js';
import { sfx } from '../audio.js';
import { showRewards, describeReward } from './rewards.js';
const { C, CH } = window.BL;

const rwHTML = (r, big) => {
  const kind = { gold: 'gold', gems: 'gems', power: 'power', box: 'box', skin: 'skin', char: 'char' }[r.t];
  const d = describeReward({ kind, amount: r.v, id: r.v === undefined ? r.id : r.v, ...(kind === 'box' ? { amount: r.n || 1 } : {}) });
  return `<div class="rw-chip">${d.img ? `<img src="${d.img}">` : `<span style="font-size:${big ? 28 : 22}px">${d.icon}</span>`}<span>${d.title}</span></div>`;
};
export async function openRoad() {
  const m = modal('🏆 Kupa Yolu', '<div class="spinner"></div>', 'wide');
  const load = async () => {
    let v; try { v = (await api('/economy/trophy-road')).road; } catch (e) { toast(e.message, 'err'); return m.close(); }
    const next = v.milestones.find(x => !x.claimed && x.at > v.peak);
    const cur = v.milestones.filter(x => v.trophies >= x.at).length;
    const state = x => x.claimed ? 'done' : x.claimable ? 'open' : 'lockd';
    const pct = next ? Math.min(100, (v.peak / next.at) * 100) : 100;
    m.body.innerHTML = `<div class="row wrap" style="margin-bottom:8px"><span class="chip" style="font-size:16px">🏆 ${num(v.trophies)} kupa</span><span class="chip">En yüksek: ${num(v.peak)}</span>${next ? `<span class="chip">Sonraki ödül: ${num(next.at)} (${num(next.at - v.peak)} kupa kaldı)</span>` : ''}<span class="grow"></span><button class="btn btn-play" id="claimall" ${v.claimable ? '' : 'disabled'}>Hepsini Al (${v.claimable})</button></div>
      <div class="bar y" style="margin-bottom:6px"><i style="width:${pct}%"></i></div>
      <div class="road" id="road-h">${v.milestones.map((x, i) => `<div class="road-node ${state(x)} ${(!v.milestones[i + 1] || v.trophies < v.milestones[i + 1].at) && v.trophies >= x.at ? 'me' : ''}" data-at="${x.at}">${(!v.milestones[i + 1] || v.trophies < v.milestones[i + 1].at) && v.trophies >= x.at ? '<div class="road-avatar">📍 Sen buradasın</div>' : ''}<div class="road-pin">${x.claimed ? '✔' : x.claimable ? '!' : '🔒'}</div><div class="road-card"><b style="font-size:16px">🏆 ${num(x.at)}</b>${x.rewards.map(r => rwHTML(r)).join('')}${x.claimable ? `<button class="btn btn-sm btn-green" data-claim="${x.at}">AL</button>` : x.claimed ? '<small class="muted">Alındı</small>' : `<small class="muted">${num(x.at - v.peak)} kupa kaldı</small>`}</div></div>`).join('')}</div>
      <div class="road-v">${v.milestones.map(x => `<div class="road-row ${state(x)}"><div class="at">🏆 ${num(x.at)}</div><div class="grow col" style="gap:2px">${x.rewards.map(r => rwHTML(r)).join('')}</div>${x.claimable ? `<button class="btn btn-sm btn-green" data-claim="${x.at}">AL</button>` : x.claimed ? '✔' : '🔒'}</div>`).join('')}</div>
      <p class="muted" style="font-size:12px">Ödüller ulaştığın en yüksek kupaya göre açılır; kupa kaybetsen bile açılan ödüller kalır ve her ödül yalnızca bir kez alınabilir.</p>`;
    const h = m.body.querySelector('#road-h'); const me = h.querySelector('.me') || h.querySelector('.open'); if (me) h.scrollLeft = Math.max(0, me.offsetLeft - h.clientWidth / 2 + 75);
    const done = r => { setUser(r.user); sfx('claim'); showRewards(r.rewards, { title: 'Kupa Yolu Ödülü!', onDone: load }); };
    m.body.querySelectorAll('[data-claim]').forEach(b => b.onclick = async () => { b.disabled = true; try { done(await api('/economy/trophy-road/claim', { at: +b.dataset.claim })); } catch (e) { toast(e.message, 'err'); load(); } });
    const ca = m.body.querySelector('#claimall'); ca.onclick = async () => { ca.disabled = true; try { done(await api('/economy/trophy-road/claim-all', {})); } catch (e) { toast(e.message, 'err'); load(); } };
  };
  load();
}
