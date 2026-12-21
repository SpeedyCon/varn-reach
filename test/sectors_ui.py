from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
def J(pg, s): return pg.evaluate(s)
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(2500)
    print('live sectors at start:', J(pg, 'liveSectorIds().join(",")'))
    # observer: watch the war at 30x from the galaxy, time the frames
    J(pg, '() => { UI.rfull = true; UI.pick = { observer: true, side: REP, lvl: 8 }; renderRoles(); }')
    pg.wait_for_timeout(200)
    J(pg, '() => { UI.pick = { observer: true, side: REP, lvl: 8 }; startRole(); }'); pg.wait_for_timeout(800)
    J(pg, '() => { gotoLevel(8); setSpeed(30); }'); pg.wait_for_timeout(500)
    t0 = J(pg, 'W.t'); pg.wait_for_timeout(8000); t1 = J(pg, 'W.t')
    print(f'galaxy view at 30x: {t1 - t0:.0f} s of war in 8 s of real time')
    pg.screenshot(path=SHOTS + 'allsec_galaxy.png')
    J(pg, '() => setSpeed(0)')
    print('sector records:', J(pg, '''allRecs().map(R => R.id + ' ' + R.planets.map(p => p.ctl.toFixed(2)).join('/')).join(' | ')'''))
    # look at another sector from the galaxy map, then zoom to one of its battles
    sec = J(pg, '''liveSectorIds().find(id => id !== 'varn' && withSector(id, () => Object.values(W.battles).some(b => b.status === 'active' && !b.abstractOnly))) || 'f1' ''')
    J(pg, f"() => {{ enterSectorView('{sec}'); gotoLevel(5); }}"); pg.wait_for_timeout(1500)
    print('now viewing', J(pg, 'activeSec()'), 'planets', J(pg, 'Object.keys(W.planets).join(",")'), 'battles', J(pg, 'Object.values(W.battles).filter(b => b.status === "active").length'))
    J(pg, '() => { const b = Object.values(W.battles).find(b => b.status === "active" && !b.abstractOnly); if (b) { V.battleId = b.id; gotoLevel(2); } }'); pg.wait_for_timeout(4000)
    print('hot battle in', J(pg, 'activeSec()'), ':', J(pg, '!!hotBattle()'), J(pg, 'hotBattle() ? hotBattle().name : "-"'))
    J(pg, '() => setSpeed(1)'); pg.wait_for_timeout(5000); J(pg, '() => setSpeed(0)')
    pg.screenshot(path=SHOTS + 'allsec_f2battle.png')
    # save and load
    size = J(pg, '''async () => { await saveSlot(1); const raw = localStorage.getItem(SAVE_KEY + 1) || ''; let tot = 0; for (let i = 0; i < localStorage.length; i++) tot += (localStorage.getItem(localStorage.key(i)) || '').length; return [raw.length, tot, Object.keys(localStorage).join(',')]; }''')
    print('save sizes (chars):', size)
    J(pg, '''async () => { await loadSlot(1); }'''); pg.wait_for_timeout(1500)
    print('after load: viewing', J(pg, 'activeSec()'), 'live', J(pg, 'liveSectorIds().join(",")'), 't', J(pg, 'Math.round(W.t)'))
    print('errors:', errs[:5] if errs else 'none')
    b.close()
