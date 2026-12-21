import sys
from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
SIDE = sys.argv[1] if len(sys.argv) > 1 else 'REP'
def J(pg, s): return pg.evaluate(s)
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1440, 'height': 900})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(2500)
    if SIDE == 'CIS': pg.click('[data-act="st-side"][data-v="CIS"]'); pg.wait_for_timeout(300)
    pg.wait_for_timeout(2500)
    pg.screenshot(path=f'{SHOTS}start_{SIDE}.png')
    print('tick box on by default:', J(pg, '() => UI.tutOpt'))
    pg.click('[data-act="st-go"]'); pg.wait_for_timeout(1500)
    def step(): return J(pg, '() => TUT.on ? tutStep().id : "off"')
    print('after start:', step(), 'lvl', J(pg, '() => PL.lvl'), 'speed', J(pg, '() => UI.speed'))
    pg.screenshot(path=f'{SHOTS}tut1_{SIDE}.png')
    pg.keyboard.press('Space'); pg.wait_for_timeout(1500); print('after Space:', step())
    # move: hold W, then D
    pg.mouse.move(720, 450)
    for k in ['d', 's', 'd', 's', 'd', 's', 'w', 'a']:
        pg.keyboard.down(k); pg.wait_for_timeout(1300); pg.keyboard.up(k)
        if step() != 'move': break
    pg.wait_for_timeout(1200); print('after moving:', step(), J(pg, '() => TUT.s'))
    # shoot: aim at the nearest seen enemy and hold the button
    J(pg, '''() => { const hb = hotBattle(), u = pcUnit(hb.tac); let best = null, bd = 1e9; for (const e of hb.tac.units) if (e.side !== u.side && e.st === ST_ALIVE) { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bd) { bd = d; best = e; } } if (best) { PLC.aimX = best.x; PLC.aimY = best.y; } return bd; }''')
    for i in range(6):
        J(pg, '() => { PLC.firing = true; }'); pg.wait_for_timeout(1500); J(pg, '() => { PLC.firing = false; }')
        if step() != 'shoot': break
    pg.wait_for_timeout(1200); print('after shooting:', step(), 'shots', J(pg, '() => PLC.shots'))
    pg.keyboard.press('f')
    for i in range(10):
        pg.wait_for_timeout(800)
        if step() != 'cover': break
    print('after F:', step())
    if step() == 'grenade': pg.keyboard.press('g'); pg.wait_for_timeout(1500); print('after G:', step())
    pg.screenshot(path=f'{SHOTS}tut2_{SIDE}.png')
    # zoom out with the wheel until the squad level
    for i in range(14):
        pg.mouse.move(720, 450); pg.mouse.wheel(0, 240); pg.wait_for_timeout(250)
        if J(pg, '() => V.level') >= 1: break
    pg.wait_for_timeout(2000); print('after zoom:', step(), 'PL.lvl', J(pg, '() => PL.lvl'), 'V.level', J(pg, '() => V.level'))
    pg.screenshot(path=f'{SHOTS}tut3_{SIDE}.png')
    pg.keyboard.press('q'); pg.wait_for_timeout(1500); print('after Q:', step(), J(pg, '() => selectedFTs().length'))
    # right-click toward the enemy
    tgt = J(pg, '''() => { const hb = hotBattle(), g = hb.tac.groups.get(PL.grpId), c = groupCentroid(g); let best = null, bd = 1e9; for (const e of hb.tac.units) if (e.side !== PL.side && e.st === ST_ALIVE) { const d = Math.hypot(e.x - c.x, e.y - c.y); if (d < bd) { bd = d; best = e; } } const mx = c.x + (best.x - c.x) * 0.3, my = c.y + (best.y - c.y) * 0.3; const s = isoToScreen(mx, my, 0); const e2 = isoToScreen(best.x, best.y, 0); return [s[0], s[1], e2[0], e2[1]]; }''')
    print('screen targets', [round(v) for v in tgt])
    pg.mouse.click(tgt[0], tgt[1], button='right'); pg.wait_for_timeout(1500); print('after right-click:', step())
    pg.keyboard.down('Shift'); pg.mouse.click(tgt[0] + 40, tgt[1] - 20, button='right'); pg.keyboard.up('Shift'); pg.wait_for_timeout(1500); print('after shift-right-click:', step())
    for i in range(14):
        pg.mouse.move(720, 450); pg.mouse.wheel(0, 240); pg.wait_for_timeout(250)
        if J(pg, '() => V.level') >= 2: break
    pg.wait_for_timeout(2000); print('after zoom 2:', step(), 'PL.lvl', J(pg, '() => PL.lvl'), 'V.level', J(pg, '() => V.level'))
    J(pg, '() => { const hb = hotBattle(), co = hb.tac.cos.get(PL.coId), g = co.groups.find(g => g.members.some(m => m.st === ST_ALIVE) && !g.offmap); selectSquad(g.id); }')
    pg.wait_for_timeout(400)
    tgt = J(pg, '''() => { const hb = hotBattle(), sq = selectedSquads()[0], c = groupCentroid(sq); let best = null, bd = 1e9; for (const e of hb.tac.units) if (e.side !== PL.side && e.st === ST_ALIVE) { const d = Math.hypot(e.x - c.x, e.y - c.y); if (d < bd) { bd = d; best = e; } } const s = isoToScreen(c.x + (best.x - c.x) * 0.3, c.y + (best.y - c.y) * 0.3, 0); const e2 = isoToScreen(best.x, best.y, 0); return [s[0], s[1], e2[0], e2[1]]; }''')
    pg.mouse.click(tgt[0], tgt[1], button='right'); pg.wait_for_timeout(1500); print('after squad order:', step())
    pg.screenshot(path=f'{SHOTS}tut4_{SIDE}.png')
    busy = J(pg, '() => hotBattle().support[PL.side].arty')
    print('guns busy for', busy)
    if busy <= 0:
        pg.click('[data-act="artyreq"]'); pg.wait_for_timeout(300); pg.mouse.click(min(1080, max(340, tgt[2])), min(700, max(140, tgt[3]))); pg.wait_for_timeout(1500)
    else:
        pg.click('[data-act="tut-skip"]'); pg.wait_for_timeout(500)
    print('after fire mission:', step())
    pg.wait_for_timeout(500)
    pg.screenshot(path=f'{SHOTS}tut5_{SIDE}.png')
    print('final buttons:', J(pg, '() => [...document.querySelectorAll("#tut .tutbtns button")].map(b => b.textContent)'))
    pg.click('[data-act="tut-goal"]' if J(pg, '() => !!document.querySelector("[data-act=tut-goal]")') else '[data-act="tut-keep"]'); pg.wait_for_timeout(1500)
    print('after end:', step(), 'PL.lvl', J(pg, '() => PL.lvl'), 'seen', J(pg, '() => tutSeen()'), 'card', J(pg, '() => document.getElementById("tut").className'))
    print('errors:', errs[:5] if errs else 'none')
    b.close()
