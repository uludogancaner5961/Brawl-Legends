/* Brawl Legends - 24 özgün karakter. Yeni karakter eklemek için diziye bir nesne eklemek yeterli. */
(function () {
  /*
   attack.type:
     'shot'  : mermi(ler)  {count, spread(derece), speed, range, dmg, radius, pierce, heal, slow}
     'melee' : anlık yay   {range, arc(derece), dmg}
     'lob'   : havan       {range, dmg, splash, slow}
   super.type: dash | nova(push) | volley | shot | heal | zone(heal) | shield | blink | haste | rage
   attack.stun: mermi/havan isabetinde sersemletme (ms)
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
      desc: 'Buzla savaş alanını felç eden efsane.' },

    // ---------------- YENİ KARAKTERLER (12) ----------------
    { id: 'bomba', name: 'Bombacı', cls: 'Kontrol Uzmanı', rarity: 'common', hp: 4200, speed: 205, colors: ['#d35400', '#f5b041'],
      attack: { type: 'lob', range: 380, dmg: 700, splash: 85, speed: 480, slow: 0, cd: 1300 },
      super: { type: 'zone', name: 'Bomba Yağmuru', desc: 'Hedef bölgeye 3 sn boyunca ardı ardına bomba yağdırır.', radius: 150, duration: 3000, dps: 520, slow: 0, range: 400 },
      desc: 'Havan bombalarıyla alanı kasıp kavuran neşeli patlayıcı ustası.' },
    { id: 'okcu', name: 'Okçu', cls: 'Keskin Nişancı', rarity: 'common', hp: 3400, speed: 215, colors: ['#27ae60', '#8d6e63'],
      attack: { type: 'shot', count: 1, spread: 0, speed: 1000, range: 560, dmg: 800, radius: 6, cd: 800 },
      super: { type: 'shot', name: 'Ok Fırtınası', desc: 'Delici beş ok birden fırlatır.', count: 5, spread: 30, speed: 1200, range: 640, dmg: 1000, radius: 7, pierce: true },
      desc: 'Ormanın sessiz avcısı; uzaktan tek okla iş bitirir.' },
    { id: 'ruzgar', name: 'Rüzgâr', cls: 'Savaşçı', rarity: 'rare', hp: 4600, speed: 245, colors: ['#48c9b0', '#f4f6f7'],
      attack: { type: 'shot', count: 2, spread: 8, speed: 760, range: 330, dmg: 360, radius: 6, cd: 520 },
      super: { type: 'haste', name: 'Rüzgâr Hamlesi', desc: 'Kendini ve yakın müttefikleri 3.5 sn %40 hızlandırır.', radius: 260, duration: 3500, mult: 1.4 },
      desc: 'Çevik, ikili atışlı; takımını rüzgâr gibi hızlandırır.' },
    { id: 'dikenli', name: 'Diken', cls: 'Tank', rarity: 'rare', hp: 7000, speed: 190, colors: ['#1e8449', '#d4ac0d'],
      attack: { type: 'shot', count: 3, spread: 70, speed: 480, range: 170, dmg: 380, radius: 7, cd: 650 },
      super: { type: 'nova', name: 'Diken Patlaması', desc: 'Dikenlerini fırlatıp yakındaki düşmanları geriye savurur.', dmg: 1000, radius: 140, stun: 0, push: 160 },
      desc: 'Geniş açıyla diken fırlatan, yakına yaklaştırmayan kaktüs dev.' },
    { id: 'robo', name: 'Robo', cls: 'Kontrol Uzmanı', rarity: 'rare', hp: 5000, speed: 195, colors: ['#5d6d7e', '#00e5ff'],
      attack: { type: 'shot', count: 1, spread: 0, speed: 900, range: 420, dmg: 420, radius: 8, stun: 350, cd: 1100 },
      super: { type: 'nova', name: 'Şok Dalgası', desc: 'Çevresindeki düşmanları 1.2 sn sersemletir.', dmg: 500, radius: 160, stun: 1200 },
      desc: 'Elektrik şokuyla rakipleri kıpırdayamaz hâle getiren makine.' },
    { id: 'simsek', name: 'Şimşek', cls: 'Savaşçı', rarity: 'superrare', hp: 4200, speed: 235, colors: ['#f4d03f', '#2e86c1'],
      attack: { type: 'shot', count: 1, spread: 0, speed: 900, range: 380, dmg: 300, radius: 6, cd: 280 },
      super: { type: 'rage', name: 'Çılgın Seri', desc: '4 sn boyunca saldırı hızı 2.2 kat artar.', duration: 4000, mult: 2.2 },
      desc: 'Saniyeler içinde şimşek hızıyla ateş yağdıran seri atıcı.' },
    { id: 'bilge', name: 'Bilge', cls: 'Destek', rarity: 'superrare', hp: 4100, speed: 205, colors: ['#7d3c98', '#f9e79f'],
      attack: { type: 'lob', range: 400, dmg: 450, splash: 80, speed: 520, heal: 450, cd: 1000 },
      super: { type: 'zone', name: 'Şifa Alanı', desc: '4.5 sn süren bir alan: müttefikleri iyileştirir, düşmanı yakar.', radius: 140, duration: 4500, dps: 180, heal: 450, slow: 0, range: 380 },
      desc: 'Havan şifa büyüleriyle dost iyileştirip düşman yakan yaşlı bilge.' },
    { id: 'kaplan', name: 'Kaplan', cls: 'Suikastçı', rarity: 'superrare', hp: 4300, speed: 262, colors: ['#e67e22', '#2c3e50'],
      attack: { type: 'melee', range: 80, arc: 100, dmg: 620, cd: 420 },
      super: { type: 'dash', name: 'Pusu Atılışı', desc: 'İleri atılır; çarptıklarına hasar verip kısa süre sersemletir.', dmg: 1300, dist: 280, radius: 60, stun: 500 },
      desc: 'Seri pençeleriyle yakın dövüşte acımasız, hızlı bir avcı.' },
    { id: 'demirci', name: 'Demirci', cls: 'Tank', rarity: 'epic', hp: 8800, speed: 175, colors: ['#a04000', '#ecf0f1'],
      attack: { type: 'melee', range: 105, arc: 120, dmg: 900, cd: 950 },
      super: { type: 'nova', name: 'Çekiç Darbesi', desc: 'Yere vurup düşmanları sersemletir ve geriye iter.', dmg: 1300, radius: 170, stun: 700, push: 120 },
      desc: 'Ağır çekiciyle yeri sarsan, sarsılmaz bir usta.' },
    { id: 'cin', name: 'Cin', cls: 'Kontrol Uzmanı', rarity: 'epic', hp: 4400, speed: 200, colors: ['#2980b9', '#f1948a'],
      attack: { type: 'lob', range: 440, dmg: 520, splash: 75, speed: 500, slow: 0.45, cd: 1000 },
      super: { type: 'zone', name: 'Sihirli Duman', desc: '5 sn süren geniş bir duman; içindekileri büyük ölçüde yavaşlatır.', radius: 190, duration: 5000, dps: 280, slow: 0.65, range: 440 },
      desc: 'Duman ve sihirle düşmanı yavaşlatıp ele geçiren gizemli bir ruh.' },
    { id: 'hayalet', name: 'Hayalet', cls: 'Suikastçı', rarity: 'legendary', hp: 3300, speed: 255, colors: ['#85929e', '#d6eaf8'],
      attack: { type: 'shot', count: 3, spread: 30, speed: 700, range: 240, dmg: 400, radius: 7, pierce: true, cd: 700 },
      super: { type: 'blink', name: 'Ruh Sızması', desc: 'Işınlanır ve 3 sn boyunca neredeyse görünmez olur.', dist: 300, stealth: 3000 },
      desc: 'Duvar gibi mermileri deler, gölgeler arasında kaybolur.' },
    { id: 'ejder', name: 'Ejder', cls: 'Savaşçı', rarity: 'mythic', hp: 6400, speed: 205, colors: ['#c0392b', '#f39c12'],
      attack: { type: 'shot', count: 7, spread: 56, speed: 520, range: 210, dmg: 260, radius: 8, cd: 1000 },
      super: { type: 'volley', name: 'Ejder Nefesi', desc: 'Her yöne 18 delici ateş topu fırlatır.', count: 18, ring: true, speed: 560, range: 460, dmg: 900, radius: 9, pierce: true },
      desc: 'Ateş püskürten efsanevi yaratık; yakın mesafede yıkıcı.' },
    // Sezon karakterleri yalnızca Efsane Geçişi ile kazanılır (kutu/mağazada çıkmaz): season = sezon numarası
    { id: 'aurora', name: 'Aurora', cls: 'Savaşçı', rarity: 'mythic', season: 1, hp: 4300, speed: 235, colors: ['#4de1ff', '#b48cff'],
      attack: { type: 'shot', count: 2, spread: 10, speed: 780, range: 320, dmg: 520, radius: 8, pierce: true, slow: 0.25, cd: 640 },
      super: { type: 'volley', name: 'Kutup Işığı', desc: 'Çevresine 14 delici ışık demeti saçar.', count: 14, ring: true, speed: 620, range: 480, dmg: 720, radius: 9, pierce: true },
      desc: 'Kutup göklerinin ışığını silaha çeviren Sezon 1 karakteri.' }
  ];
  const byId = {};
  CHARACTERS.forEach(c => { byId[c.id] = c; });

  // Kozmetik görünümler: her karakter için 2 görünüm (renk paleti)
  const SKIN_THEMES = [
    { key: 'altin', name: 'Altın', colors: ['#d4a017', '#fff3b0'], price: { gems: 30 } },
    { key: 'gece', name: 'Gece', colors: ['#1d1b3a', '#6c63ff'], price: { gems: 20 } }
  ];
  const SKINS = [];
  CHARACTERS.forEach(c => SKIN_THEMES.forEach(t => SKINS.push({ id: c.id + '_' + t.key, charId: c.id, name: c.name + ' · ' + t.name, colors: t.colors, price: t.price })));
  // Yalnızca Efsane Geçişi ile kazanılan görünümler (passOnly: mağaza/kutularda çıkmaz)
  [['ejder', 'kutup', 'Kutup Ejderi', ['#4de1ff', '#b48cff']], ['hayalet', 'kutup', 'Kutup Hayaleti', ['#4de1ff', '#e6f7ff']], ['aurora', 'plus', 'Plus Aurora', ['#ff4fa3', '#ffd23f']]]
    .forEach(([cid, k, nm, colors]) => SKINS.push({ id: cid + '_' + k, charId: cid, name: nm, colors, price: null, passOnly: true }));
  const skinById = {};
  SKINS.forEach(s => { skinById[s.id] = s; });

  const ICONS = ['⭐', '🔥', '💎', '⚡', '👑', '🦅', '🐺', '🐉', '🎯', '🛡️', '💀', '🌈', '🚀', '🍀', '🌙', '🎃'];
  const FREE_ICONS = ['⭐', '🔥', '⚡', '🎯'];
  const PASS_ICONS = ['🌌', '🌠', '💫'];   // yalnızca Efsane Geçişi ile
  const PROFILE_ICONS = ICONS.map((e, i) => ({ id: 'icon:' + e, emoji: e, price: FREE_ICONS.includes(e) ? null : { gems: 8 + (i % 4) * 4 } }));

  PASS_ICONS.forEach(e => PROFILE_ICONS.push({ id: 'icon:' + e, emoji: e, price: null, passOnly: true }));
  const API = { CHARACTERS, byId, SKINS, skinById, PROFILE_ICONS };
  API.stats = function (id, level) {
    const c = byId[id]; const m = 1 + (Math.max(1, level) - 1) * 0.05;
    return { hp: Math.round(c.hp * m), dmgMul: m };
  };
  if (typeof module !== 'undefined') module.exports = API;
  else (window.BL = window.BL || {}).CH = API;
})();
