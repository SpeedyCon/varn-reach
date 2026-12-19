import sys, time, json
from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url)
    pg.wait_for_timeout(1500)
    # role screen: Republic admiral over Tessaro
    pg.click('button.rc.REP[data-lvl="6"][data-cap="0"]')
    pg.wait_for_timeout(300)
    pg.screenshot(path=out + 's1_roles_admiral.png')
    pg.click('button.go')
    pg.wait_for_timeout(800)
    pg.keyboard.press('Space')
    pg.evaluate('() => setSpeed(4)')
    pg.wait_for_timeout(9000)
    print(pg.evaluate('() => { const E = W.systems.tessaro.orbit.eng; return { level: V.level, sys: V.sys, eng: !!E, phase: E && E.phase, range: E && E.range.toFixed(2), t: Math.round(W.t) } }'))
    pg.screenshot(path=out + 's2_L6_battle.png')
    # right-click an enemy ship to focus fire
    tgt = pg.evaluate('() => { const p = V.picks.find(q => q.kind === "ship" && q.side === "CIS"); return p ? [p.x, p.y, p.id] : null }')
    print('target', tgt)
    if tgt:
        pg.mouse.click(tgt[0], tgt[1], button='right')
        pg.wait_for_timeout(6000)
        print('focus', pg.evaluate('() => fleetsAt("tessaro", "REP").map(f => f.focus)'))
    pg.mouse.move(tgt[0], tgt[1]) if tgt else None
    pg.wait_for_timeout(500)
    pg.screenshot(path=out + 's3_L6_focus.png')
    pg.wait_for_timeout(15000)
    pg.screenshot(path=out + 's4_L6_later.png')
    print(pg.evaluate('() => { const E = W.systems.tessaro.orbit.eng; return { eng: !!E, phase: E && E.phase, range: E && E.range.toFixed(2), lost: E && E.lost, t: Math.round(W.t) } }'))
    # captain role
    pg.evaluate('() => openRoles()')
    pg.wait_for_timeout(400)
    pg.click('button.rc.REP[data-lvl="6"][data-cap="1"]')
    pg.wait_for_timeout(300)
    pg.screenshot(path=out + 's5_roles_captain.png')
    pg.click('button.go')
    pg.wait_for_timeout(800)
    pg.keyboard.press('Space')
    pg.evaluate('() => setSpeed(2)')
    pg.wait_for_timeout(5000)
    print('captain', pg.evaluate('() => { const c = captainShip(); return c ? { name: c.s.name, cls: c.s.cls, sys: c.f.loc.sys, hull: Math.round(c.s.hull), pow: c.s.pow, dc: c.s.dc, level: V.level, vsys: V.sys } : null }'))
    pg.screenshot(path=out + 's6_captain.png')
    # set power and a target
    pg.click('[data-act="cap-powset"][data-v="1,4,1"]')
    pg.click('[data-act="cap-man"][data-v="advance"]')
    pg.wait_for_timeout(3000)
    pg.screenshot(path=out + 's7_captain_orders.png')
    print('captain2', pg.evaluate('() => { const c = captainShip(); return c ? { pow: c.s.pow, man: c.s.man, log: (W.capLog||[]).slice(-5).map(l => l.text) } : null }'))
    print('\n'.join(logs[:40]) if logs else 'no console errors')
    b.close()
