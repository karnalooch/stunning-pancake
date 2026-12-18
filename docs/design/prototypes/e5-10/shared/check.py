"""Cross-screen navigation regression. Run with the same Chromium as R1 F."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

root = Path(__file__).resolve().parents[2]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROMIUM"), args=["--no-sandbox"])
    pages = [browser.new_page() for _ in range(3)]
    home, compete, cooperate = pages
    home.goto((root/"e5-10/r1-f/index.html").as_uri()+"?osoba=wraca&sesja=wazna")
    for name in ("Mam już konto", "Przejdź do Dzisiaj", "Filary"):
        home.get_by_role("button", name=name, exact=True).click(timeout=3000)
    for page, query in [(compete,"compete&wynik=tymczasowy"),(cooperate,"cooperate")]:
        page.goto((root/"e5-program-bridge/index.html").as_uri()+"?"+query)
    for width in (320,360,390,430,454):
        for scale in (100,200):
            renders = []
            for page in pages:
                page.set_viewport_size({"width":width,"height":844})
                page.evaluate("s=>document.documentElement.style.fontSize=s",f"{scale}%")
                nav = page.locator(".dash-nav")
                expect(nav.locator("[aria-current]")).to_have_text("Filary")
                expect(nav.locator("button")).to_have_text(["Dzisiaj","Aktywności","Filary","Organizacje","Konto","Mapa"])
                assert nav.evaluate("""n=>n.scrollWidth<=n.clientWidth && [...n.querySelectorAll('button')].every(
                    b=>b.clientWidth>=48 && b.clientHeight>=48 && b.scrollWidth<=b.clientWidth)""")
                # Normalize host background and placement (margin and, since DS05-P04-B, band padding) only for image comparison.
                style = page.add_style_tag(content=f".dash-nav{{position:fixed;top:0;left:0;width:{round(width*.98)}px;margin:0!important;padding:0!important;box-shadow:none;background:#f7ecdd;z-index:10}}")
                height = int(nav.bounding_box()['height'])
                renders.append(page.screenshot(clip=dict(x=0,y=0,width=round(width*.98),height=height)))
                style.evaluate("e=>e.remove()")
            assert renders[0]==renders[1]==renders[2], (width,scale)
            print("PASS",width,scale)
    browser.close()
