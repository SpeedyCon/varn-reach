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
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type in ('error',) else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url); pg.wait_for_timeout(1500)
    pg.click('button.rc.REP[data-lvl="6"][data-cap="1"]'); pg.wait_for_timeout(200)
    pg.click('button.go'); pg.wait_for_timeout(600)
    pg.evaluate('() => { hideCard(); setSpeed(4); }'); pg.wait_for_timeout(6000)
    print('fps L6 battle', fps(pg))
    pg.screenshot(path=out + 'z1_captain_battle.png')
    # sink the player's ship
    print(pg.evaluate('() => { const c = captainShip(); c.s.hull = -1; c.s.shield = 0; return c.s.name }'))
    pg.wait_for_timeout(9000)
    print('after loss', pg.evaluate('() => ({ ship: PL.shipId, c: captainShip() && captainShip().s.name, lost: W.capStats && W.capStats.lost, log: (W.capLog || []).slice(-3).map(l => l.text) })'))
    pg.screenshot(path=out + 'z2_new_ship.png')
    # force the end of the fleet engagement: destroy the CIS fleet at Tessaro
    pg.evaluate('() => { for (const f of fleetsAt("tessaro", "CIS")) for (const s of f.ships) s.hull = 0; }')
    pg.wait_for_timeout(3000)
    print('card', pg.evaluate('() => document.getElementById("card").className + " | " + document.getElementById("card").innerText.slice(0, 300)'))
    pg.screenshot(path=out + 'z3_space_debrief.png')
    # the end-of-campaign summary
    pg.evaluate('() => { W.campaign.verdict = campaignVerdict(); }'); pg.wait_for_timeout(1500)
    pg.screenshot(path=out + 'z4_summary.png')
    print('summary visible', pg.evaluate('() => !document.getElementById("summary").classList.contains("hidden")'))
    pg.click('[data-act="close-summary"]'); pg.wait_for_timeout(300)
    # politics crisis shown to the Chancellor
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(200)
    pg.click('button.rc.CIS[data-lvl="8"]'); pg.wait_for_timeout(200); pg.click('button.go'); pg.wait_for_timeout(400)
    pg.evaluate('() => { hideCard(); const P = W.sides.CIS.pol; P.crisis = null; P.nextCrisis = W.t + 1; P.cap = 50; setSpeed(2); }'); pg.wait_for_timeout(2500)
    pg.evaluate('() => setSpeed(0)')
    pg.screenshot(path=out + 'z5_cis_crisis.png')
    print('cis crisis', pg.evaluate('() => W.sides.CIS.pol.crisis && W.sides.CIS.pol.crisis.id'))
    print('\n'.join(logs[:20]) if logs else 'no console errors')
    b.close()
