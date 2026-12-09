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
      gemgrab:    { id: 'gemgrab',    name: 'Elmas Kapmaca',     icon: '💎', teamSize: 3, desc: '10 elmasa ulaş ve geri sayım bitene kadar koru.', duration: 240, gemsToWin: 10, countdown: 15, gemEvery: 5 },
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

    // Karakter seviyesi 2..11 için maliyet (index 0 => seviye 2)
    UPGRADE_GOLD:  [20, 35, 75, 140, 290, 480, 800, 1250, 1875, 2800],
    UPGRADE_POWER: [10, 20, 30, 50, 80, 130, 210, 300, 410, 520],

    SHARDS_TO_UNLOCK: { common: 0, rare: 40, epic: 100, mythic: 200, legendary: 350 },
    RARITIES: {
      common:    { name: 'Sıradan',  color: '#9ad1ff' },
      rare:      { name: 'Nadir',    color: '#5be37c' },
      epic:      { name: 'Destansı', color: '#c25bff' },
      mythic:    { name: 'Mitik',    color: '#ff5b7a' },
      legendary: { name: 'Efsanevi', color: '#ffd23f' }
    },

    CHESTS: {
      small:  { id: 'small',  name: 'Küçük Sandık',  price: { gold: 150 }, color: '#7bd0ff', gold: [60, 140], power: [4, 12], shards: [4, 12], shardChance: 0.45 },
      big:    { id: 'big',    name: 'Büyük Sandık',  price: { gems: 40 },  color: '#ff9f43', gold: [200, 420], power: [15, 40], shards: [14, 34], shardChance: 0.75 },
      legend: { id: 'legend', name: 'Efsane Sandık', price: { gems: 120 }, color: '#ff4b6e', gold: [600, 1100], power: [50, 110], shards: [40, 100], shardChance: 1 }
    },

    START: { gold: 500, gems: 20, power: 40, brawlers: ['granit', 'alev', 'nisan', 'sifa'] },
    GEM_TO_GOLD: 25 // 1 elmas = 25 altın
  };

  C.leagueFor = function (trophies) {
    let l = C.LEAGUES[0];
    for (const x of C.LEAGUES) if (trophies >= x.min) l = x;
    return l;
  };
  C.xpForLevel = function (level) { return 100 + (level - 1) * 60; };

  if (typeof module !== 'undefined') module.exports = C;
  else (window.BL = window.BL || {}).C = C;
})();
