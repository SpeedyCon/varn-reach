from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
def pick_role(pg, side, lvl, cap, planet=None):
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(250)
    pg.click(f'button.rc.{side}[data-lvl="{lvl}"][data-cap="{cap}"]'); pg.wait_for_timeout(200)
    if planet and pg.locator(f'button.pb2[data-p="{planet}"]').count() and not pg.locator(f'button.pb2[data-p="{planet}"]').is_disabled(): pg.click(f'button.pb2[data-p="{planet}"]'); pg.wait_for_timeout(150)
    pg.click('button.go'); pg.wait_for_timeout(700)
    pg.evaluate('() => hideCard && hideCard()')
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url); pg.wait_for_timeout(1500)
    # 1) the Separatist hero: Dark Acolyte at Khar Ridge
    pick_role(pg, 'CIS', 0, 1, 'tessaro')
    print('role:', pg.evaluate('() => [PL.side, PL.lvl, PL.jedi, PL.jediName, V.level, V.scene].join(" ")'))
    pg.evaluate('() => setSpeed(1)'); pg.wait_for_timeout(2500)
    u = pg.evaluate('() => { const hb = hotBattle(); const u = hb && pcUnit(hb.tac); return u ? [u.k, u.nm, Math.round(u.hp), u.stam] : null; }')
    print('player unit:', u)
    side = pg.inner_text('#side').lower()
    print('acolyte panel: lightning button', 'force lightning' in side, '| deflection', 'deflection' in side)
    # aim at the nearest clone and use Force lightning
    r = pg.evaluate('''() => { const hb = hotBattle(), tac = hb.tac, u = pcUnit(tac); let best = null, bd = 1e9; for (const v of tac.units) { if (v.side !== REP || v.st !== ST_ALIVE) continue; const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < bd) { bd = d; best = v; } }
        if (best && bd > 5) { u.x = best.x + 2; u.y = best.y + 2; u.px = u.x; u.py = u.y; }
        PLC.aimX = best.x; PLC.aimY = best.y; u.pushT = -99; const e = pcForcePush(tac, u); return [e, Math.round(bd), tac.fx.bolts.filter(x => x.zap).length]; }''')
    print('lightning:', r)
    pg.wait_for_timeout(300)
    pg.screenshot(path=out + 'e_acolyte.png')
    pg.evaluate('() => setSpeed(0)')
    # 2) clone trooper: ion grenade key
    pick_role(pg, 'REP', 0, 0, 'tessaro')
    pg.evaluate('() => setSpeed(1)'); pg.wait_for_timeout(1500)
    pg.evaluate('''() => { const hb = hotBattle(), u = pcUnit(hb.tac); let best = null, bd = 1e9; for (const v of hb.tac.units) { if (v.side !== CIS || v.st !== ST_ALIVE) continue; const d = Math.hypot(v.x - u.x, v.y - u.y); if (d < bd) { bd = d; best = v; } } PLC.aimX = u.x + (best.x - u.x) * Math.min(1, 9 / bd); PLC.aimY = u.y + (best.y - u.y) * Math.min(1, 9 / bd); }''')
    pg.keyboard.press('i'); pg.wait_for_timeout(200)
    print('ion grenade thrown:', pg.evaluate('() => [PLC.ionUsed, hotBattle().tac.pending.filter(p => p.kind === "iongren").length]'))
    pg.wait_for_timeout(1500)
    print('ion grenade button now:', 'ion grenade (used)' in pg.inner_text('#side').lower())
    pg.evaluate('() => setSpeed(0)')
    # 3) battalion commander: ion barrage button
    pick_role(pg, 'REP', 3, 0, 'tessaro')
    pg.wait_for_timeout(500)
    print('L3 ion barrage button:', pg.locator('button[data-act="artyion"]').count())
    ok = pg.evaluate('() => { const hb = hotBattle(); if (!hb) return "no battle"; hb.support.REP.arty = 0; const t = hb.tac; let c = null; for (const v of t.units) if (v.side === CIS && v.st === ST_ALIVE) { c = v; break; } return callArtillery(t, REP, c.x, c.y, true) ? t.pending.filter(p => p.kind === "ionshell").length : "refused"; }')
    print('ion shells in flight:', ok)
    pg.evaluate('() => setSpeed(1)'); pg.wait_for_timeout(9000); pg.evaluate('() => setSpeed(0)')
    print('droids stunned after shells:', pg.evaluate('() => { const t = hotBattle() && hotBattle().tac; return t ? t.units.filter(u => u.side === CIS && u.stunUntil > t.t - 12).length : -1; }'))
    pg.screenshot(path=out + 'e_ionbarrage.png')
    # 4) theater commander: engineers, scouting, field works, cut off, veterans
    pick_role(pg, 'REP', 4, 0, 'tessaro')
    pg.wait_for_timeout(500)
    bn = pg.evaluate('''() => { const bn = liveBns(REP).find(b => b.status === 'idle' && !b.move && b.nodeId && myTheaters().includes(W.nodes[b.nodeId].theaterId) && W.nodes[b.nodeId].owner === REP);
      if (!bn) return null; bn.vets = [{ nm: 'CT-4410 “Hatch”', kills: 14, battles: 4, medals: ['valor', 'ribbon'], g: 0 }]; bn.wounded = 23; bn.spec = { desert: 4, defense: 3 }; V.theater = W.nodes[bn.nodeId].theaterId; V.sel = { kind: 'bn', id: bn.id }; uiDirty(); return bn.id; }''')
    pg.wait_for_timeout(400)
    side = pg.inner_text('#side')
    print('bn', bn, '| engineers block:', 'engineers & scouts' in side.lower(), '| veterans:', 'Hatch' in side, '| wounded:', 'medical station' in side.lower(), '| known as:', 'desert-hardened' in side.lower())
    if pg.locator('button[data-act="eng"][data-k="dig"]').count() and not pg.locator('button[data-act="eng"][data-k="dig"]').is_disabled():
        pg.click('button[data-act="eng"][data-k="dig"]'); pg.wait_for_timeout(300)
    pg.evaluate('() => setSpeed(4)'); pg.wait_for_timeout(6000); pg.evaluate('() => setSpeed(0)')
    print('after dig:', pg.evaluate(f'() => {{ const bn = W.battalions[{bn}]; const n = W.nodes[bn.nodeId]; return [bn.task ? bn.task.kind : null, n.fortBonus || 0]; }}'))
    pg.screenshot(path=out + 'e_engineers.png')
    # scout a neighbouring enemy node
    sc = pg.evaluate(f'''() => {{ const bn = W.battalions[{bn}]; if (bn.move || bn.status !== 'idle') return 'busy'; const m = neighbors(bn.nodeId).find(x => W.nodes[x].owner !== REP); if (!m) return 'no enemy neighbour'; const e = startEngJob(bn, 'recon', m); return e || m; }}''')
    print('scout job:', sc)
    pg.evaluate('() => setSpeed(4)'); pg.wait_for_timeout(9000); pg.evaluate('() => setSpeed(0)')
    if isinstance(sc, str) and sc not in ('busy', 'no enemy neighbour'):
        pg.evaluate(f'() => {{ V.sel = {{ kind: "node", id: "{sc}" }}; uiDirty(); }}'); pg.wait_for_timeout(300)
        print('node panel:', [l for l in pg.inner_text('#side').split('\n') if 'scout' in l.lower()][:2])
    # cut off marker
    pg.evaluate(f'() => {{ const bn = W.battalions[{bn}]; bn.supplied = false; V.sel = {{ kind: "bn", id: bn.id }}; uiDirty(); }}'); pg.wait_for_timeout(300)
    print('cut off shown:', 'cut off' in pg.inner_text('#side').lower())
    pg.screenshot(path=out + 'e_cutoff.png')
    # merit log
    pg.evaluate('() => { awardMerit(6, "test: objective taken"); awardMerit(-2, "test: battle lost"); uiDirty(); }'); pg.wait_for_timeout(300)
    print('merit log shown:', 'objective taken' in pg.inner_text('#orders').lower() or 'objective taken' in pg.inner_text('#side').lower())
    print('\n'.join(logs[:20]) if logs else 'no console errors')
    b.close()
