import { api } from '../api.js';
import { setUser } from '../state.js';
import { sfx } from '../audio.js';
import { confetti } from './rewards.js';
import { num } from './common.js';

/** Hesap hediyesi alındıysa ve ekranı görülmediyse gösterir. Bakiye sunucuda zaten eklenmiştir; "gördüm" bilgisi sunucuya yazılır. */
export function maybeShowWelcomeGift(user) {
  const g = user && user.welcomeGift; if (!g || !g.granted || g.seen) return;
  const root = document.getElementById('modal-root'); const el = document.createElement('div'); el.className = 'reward-screen';
  el.innerHTML = `<div class="gift-ico">🎁</div><div class="rs-title">HOŞ GELDİN HEDİYESİ!</div><div class="gift-big">💎 +${num(g.gems || 1000)} ELMAS</div><p style="max-width:440px;text-align:center;font-weight:800;color:#d6c9ff">Tüm oyunculara özel bir kereye mahsus ${num(g.gems || 1000)} elmas hediye ettik. Elmasları karakter açmak, kutu almak ve mağazada kullanabilirsin.</p><button class="btn btn-play btn-big">HARİKA!</button>`;
  root.appendChild(el); sfx('reveal_legend'); confetti(el, 120); const iv = setInterval(() => confetti(el, 30), 1200);
  el.querySelector('button').onclick = async () => { clearInterval(iv); el.remove(); sfx('claim'); try { const r = await api('/economy/gift/ack', {}); setUser(r.user); } catch (e) { /* bir sonraki girişte tekrar denenir */ } };
}
