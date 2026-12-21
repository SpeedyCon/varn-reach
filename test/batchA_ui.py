import sys
from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
FPS = '''() => new Promise(r => { let n = 0; const t0 = performance.now(); function f(){ n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); } requestAnimationFrame(f); })'''
def pick_role(pg, side, lvl, cap, planet=None):
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(250)
    pg.click(f'button.rc.{side}[data-lvl="{lvl}"][data-cap="{cap}"]'); pg.wait_for_timeout(200)
    if planet:
        sel = f'button.pb2[data-p="{planet}"]'
        if pg.locator(sel).is_disabled(): print('  planet disabled:', pg.locator(sel).get_attribute('title'))
        else: pg.click(sel); pg.wait_for_timeout(150)
    pg.click('button.go'); pg.wait_for_timeout(600)
    pg.evaluate('() => hideCard && hideCard()')
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url); pg.wait_for_timeout(1500)
    # --- clone sergeant: smoke and rally
    pick_role(pg, 'REP', 1, 0, 'tessaro')
    pg.evaluate('() => setSpeed(2)'); pg.wait_for_timeout(6000)
    pg.evaluate('() => setSpeed(0)')
    side = pg.inner_text('#side')
    print('L1 panel has smoke/rally:', 'Smoke' in side, 'Rally' in side)
    pg.keyboard.press('k'); pg.wait_for_timeout(200)
    pg.mouse.click(800, 380); pg.wait_for_timeout(200)
    pg.evaluate('() => setSpeed(1)'); pg.wait_for_timeout(2500)
    print('smoke clouds:', pg.evaluate('() => hotBattle() ? hotBattle().tac.fx.smoke.length : -1'), '| smoke left:', pg.evaluate('() => { const hb = hotBattle(); const g = hb && hb.tac.groups.get(PL.grpId); return g ? smokeLeft(g) : -1 }'))
    pg.keyboard.press('r'); pg.wait_for_timeout(1500)
    print('rallied:', pg.evaluate('() => { const hb = hotBattle(); const g = hb && hb.tac.groups.get(PL.grpId); return g ? (g.rallyCd || 0) > hb.tac.t : null }'))
    pg.screenshot(path=out + 'a_L1_smoke.png')
    print('fps L1', pg.evaluate(FPS))
    # pinned info: find an own trooper under fire and hover it
    tipinfo = pg.evaluate('''() => { const hb = hotBattle(); const u = hb.tac.units.find(u => u.side === 'REP' && u.st === 0 && u.sup > 0.35 && u.supBy); if (!u) return 'none under fire'; return (u.sup > 0.68 ? 'PINNED ' : 'under fire ') + pinnersOf(u, hb.tac).map(q => q.nm).join(', '); }''')
    print('pinned-by sample:', tipinfo)
    pg.keyboard.press('2'); pg.wait_for_timeout(1200)
    pg.screenshot(path=out + 'a_L2.png')
    pg.keyboard.press('3'); pg.wait_for_timeout(1200)
    print('fps L3', pg.evaluate(FPS))
    pg.evaluate('() => setSpeed(0)')
    # --- Jedi Knight on each world
    for planet in ['tessaro', 'mirrin']:
        pg.evaluate('() => { for (let i = 0; i < 400; i++) simAdvance(STRAT_DT) }') if planet == 'mirrin' else None
        pg.evaluate('() => openRoles()'); pg.wait_for_timeout(200)
        pg.click('button.rc.REP[data-lvl="0"][data-cap="1"]'); pg.wait_for_timeout(200)
        title = pg.locator(f'button.pb2[data-p="{planet}"]').inner_text()
        print('Jedi on', planet, '->', title.replace('\n', ' '))
        if pg.locator(f'button.pb2[data-p="{planet}"]').is_disabled(): continue
        pg.click(f'button.pb2[data-p="{planet}"]'); pg.wait_for_timeout(150)
        pg.click('button.go'); pg.wait_for_timeout(700)
        pg.evaluate('() => hideCard && hideCard()')
        info = pg.evaluate('() => ({ scene: V.scene, level: V.level, unit: myUnitLabel(), hot: !!hotBattle() })')
        print('  start:', info)
        orders = pg.inner_text('#orders')
        if pg.locator('button[data-act="jedi-ride"]').count() and not pg.locator('button[data-act="jedi-ride"]').is_disabled():
            pg.click('button[data-act="jedi-ride"]'); pg.wait_for_timeout(300)
            print('  rode:', pg.evaluate('() => myUnitLabel()'))
            pg.evaluate('() => setSpeed(4)'); pg.wait_for_timeout(9000); pg.evaluate('() => setSpeed(0)')
            print('  after ride:', pg.evaluate('() => ({ scene: V.scene, level: V.level, unit: myUnitLabel(), hot: !!hotBattle(), pc: !!(hotBattle() && pcUnit(hotBattle().tac)) })'))
        pg.screenshot(path=out + f'a_jedi_{planet}.png')
    print('\n'.join(logs[:20]) if logs else 'no console errors')
    b.close()
