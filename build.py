#!/usr/bin/env python3
"""Build Varn Reach.

The game is written as numbered pieces in src/ (00_util.js ... 39_models_ui.js) and one page template,
src/index.html. This joins the pieces into the template and writes the playable site to docs/,
which is what GitHub Pages serves.

    python3 build.py            writes docs/index.html (the music stays as files in docs/music/)
    python3 build.py --single   also writes dist/varn-reach.html: one file with the music inside,
                                to play offline or pass around
"""
import base64, glob, os, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
os.chdir(ROOT)

src = sorted(glob.glob('src/[0-9][0-9]_*.js'))
# The 3D model files (*_m3d*.js) also run in background helpers (web workers) that bake the models.
# Those helpers get the code by cutting it out of the page between two markers: the first model file
# starts with /*M3LIB-BEGIN*/, and this puts /*M3LIB-END*/ after the last one.
last_m3 = max((i for i, f in enumerate(src) if '_m3d' in f), default=-1)
js = '\n'.join(f'// ==== {os.path.basename(f)} ====\n' + open(f, encoding='utf-8').read() + ('\n/*M3LIB-END*/\n' if i == last_m3 else '')
               for i, f in enumerate(src))
page = open('src/index.html', encoding='utf-8').read().replace('/*__SCRIPT__*/', js)

os.makedirs('docs', exist_ok=True)
open('docs/index.html', 'w', encoding='utf-8').write(page)
if not os.path.exists('docs/.nojekyll'):
    open('docs/.nojekyll', 'w').close()   # (GitHub Pages serves the files as they are)
print(f'built docs/index.html ({len(page) // 1024} KB, from {len(src)} source files)')

if '--single' in sys.argv:
    # the music goes inside the page, base64 in inert script blocks read when a track first plays
    blocks = ''.join(f'<script type="application/octet-stream" id="music-{k}">'
                     + base64.b64encode(open(f'docs/music/{k}.mp4', 'rb').read()).decode() + '</script>\n'
                     for k in ['calm', 'tense', 'jupiter', 'venus', 'mercury', 'uranus'] if os.path.exists(f'docs/music/{k}.mp4'))
    i = page.rfind('<script>')
    one = page[:i] + blocks + page[i:]
    os.makedirs('dist', exist_ok=True)
    open('dist/varn-reach.html', 'w', encoding='utf-8').write(one)
    print(f'built dist/varn-reach.html ({len(one) // 1024} KB, music inside)')
