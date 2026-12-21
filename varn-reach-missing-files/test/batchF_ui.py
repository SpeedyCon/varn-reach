from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
def pick_role(pg, side, lvl, cap, planet=None, sector=None):
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(250)
    pg.click(f'button.rc.{side}[data-lvl="{lvl}"][data-cap="{cap}"]'); pg.wait_for_timeout(200)
    if planet and pg.locator(f'button.pb2[data-p="{planet}"]').count() and not pg.locator(f'button.pb2[data-p="{planet}"]').is_disabled(): pg.click(f'button.pb2[data-p="{planet}"]'); pg.wait_for_timeout(150)
    if sector: pg.click(f'button.pb2[data-s="{sector}"]'); pg.wait_for_timeout(150)
    pg.click('button.go'); pg.wait_for_timeout(700)
    pg.evaluate('() => hideCard && hideCard()')
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url); pg.wait_for_timeout(1500)
    # 1) head of state: the galaxy with four live fronts, the Fronts tab, priorities
    pick_role(pg, 'REP', 8, 0)
    pg.evaluate('() => { for (let i = 0; i < 600; i++) simAdvance(STRAT_DT); }')
    pg.wait_for_timeout(500)
    pg.screenshot(path=out + 'f_galaxy.png')
    pg.click('button[data-act="pol-tab"][data-v="fronts"]'); pg.wait_for_timeout(300)
    side = pg.inner_text('#side')
    print('fronts tab:', all(n.lower() in side.lower() for n in ['Coreward Front', 'Spinward Front', 'Trailing Front', 'Deep Rim Front']), '| budget line:', 'of the budget' in side)
    w0 = pg.evaluate('() => W.sides.REP.frontW.f1')
    pg.click('button[data-act="fr-w"][data-s="f1"][data-d="0.5"]'); pg.wait_for_timeout(200)
    print('priority Coreward', w0, '->', pg.evaluate('() => W.sides.REP.frontW.f1'))
    pg.screenshot(path=out + 'f_frontstab.png')
    # 2) zoom into the Coreward Front
    pg.click('a[data-act="fr-zoom"][data-s="f1"]'); pg.wait_for_timeout(800)
    print('zoomed:', pg.evaluate('() => [V.level, V.scene, SECVIEW.id].join(" ")'), '| crumbs:', pg.inner_text('#crumbs').replace('\n', ' '))
    print('strip has worlds:', 'orsa prime' in pg.inner_text('#strip').lower(), '| bottom table:', 'Veyl' in pg.inner_text('#bottom'))
    pg.screenshot(path=out + 'f_coreward.png')
    # 3) redeploy a Coreward fleet to Varn Reach, and a Varn fleet to the Spinward Front
    fid = pg.evaluate('() => { const F = frontById("f1"); const f = F.fleets.find(x => x.side === REP && x.at); V.sel = { kind: "ffleet", id: f.id, sec: "f1" }; uiDirty(); return f.id; }')
    pg.wait_for_timeout(300)
    print('redeploy buttons:', pg.locator('button[data-act="fr-xfer"]').count())
    pg.click(f'button[data-act="fr-xfer"][data-to="varn"]'); pg.wait_for_timeout(200)
    print('in transit:', pg.evaluate('() => W.galaxy.transit.map(x => x.fleet.name + " -> " + x.to).join(", ")'))
    vf = pg.evaluate('''() => { const f = mkFleet(REP, 'Test Squadron', { sys: 'mirrin' }, ['arquitens']); const why = varnCanLeave(f); return why || transferFleet(REP, f, 'varn', 'f2') || f.name; }''')
    print('Varn fleet sent to Spinward:', vf)
    pg.evaluate('() => { for (let i = 0; i < 1200; i++) simAdvance(STRAT_DT); }')
    print('arrived in Varn:', pg.evaluate(f'() => liveFleets(REP).filter(f => f.loc.from === "entry" || f.loc.sys).map(f => f.name).join(", ")'))
    print('arrived at Spinward:', pg.evaluate('() => frontById("f2").fleets.filter(f => f.side === REP).map(f => f.name).join(", ")'))
    # 4) sector commander on the Trailing Front
    pick_role(pg, 'REP', 7, 0, sector='f3')
    print('L7 role:', pg.evaluate('() => [PL.lvl, PL.sector, V.level, SECVIEW.id, canCommand(7)].join(" ")'), '| unit:', pg.evaluate('() => myUnitLabel()'))
    # (taking the Trailing Front's command now loads it in full detail: its fleets are real fleets)
    print('Trailing followed in detail:', pg.evaluate('() => activeSec()'), '| our fleets there:', pg.evaluate('() => liveFleets(REP).map(f => f.name + "@" + (f.loc.sys || "transit")).join(", ")'))
    fid = pg.evaluate('() => { const f = liveFleets(REP).find(x => x.loc.sys); return f ? f.id : null; }')
    tgt = pg.evaluate('() => Object.keys(W.systems).find(s => !liveFleets(REP).some(f => f.loc.sys === s))')
    if fid and tgt:
        pg.evaluate(f'() => {{ V.sel = {{ kind: "fleet", id: {fid} }}; handleAct("jump", {{ f: {fid}, s: "{tgt}" }}); }}')
    pg.evaluate('() => setSpeed(4)'); pg.wait_for_timeout(5000); pg.evaluate('() => setSpeed(0)')
    print('fleet ordered to', tgt, ':', pg.evaluate(f'() => {{ const f = W.fleets[{fid}]; return f ? (f.loc.sys ? "at " + f.loc.sys : "to " + f.loc.to) : "gone"; }}') if fid else '-')
    print('L7 feed:', [l for l in pg.inner_text('#feed').split('\n')][:4])
    pg.screenshot(path=out + 'f_trailing_l7.png')
    print('\n'.join(logs[:20]) if logs else 'no console errors')
    b.close()
