import { api } from '../api.js';
import { setUser } from '../state.js';
import { sfx } from '../audio.js';
import { confetti } from './rewards.js';
import { num } from './common.js';

/** Hesap hediyesi alındıysa ve ekranı görülmediyse gösterir. Bakiye sunucuda zaten eklenmiştir; "gördüm" bilgisi sunucuya yazılır. */
export function maybeShowWelcomeGift(user, then) {
  const g = user && user.welcomeGift; if (!g || !g.granted || g.seen) return false;
  const root = document.getElementById('modal-root'); const el = document.createElement('div'); el.className = 'reward-screen';
  el.innerHTML = `<div class="gift-ico">🎁</div><div class="rs-title">HOŞ GELDİN HEDİYESİ!</div><div class="gift-big">💎 +${num(g.gems || 1000)} ELMAS</div><p style="max-width:440px;text-align:center;font-weight:800;color:#d6c9ff">Tüm oyunculara özel bir kereye mahsus ${num(g.gems || 1000)} elmas hediye ettik. Elmasları karakter açmak, kutu almak ve mağazada kullanabilirsin.</p><button class="btn btn-play btn-big">HARİKA!</button>`;
  root.appendChild(el); sfx('reveal_legend'); confetti(el, 120); const iv = setInterval(() => confetti(el, 30), 1200);
  el.querySelector('button').onclick = async () => { clearInterval(iv); el.remove(); sfx('claim'); try { const r = await api('/economy/gift/ack', {}); setUser(r.user); } catch (e) { /* bir sonraki girişte tekrar denenir */ } then && then(); };
  return true;
}

/** 2. hediye: 10.000 altın + 15.000 geliştirme puanı (sunucu bakiyeyi zaten ekledi; burada yalnızca gösterilir). */
export function maybeShowGift2(user, then) {
  const g = user && user.gift2; if (!g || !g.granted || g.seen) return false;
  const root = document.getElementById('modal-root'); const el = document.createElement('div'); el.className = 'reward-screen';
  el.innerHTML = `<div class="gift-ico">🎉</div><div class="rs-title">YENİ ÖZEL HEDİYE!</div><div class="gift-big">🪙 +${num(g.gold)} ALTIN</div><div class="gift-big" style="color:#ffe66d">⚡ +${num(g.power)} GELİŞTİRME PUANI</div><p style="max-width:460px;text-align:center;font-weight:800;color:#d6c9ff">Tüm oyunculara özel, bir kereye mahsus hediye! Karakterlerini geliştirmek için kullanabilirsin.</p><button class="btn btn-play btn-big">HARİKA!</button>`;
  root.appendChild(el); sfx('reveal_legend'); confetti(el, 140); const iv = setInterval(() => confetti(el, 30), 1200);
  el.querySelector('button').onclick = async () => { clearInterval(iv); el.remove(); sfx('claim'); try { const r = await api('/economy/gift2/ack', {}); setUser(r.user); } catch (e) { /* tekrar denenir */ } then && then(); };
  return true;
}

/** 3. hediye: 2000 elmas (sunucu bakiyeyi zaten ekledi). */
export function maybeShowGift3(user, then) {
  const g = user && user.gift3; if (!g || !g.granted || g.seen) return false;
  const root = document.getElementById('modal-root'); const el = document.createElement('div'); el.className = 'reward-screen';
  el.innerHTML = `<div class="gift-ico">💎</div><div class="rs-title">ÖZEL ELMAS HEDİYESİ!</div><div class="gift-big">💎 +${num(g.gems)} ELMAS</div><p style="max-width:460px;text-align:center;font-weight:800;color:#d6c9ff">Tüm oyunculara bir kereye mahsus ${num(g.gems)} elmas hediye! Geçiş, karakter ve mağazada kullanabilirsin.</p><button class="btn btn-play btn-big">HARİKA!</button>`;
  root.appendChild(el); sfx('reveal_legend'); confetti(el, 140); const iv = setInterval(() => confetti(el, 30), 1200);
  el.querySelector('button').onclick = async () => { clearInterval(iv); el.remove(); sfx('claim'); try { const r = await api('/economy/gift3/ack', {}); setUser(r.user); } catch (e) { /* tekrar denenir */ } then && then(); };
  return true;
}
