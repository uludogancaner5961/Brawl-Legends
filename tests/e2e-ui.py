"""Yeni arayüz uçtan uca testi (Playwright): hoş geldin hediyesi, mağaza, kutu açma, Kupa Yolu, karakter satın alma, harita editörü.
Çalıştırma: (sunucu çalışırken)  python3 tests/e2e-ui.py http://localhost:3000 [ekran-görüntüsü-klasörü]"""
import asyncio, sys, time
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
results = []
def check(name, ok, info=""):
    results.append((name, bool(ok), info)); print(("✔ " if ok else "✘ ") + name + (" -> " + str(info) if info else ""), flush=True)

async def run(page, tag, errs):
    page.on("dialog", lambda d: asyncio.ensure_future(d.accept()))
    page.on("console", lambda m: errs.append(tag + ": " + m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errs.append(tag + " PAGEERR: " + str(e)))
    await page.goto(URL); await page.wait_for_selector("#screen-auth.active")
    await page.click('[data-tab="register"]')
    n = f"ui{tag}{int(time.time())%100000}"
    await page.fill('#form-register [name=username]', n); await page.fill('#form-register [name=email]', n + "@t.com"); await page.fill('#form-register [name=password]', "secret12")
    await page.click('#form-register button[type=submit]'); await page.wait_for_selector("#screen-menu.active", timeout=8000)
    shot = lambda name: page.screenshot(path=f"{SHOTS}/{tag}-{name}.png") if SHOTS else asyncio.sleep(0)
    # 1) hoş geldin hediyesi
    await page.wait_for_selector(".reward-screen .gift-big", timeout=5000)
    check(f"[{tag}] 2. hediye (10.000 altın + 15.000 güç) görünür", "10.000" in await page.inner_text(".gift-big") and "15.000" in await page.inner_text(".reward-screen"))
    await page.click(".reward-screen button"); await page.wait_for_timeout(900)
    await page.wait_for_selector(".reward-screen .gift-big", timeout=5000)
    check(f"[{tag}] hoş geldin hediyesi ekranı görünür", "1.000" in await page.inner_text(".gift-big"), await page.inner_text(".gift-big"))
    await shot("1-gift")
    await page.click(".reward-screen button"); await page.wait_for_timeout(900)
    await page.wait_for_selector(".reward-screen .gift-big", timeout=5000)
    check(f"[{tag}] 3. hediye (2000 elmas) görünür", "2.000" in await page.inner_text(".gift-big"), await page.inner_text(".gift-big"))
    await page.click(".reward-screen button"); await page.wait_for_timeout(600)
    gems = int((await page.inner_text("#pp-gems")).replace(".", "").replace(",", ""))
    check(f"[{tag}] elmas bakiyesi 3000+ (sunucudan)", gems >= 3000, gems)
    u = await page.evaluate("window.BLDebug.S.user.welcomeGift")
    check(f"[{tag}] hediye 'görüldü' olarak işaretlendi", u and u["seen"] and u["granted"], u)
    # yeniden yükle: ekran tekrar çıkmaz
    await page.reload(); await page.wait_for_selector("#screen-menu.active"); await page.wait_for_timeout(1200)
    check(f"[{tag}] yeniden girişte hediye ekranı tekrar çıkmaz", await page.locator(".reward-screen").count() == 0)
    await shot("2-menu")
    # 2) mağaza sekmeleri
    await page.click('[data-open="shop"]'); await page.wait_for_selector(".modal .mtabs")
    for t in ["boxes", "chars", "gold", "icons", "daily"]:
        await page.click(f'.modal [data-tab="{t}"]'); await page.wait_for_timeout(250)
        check(f"[{tag}] mağaza sekmesi: {t}", await page.locator(".modal-body .mtabs .mtab.on").get_attribute("data-tab") == t)
        if t == "chars": await shot("3-shop-chars")
    await page.click(".modal .x-btn")
    # 3) kutu satın al + aç
    await page.click('[data-open="chests"]'); await page.wait_for_selector(".box-card")
    await page.click('[data-odds="small"]'); await page.wait_for_selector(".odds")
    check(f"[{tag}] kutu oranları gösterilir", "%" in await page.inner_text(".odds"))
    await shot("4-boxes")
    await page.click('[data-open="small"]'); await page.wait_for_selector(".reward-screen .rs-card", timeout=8000)
    await page.wait_for_timeout(1800); await shot("5-reward")
    n_cards = await page.locator(".rs-card.shown").count(); check(f"[{tag}] kutu ödül kartları açıldı", n_cards >= 2, n_cards)
    await page.wait_for_selector(".rs-ok:not(.hidden)", timeout=5000); await page.click(".rs-ok")
    await page.wait_for_timeout(300)
    left = await page.evaluate("window.BLDebug.S.user.chests.small"); check(f"[{tag}] kutu harcandı (sunucu)", left == 0, left)
    await page.click(".modal .x-btn")
    # 4) kupa yolu
    await page.click('[data-open="road"]'); await page.wait_for_selector(".road-node, .road-row")
    await page.wait_for_timeout(400); await shot("6-road")
    check(f"[{tag}] kupa yolu kilometre taşları", await page.locator(".road-node, .road-row").count() >= 11)
    await page.click(".modal .x-btn")
    # 5) karakterler
    await page.click('[data-open="characters"]'); await page.wait_for_selector(".ch-card")
    total = await page.locator(".ch-card").count(); check(f"[{tag}] karakter seçim ekranı 25 karakter (24 + sezon karakteri)", total == 25, total)
    await page.select_option("#f-rar", "mythic"); await page.wait_for_timeout(200)
    nm = await page.locator(".ch-card").count(); check(f"[{tag}] nadirlik filtresi", nm == 4, nm)
    await page.select_option("#f-rar", ""); await page.select_option("#f-own", "lock"); await page.wait_for_timeout(200)
    await page.locator(".ch-card").first.click(); await page.wait_for_selector("[data-act=unlock]"); await shot("7-chars")
    before = len(await page.evaluate("window.BLDebug.S.user.brawlers"))
    en = await page.locator("[data-act=unlock]").is_enabled()
    if en:
        await page.click("[data-act=unlock]"); await page.wait_for_timeout(900)
        after = len(await page.evaluate("window.BLDebug.S.user.brawlers")); check(f"[{tag}] karakter satın alma", after == before + 1, f"{before}->{after}")
    else: check(f"[{tag}] karakter satın alma (bakiye yetersiz, buton kapalı)", True)
    await page.click(".modal .x-btn")
    # 6) harita editörü
    await page.click('[data-open="maps"]'); await page.wait_for_selector("[data-t=mine]"); await page.click("[data-t=mine]"); await page.click("#new-arena")
    await page.wait_for_selector("#ed-cv"); await page.wait_for_timeout(300)
    box = await page.locator("#ed-cv").bounding_box()
    async def cellxy(x, y, w=30, h=20): return box["x"] + (x + .5) * box["width"] / w, box["y"] + (y + .5) * box["height"] / h
    await page.fill("#ed-name", f"Deneme {tag}"); await page.fill("#ed-desc", "e2e test haritası")
    for (cx, cy) in [(6, 5), (7, 5), (8, 5), (6, 14), (7, 14), (8, 14)]:
        px, py = await cellxy(cx, cy); await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.up()
    await page.click('[data-tool="b"]')
    px, py = await cellxy(10, 9); await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.move(px, py + 40); await page.mouse.up()
    # sağ yarıya çizim -> sol yarıya yansıyarak kaydedilir
    await page.click('[data-tool="r"]'); px, py = await cellxy(22, 3); await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.up()
    await shot("8-editor")
    await page.click("#ed-val"); await page.wait_for_function("document.querySelector('#ed-msg').textContent.length>0")
    check(f"[{tag}] editör doğrulama oynanabilir diyor", "oynanabilir" in await page.inner_text("#ed-msg"), await page.inner_text("#ed-msg"))
    await page.click("#ed-save"); await page.wait_for_timeout(500)
    # kapalı oda çiz -> doğrulama reddetmeli
    await page.click('[data-tool="#"]')
    for (cx, cy) in [(2, 2), (3, 2), (4, 2), (2, 3), (4, 3), (2, 4), (3, 4), (4, 4)]:
        px, py = await cellxy(cx, cy); await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.up()
    await page.click('[data-tool="b"]'); px, py = await cellxy(3, 3); await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.up()
    await page.click('[data-tool="."]'); px, py = await cellxy(3, 3); await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.up()
    await page.click("#ed-val"); await page.wait_for_timeout(500)
    check(f"[{tag}] kapalı alan editörde reddedilir", "Kapalı" in await page.inner_text("#ed-msg"), (await page.inner_text("#ed-msg"))[:80])
    await page.click("#ed-pub"); await page.wait_for_timeout(600)
    check(f"[{tag}] geçersiz harita yayınlanamaz", "yayınlanamaz" in await page.inner_text("#ed-msg") or "Kapalı" in await page.inner_text("#ed-msg"))
    await shot("9-editor-invalid")
    await page.click("#ed-undo"); await page.click("#ed-undo"); await page.click("#ed-undo")
    # geri al ile düzelt: basit yol -> temizle ve test et
    await page.click("#ed-clear")
    await page.click('[data-tool="#"]')
    for (cx, cy) in [(8, 8), (8, 9), (8, 10)]:
        px, py = await cellxy(cx, cy); await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.up()
    await page.click("#ed-pub"); await page.wait_for_timeout(800)
    check(f"[{tag}] geçerli harita yayınlandı", "oynanabilir" in await page.inner_text("#ed-msg"), await page.inner_text("#ed-msg"))
    await page.click("#ed-test"); await page.wait_for_selector("#screen-game.active", timeout=8000)
    await page.wait_for_function("window.BLDebug.S.session && window.BLDebug.S.session.latest && window.BLDebug.S.session.latest.s.ph==='play'", timeout=12000)
    cm = await page.evaluate("!!window.BLDebug.S.session.map.custom")
    check(f"[{tag}] özel haritada test maçı başladı", cm)
    await page.wait_for_timeout(1500); await shot("10-custom-match")
    return n

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        desk = await (await b.new_context(viewport={"width": 1280, "height": 720}, bypass_csp=True)).new_page()
        await run(desk, "desk", errs)
        mob = await (await b.new_context(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True, device_scale_factor=2, bypass_csp=True)).new_page()
        try: await run(mob, "mob", errs)
        except Exception as e: check("mobil akış", False, str(e)[:300])
        await b.close()
    bad = [e for e in errs if "favicon" not in e and "status of 400" not in e]   # 400: geçersiz haritanın yayınlanması beklenen ret
    check("tarayıcı konsolunda hata yok", not bad, bad[:5])
    ok = all(r[1] for r in results); print(f"\n{sum(r[1] for r in results)}/{len(results)} kontrol geçti"); sys.exit(0 if ok else 1)
asyncio.run(main())
