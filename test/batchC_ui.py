from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
FPS = '''() => new Promise(r => { let n = 0; const t0 = performance.now(); function f(){ n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); } requestAnimationFrame(f); })'''
def pick_role(pg, side, lvl, cap, planet=None):
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(250)
    pg.click(f'button.rc.{side}[data-lvl="{lvl}"][data-cap="{cap}"]'); pg.wait_for_timeout(200)
    if planet and not pg.locator(f'button.pb2[data-p="{planet}"]').is_disabled(): pg.click(f'button.pb2[data-p="{planet}"]'); pg.wait_for_timeout(150)
    pg.click('button.go'); pg.wait_for_timeout(600)
    pg.evaluate('() => hideCard && hideCard()')
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url); pg.wait_for_timeout(1500)
    pick_role(pg, 'REP', 3, 0, 'tessaro')
    pg.evaluate('() => setSpeed(2)'); pg.wait_for_timeout(5000); pg.evaluate('() => setSpeed(0)')
    side = pg.inner_text('#side')
    print('L3 air panel:', 'Air' in side, '| missions:', [m for m in ['Cover', 'Escort', 'Ground attack', 'Hunt AA'] if m in side])
    print('AA guns on map:', pg.evaluate('() => (hotBattle().tac.aaGuns || []).length'))
    pg.click('button[data-act="air-mission"][data-v="cas"]'); pg.wait_for_timeout(300)
    # give us the orbit for the ion test
    pg.evaluate('() => { W.systems.tessaro.orbit.control = 1; W.systems.tessaro.orbit.cd.REP = 0; }')
    pg.wait_for_timeout(300)
    pg.click('button[data-act="ion"]'); pg.wait_for_timeout(200)
    tgt = pg.evaluate('''() => { const hb = hotBattle(); const t = bestCluster(hb.tac, 'REP', 6, 6) || { x: 48, y: 30 }; const [sx, sy] = isoToScreen(t.x, t.y, groundH(hb.tac.map, t.x, t.y)); return [sx, sy]; }''')
    pg.mouse.click(tgt[0], tgt[1]); pg.wait_for_timeout(200)
    pg.evaluate('() => setSpeed(1)'); pg.wait_for_timeout(5500)
    pg.screenshot(path=out + 'c_ion_warning.png')
    pg.wait_for_timeout(7000); pg.evaluate('() => setSpeed(0)')
    print('stunned droids:', pg.evaluate('() => hotBattle().tac.units.filter(u => u.stunUntil > hotBattle().tac.t).length'))
    pg.screenshot(path=out + 'c_ion.png')
    # orbital strike flattens cover
    pg.evaluate('() => { W.systems.tessaro.orbit.cd.REP = 0; }')
    rv0 = pg.evaluate('() => hotBattle().tac.map.renderVer || 0')
    pg.click('button[data-act="orbital"]'); pg.wait_for_timeout(200)
    pg.mouse.click(tgt[0], tgt[1] - 40); pg.wait_for_timeout(200)
    pg.evaluate('() => setSpeed(1)'); pg.wait_for_timeout(13500); pg.evaluate('() => setSpeed(0)')
    print('map flattened:', pg.evaluate('() => hotBattle().tac.map.renderVer || 0') > rv0, '| credit:', pg.evaluate('() => JSON.stringify(hotBattle().tac.credit)'))
    print('fps L3', pg.evaluate(FPS))
    pg.screenshot(path=out + 'c_L3.png')
    # admiral: ion bombardment button
    pick_role(pg, 'REP', 6, 0, 'tessaro')
    pg.evaluate('() => { W.systems.tessaro.orbit.control = 1; W.systems.tessaro.orbit.cd.REP = 0; }'); pg.wait_for_timeout(500)
    print('L6 ion buttons:', pg.locator('button[data-act="bombard-ion"]').count())
    print('\n'.join(logs[:20]) if logs else 'no console errors')
    b.close()
