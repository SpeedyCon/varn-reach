import sys, time, json
from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
def fps(pg, ms=2000):
    return pg.evaluate('''(ms) => new Promise(r => { let n = 0; const t0 = performance.now(); function f(){ n++; if (performance.now() - t0 < ms) requestAnimationFrame(f); else r(n * 1000 / ms); } requestAnimationFrame(f); })''', ms)
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url); pg.wait_for_timeout(1200)
    # --- sergeant: select all teams, right-click to move
    pg.evaluate('() => { UI.rfull = true; renderRoles(); }'); pg.wait_for_timeout(150)
    pg.click('button.go'); pg.wait_for_timeout(500)
    pg.keyboard.press('Space'); pg.wait_for_timeout(1500)
    pg.keyboard.press('q'); pg.wait_for_timeout(200)
    target = pg.evaluate('''() => { const g = focusGroup(); const c = groupCentroid(g); const p = isoToScreen(c.x + 4, c.y - 6, 1); return {x: p[0], y: p[1], before: g.ftOrd.map(o => o && o.type + ':' + o.src)}; }''')
    print('before', target['before'])
    pg.mouse.click(target['x'], target['y'], button='right'); pg.wait_for_timeout(1200)
    print('after ', pg.evaluate('() => focusGroup().ftOrd.map(o => o && o.type + ":" + o.src + "@" + o.x.toFixed(0) + "," + o.y.toFixed(0))'))
    print('pending/events', pg.evaluate('() => W.events.filter(e => e.kind === "order").slice(-2).map(e => e.text)'))
    pg.wait_for_timeout(3000)
    pg.screenshot(path=out + '10_L1_moved.png')
    # suppress + grenade via keys
    pg.keyboard.press('s'); pg.wait_for_timeout(100)
    t2 = pg.evaluate('''() => { const g = focusGroup(); const c = groupCentroid(g); const p = isoToScreen(c.x + 2, c.y - 12, 1); return {x: p[0], y: p[1]}; }''')
    pg.mouse.click(t2['x'], t2['y']); pg.wait_for_timeout(800)
    print('suppress', pg.evaluate('() => focusGroup().ftOrd.map(o => o && o.type)'))
    # --- side & bottom panels refresh with level
    pg.keyboard.press('2'); pg.wait_for_timeout(700)
    print('L2 side panel:', pg.inner_text('#side')[:80].replace('\n', ' | '))
    print('L2 bottom panel:', pg.inner_text('#bottom')[:80].replace('\n', ' | '))
    # --- switch to Clone Commander (L3)
    pg.click('#rolebtn'); pg.wait_for_timeout(400)
    pg.evaluate('() => { UI.rfull = true; renderRoles(); }'); pg.wait_for_timeout(150)
    pg.click('button.rc.REP[data-lvl="3"]'); pg.wait_for_timeout(300)
    pg.click('button.go'); pg.wait_for_timeout(800)
    pg.keyboard.press('Space'); pg.wait_for_timeout(1000)
    print('L3 view', pg.evaluate('() => ({level: V.level, scene: V.scene, can: canCommand(3), battle: hotBattle() && hotBattle().name})'))
    # select first own company via its counter pick, then order attack center
    pk = pg.evaluate('() => (V.picks || []).filter(p => p.kind === "co").map(p => ({x: p.x, y: p.y, id: p.id}))')
    own = pg.evaluate('() => [...hotBattle().tac.cos.values()].filter(c => c.side === PL.side).map(c => c.id)')
    mine = [q for q in pk if q['id'] in own]
    print('company picks', len(pk), 'own', len(mine))
    if mine:
        pg.mouse.click(mine[0]['x'], mine[0]['y']); pg.wait_for_timeout(300)
        print('selected', pg.evaluate('() => V.sel'))
        pg.click('#side button.act[data-v="attack"][data-l="1"]'); pg.wait_for_timeout(2500)
        print('company order', pg.evaluate('() => { const c = findCompany(V.sel.id); return c.order && (c.order.type + " lane " + c.lane + " player " + !!c.order.player); }'))
    # artillery
    pg.click('#side button.act[data-act="arty"]'); pg.wait_for_timeout(200)
    pg.mouse.click(800, 300); pg.wait_for_timeout(2500)
    print('marks', pg.evaluate('() => hotBattle().tac.fx.marks.map(m => m.kind)'), 'arty cd', pg.evaluate('() => hotBattle().support[PL.side].arty'))
    pg.screenshot(path=out + '11_L3_commander.png')
    # speed 4x performance with a hot battle
    pg.click('#speed button[data-v="4"]'); pg.wait_for_timeout(500)
    t0 = pg.evaluate('() => W.t'); f = fps(pg, 4000); t1 = pg.evaluate('() => W.t')
    print('4x at L3: fps', round(f, 1), 'sim seconds per real second', round((t1 - t0) / 4, 2))
    pg.keyboard.press('1'); pg.wait_for_timeout(800)
    t0 = pg.evaluate('() => W.t'); f = fps(pg, 3000); t1 = pg.evaluate('() => W.t')
    print('4x at L1: fps', round(f, 1), 'sim s/real s', round((t1 - t0) / 3, 2))
    # --- zoom out with the wheel through scene transitions
    pg.keyboard.press('3'); pg.wait_for_timeout(600)
    pg.mouse.move(800, 450)
    seen = []
    for i in range(60):
        pg.mouse.wheel(0, 240); pg.wait_for_timeout(90)
        lv = pg.evaluate('() => V.level')
        if not seen or seen[-1] != lv: seen.append(lv)
    print('levels while zooming out', seen)
    for i in range(70):
        pg.mouse.wheel(0, -240); pg.wait_for_timeout(90)
        lv = pg.evaluate('() => V.level')
        if seen[-1] != lv: seen.append(lv)
    print('levels after zooming back in', seen)
    pg.screenshot(path=out + '12_zoom_in_end.png')
    # --- observer, omniscient, strategic skip
    pg.click('#rolebtn'); pg.wait_for_timeout(300)
    pg.click('button.act[data-v="ALL"]'); pg.click('button.go'); pg.wait_for_timeout(600)
    pg.click('#speed button[data-v="30"]'); pg.wait_for_timeout(8000)
    print('observer skip', pg.evaluate('() => ({t: fmtT(W.t), level: V.level, tess: W.planets.tessaro.control.toFixed(2), events: W.events.length})'))
    pg.screenshot(path=out + '13_observer_L5.png')
    pg.keyboard.press('4'); pg.wait_for_timeout(800); pg.screenshot(path=out + '14_observer_L4.png')
    print('\n'.join(logs[:30]) if logs else 'no console errors')
    b.close()
