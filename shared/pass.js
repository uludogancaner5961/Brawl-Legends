/* Efsane Geçişi: 30 kademeli sezonluk ödül sistemi. Ödül tanımları yalnızca burada; sunucu doğrular, istemci gösterir.
   Ödül biçimi (server/game/boxes.js applyRewards ile uyumlu): {t:'gold'|'gems'|'power'|'box'|'skin'|'char'|'icon'|'cos', v, n?} */
(function () {
  const TIERS = 30, TIER_XP = 120, SEASON_DAYS = 28, SEASON_ZERO = Date.UTC(2026, 11, 1);
  const PRICE = { legend: 169, plus: 259 };
  const SEASONS = [
    { n: 1, name: 'Kutup Işığı Sezonu', color: '#4de1ff', color2: '#b48cff', emoji: '🌌', charId: 'aurora', charTier: 20, icon: 'icon:🌌', card: 'card:aurora', badge: 'badge:s1',
      skins: ['ejder_kutup', 'hayalet_kutup', 'aurora_plus'] }
  ];
  function seasonAt(now = Date.now()) {
    const n = Math.max(1, Math.floor((now - SEASON_ZERO) / (SEASON_DAYS * 86400000)) + 1);
    const def = SEASONS.find(s => s.n === n) || { n, name: 'Sezon ' + n, color: '#ffb02e', color2: '#ff4f7a', emoji: '⭐', charId: null, charTier: 0, skins: SEASONS[0].skins, icon: null, card: null, badge: null };
    return { ...def, start: SEASON_ZERO + (n - 1) * SEASON_DAYS * 86400000, end: SEASON_ZERO + n * SEASON_DAYS * 86400000 };
  }
  const g = v => ({ t: 'gold', v }), p = v => ({ t: 'power', v }), gm = v => ({ t: 'gems', v }), bx = (v, n = 1) => ({ t: 'box', v, n }), cos = v => ({ t: 'cos', v });
  /* Her kademe için 3 ödül listesi. Ücretsiz: her kademede bir ödül. Efsane: her kademede premium ödül. Plus: her kademede ek ödül. */
  function free(i) {
    const t = [g(300), p(200), bx('small'), g(500), gm(5), g(600), p(400), bx('small'), g(700), gm(8), p(600), g(800), bx('small'), gm(10), g(900), p(800), bx('big'), g(1000), gm(12), p(1000), g(1200), bx('small', 2), gm(15), p(1500), g(1500), bx('big'), p(2000), gm(20), g(2000), bx('big', 2)];
    return [t[i - 1]];
  }
  function legend(i, S) {
    const sk = S.skins || [];
    const t = {
      1: [g(1000)], 2: [bx('big')], 3: [p(1500)], 4: [gm(15)], 5: [cos('frame:legend')],
      6: [gm(20)], 7: [bx('big')], 8: [g(2500)], 9: [p(2500)], 10: [cos('fx:rgb_legend')],
      11: [bx('big')], 12: [gm(25)], 13: [g(3000)], 14: [p(3500)], 15: [cos('card:legend')],
      16: sk[0] ? [{ t: 'skin', v: sk[0] }] : [gm(30)], 17: [bx('big', 2)], 18: [gm(30)], 19: [p(5000)], 20: S.charId ? [{ t: 'char', v: S.charId }] : [gm(40)],
      21: [g(6000)], 22: [bx('legend')], 23: [p(7000)], 24: [gm(40)], 25: [cos('emoji:legend')],
      26: sk[1] ? [{ t: 'skin', v: sk[1] }] : [gm(40)], 27: [bx('big', 3)], 28: [g(9000)], 29: [gm(50)], 30: [cos('badge:legend'), bx('legend', 2), ...(S.icon ? [{ t: 'icon', v: S.icon }] : [])]
    }; return t[i];
  }
  function plus(i, S) {
    const sk = S.skins || [];
    const t = {
      1: [g(1500)], 2: [gm(20)], 3: [bx('big')], 4: [p(2500)], 5: [cos('frame:plus')],
      6: [gm(25)], 7: [bx('big', 2)], 8: [g(4000)], 9: [p(4000)], 10: [cos('fx:rgb_plus')],
      11: [bx('legend')], 12: [gm(30)], 13: [g(5000)], 14: [p(6000)], 15: [cos('card:plus')],
      16: [bx('big', 2)], 17: [gm(35)], 18: [g(7000)], 19: [p(8000)], 20: sk[2] ? [{ t: 'skin', v: sk[2] }] : [gm(40)],
      21: [bx('legend')], 22: [gm(45)], 23: [g(9000)], 24: [p(10000)], 25: [cos('emoji:plus')],
      26: [bx('legend', 2)], 27: [gm(50)], 28: [g(12000)], 29: [p(15000)], 30: [cos('badge:plus'), bx('legend', 3), gm(100)]
    }; return t[i];
  }
  function tiers(S = seasonAt()) {
    const out = [];
    for (let i = 1; i <= TIERS; i++) out.push({ tier: i, free: free(i), legend: legend(i, S), plus: plus(i, S) });
    return out;
  }
  const tierOf = xp => Math.min(TIERS, Math.floor((xp || 0) / TIER_XP));
  const API = { TIERS, TIER_XP, SEASON_DAYS, PRICE, SEASONS, seasonAt, tiers, tierOf, XP: { win: 45, loss: 25, draw: 30, dailyQuest: 60, weeklyQuest: 150, charQuest: 50, perTrophy: 2, trophyCap: 24 } };
  if (typeof module !== 'undefined') module.exports = API; else (window.BL = window.BL || {}).PASS = API;
})();
