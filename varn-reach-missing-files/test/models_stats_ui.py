from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500)
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(300)
    pg.click('button.rc.REP[data-lvl="1"][data-cap="0"]'); pg.wait_for_timeout(200); pg.click('button.go'); pg.wait_for_timeout(1200); pg.evaluate('() => hideCard && hideCard()')
    pg.click('#mvbtn'); pg.wait_for_timeout(500)
    pg.click('[data-mv="item"][data-v="cloneAT"]'); pg.wait_for_timeout(3000)
    pg.screenshot(path=SHOTS + 'mvs_1.png')
    # every model's stats render without errors
    n = pg.evaluate('''() => { let n = 0; for (const c of mvCats()) for (const [k] of c.items) { const h = unitStatsHTML(c.type, k); if (h.length > 50) n++; } return n; }''')
    print('stat cards built:', n)
    pg.click('[data-mv="cat"][data-v="veh"]'); pg.wait_for_timeout(300); pg.click('[data-mv="item"][data-v="og9"]'); pg.wait_for_timeout(3500)
    pg.screenshot(path=SHOTS + 'mvs_2.png')
    pg.click('[data-mv="cat"][data-v="sith"]'); pg.wait_for_timeout(300); pg.click('[data-mv="item"][data-v="Draven"]'); pg.wait_for_timeout(3000)
    pg.screenshot(path=SHOTS + 'mvs_3.png')
    print('errors:', errs[:4] if errs else 'none')
    b.close()
