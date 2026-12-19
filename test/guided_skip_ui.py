from playwright.sync_api import sync_playwright
from _env import URL, SHOTS, launch
def J(pg, s): return pg.evaluate(s)
with sync_playwright() as p:
    b = launch(p)
    errs = []
    # 1: untick the box and start straight as the General
    pg = b.new_page(viewport={'width': 1440, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1800)
    pg.click('[data-act="st-pick"][data-lvl="4"]'); pg.click('[data-act="st-tut"]'); pg.wait_for_timeout(200)
    print('button:', pg.inner_text('[data-act="st-go"]'))
    pg.click('[data-act="st-go"]'); pg.wait_for_timeout(1500)
    print('unticked → TUT.on', J(pg, '() => TUT.on'), 'PL.lvl', J(pg, '() => PL.lvl'), 'scene', J(pg, '() => V.scene'))
    pg.close()
    # 2: start the guided battle as Squad leader, skip it at step 2 → squad leader
    pg = b.new_page(viewport={'width': 1440, 'height': 900}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(URL); pg.wait_for_timeout(1800)
    pg.click('[data-act="st-pick"][data-lvl="1"]'); pg.click('[data-act="st-go"]'); pg.wait_for_timeout(1200)
    pg.keyboard.press('Space'); pg.wait_for_timeout(800)
    print('guided:', J(pg, '() => TUT.on && tutStep().id'))
    pg.click('[data-act="tut-end"]'); pg.wait_for_timeout(1200)
    print('skipped → TUT.on', J(pg, '() => TUT.on'), 'PL.lvl', J(pg, '() => PL.lvl'), 'seen', J(pg, '() => tutSeen()'))
    # 3: back at the start screen (reload): the box now starts unticked; the full grid and back
    pg.reload(); pg.wait_for_timeout(1800)
    print('after reload, tick box:', J(pg, '() => UI.tutOpt'), '| button:', pg.inner_text('[data-act="st-go"]'))
    pg.click('[data-act="roles-full"]'); pg.wait_for_timeout(300); print('full grid cards:', J(pg, '() => document.querySelectorAll("button.rc").length'))
    pg.click('[data-act="roles-simple"]'); pg.wait_for_timeout(300); print('simple cards:', J(pg, '() => document.querySelectorAll("button.sc").length'))
    print('errors:', errs[:4] if errs else 'none')
    b.close()
