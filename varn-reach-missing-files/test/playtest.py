# Playtest sessions: play a few roles for a while and record what happens (metrics + screenshots).
from playwright.sync_api import sync_playwright
import json
from _env import URL, SHOTS, launch
url = URL
out = SHOTS
def start(pg, side, lvl, cap=0, sector=None, planet=None, cls=None):
    pg.evaluate('() => openRoles()'); pg.wait_for_timeout(250)
    pg.click(f'button.rc.{side}[data-lvl="{lvl}"][data-cap="{cap}"]'); pg.wait_for_timeout(200)
    if sector: pg.click(f'button.pb2[data-s="{sector}"]'); pg.wait_for_timeout(300)
    if planet and pg.locator(f'button.pb2[data-p="{planet}"]').count() and not pg.locator(f'button.pb2[data-p="{planet}"]').is_disabled(): pg.click(f'button.pb2[data-p="{planet}"]'); pg.wait_for_timeout(150)
    if cls: pg.click(f'button.pb2[data-act="role-cls"][data-k="{cls}"]'); pg.wait_for_timeout(150)
    pg.click('button.go'); pg.wait_for_timeout(900); pg.evaluate('() => hideCard && hideCard()')
def fps(pg, ms=3000):
    return pg.evaluate(f'''() => new Promise(res => {{ let n = 0, t0 = performance.now(), worst = 0, last = t0; function f(t) {{ n++; worst = Math.max(worst, t - last); last = t; if (t - t0 < {ms}) requestAnimationFrame(f); else res({{ fps: Math.round(n * 1000 / (t - t0)), worstFrame: Math.round(worst) }}); }} requestAnimationFrame(f); }})''')
