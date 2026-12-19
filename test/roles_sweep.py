from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
roles = [('REP', 0, 1), ('REP', 0, 0), ('REP', 1, 0), ('REP', 2, 0), ('REP', 3, 0), ('REP', 4, 0), ('REP', 6, 1), ('REP', 6, 0), ('REP', 7, 0), ('REP', 8, 0),
         ('CIS', 0, 0), ('CIS', 1, 0), ('CIS', 3, 0), ('CIS', 4, 0), ('CIS', 6, 1), ('CIS', 6, 0), ('CIS', 8, 0)]
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error',) else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url); pg.wait_for_timeout(1500)
    first = True
    for side, lvl, cap in roles:
        if not first:
            pg.evaluate('() => openRoles()'); pg.wait_for_timeout(250)
        first = False
        sel = f'button.rc.{side}[data-lvl="{lvl}"][data-cap="{cap}"]'
        if pg.locator(sel).count() == 0: print('missing card', side, lvl, cap); continue
        pg.click(sel); pg.wait_for_timeout(200)
        # pick the first available planet
        en = pg.evaluate('() => [...document.querySelectorAll("button.pb2[data-act=role-planet]")].filter(b => !b.disabled).map(b => b.dataset.p)')
        if en: pg.click(f'button.pb2[data-p="{en[0]}"]'); pg.wait_for_timeout(150)
        pg.click('button.go'); pg.wait_for_timeout(500)
        pg.evaluate('() => { hideCard(); setSpeed(4); }')
        pg.wait_for_timeout(3500)
        pg.evaluate('() => setSpeed(0)')
        n = len(logs)
        info = pg.evaluate('() => ({ lvl: PL.lvl, cap: !!(PL.captain||PL.jedi), level: V.level, scene: V.scene, unit: myUnitLabel(), t: Math.round(W.t) })')
        pg.screenshot(path=out + f'r_{side}_{lvl}_{cap}.png')
        print(side, lvl, cap, info, 'errors so far', len(logs))
    print('\n'.join(logs[:20]) if logs else 'no console errors')
    b.close()
