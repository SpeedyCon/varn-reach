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
    pg.goto(url); pg.wait_for_timeout(1500)
    pg.evaluate('() => { UI.rfull = true; renderRoles(); }'); pg.wait_for_timeout(150)
    pg.click('button.rc.REP[data-lvl="8"]'); pg.wait_for_timeout(200)
    pg.click('button.go'); pg.wait_for_timeout(600)
    pg.keyboard.press('Space')
    # jump ahead to the first bill
    pg.evaluate('() => { const P = W.sides.REP.pol; P.nextBill = W.t + 2; P.nextCrisis = W.t + 4; P.cap = 60; }')
    # (advance the war until the bill is up, rather than trusting a few seconds of real time)
    pg.evaluate('() => { setSpeed(0); const P = W.sides.REP.pol; let n = 0; while (!(P.bill && P.crisis) && n++ < 4000) simAdvance(STRAT_DT); uiDirty(); }')
    pg.wait_for_timeout(600)
    pg.screenshot(path=out + 'p1_senate.png')
    print(pg.evaluate('() => { const P = W.sides.REP.pol; return { bill: P.bill && P.bill.id, crisis: P.crisis && P.crisis.id, cap: Math.round(P.cap) } }'))
    pg.click('[data-act="pol-bill"][data-v="yes"]'); pg.wait_for_timeout(200)
    pg.click('[data-act="pol-lobby"]', timeout=3000); pg.wait_for_timeout(200)
    pg.screenshot(path=out + 'p2_senate_backed.png')
    pg.click('[data-act="pol-crisis"][data-i="0"]'); pg.wait_for_timeout(200)
    pg.click('[data-act="pol-tab"][data-v="cabinet"]'); pg.wait_for_timeout(300)
    pg.click('[data-act="pol-budget"][data-k="fleet"][data-d="0.05"]'); pg.wait_for_timeout(200)
    pg.click('[data-act="pol-cmd-open"][data-p="tessaro"]'); pg.wait_for_timeout(200)
    pg.screenshot(path=out + 'p3_cabinet.png')
    pg.click('[data-act="pol-tab"][data-v="intel"]'); pg.wait_for_timeout(300)
    pg.evaluate('() => { W.sides.REP.pol.intel = 80; }'); pg.wait_for_timeout(300)
    pg.click('[data-act="pol-op"][data-v="reveal"]'); pg.wait_for_timeout(300)
    pg.screenshot(path=out + 'p4_intel.png')
    print(pg.evaluate('() => { const P = W.sides.REP.pol; return { budget: P.budget, ops: P.ops.map(o => o.res), gov: P.bill && P.bill.gov, lastCrisis: P.lastCrisis } }'))
    print('\n'.join(logs[:30]) if logs else 'no console errors')
    b.close()
