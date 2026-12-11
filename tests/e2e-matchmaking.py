"""İki ayrı tarayıcı/hesapla eşleşme testi: kimse İPTAL'e basmadan ikisinde de arama ekranı kapanmalı ve aynı maça girilmeli.
Çalıştırma: (sunucu çalışırken)  python3 tests/e2e-matchmaking.py http://localhost:3000"""
import asyncio, sys, time
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:3000"
res = []
def check(n, ok, i=""): res.append(bool(ok)); print(("✔ " if ok else "✘ ") + n + (" -> " + str(i) if i else ""), flush=True)
async def reg(browser, tag):
    ctx = await browser.new_context(viewport={"width": 1100, "height": 650}, bypass_csp=True); pg = await ctx.new_page()
    pg.errors = []; pg.on("pageerror", lambda e: pg.errors.append(str(e)))
    await pg.goto(URL); await pg.click('[data-tab="register"]'); n = f"mm{tag}{int(time.time())%1000000}"
    await pg.fill('#form-register [name=username]', n); await pg.fill('#form-register [name=email]', n + "@t.com"); await pg.fill('#form-register [name=password]', "secret12")
    await pg.click('#form-register button[type=submit]'); await pg.wait_for_selector("#screen-menu.active")
    for _ in range(6):   # açılış ödül/hediye ekranlarını kapat
        try:
            for _ in range(3): await pg.wait_for_selector(".reward-screen button:not(.hidden)", timeout=1500); await pg.click(".reward-screen button"); await pg.wait_for_timeout(900)
        except Exception: break
    await pg.evaluate("window.BLDebug.S.mode='duel'")
    return pg
async def state(pg): return await pg.evaluate("({inGame: window.BLDebug.S.inGame, overlayHidden: document.querySelector('#mm-overlay').classList.contains('hidden'), game: document.querySelector('#screen-game').classList.contains('active'), mid: window.BLDebug.S.session && window.BLDebug.S.session.info.matchId})")
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=["--no-sandbox"])
        for round_ in (1, 2):   # her iki sırada da dene: kim son girerse girsin
            A, B = await reg(b, "a"), await reg(b, "b")
            first, last = (A, B) if round_ == 1 else (B, A)
            await first.click("#btn-play"); await first.wait_for_selector("#mm-overlay:not(.hidden)", timeout=5000)
            check(f"[tur {round_}] ilk oyuncuda arama ekranı açık", True)
            await last.click("#btn-play")
            await asyncio.gather(*[pg.wait_for_selector("#screen-game.active", timeout=10000) for pg in (A, B)])
            await asyncio.sleep(1.2)
            sa, sb = await state(A), await state(B)
            check(f"[tur {round_}] iptale basılmadan ikisinde de arama ekranı kapandı", sa["overlayHidden"] and sb["overlayHidden"], (sa["overlayHidden"], sb["overlayHidden"]))
            check(f"[tur {round_}] ikisi de oyun ekranında", sa["game"] and sb["game"] and sa["inGame"] and sb["inGame"])
            check(f"[tur {round_}] aynı maç kimliği", sa["mid"] and sa["mid"] == sb["mid"], sa["mid"])
            vis = [await pg.evaluate("getComputedStyle(document.querySelector('#mm-overlay')).display") for pg in (A, B)]
            check(f"[tur {round_}] arama ekranı gerçekten görünmez (display)", all(v == "none" for v in vis), vis)
            check(f"[tur {round_}] sayfa hatası yok", not A.errors and not B.errors, A.errors + B.errors)
            for pg in (A, B): await pg.context.close()
        await b.close()
    print(f"\n{sum(res)}/{len(res)} geçti"); sys.exit(0 if all(res) else 1)
asyncio.run(main())
