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
    # Jedi on Tessaro, Legend difficulty
    pg.click('button.rc.REP[data-lvl="0"][data-cap="1"]'); pg.wait_for_timeout(300)
    pg.click('[data-act="diff"][data-v="legend"]'); pg.wait_for_timeout(200)
    pg.screenshot(path=out + 'f1_roles_jedi.png')
    pg.click('button.go'); pg.wait_for_timeout(1500)
    print('jedi', pg.evaluate('() => { const u = PLC.ref; return { lvl: PL.lvl, jedi: PL.jedi, unit: u && u.k, nm: u && u.nm, hp: u && Math.round(u.hp), diff: W.diff, level: V.level, hot: hotBattle() && hotBattle().name } }'))
    pg.keyboard.press('Space'); pg.wait_for_timeout(1500)
    pg.evaluate('() => hideCard()')
    # fight: aim at an enemy and attack; force push
    for i in range(6):
        tgt = pg.evaluate('() => { const hb = hotBattle(); const u = PLC.ref; if (!hb || !u) return null; let best = null, bd = 1e9; for (const e of hb.tac.units) { if (e.side === u.side || e.st !== ST_ALIVE) continue; const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bd) { bd = d; best = e; } } if (!best) return null; const [sx, sy] = isoToScreen(best.x, best.y, groundH(hb.tac.map, best.x, best.y)); return [sx, sy - 6, bd] }')
        if tgt:
            pg.mouse.move(tgt[0], tgt[1]); pg.mouse.down(); pg.wait_for_timeout(900); pg.mouse.up()
        pg.keyboard.press('f'); pg.wait_for_timeout(500)
    pg.screenshot(path=out + 'f2_jedi_fight.png')
    print('after fight', pg.evaluate('() => { const u = PLC.ref; const hb = hotBattle(); return { hp: u && Math.round(u.hp), kills: u && u.kills, hits: PLC.hits, shots: PLC.shots, defl: hb && hb.tac.stats.deflected, x: u && u.x.toFixed(1) } }'))
    # save to slot 1, mess with time, load
    pg.click('#savebtn'); pg.wait_for_timeout(300)
    pg.click('[data-act="save-slot"][data-i="1"]'); pg.wait_for_timeout(500)
    pg.screenshot(path=out + 'f3_saves.png')
    t_saved = pg.evaluate('() => W.t')
    pg.click('[data-act="close-saves"]')
    pg.keyboard.press('Space'); pg.wait_for_timeout(2500); pg.keyboard.press('Space')
    t_after = pg.evaluate('() => W.t')
    pg.click('#savebtn'); pg.wait_for_timeout(300)
    pg.click('[data-act="load-slot"][data-i="1"]'); pg.wait_for_timeout(1500)
    print('save/load', t_saved, t_after, pg.evaluate('() => ({ t: W.t, lvl: PL.lvl, jedi: PL.jedi, level: V.level, hot: hotBattle() && hotBattle().name, pol: !!W.sides.REP.pol, cmd: W.sides.REP.pol.cmds.tessaro.name, inPool: W.sides.REP.pol.pool.includes(W.sides.REP.pol.cmds.tessaro), supplied: W.supplied && W.supplied.REP instanceof Set })'))
    pg.keyboard.press('Space'); pg.wait_for_timeout(3000)
    print('after load run', pg.evaluate('() => ({ t: Math.round(W.t), pc: PLC.ref && PLC.ref.k })'))
    # switch to L3 commander and skip to the next fight
    pg.evaluate('() => { openRoles(); }'); pg.wait_for_timeout(300)
    pg.click('button.rc.REP[data-lvl="4"]'); pg.wait_for_timeout(200)
    pg.click('button.go'); pg.wait_for_timeout(800)
    pg.screenshot(path=out + 'f4_L4.png')
    pg.click('[data-act="skip-action"]'); pg.wait_for_timeout(8000)
    print('skip', pg.evaluate('() => ({ skip: !!FLOW.skip, speed: UI.speed, t: Math.round(W.t), level: V.level })'))
    pg.screenshot(path=out + 'f5_after_skip.png')
    print('\n'.join(logs[:30]) if logs else 'no console errors')
    b.close()
