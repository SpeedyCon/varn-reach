from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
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
    # General: requests panel, an incoming request, the record
    pick_role(pg, 'REP', 4, 0, 'tessaro')
    print('L4 orders panel:', pg.inner_text('#orders').replace('\n', ' | ')[:400])
    pg.click('button[data-act="req"][data-k="attack4"]'); pg.wait_for_timeout(200)
    pg.evaluate('() => setSpeed(4)'); pg.wait_for_timeout(5000)
    print('after request:', [l for l in pg.inner_text('#orders').split('\n') if 'Permission' in l or 'approved' in l or 'refused' in l][:3])
    # force an incoming request to show the inbox
    pg.evaluate('''() => { W.lastDownReq = -999; W.reqKeyT = {}; downRequest(PL.side, 4, 'Test: a commander asks for help', () => { window.__ok = 1 }, null, 'test'); }''')
    pg.wait_for_timeout(400)
    has = pg.locator('button[data-act="req-yes"]').count()
    print('inbox approve buttons:', has)
    if has: pg.click('button[data-act="req-yes"]'); pg.wait_for_timeout(200); print('approved fn ran:', pg.evaluate('() => window.__ok === 1'))
    pg.screenshot(path=out + 'b_L4.png')
    # expanding command: fake a secured theater
    pg.evaluate('''() => { for (const id of W.theaters[PL.theaterId].nodes) { W.nodes[id].owner = PL.side; W.nodes[id].battleId = null; } for (const bn of liveBns(enemyOf(PL.side))) if (bn.nodeId && W.theaters[PL.theaterId].nodes.includes(bn.nodeId)) destroyBattalion(bn, 'test'); generalsTick(); }''')
    pg.wait_for_timeout(500)
    print('theaters now:', pg.evaluate('() => myTheaters()'), '| card:', pg.inner_text('#card')[:160].replace('\n', ' '))
    pg.screenshot(path=out + 'b_L4_expanded.png')
    pg.evaluate('() => hideCard()')
    # Clone Commander: request a battalion and see the answer
    pick_role(pg, 'REP', 3, 0, 'tessaro')
    pg.click('button[data-act="req"][data-k="battalion"]'); pg.wait_for_timeout(200)
    pg.evaluate('() => setSpeed(2)'); pg.wait_for_timeout(8000); pg.evaluate('() => setSpeed(0)')
    print('L3 request lines:', [l for l in pg.inner_text('#orders').split('\n') if 'Battalion:' in l][:2])
    # Captain: fire mission at a spot
    pick_role(pg, 'REP', 2, 0, 'tessaro')
    pg.click('button[data-act="req"][data-k="fire"]'); pg.wait_for_timeout(200)
    pg.mouse.click(800, 300); pg.wait_for_timeout(200)
    pg.evaluate('() => setSpeed(2)'); pg.wait_for_timeout(9000); pg.evaluate('() => setSpeed(0)')
    print('L2 request lines:', [l for l in pg.inner_text('#orders').split('\n') if 'Fire mission:' in l][:2])
    pg.screenshot(path=out + 'b_L2.png')
    print('\n'.join(logs[:20]) if logs else 'no console errors')
    b.close()
