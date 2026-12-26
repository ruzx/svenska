"""Headless browser test of the Listen page: plays every training, saves it as MP3 and checks the file with ffmpeg.
Swedish clips are replaced by tones; the English packs are the real ones.

    pip install playwright && python -m playwright install chromium       (and ffmpeg)
    python tools/test_listen.py [--shots DIR] [--chrome PATH] [--out DIR] [--real]     --real: use the real Swedish clips too"""
import argparse, http.server, json, os, socketserver, subprocess, tempfile, threading
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser()
for a in ('--shots', '--chrome', '--out'): ap.add_argument(a, default='')
ap.add_argument('--real', action='store_true'); args = ap.parse_args()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); TMP = args.out or tempfile.mkdtemp(prefix='svlisten_'); os.makedirs(TMP, exist_ok=True)
for n, d in (('long', 2), ('short', .8)):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', f'sine=frequency=300:duration={d}', '-ac', '1', '-ar', '24000', '-b:a', '48k', f'{TMP}/{n}.mp3'], check=True)
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def translate_path(self, path):
        q = super().translate_path(path).replace(os.sep, '/')
        if '/audio/' in q and '/audio/en/' not in q and not args.real: return f"{TMP}/{'short' if '/w/' in q or '/p/' in q else 'long'}.mp3"
        return q
    def log_message(self, *a): pass
class Server(socketserver.ThreadingTCPServer): daemon_threads = True; request_queue_size = 64
srv = Server(('127.0.0.1', 0), Handler); URL = f'http://127.0.0.1:{srv.server_address[1]}/'
threading.Thread(target=srv.serve_forever, daemon=True).start()
fails = 0
def check(name, ok, info=''):
    global fails; fails += not ok; print('PASS' if ok else 'FAIL', name, info, flush=True)
MODEL = """()=>{const n=Date.now();localStorage.setItem('sv:model',JSON.stringify({v:1,theta:7.4,n:120,placed:true,sessions:3,
  items:{'l:tack_n':{b:5,n:2,ok:1,st:1}},log:{},miss:[{k:'g:definite',at:n-5000},{k:'l:bil_n',at:n}]}))}"""
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': args.chrome} if args.chrome else {}))
    g = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, accept_downloads=True).new_page(); errors = []
    g.on('pageerror', lambda e: errors.append(str(e))); g.on('response', lambda r: r.status > 399 and errors.append(f'{r.status} {r.url}'))
    g.on('console', lambda m: m.type in ('error', 'warning') and errors.append(m.text))
    g.goto(URL); g.evaluate(MODEL)
    g.goto(URL + 'listen.html'); g.wait_for_selector('#go'); g.wait_for_timeout(200)
    if args.shots: os.makedirs(args.shots, exist_ok=True); g.screenshot(path=f'{args.shots}/start.png')
    kinds = g.evaluate("[...document.querySelectorAll('input[name=kind]')].map(x=>x.value)"); print('trainings shown:', kinds)
    for kind in kinds:
        g.goto(URL + f'listen.html?kind={kind}'); g.wait_for_selector('#go'); g.locator('.l-opt:has(input[name=len][value="5"])').click(); g.click('#go')
        g.wait_for_selector('.l-card', timeout=60000); g.wait_for_timeout(2500)
        with g.expect_download() as d: g.click('#save')
        f = f'{TMP}/{kind}.mp3'; d.value.save_as(f)
        check(kind + ' plays', not g.locator('.l-time span').first.inner_text().startswith('0:00'), g.locator('.l-sv').inner_text().replace('\n', ' | '))
        if args.shots: g.screenshot(path=f'{args.shots}/{kind}.png')
        t = g.locator('.l-time span').first.inner_text(); g.locator('.l-ctl .btn').nth(2).click(); g.wait_for_timeout(400)
        check(kind + ' next', g.locator('.l-time span').first.inner_text() != t)
        if kind == 'sentences':
            g.wait_for_timeout(1500); g.locator('.l-rate .btn').first.click(); g.wait_for_timeout(200)
        g.click('#exit'); g.wait_for_selector('.summary')
        warn = [x for x in subprocess.run(['ffmpeg', '-v', 'warning', '-i', f, '-f', 'null', '-'], capture_output=True, text=True).stderr.splitlines() if 'Estimating' not in x]
        dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout)
        check(kind + ' file is clean', not warn and 150 < dur < 480, (warn[:2], round(dur)))
    check('a "hard" sentence is planned', len(g.evaluate("JSON.parse(localStorage.getItem('sv:listen')).sent")) > 0)
    # automatic download: only on Wi-Fi, stops on mobile data
    g.context.add_init_script("{const c=new EventTarget();c.type=localStorage.getItem('testnet')||'cellular';Object.defineProperty(navigator,'connection',{value:c});window.net=(t)=>{c.type=t;c.dispatchEvent(new Event('change'));}}")
    saved = lambda: int(g.evaluate("(async()=>(await (await caches.open('svenska-audio-v1')).keys()).length)()"))
    g.goto(URL + 'settings.html'); g.wait_for_selector('#autoaudio'); g.wait_for_timeout(1500); n0 = saved(); g.select_option('#autoaudio', 'level'); g.wait_for_timeout(1500)
    check('mobile data: nothing is downloaded', saved() == n0, g.locator('#autonote').inner_text())
    if args.shots: g.locator('#offline').screenshot(path=f'{args.shots}/wifi.png')
    g.evaluate("net('wifi')"); g.wait_for_timeout(5000); n1 = saved(); check('Wi-Fi: download starts', n1 > n0 + 20, g.locator('#autonote').inner_text())
    g.evaluate("net('cellular')"); g.wait_for_timeout(1500); n2 = saved(); g.wait_for_timeout(2000); check('back on mobile data: it stops', saved() == n2, g.locator('#autonote').inner_text())
    g.evaluate("localStorage.setItem('testnet','wifi');localStorage.setItem('sv:prefetchAt',Date.now())"); g.goto(URL); g.wait_for_timeout(9000); n3 = saved(); check('goes on from the home page', n3 > n2, f'{n0} {n1} {n2} {n3}')
    check('no errors', not errors, errors[:4]); b.close()
print('ALL PASSED' if not fails else f'{fails} FAILED'); raise SystemExit(bool(fails))
