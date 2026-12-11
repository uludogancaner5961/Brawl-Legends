/* Brawl Legends - paylaşılan sabitler (sunucu + istemci) */
(function () {
  const C = {
    TILE: 40,
    TICK_RATE: 40,          // sunucu simülasyon hızı
    SNAP_EVERY: 2,          // her 2 tick'te bir snapshot (20 Hz)
    PLAYER_R: 15,
    BALL_R: 12,
    GEM_R: 9,
    GEM_PICK_R: 26,
    RESPAWN_MS: 3000,
    SPAWN_SHIELD_MS: 1500,
    REGEN_DELAY_MS: 3000,
    REGEN_PCT_PER_SEC: 0.08,
    SUPER_PER_DAMAGE: 0.15,
    BUSH_REVEAL_DIST: 120,
    MAX_LEVEL: 11,
    LEVEL_BONUS: 0.05,      // seviye başına can/hasar bonusu
    DISCONNECT_GRACE_MS: 30000,
    SPECTATE_DELAY_MS: 4000,
    MAX_SPECTATORS: 20,

    MODES: {
      gemgrab:    { id: 'gemgrab',    name: 'Elmas Kapmaca',     icon: '💎', teamSize: 3, desc: '10 elmasa ulaş ve geri sayım bitene kadar koru.', duration: 240, gemsToWin: 10, countdown: 20, gemEvery: 5, gemCap: 29 },
      brawlball:  { id: 'brawlball',  name: 'Savaş Topu',        icon: '⚽', teamSize: 3, desc: 'Topu rakip kaleye sok. İlk 2 golü atan kazanır.', duration: 150, goalsToWin: 2, overtime: 60 },
      teambattle: { id: 'teambattle', name: 'Takım Savaşı',      icon: '⚔️', teamSize: 3, desc: 'Rakip takımdan önce 10 öldürmeye ulaş.', duration: 150, scoreLimit: 10 },
      duel:       { id: 'duel',       name: 'Düello',            icon: '🥊', teamSize: 1, desc: '1v1 - 3 turun 2\'sini kazan.', roundsToWin: 2, roundTime: 60 },
      duosurvival:{ id: 'duosurvival',name: 'İkili Hayatta Kalma',icon: '🛡️', teamSize: 2, desc: '2v2 - Son hayatta kalan takım turu alır.', roundsToWin: 2, roundTime: 75 }
    },

    LEAGUES: [
      { id: 'bronze', name: 'Bronz', min: 0, color: '#c47a3a' },
      { id: 'silver', name: 'Gümüş', min: 200, color: '#b8c4d0' },
      { id: 'gold', name: 'Altın', min: 500, color: '#ffc928' },
      { id: 'diamond', name: 'Elmas', min: 900, color: '#4fd8ff' },
      { id: 'master', name: 'Usta', min: 1400, color: '#c25bff' },
      { id: 'legend', name: 'Efsane', min: 2000, color: '#ff4b6e' }
    ],

    // Karakter seviyesi 2..11 için maliyet (index 0 => seviye 2). Eski sürüme göre ~%40 ucuz.
    UPGRADE_GOLD:  [15, 25, 50, 90, 180, 300, 500, 780, 1150, 1700],
    UPGRADE_POWER: [8, 14, 22, 35, 55, 85, 130, 190, 260, 340],

    // Nadirlik (düşükten yükseğe). Karakter parçacığı sistemi kaldırıldı; karakterler kutulardan, kupa yolundan veya doğrudan satın alınarak açılır.
    RARITY_ORDER: ['common', 'rare', 'superrare', 'epic', 'legendary', 'mythic'],
    RARITIES: {
      common:    { name: 'Yaygın',     color: '#9ad1ff' },
      rare:      { name: 'Nadir',      color: '#5be37c' },
      superrare: { name: 'Süper Nadir', color: '#33d0ff' },
      epic:      { name: 'Epik',       color: '#c25bff' },
      legendary: { name: 'Efsanevi',   color: '#ffd23f' },
      mythic:    { name: 'Mitik',      color: '#ff4d6d' }
    },
    // Karakteri doğrudan açma bedeli (kutudan çıkmasını beklemeden). Ücretsiz oyuncu da altın/elmas kazanarak ulaşabilir.
    UNLOCK_PRICE: { common: { gold: 0 }, rare: { gold: 400 }, superrare: { gold: 1000 }, epic: { gems: 90 }, legendary: { gems: 200 }, mythic: { gems: 350 } },
    // Kutudan zaten sahip olunan karakter çıkarsa verilen alternatif ödül (altın)
    DUPE_GOLD: { common: 60, rare: 150, superrare: 350, epic: 700, legendary: 1400, mythic: 2800 },

    // Kutular (eski Mega Kutu mantığı): her kutu `rolls` kadar bağımsız çekiliş yapar. Çekilişler SUNUCUDA yapılır.
    // table: ödül türü ağırlıkları; rarity: karakter çıkarsa nadirlik ağırlıkları. Oranlar oyunculara gösterilir.
    BOXES: {
      small:  { id: 'small',  name: 'Küçük Kutu',       icon: '📦', color: '#7bd0ff', price: { gold: 150 }, rolls: 2,
        table: [{ kind: 'gold', w: 46, min: 60, max: 160 }, { kind: 'power', w: 22, min: 8, max: 20 }, { kind: 'gems', w: 10, min: 2, max: 5 }, { kind: 'skin', w: 4 }, { kind: 'char', w: 18 }],
        rarity: { common: 48, rare: 34, superrare: 12, epic: 4.5, legendary: 1.2, mythic: 0.3 } },
      big:    { id: 'big',    name: 'Mega Kutu',        icon: '🎁', color: '#ff9f43', price: { gold: 700 }, rolls: 3,
        table: [{ kind: 'gold', w: 36, min: 200, max: 420 }, { kind: 'power', w: 20, min: 20, max: 45 }, { kind: 'gems', w: 14, min: 4, max: 10 }, { kind: 'skin', w: 8 }, { kind: 'char', w: 22 }],
        rarity: { common: 15, rare: 36, superrare: 28, epic: 15, legendary: 5, mythic: 1 } },
      legend: { id: 'legend', name: 'Efsane Mega Kutu', icon: '👑', color: '#ff4b6e', price: { gems: 80 }, rolls: 4,
        table: [{ kind: 'gold', w: 28, min: 600, max: 1200 }, { kind: 'power', w: 17, min: 50, max: 100 }, { kind: 'gems', w: 17, min: 10, max: 25 }, { kind: 'skin', w: 12 }, { kind: 'char', w: 26 }],
        rarity: { common: 0, rare: 12, superrare: 30, epic: 32, legendary: 18, mythic: 8 } }
    },

    // Başlangıç + tek seferlik hoş geldin hediyesi
    START: { gold: 600, gems: 30, power: 60, brawlers: ['granit', 'alev', 'nisan', 'sifa'] },
    WELCOME_GEMS: 1000,
    GIFT2: { gold: 10000, power: 15000 },
    GIFT3: { gems: 2000 },
    GEM_TO_GOLD: 50, // 1 elmas = 50 altın

    // Kupa Yolu: toplam kupa (ulaşılan en yüksek) kilometre taşları. Ödül: t = gold|gems|power|box|skin|char
    TROPHY_ROAD: [
      { at: 100,   r: [{ t: 'gold', v: 400 }] },
      { at: 250,   r: [{ t: 'box', v: 'small' }, { t: 'gems', v: 25 }] },
      { at: 500,   r: [{ t: 'char', v: 'ruzgar' }] },
      { at: 750,   r: [{ t: 'gems', v: 60 }, { t: 'skin', v: 'nisan_gece' }] },
      { at: 1000,  r: [{ t: 'box', v: 'big' }, { t: 'gems', v: 100 }] },
      { at: 1500,  r: [{ t: 'char', v: 'simsek' }, { t: 'gold', v: 1000 }] },
      { at: 2000,  r: [{ t: 'box', v: 'legend' }, { t: 'gold', v: 2000 }] },
      { at: 3000,  r: [{ t: 'char', v: 'demirci' }, { t: 'gems', v: 150 }] },
      { at: 5000,  r: [{ t: 'char', v: 'hayalet' }, { t: 'gems', v: 300 }] },
      { at: 7500,  r: [{ t: 'char', v: 'ejder' }, { t: 'box', v: 'legend' }] },
      { at: 10000, r: [{ t: 'gems', v: 1500 }, { t: 'box', v: 'legend', n: 2 }, { t: 'skin', v: 'dondurucu_altin' }] }
    ]
  };

  /** 10000 kupadan sonra her 2500 kupada yeni ödül gelir (sonsuza yakın: 200.000'e kadar). */
  C.roadEntry = function (at) {
    const base = C.TROPHY_ROAD.find(m => m.at === at);
    if (base) return base;
    if (at > 10000 && at <= 200000 && at % 2500 === 0) {
      const k = (at - 10000) / 2500;
      return { at, r: [{ t: 'gems', v: 300 + (k % 4) * 100 }, k % 2 ? { t: 'box', v: 'legend' } : { t: 'gold', v: 5000 }] };
    }
    return null;
  };
  /** Gösterim için: tüm tanımlı taşlar + oyuncunun ilerlemesine göre sonraki birkaç ek taş. */
  C.roadList = function (peak) {
    const out = C.TROPHY_ROAD.slice();
    let at = 12500; let extra = 0;
    while (at <= 200000 && (at <= peak + 5000 || extra < 3)) { out.push(C.roadEntry(at)); at += 2500; if (at > peak + 5000) extra++; }
    return out;
  };
  C.CHESTS = C.BOXES;   // eski ad (geriye dönük uyumluluk)

  C.leagueFor = function (trophies) {
    let l = C.LEAGUES[0];
    for (const x of C.LEAGUES) if (trophies >= x.min) l = x;
    return l;
  };
  C.xpForLevel = function (level) { return 100 + (level - 1) * 60; };

  if (typeof module !== 'undefined') module.exports = C;
  else (window.BL = window.BL || {}).C = C;
})();
