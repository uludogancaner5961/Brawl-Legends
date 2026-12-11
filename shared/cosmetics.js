/* Kozmetikler: profil çerçeveleri, savaş kartları, emoji paketleri, isim efektleri, rozetler. Sunucu ve istemci ortak kullanır. */
(function () {
  const FRAMES = [
    { id: 'frame:gold', name: 'Altın Çerçeve', rarity: 'rare', css: 'fr-gold' },
    { id: 'frame:legend', name: 'Efsane Çerçevesi', rarity: 'legendary', css: 'fr-legend' },
    { id: 'frame:plus', name: 'Efsane Plus Çerçevesi', rarity: 'mythic', css: 'fr-plus' },
    { id: 'frame:clan', name: 'Klan Şövalyesi', rarity: 'epic', css: 'fr-clan' }
  ];
  const CARDS = [
    { id: 'card:basic', name: 'Klasik Kart', rarity: 'common', css: 'bc-basic', free: true },
    { id: 'card:aurora', name: 'Kutup Işığı Kartı', rarity: 'epic', css: 'bc-aurora' },
    { id: 'card:legend', name: 'Efsane Kartı', rarity: 'legendary', css: 'bc-legend' },
    { id: 'card:plus', name: 'Efsane Plus Kartı', rarity: 'mythic', css: 'bc-plus' },
    { id: 'card:league', name: 'Şampiyon Kartı', rarity: 'epic', css: 'bc-league' }
  ];
  const EMOJI_PACKS = [
    { id: 'emoji:legend', name: 'Efsane Emoji Paketi', emojis: ['🔥', '😎', '👑', '💎', '🤯', '🥶', '🫡', '🚀'] },
    { id: 'emoji:plus', name: 'Plus Emoji Paketi', emojis: ['🌈', '✨', '🪐', '🧿', '🦄', '🫶', '⚔️', '🏆'] },
    { id: 'emoji:clan', name: 'Klan Emoji Paketi', emojis: ['🛡️', '⚔️', '🏰', '🐺', '🦅', '🔱', '🏴', '🎖️'] }
  ];
  const NAME_FX = [
    { id: 'fx:rgb_legend', name: 'RGB İsim (Efsane)', rarity: 'legendary', css: 'nfx-rgb1' },
    { id: 'fx:rgb_plus', name: 'Gelişmiş RGB İsim (Plus)', rarity: 'mythic', css: 'nfx-rgb2' }
  ];
  const BADGES = [
    { id: 'badge:legend', name: 'Efsane Rozeti', emoji: '🏅' }, { id: 'badge:plus', name: 'Plus Rozeti', emoji: '🎖️' }, { id: 'badge:s1', name: 'Sezon 1 Kahramanı', emoji: '🌌' }
  ];
  const all = [...FRAMES, ...CARDS, ...EMOJI_PACKS, ...NAME_FX, ...BADGES];
  const byId = {}; all.forEach(x => { byId[x.id] = x; });
  const KIND = id => id.split(':')[0];   // frame | card | emoji | fx | badge
  const SLOT = { frame: 'frame', card: 'card', fx: 'fx', badge: 'badge' };   // profilde seçilebilen yuvalar
  const API = { FRAMES, CARDS, EMOJI_PACKS, NAME_FX, BADGES, byId, KIND, SLOT };
  if (typeof module !== 'undefined') module.exports = API; else (window.BL = window.BL || {}).COS = API;
})();
