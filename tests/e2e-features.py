"""Uçtan uca (Playwright): klan sohbeti iki tarayıcıda gerçek zamanlı, amblem editörü, Efsane Geçişi satın alma/ödül, 2. hediye, yeni mağaza.
Kullanım: python3 tests/e2e-features.py http://localhost:3150"""
import asyncio, sys, random
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3150"
ok = fail = 0
def check(name, cond, info=""):
    global ok, fail
    if cond: ok += 1; print("✔", name)
    else: fail += 1; print("✘", name, "->", info)
async def register(browser, prefix, vp):
    ctx = await browser.new_context(viewport=vp, bypass_csp=True); pg = await ctx.new_page(); errs = []
    pg.on("pageerror", lambda e: errs.append(str(e))); pg.errs = errs
    await pg.goto(URL); n = prefix + str(random.randint(10000, 99999))
    if await pg.locator('[data-tab="register"]').count(): await pg.click('[data-tab="register"]')
    await pg.fill('#form-register [name=username]', n); await pg.fill('#form-register [name=email]', n + "@t.com"); await pg.fill('#form-register [name=password]', "secret12")
    await pg.click('#form-register button[type=submit]'); await pg.wait_for_selector("#screen-menu.active")
    for _ in range(3):
        await pg.wait_for_selector(".reward-screen button"); await pg.click(".reward-screen button"); await pg.wait_for_timeout(900)
    pg.uname = n; return pg
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        a = await register(b, "ca", {"width": 1100, "height": 760}); c = await register(b, "cb", {"width": 390, "height": 780})
        # --- klan kur (A), katıl (B)
        await a.evaluate("window.BL.panels.clan()"); await a.wait_for_selector("#ccreate")
        cn = "Kl" + str(random.randint(1000, 9999)); await a.fill("#cn", cn); await a.fill("#ct", "E" + str(random.randint(10, 99))); await a.click("#ccreate")
        await a.wait_for_selector(".clan-head"); check("klan kuruldu, sohbet sekmesi açıldı", await a.locator("#cbox").count() == 1)
        await c.evaluate("window.BL.panels.clan()"); await c.wait_for_selector("[data-join]")
        await c.fill("#cq", cn); await c.click("#cs"); await c.wait_for_timeout(500); await c.locator("[data-join]").first.click(); await c.wait_for_selector("#cbox")
        check("B klana katıldı ve sohbeti açtı (mobil)", True)
        # --- gerçek zamanlı mesaj
        await a.fill("#ctext", "Merhaba klan 👋"); await a.click("#csend")
        await c.wait_for_selector(".cm:has-text('Merhaba klan')", timeout=5000); check("A'nın mesajı B'de anında göründü", True)
        await c.wait_for_timeout(900); await c.click("[data-q=gg]"); await a.wait_for_selector(".cm:has-text('GG')", timeout=5000); check("hızlı mesaj A'da göründü", True)
        # tepki
        await a.locator(".cm", has_text="GG").locator("[data-add]").click(); await a.locator("#cemopanel [data-e='🔥']").click()
        await c.wait_for_selector(".rx.me, .rx:has-text('🔥')", timeout=5000); check("emoji tepkisi B'de göründü", await c.locator(".rx:has-text('🔥')").count() >= 1)
        # silme (lider)
        await a.locator(".cm", has_text="GG").locator("[data-del]").click(); await c.wait_for_selector(".cm-t.del", timeout=5000); check("lider mesajı sildi, B'de 'silindi' görünüyor", True)
        await c.screenshot(path="/tmp/clan-mobile.png")
        # amblem editörü
        await a.click("[data-ctab=manage]"); await a.wait_for_selector("#eprev")
        before = await a.inner_html("#eprev"); await a.locator("[data-ev='shape:hex']").click(); await a.locator("[data-ev='symbol:wolf']").click(); await a.locator("[data-ev='pattern:rays']").click()
        after = await a.inner_html("#eprev"); check("amblem önizlemesi anında değişti", before != after and "🐺" in after)
        await a.click("#esv"); await a.wait_for_timeout(800); await a.click("[data-ctab=members]"); await a.wait_for_timeout(300)
        head = await a.inner_html(".clan-head"); check("amblem kaydedildi ve klan başlığında görünür", "🐺" in head, head[:120])
        await a.click("[data-ctab=events]"); await a.wait_for_selector("text=Haftalık Klan Görevleri"); check("etkinlik sekmesi: haftalık görevler", await a.locator(".quest").count() == 3)
        await a.screenshot(path="/tmp/clan-desk.png")
        # --- Efsane Geçişi
        await a.keyboard.press("Escape"); await a.evaluate("window.BL.panels.pass()"); await a.wait_for_selector(".pass-grid")
        check("Geçiş 30 kademe gösteriyor", await a.locator(".pcol").count() == 30)
        await a.click("[data-buy=plus]"); await a.wait_for_selector(".pc.can", timeout=5000)
        check("Plus: ilk 5 kademe açıldı, ödüller alınabilir", await a.locator(".pcol.reach").count() >= 5)
        await a.locator(".pc.can").first.click(); await a.wait_for_selector(".reward-screen .rs-card", timeout=5000); await a.wait_for_timeout(1500); await a.click(".reward-screen .rs-ok"); await a.wait_for_timeout(600)
        gems = await a.evaluate("window.BLDebug.S.user.gems"); check("Plus satın alındı (elmas düştü)", gems == 1000 + 100 - 259 or gems < 1000, gems)
        # --- yeni mağaza + günlük ücretsiz
        await a.keyboard.press("Escape"); await a.evaluate("window.BL.panels.shop()"); await a.wait_for_selector("[data-free]")
        check("mağaza: ücretsiz ödül + 2 saatlik teklif bölümleri", await a.locator("[data-slot]").count() >= 4 and await a.locator("[data-cd]").count() >= 3)
        g0 = await a.evaluate("window.BLDebug.S.user.gold"); await a.locator("[data-free]").first.click(); await a.wait_for_selector(".reward-screen .rs-card", timeout=5000); await a.wait_for_timeout(1200); await a.click(".reward-screen .rs-ok"); await a.wait_for_timeout(800)
        check("ücretsiz ödül alındı ve bir kez", await a.locator("[data-free]").count() == (await a.locator(".sh-free").count()) - 1)
        errs = a.errs + c.errs; check("tarayıcı konsolunda hata yok", not errs, errs)
        await b.close()
    print(f"\n{ok}/{ok+fail} kontrol geçti"); sys.exit(1 if fail else 0)
asyncio.run(main())
