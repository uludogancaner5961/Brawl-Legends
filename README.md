# ⚔️ BRAWL LEGENDS

Tarayıcıda çalışan, gerçek zamanlı **online multiplayer** 2D arena savaş oyunu.
Supercell/Brawl Stars'ın yalnızca oynanış *hissinden* ilham alır; karakterler, haritalar, isimler, görseller ve sesler **tamamen özgündür** (hepsi kodla çizilir/sentezlenir).

**Teknoloji:** HTML5 Canvas 2D · Vanilla JS (ES modules) · Node.js · Express · Socket.IO · SQLite (kalıcı, kurulum gerektirmez) · JWT · bcrypt(js) · helmet · rate-limit

## Gereksinimler
- **Node.js 18+** (22 ile test edildi)
- Veritabanı sunucusu **gerekmez**: SQLite dosyası otomatik oluşur. `npm install` hazır `better-sqlite3` paketini kurar; kurulamazsa Node 22.5+ içindeki yerleşik `node:sqlite` otomatik kullanılır.

## Kurulum
```bash
npm install
cp .env.example .env      # (bu ZIP'te hazır bir .env zaten var)
# .env içindeki JWT_SECRET değerini kontrol edin
npm start                 # http://localhost:3000  
```
Geliştirme (otomatik yeniden başlatma): `npm run dev`

### Veritabanı (SQLite)
MongoDB/Mongoose **tamamen kaldırıldı**. Tüm veriler (hesaplar, kupalar, karakter ilerlemesi, arkadaşlar, klanlar, maç kayıtları, bildirimler, duyurular) `./data/brawl-legends.sqlite` dosyasındadır; sunucu yeniden başlayınca kaybolmaz.
- SQLite WAL modunda, `synchronous=FULL` ile çalışır; her yazma anında diske gider (süreç öldürülse bile tamamlanan yazma kaybolmaz – testle doğrulandı).
- Belgeler SQLite'ta JSON olarak (`docs` tablosu) tutulur ve hızlı sorgu için bellekte önbelleklenir. Uygulama kodu Mongoose benzeri bir arayüz (`server/db`) kullanır, ama dış bir veritabanı/sürücü yoktur.
- Aynı veri klasörünü aynı anda iki sunucu süreci açamaz (kilit dosyası). **Yedek:** sunucuyu durdurup `data/` klasörünü kopyalayın.
- **Eski sürümden geçiş:** `data/brawl-legends.ndjson` (önceki dosya veritabanı) varsa ilk açılışta otomatik ve eksiksiz SQLite'a aktarılır; dosya `.ndjson.imported` olarak saklanır.
- **Eski MongoDB verisi varsa:** `mongoexport` ile koleksiyonları (users, clans, matches…) `.json` olarak dışa aktarıp `npm run import:mongoexport -- <klasör>` çalıştırın (MongoDB sürücüsü gerekmez; mevcut kayıtlar atlanır, hiçbir şey silinmez).

### `.env`
| Anahtar | Açıklama |
|---|---|
| `PORT` | Sunucu portu (3000) |
| `DB_DIR` | SQLite veri klasörü (varsayılan `./data`) |
| `JWT_SECRET` | En az 16 (önerilen 32+) karakter, gizli tutun |
| `ADMIN_USERNAME / ADMIN_PASSWORD / ADMIN_EMAIL` | Açılışta otomatik oluşturulan yönetici hesabı |
| `AUTH_RATE_MAX`, `API_RATE_MAX`, `MM_PARTIAL_AFTER_MS` | İsteğe bağlı sınırlar / eşleştirme beklemesi |

Yönetici yapmak için: `npm run make-admin -- kullaniciadi`. Panel: **http://localhost:3000/admin.html**

