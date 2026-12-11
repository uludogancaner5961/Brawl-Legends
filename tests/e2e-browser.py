"""Tarayıcı uçtan uca testi (Playwright, Python): masaüstü + mobil dokunmatik iki gerçek istemci.
Çalıştırma:  pip install playwright && playwright install chromium
             (sunucu çalışırken)  python3 tests/e2e-browser.py http://localhost:3000"""
import asyncio, sys, time, json
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
results = []
def check(name, ok, info=""):
    results.append((name, bool(ok), info)); print(("✔ " if ok else "✘ ") + name + (" -> " + str(info) if info else ""))

async def register(page, tag):
    await page.goto(URL); await page.wait_for_selector("#screen-auth.active")
    await page.click('[data-tab="register"]')
    n = f"{tag}{int(time.time())%100000}"
    await page.fill('#form-register [name=username]', n); await page.fill('#form-register [name=email]', n + "@t.com"); await page.fill('#form-register [name=password]', "secret12")
    await page.click('#form-register button[type=submit]'); await page.wait_for_selector("#screen-menu.active", timeout=8000)
    for _ in range(3):
        await page.wait_for_selector(".reward-screen button", timeout=5000); await page.click(".reward-screen button"); await page.wait_for_timeout(900)   # hoş geldin hediyesi ekranı
    return n

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        errs = []
        desk = await (await b.new_context(viewport={"width": 1280, "height": 720}, bypass_csp=True)).new_page()
        mctx = await b.new_context(viewport={"width": 844, "height": 390}, has_touch=True, is_mobile=True, device_scale_factor=2, bypass_csp=True)
        mob = await mctx.new_page()
        for pg, nm in ((desk, "desk"), (mob, "mob")):
            pg.on("console", lambda m, nm=nm: errs.append(nm + ": " + m.text) if m.type == "error" else None)
            pg.on("pageerror", lambda e, nm=nm: errs.append(nm + " PAGEERR: " + str(e)))
        na = await register(desk, "dsk"); nb = await register(mob, "mob")
        check("kayıt + menü (masaüstü ve mobil)", True)
        # oda: masaüstü oluşturur, mobil kodla katılır
        await desk.click('#btn-mode'); await desk.click('#mp-room'); await desk.wait_for_selector("#screen-lobby.active")
        code = (await desk.inner_text('#rc')).strip(); check("oda kodu üretildi", len(code) == 5, code)
        await mob.click('#btn-mode'); await mob.fill('#mp-code', code); await mob.click('#mp-join'); await mob.wait_for_selector("#screen-lobby.active")
        await desk.wait_for_function("document.querySelectorAll('#lobby-body .slot:not(.empty)').length==2")
        await desk.wait_for_timeout(500)
        check("iki gerçek oyuncu aynı odada", True)
        await desk.click('#lb-start')
        await desk.wait_for_selector("#screen-game.active"); await mob.wait_for_selector("#screen-game.active")
        check("maç iki istemcide başladı", True)
        await desk.wait_for_function("window.BLDebug.S.session && window.BLDebug.S.session.latest && window.BLDebug.S.session.latest.s.ph==='play'", timeout=12000)
        await mob.wait_for_function("window.BLDebug.S.session && window.BLDebug.S.session.latest && window.BLDebug.S.session.latest.s.ph==='play'", timeout=12000)
        vis = await mob.evaluate("!document.getElementById('touch-ui').classList.contains('hidden')")
        check("mobil dokunmatik arayüz görünür", vis)
        # --- mobil joystick (CDP dokunma)
        cdp = await mctx.new_cdp_session(mob)
        x0 = await mob.evaluate("window.BLDebug.S.session.pred.x"); y0 = await mob.evaluate("window.BLDebug.S.session.pred.y")
        await cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": 120, "y": 280, "id": 1}]})
        for i in range(8):
            await cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": 120 + i * 8, "y": 280, "id": 1}]}); await mob.wait_for_timeout(80)
        await mob.wait_for_timeout(500)
        x1 = await mob.evaluate("window.BLDebug.S.session.pred.x")
        srvx = await mob.evaluate("window.BLDebug.S.session.mineState.x")
        await cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        check("mobil sol joystick karakteri hareket ettirir (tahmin + sunucu)", abs(x1 - x0) > 20 and abs(srvx - x0) > 5, f"{x0:.0f}->{x1:.0f} (sunucu {srvx:.0f})")
        # --- mobil saldırı butonu
        await cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": 770, "y": 320, "id": 2}]}); await mob.wait_for_timeout(700)
        fired = await mob.evaluate("window.BLDebug.S.session.controls.firing")
        await cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
        check("mobil saldırı butonu ateşi başlatır", fired)
        # --- masaüstü hareket + diğer oyuncu senkronizasyonu
        dx0 = await desk.evaluate("window.BLDebug.S.session.pred.x")
        await desk.keyboard.down('d'); await desk.wait_for_timeout(900); await desk.keyboard.up('d')
        dx1 = await desk.evaluate("window.BLDebug.S.session.pred.x")
        check("masaüstü WASD hareketi", dx1 - dx0 > 40, f"{dx0:.0f}->{dx1:.0f}")
        seen = await mob.evaluate("(()=>{const s=window.BLDebug.S.session;const o=Object.values(s.cur.p).filter(p=>p.i!==s.me);return o.length})()")
        check("mobil istemci rakibi sunucudan alıyor (senkronizasyon)", seen >= 1)
        await desk.mouse.move(900, 300); await desk.mouse.down(); await desk.wait_for_timeout(800); await desk.mouse.up()
        await desk.screenshot(path="/tmp/e2e_desktop.png"); await mob.screenshot(path="/tmp/e2e_mobile.png")
        # --- ayrıl
        await desk.click('#btn-leave-game'); await desk.click('#lv-yes'); await desk.wait_for_selector("#screen-result.active, #screen-lobby.active, #screen-menu.active", timeout=8000)
        await mob.wait_for_selector("#screen-result.active", timeout=15000)
        check("maç sonu sonuç ekranı (rakip ayrılınca zafer)", "ZAFER" in (await mob.inner_text('#result-body')))
        check("tarayıcı konsolunda hata yok", not errs, errs[:3])
        await b.close()
    bad = [r for r in results if not r[1]]
    print(f"\nSONUÇ: {len(results)-len(bad)}/{len(results)} geçti"); sys.exit(1 if bad else 0)
asyncio.run(main())
