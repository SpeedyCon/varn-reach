# Playable fronts: take a role in another sector at any level, fight there, come back to Varn Reach.
from playwright.sync_api import sync_playwright
import sys
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
def pick_role(pg, side, lvl, cap, sector=None, planet=None):
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(250)
    pg.click(f'button.rc.{side}[data-lvl="{lvl}"][data-cap="{cap}"]'); pg.wait_for_timeout(200)
    if sector: pg.click(f'button.pb2[data-s="{sector}"]'); pg.wait_for_timeout(300)
    if planet and pg.locator(f'button.pb2[data-p="{planet}"]').count() and not pg.locator(f'button.pb2[data-p="{planet}"]').is_disabled(): pg.click(f'button.pb2[data-p="{planet}"]'); pg.wait_for_timeout(150)
    pg.click('button.go'); pg.wait_for_timeout(900)
    pg.evaluate('() => hideCard && hideCard()')
def state(pg):
    return pg.evaluate('''() => [activeSec(), PL.sector, PL.observer ? 'OBS' : PL.side, PL.lvl, V.level, V.scene, V.planetId, Object.keys(W.planets).join('/'),
      SIDES.map(s => liveBns(s).length).join(':'), Object.values(W.battles).filter(b => b.status === 'active').length + ' battles'].join(' | ')''')
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e} {getattr(e, "stack", "")[:600]}'))
    pg.goto(url); pg.wait_for_timeout(1500)
    # 1) the role menu offers every sector at every level
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(250)
    pg.click('button.rc.REP[data-lvl="3"][data-cap="0"]'); pg.wait_for_timeout(200)
    print('sector buttons at L3:', pg.locator('button.pb2[data-s]').count())
    pg.click('button.pb2[data-s="f2"]'); pg.wait_for_timeout(400)
    print('after picking Spinward:', pg.evaluate('() => activeSec()'), '| worlds offered:', pg.locator('button.pb2[data-p]').all_inner_texts())
    pg.screenshot(path=out + 'g_rolemenu.png')
    pg.click('button.go'); pg.wait_for_timeout(900); pg.evaluate('() => hideCard && hideCard()')
    print('L3 Spinward:', state(pg))
    pg.evaluate('() => { for (let i = 0; i < 400; i++) simAdvance(STRAT_DT); }'); pg.wait_for_timeout(400)
    print('later:', state(pg))
    pg.evaluate('() => gotoLevel(5, { planet: Object.keys(W.planets)[1] })'); pg.wait_for_timeout(1500)
    pg.screenshot(path=out + 'g_planet_mid.png')
    pg.evaluate('() => gotoLevel(5, { planet: Object.keys(W.planets)[0] })'); pg.wait_for_timeout(1500)
    pg.screenshot(path=out + 'g_planet_rep.png')
    pg.evaluate('() => gotoLevel(5, { planet: Object.keys(W.planets)[2] })'); pg.wait_for_timeout(1500)
    pg.screenshot(path=out + 'g_planet_cis.png')
    # into a battle on this front
    bid = pg.evaluate('() => { const b = Object.values(W.battles).find(b => b.status === "active" && !b.abstractOnly); return b ? b.id : null; }')
    print('battle to watch:', bid)
    if bid:
        pg.evaluate(f'() => {{ V.battleId = {bid}; gotoLevel(3, {{ battleId: {bid} }}); }}'); pg.wait_for_timeout(600)
        pg.evaluate('() => setSpeed(2)'); pg.wait_for_timeout(5000); pg.evaluate('() => setSpeed(0)')
        print('tactical:', pg.evaluate('() => { const hb = hotBattle(); return hb ? hb.tac.units.filter(u => u.st === ST_ALIVE).length + " units, biome " + hb.tac.biome : "none"; }'))
        pg.screenshot(path=out + 'g_battle.png')
    # 2) a Separatist hero on the Trailing Front
    pick_role(pg, 'CIS', 0, 1, sector='f3')
    print('CIS hero Trailing:', state(pg), '| hero:', pg.evaluate('() => PL.jediName || "-"'), '| unit:', pg.evaluate('() => myUnitLabel()'))
    pg.evaluate('() => setSpeed(1)'); pg.wait_for_timeout(4000); pg.evaluate('() => setSpeed(0)')
    pg.screenshot(path=out + 'g_hero_f3.png')
    # 3) planet commander on the Deep Rim (the Republic's general runs his world's campaign), then sector commander there
    pick_role(pg, 'REP', 4, 0, sector='f4'); pg.evaluate('() => gotoLevel(5)'); pg.wait_for_timeout(600)
    print('L5 Deep Rim:', state(pg), '| commands here:', pg.evaluate('() => canCommand(5)'))
    pg.screenshot(path=out + 'g_l5_f4.png')
    pick_role(pg, 'REP', 7, 0, sector='f4')
    print('L7 Deep Rim:', state(pg), '| SECVIEW', pg.evaluate('() => SECVIEW.id'), '| strip:', pg.inner_text('#strip')[:120].replace('\n', ' '))
    pg.screenshot(path=out + 'g_l7_f4.png')
    # 4) save and load while a front is followed
    js = pg.evaluate('() => snapshotGame()')
    pg.evaluate('(j) => restoreGame(j)', js); pg.wait_for_timeout(800)
    print('after load:', state(pg), '| varn frozen:', pg.evaluate('() => !!(W.galaxy.varn && W.galaxy.varn.detail)'))
    pg.evaluate('() => { for (let i = 0; i < 200; i++) simAdvance(STRAT_DT); }')
    # 5) back to Varn Reach as a battalion commander on Tessaro
    pick_role(pg, 'REP', 3, 0, sector='varn', planet='tessaro')
    print('back in Varn:', state(pg))
    pg.evaluate('() => { for (let i = 0; i < 300; i++) simAdvance(STRAT_DT); }')
    print('Varn later:', state(pg))
    # 6) an observer zooms into another sector from the galaxy map
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(200)
    pg.click('button[data-act="obs-pick"][data-v="ALL"]')
    pg.wait_for_timeout(200); pg.click('button.go'); pg.wait_for_timeout(700); pg.evaluate('() => hideCard && hideCard()')
    pg.evaluate('() => gotoLevel(7, { sector: "f1" })'); pg.wait_for_timeout(600)
    print('observer at Coreward L7:', pg.evaluate('() => [V.level, SECVIEW.id, activeSec()].join(" ")'), '| enter btn:', pg.locator('button[data-act="fr-enter"]').count())
    if pg.locator('button[data-act="fr-enter"]').count(): pg.click('button[data-act="fr-enter"]'); pg.wait_for_timeout(800)
    print('after enter:', state(pg))
    pg.evaluate('() => gotoLevel(6)'); pg.wait_for_timeout(800)
    pg.screenshot(path=out + 'g_obs_f1_orbit.png')
    pg.evaluate('() => gotoLevel(8)'); pg.wait_for_timeout(800)
    pg.screenshot(path=out + 'g_galaxy.png')
    print('\n'.join(logs[:20]) if logs else 'no console errors')
    b.close()
