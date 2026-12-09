/* Brawl Legends - 12 özgün karakter. Yeni karakter eklemek için diziye bir nesne eklemek yeterli. */
(function () {
  /*
   attack.type:
     'shot'  : mermi(ler)  {count, spread(derece), speed, range, dmg, radius, pierce, heal, slow}
     'melee' : anlık yay   {range, arc(derece), dmg}
     'lob'   : havan       {range, dmg, splash, slow}
   super.type: dash | nova | volley | shot | heal | zone | shield | blink
  */
  const CHARACTERS = [
    { id: 'granit', name: 'Granit', cls: 'Tank', rarity: 'common', hp: 8200, speed: 185, colors: ['#8a6a4f', '#d9b58c'],
      attack: { type: 'shot', count: 5, spread: 40, speed: 560, range: 210, dmg: 300, radius: 7, cd: 900 },
      super: { type: 'dash', name: 'Kaya Hücumu', desc: 'İleri atılır, çarptığı düşmanlara ağır hasar verir.', dmg: 1100, dist: 240, radius: 50, stun: 400 },
      desc: 'Yakın dövüşte ezici güce sahip, zırhlı bir dev.' },
    { id: 'alev', name: 'Alev', cls: 'Savaşçı', rarity: 'common', hp: 5600, speed: 220, colors: ['#ff6a2b', '#ffd06a'],
      attack: { type: 'shot', count: 3, spread: 22, speed: 540, range: 300, dmg: 330, radius: 8, cd: 800 },
      super: { type: 'nova', name: 'Ateş Halkası', desc: 'Etrafında alev patlaması yaratır.', dmg: 1500, radius: 150, stun: 0 },
      desc: 'Dengeli, ateş püskürten cesur bir savaşçı.' },
    { id: 'nisan', name: 'Nişan', cls: 'Keskin Nişancı', rarity: 'common', hp: 3000, speed: 215, colors: ['#3a7bd5', '#e9d8a6'],
      attack: { type: 'shot', count: 1, spread: 0, speed: 1300, range: 640, dmg: 1100, radius: 6, pierce: true, cd: 1100 },
      super: { type: 'shot', name: 'Ölümcül Atış', desc: 'Her şeyi delen devasa bir mermi.', count: 1, spread: 0, speed: 1600, range: 900, dmg: 2800, radius: 10, pierce: true },
      desc: 'Uzak mesafeden ölümcül, hassas bir nişancı.' },
    { id: 'sifa', name: 'Şifa', cls: 'Destek', rarity: 'common', hp: 3600, speed: 215, colors: ['#2ecc71', '#fdf6e3'],
      attack: { type: 'shot', count: 1, spread: 0, speed: 650, range: 420, dmg: 420, heal: 420, radius: 9, cd: 650 },
      super: { type: 'heal', name: 'Şifa Dalgası', desc: 'Yakındaki müttefikleri ve kendini iyileştirir.', heal: 2200, radius: 190 },
      desc: 'Düşmana hasar, dostlara şifa veren büyücü.' },
    { id: 'golge', name: 'Gölge', cls: 'Suikastçı', rarity: 'rare', hp: 3400, speed: 250, colors: ['#4b3a7a', '#b08cff'],
      attack: { type: 'melee', range: 95, arc: 110, dmg: 900, cd: 600 },
      super: { type: 'blink', name: 'Gölge Adımı', desc: 'Nişan yönüne ışınlanır ve 2 sn görünmez olur.', dist: 280, stealth: 2000 },
      desc: 'Karanlıktan çıkıp saldıran sessiz bir katil.' },
    { id: 'tuzak', name: 'Tuzak', cls: 'Kontrol Uzmanı', rarity: 'rare', hp: 4000, speed: 205, colors: ['#e0a52b', '#6b4b1d'],
      attack: { type: 'lob', range: 420, dmg: 600, splash: 70, speed: 520, slow: 0, cd: 1100 },
      super: { type: 'zone', name: 'Diken Alanı', desc: 'Hedefte 4 sn süren yavaşlatıcı hasar alanı bırakır.', radius: 130, duration: 4000, dps: 320, slow: 0.5, range: 420 },
      desc: 'Alan kontrolü ile düşmanı köşeye sıkıştırır.' },
    { id: 'mamut', name: 'Mamut', cls: 'Tank', rarity: 'epic', hp: 9500, speed: 170, colors: ['#7d6b91', '#e6dcc8'],
      attack: { type: 'melee', range: 115, arc: 140, dmg: 760, cd: 800 },
      super: { type: 'shield', name: 'Buzul Zırhı', desc: '4 sn boyunca %60 daha az hasar alır, hızlanır.', duration: 4000, reduce: 0.6, radius: 0 },
      desc: 'Devasa, neredeyse durdurulamaz bir yaratık.' },
    { id: 'firtina', name: 'Fırtına', cls: 'Savaşçı', rarity: 'epic', hp: 5200, speed: 230, colors: ['#22b8cf', '#f1c40f'],
      attack: { type: 'shot', count: 1, spread: 0, speed: 720, range: 360, dmg: 470, radius: 7, cd: 430 },
      super: { type: 'volley', name: 'Yıldırım Çemberi', desc: 'Her yöne 12 yıldırım mermisi fırlatır.', count: 12, ring: true, speed: 620, range: 380, dmg: 620, radius: 8 },
      desc: 'Seri atışlı, yıldırım hızında bir dövüşçü.' },
    { id: 'koruyucu', name: 'Koruyucu', cls: 'Destek', rarity: 'epic', hp: 4800, speed: 200, colors: ['#3498db', '#f5c542'],
      attack: { type: 'shot', count: 1, spread: 0, speed: 600, range: 400, dmg: 380, heal: 300, radius: 9, cd: 600 },
      super: { type: 'shield', name: 'Kutsal Kalkan', desc: 'Yakın müttefiklere 4 sn %50 hasar azaltma verir.', duration: 4000, reduce: 0.5, radius: 230 },
      desc: 'Takım arkadaşlarını kalkanıyla koruyan şövalye.' },
    { id: 'sahin', name: 'Şahin', cls: 'Keskin Nişancı', rarity: 'mythic', hp: 2800, speed: 225, colors: ['#c0392b', '#f7dc6f'],
      attack: { type: 'shot', count: 1, spread: 0, speed: 1100, range: 560, dmg: 780, radius: 6, cd: 650 },
      super: { type: 'shot', name: 'Üçlü Pike', desc: 'Delici üç keskin mermi fırlatır.', count: 3, spread: 12, speed: 1400, range: 700, dmg: 1400, radius: 8, pierce: true },
      desc: 'Havadan keskin gözle avlanan hızlı nişancı.' },
    { id: 'zehir', name: 'Zehir', cls: 'Suikastçı', rarity: 'mythic', hp: 3200, speed: 245, colors: ['#8e44ad', '#2ecc71'],
      attack: { type: 'shot', count: 2, spread: 10, speed: 800, range: 230, dmg: 520, radius: 6, cd: 550 },
      super: { type: 'dash', name: 'Zehirli Atılış', desc: 'Hedefe atlar ve çevresine hasar verir.', dmg: 1100, dist: 260, radius: 70, stun: 0 },
      desc: 'Yakın mesafe uzmanı, zehirli bir avcı.' },
    { id: 'dondurucu', name: 'Dondurucu', cls: 'Kontrol Uzmanı', rarity: 'legendary', hp: 3800, speed: 210, colors: ['#74d7ff', '#ffffff'],
      attack: { type: 'shot', count: 1, spread: 0, speed: 620, range: 400, dmg: 380, radius: 9, slow: 0.4, cd: 700 },
      super: { type: 'nova', name: 'Mutlak Sıfır', desc: 'Çevresindeki düşmanları dondurur (1.5 sn sersemletir).', dmg: 600, radius: 200, stun: 1500 },
      desc: 'Buzla savaş alanını felç eden efsane.' }
  ];
  const byId = {};
  CHARACTERS.forEach(c => { byId[c.id] = c; });

  // Kozmetik görünümler: her karakter için 2 görünüm (renk paleti)
  const SKIN_THEMES = [
    { key: 'altin', name: 'Altın', colors: ['#d4a017', '#fff3b0'], price: { gems: 60 } },
    { key: 'gece', name: 'Gece', colors: ['#1d1b3a', '#6c63ff'], price: { gems: 45 } }
  ];
  const SKINS = [];
  CHARACTERS.forEach(c => SKIN_THEMES.forEach(t => SKINS.push({ id: c.id + '_' + t.key, charId: c.id, name: c.name + ' · ' + t.name, colors: t.colors, price: t.price })));
  const skinById = {};
  SKINS.forEach(s => { skinById[s.id] = s; });

  const ICONS = ['⭐', '🔥', '💎', '⚡', '👑', '🦅', '🐺', '🐉', '🎯', '🛡️', '💀', '🌈', '🚀', '🍀', '🌙', '🎃'];
  const FREE_ICONS = ['⭐', '🔥', '⚡', '🎯'];
  const PROFILE_ICONS = ICONS.map((e, i) => ({ id: 'icon:' + e, emoji: e, price: FREE_ICONS.includes(e) ? null : { gems: 15 + (i % 4) * 10 } }));

  const API = { CHARACTERS, byId, SKINS, skinById, PROFILE_ICONS };
  API.stats = function (id, level) {
    const c = byId[id]; const m = 1 + (Math.max(1, level) - 1) * 0.05;
    return { hp: Math.round(c.hp * m), dmgMul: m };
  };
  if (typeof module !== 'undefined') module.exports = API;
  else (window.BL = window.BL || {}).CH = API;
})();