with sync_playwright() as p:
    b = launch(p)
    pg = b.new_page(viewport={'width': 1600, 'height': 900})
    logs = []
    pg.on('console', lambda m: logs.append(f'[{m.type}] {m.text}') if m.type == 'error' else None)
    pg.on('pageerror', lambda e: logs.append(f'[pageerror] {e}'))
    pg.goto(url); pg.wait_for_timeout(1500)
    R = {}
    # ---- A: clone sniper on the Spinward Front ----
    start(pg, 'REP', 0, sector='f2', cls='cloneSniper')
    st = pg.evaluate('() => { const hb = hotBattle(); const u = hb && pcUnit(hb.tac); return u ? { k: u.k, grp: u.g.ag.name, battle: hb.name, nearest: Math.round(Math.min(...hb.tac.units.filter(e => e.side !== u.side && e.st === ST_ALIVE && !e.T.struct).map(e => Math.hypot(e.x - u.x, e.y - u.y)))) } : null; }')
    R['A_start'] = st
    pg.evaluate('() => { V.cam.iso.ts = 3.0; setSpeed(1); }')
    AIM = """() => { const hb = hotBattle(), u = hb && pcUnit(hb.tac); if (!u) return 'nopc'; if (PLC.goto) return 'moving'; let best = null, bd = 1e9, seen = 0;
      for (const e of hb.tac.units) { if (e.side === u.side || e.st !== ST_ALIVE || e.T.struct || !pcSees(hb.tac, e)) continue; seen++; const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bd && d <= WPN[u.T.w].rng && unitLOS(hb.tac, u, e)) { bd = d; best = e; } }
      if (best) { PLC.aimX = best.x; PLC.aimY = best.y; PLC.firing = true; return 'aim'; } PLC.firing = false; return 'none'; }"""
    R['A_perch'] = []
    for i in range(50):
        a = pg.evaluate(AIM)
        if a == 'none':
            pg.keyboard.press('f'); pg.wait_for_timeout(80)
            R['A_perch'].append(pg.evaluate('() => [...document.querySelectorAll(".toast")].map(t => t.innerText).slice(-1).join("")')[:90])
        elif a == 'aim' and i % 8 == 0: pg.keyboard.press('e')
        pg.wait_for_timeout(500)
    R['A_perch'] = R['A_perch'][:2]
    pg.evaluate('() => { PLC.firing = false; setSpeed(0); }')
    R['A_end'] = pg.evaluate('() => { const hb = hotBattle(), u = hb && pcUnit(hb.tac); return { kills: u ? u.kills : null, shots: PLC.shots, hits: PLC.hits, hp: u ? Math.round(u.hp / u.maxHp * 100) + "%" : "dead" }; }')
    R['A_fps'] = fps(pg)
    pg.screenshot(path=out + 'p_A_sniper.png')
    # ---- B: battalion commander at Varn: reserves, air strike, orbital strike ----
    start(pg, 'REP', 3, sector='varn', planet='tessaro')
    pg.evaluate('() => { gotoLevel(3); }'); pg.wait_for_timeout(600)
    R['B_start'] = pg.evaluate('() => { const hb = hotBattle(); if (!hb) return null; const t = hb.tac; return { battle: hb.name, field: SIDES.map(s => s + " " + fieldCount(t, s, false) + " figures, " + [...t.groups.values()].filter(g => g.side === s && g.reserve).length + " squads in reserve").join(" | ") }; }')
    pg.evaluate('() => setSpeed(2)'); pg.wait_for_timeout(6000); pg.evaluate('() => setSpeed(0)')
    R['B_mid'] = pg.evaluate('() => { const hb = hotBattle(); if (!hb) return null; const t = hb.tac; return SIDES.map(s => s + " " + fieldCount(t, s, false) + " figures, " + [...t.groups.values()].filter(g => g.side === s && g.reserve).length + " in reserve").join(" | ") + " · losses " + Math.round(hb.losses.REP) + "/" + Math.round(hb.losses.CIS); }')
    # air strike through the button, then a click on the best target
    has = pg.locator('button[data-act="air"]').count()
    R['B_air_button'] = has
    if has and not pg.locator('button[data-act="air"]').is_enabled():
        R['B_air_cd'] = pg.locator('button[data-act="air"]').inner_text()
        pg.evaluate('() => setSpeed(2)')
        for _ in range(40):
            pg.wait_for_timeout(500)
            if pg.locator('button[data-act="air"]').count() and pg.locator('button[data-act="air"]').is_enabled(): break
        pg.evaluate('() => setSpeed(0)'); pg.wait_for_timeout(200)
    if has:
        tgt = pg.evaluate('() => { const hb = hotBattle(); const c = bestCluster(hb.tac, REP, 12, 6, true, true); if (!c) return null; const [sx, sy] = isoToScreen(c.x, c.y, groundH(hb.tac.map, c.x, c.y)); return { sx, sy, n: c.n }; }')
        if tgt and pg.locator('button[data-act="air"]').is_enabled():
            before = pg.evaluate('() => Math.round(hotBattle().losses.CIS)')
            pg.click('button[data-act="air"]'); pg.wait_for_timeout(200)
            pg.mouse.click(tgt['sx'], tgt['sy']); pg.wait_for_timeout(200)
            pg.evaluate('() => setSpeed(1)'); pg.wait_for_timeout(9000); pg.evaluate('() => setSpeed(0)')
            R['B_air'] = { 'cluster': tgt['n'], 'cis_losses_after_9s': pg.evaluate('() => Math.round(hotBattle() ? hotBattle().losses.CIS : 0)') - before }
            pg.screenshot(path=out + 'p_B_airstrike.png')
    R['B_fps'] = fps(pg)
    # ---- C: BX commando droid (Separatists) ----
    start(pg, 'CIS', 0, sector='varn', planet='tessaro', cls='bx')
    pg.evaluate('() => { V.cam.iso.ts = 3.0; setSpeed(1); }')
    for i in range(5):
        pg.evaluate('''() => { const hb = hotBattle(), u = hb && pcUnit(hb.tac); if (!u) return; let best = null, bd = 1e9; for (const e of hb.tac.spotted[u.side]) { const d = Math.hypot(e.x - u.x, e.y - u.y); if (d < bd) { bd = d; best = e; } } if (best) { PLC.goto = { x: best.x, y: best.y }; PLC.gotoFlow = null; PLC.aimX = best.x; PLC.aimY = best.y; PLC.firing = true; } }''')
        if i == 0: pg.keyboard.press('e')
        pg.wait_for_timeout(2500)
    pg.evaluate('() => { PLC.firing = false; setSpeed(0); }')
    R['C_bx'] = pg.evaluate('() => { const hb = hotBattle(), u = hb && pcUnit(hb.tac); return { kills: u ? u.kills : null, hp: u ? Math.round(u.hp / u.maxHp * 100) + "%" : "dead", hidden: u ? !!(u.hid & HIDBIT.REP) : null }; }')
    pg.screenshot(path=out + 'p_C_bx.png')
    # ---- D: head of state: galaxy, another sector, back ----
    start(pg, 'REP', 8)
    pg.evaluate('() => gotoLevel(8)'); pg.wait_for_timeout(800)
    pg.screenshot(path=out + 'p_D_galaxy.png')
    R['D_fps_galaxy'] = fps(pg)
    print(json.dumps(R, indent=1))
    print('\n'.join(logs[:12]) if logs else 'no console errors')
    b.close()
