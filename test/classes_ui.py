# Squad classes: pick each class at level 0, use its weapon and ability; watch the battlefield.
from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
def start(pg, side, cls, planet=None):
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(250)
    pg.click(f'button.rc.{side}[data-lvl="0"][data-cap="0"]'); pg.wait_for_timeout(200)
    if planet and pg.locator(f'button.pb2[data-p="{planet}"]').count() and not pg.locator(f'button.pb2[data-p="{planet}"]').is_disabled(): pg.click(f'button.pb2[data-p="{planet}"]'); pg.wait_for_timeout(150)
    pg.click(f'button.pb2[data-act="role-cls"][data-k="{cls}"]'); pg.wait_for_timeout(150)
    pg.click('button.go'); pg.wait_for_timeout(900); pg.evaluate('() => hideCard && hideCard()')
def me(pg):
    return pg.evaluate('''() => { const hb = hotBattle(); const u = hb && pcUnit(hb.tac); return u ? (u.k + ' in ' + u.g.ag.name + ' (' + u.g.kind + ') hp ' + Math.round(u.hp) + ' kills ' + u.kills) : 'no soldier (' + PL.lvl + ', battle ' + (hb ? hb.id : '-') + ')'; }''')
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e} {getattr(e, "stack", "")[:400]}'))
    pg.goto(url); pg.wait_for_timeout(1500)
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(250)
    pg.click('button.rc.REP[data-lvl="0"][data-cap="0"]'); pg.wait_for_timeout(200)
    print('class buttons REP:', pg.locator('button[data-act="role-cls"]').all_inner_texts())
    pg.screenshot(path=out + 'c_rolemenu.png')
    pg.click('button.pb2[data-act="role-cls"][data-k="cloneSniper"]'); pg.wait_for_timeout(150)
    pg.click('button.go'); pg.wait_for_timeout(900); pg.evaluate('() => hideCard && hideCard()')
    print('sniper:', me(pg))
    # aim at the nearest seen droid and fire a few shots; then steady aim
    def aim_fire(n=6, hold=False):
        pg.evaluate('''() => { const hb = hotBattle(), u = pcUnit(hb.tac); if (!u) return; let best = null, bd = 1e9; for (const e of hb.tac.spotted[u.side]) { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bd && d <= WPN[u.T.w].rng) { bd = d; best = e; } } if (best) { PLC.aimX = best.x; PLC.aimY = best.y; } }''')
        pg.evaluate('() => { PLC.firing = true; setSpeed(1); }'); pg.wait_for_timeout(2500 if not hold else 4000); pg.evaluate('() => { PLC.firing = false; setSpeed(0); }')
    pg.keyboard.press('e'); pg.wait_for_timeout(200)
    aim_fire()
    print('  after firing:', me(pg), '| shots', pg.evaluate('() => PLC.shots + " hits " + PLC.hits'))
    pg.evaluate('() => { V.cam.iso.ts = 3.2; }'); pg.wait_for_timeout(700)
    pg.screenshot(path=out + 'c_sniper.png')
    for side, cls in [('REP', 'cloneGren'), ('REP', 'cloneFlame'), ('REP', 'cloneJet'), ('REP', 'cloneMedic'), ('REP', 'cloneScout'), ('CIS', 'bx'), ('CIS', 'b2rp'), ('CIS', 'repair'), ('CIS', 'b1Rocket'), ('CIS', 'b1Sniper')]:
        start(pg, side, cls)
        before = me(pg)
        pg.keyboard.press('e'); pg.wait_for_timeout(150)
        aim_fire()
        print(f'{cls}: {before} -> {me(pg)} | shots/hits', pg.evaluate('() => PLC.shots + "/" + PLC.hits'))
        if cls in ('cloneFlame', 'cloneJet', 'bx', 'cloneScout'):
            pg.evaluate('() => { V.cam.iso.ts = 3.0; }'); pg.wait_for_timeout(600)
            pg.screenshot(path=out + f'c_{cls}.png')
    # the battle from the company level, close up
    pg.evaluate('() => { PL.observer = true; PL.omni = true; gotoLevel(1); }'); pg.wait_for_timeout(500)
    pg.evaluate('() => { setSpeed(2); }'); pg.wait_for_timeout(4000); pg.evaluate('() => setSpeed(0)')
    pg.screenshot(path=out + 'c_squads.png')
    print('\n'.join(logs[:12]) if logs else 'no console errors')
    b.close()
