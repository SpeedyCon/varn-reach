import sys, time, json
from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
steps = sys.argv[1] if len(sys.argv) > 1 else 'basic'
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url)
    pg.wait_for_timeout(1500)
    pg.screenshot(path=out + '00_roles.png')
    if steps == 'basic':
        pg.evaluate('() => { UI.rfull = true; renderRoles(); }'); pg.wait_for_timeout(150)
        pg.click('button.go')
        pg.wait_for_timeout(800)
        pg.screenshot(path=out + '01_L1_start.png')
        pg.keyboard.press('Space')
        pg.wait_for_timeout(6000)
        pg.screenshot(path=out + '02_L1_running.png')
        for L in ['2', '3', '4', '5', '6', '7', '8']:
            pg.keyboard.press(L)
            pg.wait_for_timeout(1800)
            pg.screenshot(path=out + f'03_L{L}.png')
        fps = pg.evaluate('''() => new Promise(r => { let n = 0; const t0 = performance.now(); function f(){ n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); } requestAnimationFrame(f); })''')
        print('fps at L8', fps)
        pg.keyboard.press('3'); pg.wait_for_timeout(1500)
        fps = pg.evaluate('''() => new Promise(r => { let n = 0; const t0 = performance.now(); function f(){ n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); } requestAnimationFrame(f); })''')
        print('fps at L3', fps)
        pg.keyboard.press('1'); pg.wait_for_timeout(1500)
        fps = pg.evaluate('''() => new Promise(r => { let n = 0; const t0 = performance.now(); function f(){ n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else r(n / 2); } requestAnimationFrame(f); })''')
        print('fps at L1', fps)
        print(pg.evaluate('() => ({ t: W.t, level: V.level, scene: V.scene, hot: !!hotBattle(), speed: UI.speed })'))
    print('\n'.join(logs[:30]) if logs else 'no console errors')
    b.close()
