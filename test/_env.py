# Shared setup for the browser tests (python3 test/<name>.py), which drive the built game in Chromium.
#   pip install playwright && playwright install chromium     (once)
#   python3 build.py                                          (before testing a change)
# Set CHROME=/path/to/chrome to use a browser of your own instead of Playwright's Chromium.
import os, pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
URL = (ROOT / 'docs' / 'index.html').as_uri()
SHOTS = str(ROOT / 'test' / 'shots') + os.sep
os.makedirs(SHOTS, exist_ok=True)

def launch(p):
    args = ['--no-sandbox', '--use-gl=swiftshader', '--enable-unsafe-swiftshader']
    exe = os.environ.get('CHROME')
    return p.chromium.launch(executable_path=exe, args=args) if exe else p.chromium.launch(args=args)
