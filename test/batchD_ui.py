from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
def pick_role(pg, side, lvl, cap, planet=None):
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(250)
    pg.click(f'button.rc.{side}[data-lvl="{lvl}"][data-cap="{cap}"]'); pg.wait_for_timeout(200)
    if planet and pg.locator(f'button.pb2[data-p="{planet}"]').count() and not pg.locator(f'button.pb2[data-p="{planet}"]').is_disabled(): pg.click(f'button.pb2[data-p="{planet}"]'); pg.wait_for_timeout(150)
    pg.click('button.go'); pg.wait_for_timeout(600)
    pg.evaluate('() => hideCard && hideCard()')
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url); pg.wait_for_timeout(1500)
    pick_role(pg, 'REP', 8, 0)
    # fast-forward a day and a half in the background, then open a reinforcement vote
    pg.evaluate('() => { for (let i = 0; i < 1300; i++) simAdvance(STRAT_DT); }')
    pg.evaluate('''() => { const P = W.sides.REP.pol; if (!P.reinf) { P.reinfLast = -1e9; startReinfVote('REP', 'tessaro', 2, 'test', 'test request'); } }''')
    pg.wait_for_timeout(500)
    side = pg.inner_text('#side')
    print('Senate shows the vote:', 'reinforcements for' in side.lower(), '| address button:', pg.locator('button[data-act="pol-rf"][data-v="speech"]').count())
    before = pg.evaluate('() => reinfProjection("REP").yes')
    if pg.locator('button[data-act="pol-rf"][data-v="speech"]').count(): pg.click('button[data-act="pol-rf"][data-v="speech"]'); pg.wait_for_timeout(300)
    after = pg.evaluate('() => reinfProjection("REP").yes')
    print(f'projection {before:.2f} -> {after:.2f}')
    pg.screenshot(path=out + 'd_senate.png')
    # the timeline: phases, possible events, forecasts
    pg.keyboard.press('t'); pg.wait_for_timeout(700)
    tl = pg.inner_text('#timeline')
    print('timeline sections:', 'what could happen now' in tl.lower(), 'weather forecast' in tl.lower())
    pg.screenshot(path=out + 'd_timeline.png')
    pg.keyboard.press('t'); pg.wait_for_timeout(300)
    # the General runs his world's campaign too: the planetary view, its forecast, and asking for troops
    pick_role(pg, 'REP', 4, 0, 'tessaro')
    pg.evaluate('() => gotoLevel(5)'); pg.wait_for_timeout(800)
    print('L5 strip:', [l for l in pg.inner_text('#strip').split('\n') if 'forecast' in l.lower() or 'weather' in l.lower()][:2])
    pg.click('button[data-act="req"][data-k="troops5"]'); pg.wait_for_timeout(200)
    pg.evaluate('() => setSpeed(4)'); pg.wait_for_timeout(8000); pg.evaluate('() => setSpeed(0)')
    print('L5 request:', [l for l in pg.inner_text('#orders').split('\n') if 'More troops' in l][:2])
    print('\n'.join(logs[:20]) if logs else 'no console errors')
    b.close()
