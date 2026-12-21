import sys, time, json
from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
def fps(pg):
    return pg.evaluate('''() => new Promise(r => { let n = 0; const t0 = performance.now(); function f(){ n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); } requestAnimationFrame(f); })''')
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url)
    pg.wait_for_timeout(1500)
    # role screen: Clone Trooper (L0) on Mirrin
    pg.evaluate('() => { UI.rfull = true; renderRoles(); }'); pg.wait_for_timeout(150)
    pg.click('button.rc.REP[data-lvl="0"]')
    pg.wait_for_timeout(300)
    pg.click('button.pb2[data-p="mirrin"]')
    pg.wait_for_timeout(300)
    pg.screenshot(path=out + '10_roles_L0_mirrin.png')
    pg.click('button.go')
    pg.wait_for_timeout(1200)
    print('after start', pg.evaluate('() => ({ level: V.level, scene: V.scene, planet: V.planetId, pc: PLC.ref && PLC.ref.nm, hot: hotBattle() && hotBattle().name })'))
    pg.keyboard.press('Space')
    pg.wait_for_timeout(2500)
    # walk and shoot
    pg.mouse.move(900, 380)
    pg.keyboard.down('w'); pg.wait_for_timeout(1200); pg.keyboard.up('w')
    pg.mouse.down(); pg.wait_for_timeout(1500); pg.mouse.up()
    pg.screenshot(path=out + '11_L0_soldier.png')
    print('soldier', pg.evaluate('() => { const u = PLC.ref; return u ? { nm: u.nm, hp: Math.round(u.hp), shots: PLC.shots, hits: PLC.hits, x: u.x.toFixed(1), y: u.y.toFixed(1), level: V.level } : null }'))
    print('fps L0', fps(pg))
    pg.keyboard.press('1'); pg.wait_for_timeout(1500)
    pg.screenshot(path=out + '12_L1_jungle.png')
    pg.keyboard.press('3'); pg.wait_for_timeout(1500)
    pg.screenshot(path=out + '13_L3_jungle.png')
    print('fps L3 jungle', fps(pg))
    pg.keyboard.press('5'); pg.wait_for_timeout(2500)
    pg.screenshot(path=out + '14_L5_mirrin.png')
    pg.keyboard.press('4'); pg.wait_for_timeout(1500)
    pg.screenshot(path=out + '15_L4_mirrin.png')
    # Kelvarek map via the timeline
    pg.keyboard.press('t'); pg.wait_for_timeout(800)
    pg.screenshot(path=out + '16_timeline.png')
    pg.mouse.move(400, 640); pg.wait_for_timeout(300)
    pg.screenshot(path=out + '16b_timeline_hover.png')
    pg.click('[data-act="tl-goto"][data-p="kelvarek"]')
    pg.wait_for_timeout(2500)
    pg.screenshot(path=out + '17_L5_kelvarek.png')
    pg.keyboard.press('6'); pg.wait_for_timeout(1500)
    pg.screenshot(path=out + '18_L6_kelvarek.png')
    pg.keyboard.press('7'); pg.wait_for_timeout(1500)
    pg.screenshot(path=out + '19_L7.png')
    pg.keyboard.press('8'); pg.wait_for_timeout(1500)
    pg.screenshot(path=out + '20_L8.png')
    # back to the soldier
    pg.keyboard.press('0'); pg.wait_for_timeout(1800)
    pg.screenshot(path=out + '21_L0_back.png')
    print('back', pg.evaluate('() => ({ level: V.level, scene: V.scene, planet: V.planetId, pc: PLC.ref && PLC.ref.nm, alive: PLC.ref && PLC.ref.st })'))
    print('\n'.join(logs[:40]) if logs else 'no console errors')
    b.close()
