# ⚔️ BRAWL LEGENDS

Tarayıcıda çalışan, gerçek zamanlı **online multiplayer** 2D arena savaş oyunu.
Supercell/Brawl Stars'ın yalnızca oynanış *hissinden* ilham alır; karakterler, haritalar, isimler, görseller ve sesler **tamamen özgündür** (hepsi kodla çizilir/sentezlenir).

**Teknoloji:** HTML5 Canvas 2D · Vanilla JS (ES modules) · Node.js · Express · Socket.IO · **Supabase (PostgreSQL)** veya yerel **SQLite** · JWT · bcrypt(js) · helmet · rate-limit

## İçindekiler
1. [Hızlı kurulum](#hızlı-kurulum) · 2. [Supabase ile kalıcı veri](#supabase-ile-kalıcı-veri-veriler-artık-kaybolmaz) · 3. [Yayına alma](#yayına-alma-render--railway--vps) · 4. [Oyun içeriği](#oyun-içeriği-bu-sürümde-yeni) · 5. [Harita editörü](#harita-editörü) · 6. [Testler](#testler) · 7. [Sınırlamalar](#bilinen-sınırlamalar)

## Gereksinimler
- **Node.js 18+** (22 ile test edildi)
- Veritabanı sunucusu **gerekmez** (varsayılan SQLite dosyası). Kalıcı barındırma için Supabase önerilir.

## Hızlı kurulum
```bash
npm install
cp .env.example .env      # JWT_SECRET ve (isteğe bağlı) DATABASE_URL değerlerini doldurun
npm start                 # http://localhost:3000
```
Geliştirme: `npm run dev` · Yönetici paneli: `http://localhost:3000/admin.html` · Yönetici yapmak için: `npm run make-admin -- kullaniciadi`

## Supabase ile kalıcı veri (veriler artık kaybolmaz)
Render/Railway/Heroku gibi barındırıcıların **dosya diski geçicidir**: her yeniden dağıtımda `./data` silinir. Hesapların kaybolmasının nedeni budur. `DATABASE_URL` tanımlarsanız oyun SQLite yerine **Supabase PostgreSQL**'e yazar ve veri hiçbir yeniden başlatmada kaybolmaz.

1. [supabase.com](https://supabase.com) → **New project** (bölgeyi oyuncularınıza yakın seçin, veritabanı şifresini saklayın).
2. Proje → **Connect** (veya Project Settings → Database) → **Session pooler** bağlantı dizesini kopyalayın  
   (`postgresql://postgres.<proje-ref>:<ŞİFRE>@aws-0-<bölge>.pooler.supabase.com:5432/postgres`).  
   > Doğrudan bağlantı (`db.<ref>.supabase.co`) ücretsiz planda yalnızca IPv6'dır; çoğu barındırıcı IPv6 desteklemez → **Session pooler (5432)** kullanın. Transaction pooler (6543) de çalışır (sunucu bunu algılayıp tek-sunucu kilidini kapatır).
3. Barındırıcınızın **ortam değişkenlerine** ekleyin (koda/GitHub'a **yazmayın**):
   ```
   DATABASE_URL=postgresql://postgres.<ref>:<ŞİFRE>@aws-0-<bölge>.pooler.supabase.com:5432/postgres
   JWT_SECRET=<en az 32 karakter rastgele>
   ```
4. Sunucu ilk açılışta tabloları (`bl_docs`, `bl_meta`) kendisi oluşturur; **SQL çalıştırmanız gerekmez**. Tablolarda RLS açılır (anon/public API erişimi yok; yalnızca sunucunuz bağlanır). Açılış mesajında `Supabase/PostgreSQL → <host>` yazmalıdır; `/api/health` → `"dbMode":"postgres"` döner.
5. **Eski SQLite verinizi taşımak** için (yerelde, `data/` klasörünüz varken):  
   `DATABASE_URL=... npm run migrate:supabase` — kayıtlar kopyalanır, var olan kayıtlar atlanır, işlemden önce yedek tablo (`bl_docs_bak_pre_import`) alınır. Tekrar çalıştırmak zararsızdır.

| Değişken | Açıklama |
|---|---|
| `DATABASE_URL` / `SUPABASE_DB_URL` | Doluysa PostgreSQL (Supabase) kullanılır; boşsa SQLite |
| `DATABASE_SSL` | `false` yazarsanız SSL kapanır (yalnızca yerel PostgreSQL için; varsayılan: uzak sunucuda açık) |
| `DB_LOCK` | `off` → tek-sunucu kilidini kapatır (6543 portunda otomatik kapalı). **Render'da `DB_LOCK=off` önerilir:** Render yeniden dağıtımda yeni örneği eskisi kapanmadan başlatır ve kilit yüzünden "kilit alınamadı" hatasıyla başlatma takılır. Bu durumda yine de **tek örnek** (1 instance) kullanın. |
| `DB_LOCK_WAIT_MS` | Yeniden dağıtımda eski örneğin kapanmasını bekleme süresi (varsayılan 30000) |
| `DB_DIR` | SQLite klasörü (varsayılan `./data`) |
| `ALLOW_DB_DROP` | Yalnızca testler: PostgreSQL'de veritabanı silmeyi açar. **Üretimde asla ayarlamayın.** |

**Nasıl çalışır / dürüst notlar:** Yazmalar bellek önbelleğine anında, PostgreSQL'e kısa bir kuyrukla (parti parti, yeniden denemeli) gider; sunucu kapanırken (`SIGTERM`) kuyruk boşaltılır. Ani çökme/güç kesintisinde son birkaç yüz ms'lik yazma kaybolabilir (SQLite modundan farklı olarak). Aynı veritabanına aynı anda **tek** sunucu bağlanmalıdır (oyun durumu bellekte tutulur). Test ortamında gerçek Supabase'e erişilemedi; Supabase katmanı yerel **PostgreSQL 16** ile (aynı `pg` sürücüsü, aynı SQL) test edildi (yeniden başlatma, bağlantı koparma, RLS, kuyruk boşaltma, kilit, SQLite→Postgres taşıma).

## Yayına alma (Render / Railway / VPS)
1. Projeyi GitHub'a gönderin (`.env` ve `data/` zaten `.gitignore` içinde).
2. Render → **New Web Service** → repo → Build: `npm install` · Start: `npm start`. (Railway/Fly/VPS aynı mantık.)
3. Ortam değişkenleri: `DATABASE_URL`, `JWT_SECRET`, isteğe bağlı `ADMIN_USERNAME/ADMIN_PASSWORD`.
4. WebSocket desteği olan bir barındırıcı seçin (Socket.IO). Tek örnek (instance) çalıştırın.

### `.env`
| Anahtar | Açıklama |
|---|---|
| `PORT` | Sunucu portu (3000) |
| `JWT_SECRET` | En az 16 (önerilen 32+) karakter, gizli tutun |
| `ADMIN_USERNAME / ADMIN_PASSWORD / ADMIN_EMAIL` | Açılışta otomatik oluşturulan yönetici hesabı |
| `AUTH_RATE_MAX`, `API_RATE_MAX`, `MM_PARTIAL_AFTER_MS` | İsteğe bağlı sınırlar / eşleştirme beklemesi |

## Oynama
1. `http://localhost:3000` → kayıt olun. İlk girişte **1000 elmas** ve **10.000 altın + 15.000 geliştirme puanı** hediye ekranları çıkar.
2. **Tek başına:** `Mod seç → 🎯 Antrenman`. **Çok oyunculu:** `EŞLEŞ / OYNA` (kupa bazlı; yeterli oyuncu yoksa 15 sn sonra ≥2 oyuncuyla başlar) veya `👥 Oda Kur` → kodu paylaş.
3. **Kontroller** – PC: `WASD` · fare nişan · sol tık saldırı · sağ tık/`Q` süper · `E`/`Boşluk` topu at. Mobil: sol yarı joystick · sağ buton saldırı · ★ süper · ⚽.

## Oyun içeriği (bu sürümde yeni)
**Modlar:** Elmas Kapmaca 3v3 · Savaş Topu 3v3 · Takım Savaşı 3v3 · Düello 1v1 · İkili Hayatta Kalma 2v2.

- **🎁 1000 elmas hediyesi:** Eski ve yeni tüm hesaplar **bir kez** alır. Sunucu, `welcomeGift.granted` bayrağını veritabanında tutar; tekrar verilmez. Eski hesaplar ilk açılışta otomatik geçirilir (`server/migrations.js`, yedek alır, tekrar çalıştırması zararsız).
- **💰 Ekonomi:** Maç ödülleri artırıldı (galibiyet 100 altın / beraberlik 65 / mağlubiyet 40), geliştirme maliyetleri düşürüldü, görev ödülleri artırıldı, karakterler nadirliğe göre doğrudan satın alınabilir (Yaygın ücretsiz, Nadir 🪙400, Süper Nadir 🪙1000, Epik 💎90, Efsanevi 💎200, Mitik 💎350). Ücretsiz oyuncu tüm temel içeriğe oynayarak ulaşır.
- **🦸 24 karakter** (12 yeni özgün karakter: Bombacı, Okçu, Rüzgâr, Diken, Robo, Şimşek, Bilge, Kaplan, Demirci, Cin, Hayalet, Ejder). Yeni mekanikler: hız hamlesi, saldırı hızı öfkesi, sersemletme, geri itme, iyileştirici alan. Yeni karakter seçim ekranı: sınıf/nadirlik/sahiplik filtresi, istatistik çubukları, fiyat ve satın alma.
- **🧩 Parçacık sistemi tamamen kaldırıldı.** Eski hesaplardaki parçacıklar silinmez; **altına çevrilir** (nadirliğe göre) ve alan temizlenir.
- **📦 Kutular:** Küçük Kutu, Mega Kutu, Efsane Mega Kutu. Ödüller (altın, geliştirme puanı, elmas, kostüm, karakter) **sunucuda** rastgele belirlenir; olasılıklar kutu ekranında yüzde olarak gösterilir. Nadirlikler: Yaygın, Nadir, Süper Nadir, Epik, Efsanevi, Mitik. Sahip olunan karakter çıkarsa alternatif ödül (altın) verilir. Animasyonlu açılış + ses.
- **🏆 Kupa Yolu:** 100 · 250 · 500 · 750 · 1000 · 1500 · 2000 · 3000 · 5000 · 7500 · 10000 ve sonrası her 2500 kupada. Ödüller ulaşılan **en yüksek** kupaya göre açılır, **bir kez** alınır (paralel istek denemesi dahil engellenir). Masaüstünde yatay yol, dar ekranda dikey liste.
- **💎 3. hediye (2000 elmas):** 1000 elmasın **üstüne** ayrıca, tüm eski ve yeni hesaplara bir kez (`gift3.granted`, `schema_version` 4). Toplam hoş geldin: 3000 elmas.
- **🎉 2. hediye (10.000 altın + 15.000 geliştirme puanı):** Tüm eski ve yeni hesaplara **bir kez**; `gift2.granted` bayrağı veritabanında, `schema_version` 3 geçişi yedek alır ve tekrar çalıştırması zararsızdır. 1000 elmas hediyesi ve tüm veriler korunur.
- **🛒 Mağaza (yeniden tasarlandı):** *Fırsatlar* sekmesi: günlük **ücretsiz ödüller** (oyuncuya özel, 00:00 UTC'de yenilenir), her **2 saatte** yenilenen kişiye özel teklifler (Mega Kutu, altın, geliştirme puanı, karma paket, karakter, görünüm; eski/yeni fiyat ve indirim %, geri sayım). Her teklif dilim başına bir kez alınır, fiyat/ödül/süre sunucudadır. Ayrıca kutular, karakterler, altın/elmas, ikonlar.
- **💎 Elmas Kapmaca (yeni kurallar):** Harita ortasındaki elmas rezervi maç başına **en fazla 29** elmas üretir (düşen/toplanan elmaslar yeni üretim hakkı vermez). Takım çubukları üstte (mavi sol, kırmızı sağ). Bir takım **10+ elmasa ulaşıp rakipten kesin fazla** elmasa sahipse **20 sn** geri sayım başlar; sayı eşitlenirse / 10'un altına düşerse iptal, lider değişirse yeniden başlar; 10-10'da otomatik kazanma yok (maç sürer). Hepsi sunucuda; iki istemci aynı anlık görüntüyü görür.
- **🌟 Efsane Geçişi (30 kademe, sezonluk):** Ücretsiz kol + **Efsane (169💎)** + **Efsane Plus (259💎; Efsane sahibi farkı öder, ilk 5 kademe otomatik açılır)**. XP: maç sonucu + kupa + görev/karakter görevi. Efsane/Plus: çerçeve, savaş kartı, emoji paketi, **RGB isim efekti** (Plus daha gelişmiş), özel görünümler, Mega Kutular, rozet ve **Sezon karakteri Aurora** (20. kademe; kutu/mağazada çıkmaz). Sezon 28 gün; bitince ilerleme arşivlenir, alınmayan ödüller yeni sezona taşınmaz. Yeni sezon eklemek için `shared/pass.js` içindeki `SEASONS` dizisine bir kayıt (ve karakter) eklemek yeterlidir; tanımsız sezonlar karaktersiz otomatik üretilir.
- **🎯 Karakter görevleri:** Her sahip olunan karakterde 3 aktif görev (galibiyet, öldürme, hasar, süper, hayatta kalma, asist, gol, elmas, maç); ilerleme yalnızca **gerçek maç istatistiğinden**, ödül görev bitince otomatik; yerine daha yüksek hedefli yenisi açılır. Karakter seçim ekranında "Karakter Görevleri".
- **🃏 Savaş kartları:** İsim, profil resmi, kupa, lig, seviye, rozet; çerçeve ve animasyonlu arka plan; Profil > Görünüm'den seçilir, maç yükleme (VS) ekranında, profilde gösterilir.
- **🛡️ Gelişmiş klan:** Gerçek zamanlı sohbet (Socket.IO, geçmiş veritabanında, spam sınırı, emoji tepkileri, hızlı mesajlar, silme/susturma yetkileri, sabit mesaj, duyuru), **amblem editörü** (şekil/sembol/desen/çerçeve/renk), ad/etiket/açıklama düzenleme, başvuru/davet, rütbeler (Lider/Yardımcı/Kıdemli), çevrimiçi durum, birlikte oyna daveti, **haftalık klan görevleri** (tüm üyeler ortak ilerletir, ödül her üyeye bir kez), katkı puanı, klan sıralaması ve **aylık sezon ödülleri**. Mevcut klan verileri korunur (yeni alanlar varsayılanla tamamlanır).
- **✨ Görsel/ses:** Grafik kalitesi Düşük/Orta/Yüksek (mobilde varsayılan Orta), temaya göre atmosfer parçacıkları, karaktere özel saldırı/süper sesleri, boşta sallanan çalılar.
- **🗺️ Haritalar:** 10 arena + 5 futbol sahası; çarpışma/spawn/sınır hataları için otomatik test edilir (aşağıya bakın).

## Harita editörü
Ana menü → **Haritalar** → *Haritalarım* → yeni Arena veya Savaş Topu haritası.
- Çizim araçları: duvar, kaya, su, çalı, dekor (çarpışmasız), silgi, **seç/taşı/sil**; ızgara açma/kapama, geri al, temizle, tema ve yansıtma (yatay/dönel) seçimi. Sol yarıyı çizersiniz, sağ yarı otomatik yansır (adil harita).
- **Doğrula:** takım başlangıçları engelsiz mi, iki takım birbirine ulaşabiliyor mu, kapalı/ulaşılamaz boşluk var mı, engel oranı, Savaş Topu'nda top ve kalelere erişim. Aynı doğrulama **sunucuda** da çalışır; geçersiz harita **yayınlanamaz**.
- **Test et:** haritada gerçek sunucu simülasyonuyla Antrenman başlatır (arena haritaları Savaş Topu dışı modlarda, top haritaları Savaş Topu'nda).
- **Yayınla / galeri:** yayınlanan haritalar galeride görünür; oyuncular **beğenebilir**, **raporlayabilir** (3 farklı rapor → harita otomatik incelemeye düşer), antrenmanda deneyebilir.
- **Yönetici:** `admin.html` → *Haritalar* sekmesi: onayla (rozet), kaldır, geri yükle.
- Sınırlama: Oyuncu haritaları şimdilik **Antrenman** modunda oynanır; eşleşmeli maçlar ve özel odalar yerleşik haritaları kullanır.

## Mimari (kısaca)
- **Yetkili sunucu** (`server/game/simulation.js`, 40 Hz): istemci yalnızca *girdi* gönderir; konum, çarpışma, mermi, hasar, top, skor sunucuda hesaplanır. Çalıdaki düşman verisi rakibe gönderilmez.
- **Ekonomi güvenliği:** altın/elmas/ödül/kutu içeriği/kupa yolu/satın alma fiyatı **yalnızca sunucuda** hesaplanır; istemci bakiye gönderemez. Ekonomi işlemleri kullanıcı başına kilitle (mutex) sıralanır → çift tıklama/paralel istekle çift harcama veya çift ödül olmaz.
- Veri katmanı: `server/db` (Mongoose benzeri belge arayüzü) → `Store` (SQLite) veya `PgStore` (Supabase). MongoDB bağımlılığı yoktur.
- Yeni karakter: `shared/characters.js` + `client/js/game/player.js` çizimi. Yeni yerleşik harita: `shared/maps.js` `DEFS`.

```
client/   index.html, admin.html, css/, js/ (main, api, socket, audio, auth, game/*, ui/*  ← rewards, boxes, road, shop, mapeditor, gift)
server/   server.js, migrations.js, routes/* (auth, profile, economy, maps, admin…), socket/*, game/* (simulation, boxes, road, rewards, quests, shop…), models/*, db/*
shared/   constants.js, characters.js, maps.js, physics.js   (sunucu + istemci ortak)
scripts/  make-admin.js, migrate-to-supabase.js, import-mongoexport.js
tests/    unit, maps, localdb, postgres, integration (.test.js), e2e-browser.py, e2e-ui.py
```

## Testler
```bash
npm test                   # hepsi (SQLite; Postgres testleri TEST_DATABASE_URL yoksa atlanır)
npm run test:unit          # oyun mekanikleri, 24 karakter süper duman testi, ekonomi, ödül
node --test tests/maps.test.js   # 15 harita doğrulama + fuzz (tüm haritalar × tüm karakterler), mermi-duvar
npm run test:localdb       # SQLite katmanı
npm run test:integration   # gerçek Socket.IO: 5 mod, eşleştirme, oda, izleyici, klan, mağaza, kutu, kupa yolu, 1000 elmas, harita editörü, admin
# PostgreSQL (Supabase katmanı) — YALNIZCA test amaçlı, boş bir yerel veritabanıyla:
TEST_DATABASE_URL=postgres://postgres@127.0.0.1:5432/postgres DATABASE_SSL=false ALLOW_DB_DROP=1 npm run test:postgres
# Tarayıcı + mobil dokunmatik (Playwright, Python):
pip install playwright && playwright install chromium
npm start &   python3 tests/e2e-browser.py http://localhost:3000 ; python3 tests/e2e-ui.py http://localhost:3000 ; python3 tests/e2e-matchmaking.py http://localhost:3000 ; python3 tests/e2e-features.py http://localhost:3000
```
⚠️ Testler **gerçek `DATABASE_URL`'e asla bağlanmaz**; PostgreSQL testleri yalnızca `TEST_DATABASE_URL` kullanır, başka bir veritabanını silmek için `ALLOW_DB_DROP=1` gerekir.

## Bilinen sınırlamalar
Sezon 2 ve sonrası için karakter/özel ödüller henüz tanımlı değil (`SEASONS` dizisine eklenmeli) · Tek süreç/tek sunucu (yatay ölçekleme yok) · gerçek parayla satın alma yok · oyuncu haritaları yalnızca Antrenman'da · PostgreSQL modunda ani çökmede son ~yüz ms'lik yazma kaybolabilir · yük testi ve fiziksel mobil cihaz testi yapılmadı (mobil dokunmatik, Playwright emülasyonuyla test edildi).
