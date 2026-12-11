import { api } from '../api.js';
import { modal, esc, num, portraitURL, toast } from './common.js';
const { C, CH } = window.BL;

const rw = r => [r.gold && `🪙${num(r.gold)}`, r.gems && `💎${r.gems}`, r.power && `⚡${num(r.power)}`, r.chest && `${C.BOXES[r.chest].icon} ${C.BOXES[r.chest].name}`, r.cos && '🖼️ Kozmetik'].filter(Boolean).join(' ');
const ICON = { win_matches: '🏆', kills: '☠️', deal_damage: '💥', supers: '⭐', survive: '🛡️', assists: '🤝', goals: '⚽', gems: '💎', play_matches: '🎮' };
const TPLNAME = { win_matches: 'win_matches' };

/** Bir karakterin aktif görevleri. İlerleme yalnızca gerçek maç istatistiklerinden gelir; biten görev ödülünü maç sonunda otomatik verir. */
export async function openCharQuests(cid) {
  const ch = CH.byId[cid]; const m = modal(`🎯 ${esc(ch.name)} Görevleri`, '<div class="spinner"></div>', 'med');
  try {
    const { quests, done } = await api('/pass/cquests?cid=' + encodeURIComponent(cid));
    const total = Object.entries(done).filter(([k]) => k.startsWith(cid + '.')).reduce((s, [, n]) => s + n, 0);
    m.body.innerHTML = `<div class="row" style="margin-bottom:8px"><img src="${portraitURL(cid, 64)}" style="width:56px;border-radius:12px"><div><b>${esc(ch.name)}</b><div class="muted">Tamamlanan görev: ${total}</div></div></div>` +
      quests.map(q => `<div class="card quest" style="margin-bottom:8px"><div class="qi">${ICON[q.qid.split('.')[1]] || '🎯'}</div><div class="grow"><b>${esc(q.desc)}</b><div class="bar y" style="margin-top:4px"><i style="width:${q.progress / q.target * 100}%"></i></div><small class="muted">${num(q.progress)} / ${num(q.target)} · bu karakterle oynadığın maçlarda ilerler</small></div><div class="chip">${rw(q.reward)}</div></div>`).join('') +
      '<p class="muted" style="font-size:12px">Görev bitince ödül otomatik eklenir ve yerine daha yüksek hedefli yeni bir görev açılır.</p>';
  } catch (e) { m.body.textContent = e.message; }
}
