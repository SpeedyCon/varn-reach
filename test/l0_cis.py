from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
out = SHOTS
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(URL); pg.wait_for_timeout(1200)
    pg.evaluate('() => { UI.rfull = true; renderRoles(); }'); pg.wait_for_timeout(150)
    pg.click('button.rc.CIS[data-lvl="0"]'); pg.wait_for_timeout(200)
    pg.click('button.pb2[data-p="tessaro"]'); pg.wait_for_timeout(200)
    pg.click('button.go'); pg.wait_for_timeout(1000)
    st = lambda: pg.evaluate('() => ({ level: V.level, pc: PLC.ref && PLC.ref.nm, k: PLC.ref && PLC.ref.k, st: PLC.ref && PLC.ref.st, hp: PLC.ref && Math.round(PLC.ref.hp), battle: hotBattle() && hotBattle().name, auto: PLC.auto, s: V.cam.iso.s.toFixed(2) })')
    print('start', st())
    pg.keyboard.press('Space'); pg.wait_for_timeout(1500)
    pg.mouse.move(720, 300)
    pg.keyboard.down('s'); pg.wait_for_timeout(800); pg.keyboard.up('s')
    pg.mouse.down(); pg.wait_for_timeout(1200); pg.mouse.up()
    pg.screenshot(path=out + '40_L0_b1.png')
    print('after play', st(), pg.evaluate('() => [PLC.shots, PLC.hits]'))
    # wheel out to the squad and back in to the soldier
    for i in range(6): pg.mouse.wheel(0, 240); pg.wait_for_timeout(120)
    pg.wait_for_timeout(600); print('wheel out', st())
    for i in range(8): pg.mouse.wheel(0, -240); pg.wait_for_timeout(120)
    pg.wait_for_timeout(900); print('wheel in', st())
    # autopilot toggle
    pg.keyboard.press('q'); pg.wait_for_timeout(1500); print('autopilot', st())
    pg.keyboard.press('q'); pg.wait_for_timeout(300)
    # get killed: the next droid takes over
    pg.evaluate('() => { const hb = hotBattle(); killUnit(hb.tac, PLC.ref, null); }')
    pg.wait_for_timeout(900)
    pg.screenshot(path=out + '41_L0_kia.png')
    pg.wait_for_timeout(4200)
    print('after KIA', st())
    pg.screenshot(path=out + '42_L0_next.png')
    # ride-along as a non-L0 role: open roles, take L3 Tactical Droid, zoom to 0
    print('\n'.join(logs[:30]) if logs else 'no console errors')
    b.close()