## Oynama
1. `http://localhost:3000` adresini açın, kayıt olun.
2. **Tek başına denemek:** `Mod seç → 🎯 Antrenman` (gerçek sunucu simülasyonu, kupasız).
3. **Çok oyunculu denemek:** farklı tarayıcı/gizli pencere/cihazlarda ayrı hesaplarla giriş yapın.
   - `Mod seç → 👥 Oda Kur` → kodu diğer oyuncuya verin → `Odaya Katıl` → oda sahibi **BAŞLAT** (dostluk maçı, kupasız).
   - `EŞLEŞ / OYNA`: kupa bazlı otomatik eşleştirme. Yeterli oyuncu (örn. 3v3 için 6) yoksa **15 sn sonra eldeki ≥2 oyuncuyla** başlar (takımlar eşit değilse kupa değişmez).
   - Aynı ağdaki telefon için: `http://<bilgisayar-ip>:3000`
4. **Kontroller** – PC: `WASD` hareket · fare nişan · sol tık saldırı (basılı tut) · sağ tık / `Q` süper · `E` / `Boşluk` topu at.
   Mobil: sol yarıya dokun-sürükle = joystick · sağ kırmızı buton (sürükleyerek nişan, bırakınca/basılı tutunca ateş; dokununca otomatik nişan) · ★ süper (sürükle-bırak) · ⚽ top atma.

## Modlar
Elmas Kapmaca 3v3 · **Savaş Topu 3v3** (2 gol, 2:30, uzatma/altın gol, 5 saha) · Takım Savaşı 3v3 · Düello 1v1 · İkili Hayatta Kalma 2v2.
12 karakter (6 sınıf), 10 arena + 5 futbol sahası (`shared/maps.js`), 6 lig, seviye 1-11, sandıklar, görevler, mağaza, arkadaş, klan, liderlik, maç izleme, yönetici paneli.

## Mimari (kısaca)
- **Yetkili sunucu** (`server/game/simulation.js`, 40 Hz): istemci yalnızca *girdi* (yön, nişan, ateş) gönderir. Konum, hız, çarpışma, mermi, hasar, süper dolumu, top fiziği, gol, süre, skor, yeniden doğma ve kupa **sunucuda** hesaplanır. Sahte konum/hasar mesajı protokolde yoktur; sayısal girdiler kırpılır, mesaj hızı sınırlıdır.
- Snapshot 20 Hz; istemci enterpolasyon + yerel hareket tahmini (sunucu onayıyla düzeltilir). Çalıdaki düşmanın verisi rakip takıma **hiç gönderilmez**.
- Bağlantı kopunca 30 sn yeniden bağlanma süresi; aynı hesapla tekrar girince maça dönülür.
- İzleyiciler `spectate:*` ile 4 sn gecikmeli, salt-okunur akış alır (girdileri yok sayılır, en fazla 20/maç).
- Sahip olunmayan karakter, fiyat, ödül, kupa, rol: hepsi sunucuda doğrulanır; admin uçları her istekte rolü veritabanından kontrol eder.
- Yeni karakter eklemek: `shared/characters.js` dizisine nesne eklemek yeterli. Yeni harita: `shared/maps.js` `DEFS` listesine kayıt.

```
client/   index.html, admin.html, css/, js/ (main, api, socket, audio, auth, game/*, ui/*)
server/   server.js, routes/*, socket/*, game/* (simulation, modes/*, manager, persist, rewards, quests, shop), models/*
shared/   constants.js, characters.js, maps.js, physics.js   (sunucu + istemci ortak)
tests/    unit.test.js, localdb.test.js, integration.test.js, e2e-browser.py
```

## Testler
```bash
npm run test:unit          # DB gerektirmez (20 test)
npm run test:unit          # DB gerektirmez (20 test)
npm run test:localdb       # SQLite katmanı: kalıcılık, çökme, içe aktarma, iki sürücü (14 test)
npm run test:integration   # gerçek Socket.IO + SQLite: 5 oyun modu, eşleştirme, oda, izleyici, klan, mağaza, admin (24 test)
npm test                   # hepsi
# Tarayıcı + mobil dokunmatik (Playwright, Python):
pip install playwright && playwright install chromium
npm start &   python3 tests/e2e-browser.py http://localhost:3000
```
Testler geçici bir klasör kullanır ve sonunda siler (`./data` dizinine dokunmaz).

## Bilinen sınırlamalar
Bkz. teslim raporu; özet: tek süreç/tek sunucu (yatay ölçekleme yok), gerçek parayla satın alma yok, yük testi yapılmadı, fiziksel mobil cihaz testi yapılmadı.
