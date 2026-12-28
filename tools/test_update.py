"""Does an update keep saved progress, and can you go back? Plays a learner who has the old version installed, updates, then goes back.

    python tools/test_update.py [--old GIT_REF] [--chrome PATH]        --old: the version learners have now, default HEAD (your last commit)

Run it after tools/list_files.py and before you publish. Needs playwright, like test_listen.py."""
import argparse, http.server, io, os, re, shutil, socketserver, subprocess, tarfile, tempfile, threading
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument('--old', default='HEAD'); ap.add_argument('--chrome', default=''); args = ap.parse_args()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); OLD = tempfile.mkdtemp(prefix='svold_')
tar = subprocess.run(['git', '-C', ROOT, 'archive', args.old, '--', '.', ':(exclude)audio', ':(exclude)tools'], capture_output=True, check=True).stdout
tarfile.open(fileobj=io.BytesIO(tar)).extractall(OLD, filter='data')
core = lambda d: re.search(r'svenska-core-v\d+', open(os.path.join(d, 'sw.js'), encoding='utf-8').read())[0]
old, new = core(OLD), core(ROOT); print(old, '->', new)
if old == new: raise SystemExit('Both have the same version number. Run tools/list_files.py first.')
current = [OLD]
class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path): self.directory = current[0]; return super().translate_path(path)
    def log_message(self, *a): pass
class Server(socketserver.ThreadingTCPServer): daemon_threads = True; request_queue_size = 64
srv = Server(('127.0.0.1', 0), Handler); URL = f'http://127.0.0.1:{srv.server_address[1]}/'
threading.Thread(target=srv.serve_forever, daemon=True).start()
fails = 0
def check(name, ok, info=''):
    global fails; fails += not ok; print('PASS' if ok else 'FAIL', name, info, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': args.chrome} if args.chrome else {})); c = b.new_context(); errors = []
    def tab(): g = c.new_page(); g.on('pageerror', lambda e: errors.append(str(e))); return g
    def state(g): return g.evaluate('caches.keys()'), g.evaluate("JSON.parse(localStorage['sv:model']).items['l:bil_n'].card.s")
    g = tab(); g.goto(URL)
    g.evaluate("""localStorage.setItem('sv:model', JSON.stringify({v:1,theta:7.9,n:300,placed:true,sessions:9,
      items:{'l:bil_n':{b:5,n:3,ok:3,st:3,card:{s:20,d:5,due:4e12,last:Date.now(),reps:3,lapses:0}}},log:{}}))""")
    g.wait_for_timeout(5000); g.goto(URL); g.wait_for_selector('.path'); keys, _ = state(g); check('old version is installed', old in keys, str(keys))
    current[0] = ROOT; g.close(); g = tab(); g.goto(URL)
    try: g.wait_for_selector('.newver', timeout=6000)
    except Exception:
        g.goto('about:blank'); g.goto(URL)
        try: g.wait_for_selector('.newver', timeout=6000)
        except Exception: print('the note was not shown: the browser installed the update by itself while no page was open')      # checked below
    if g.locator('.newver').count(): g.click('.newver button')
    g.wait_for_timeout(3000); g.wait_for_selector('.path')
    keys, s = state(g); check('update is installed', new in keys and old not in keys, str(keys)); check('progress is kept after the update', s == 20)
    f = os.path.join(OLD, 'sw.js'); text = open(f, encoding='utf-8').read(); back = 'svenska-core-v9999'
    open(f, 'w', encoding='utf-8').write(text.replace(old, back)); current[0] = OLD       # what "git revert" and list_files.py give
    g.goto(URL); g.wait_for_timeout(5000); g.goto(URL); g.wait_for_selector('.path'); g.wait_for_timeout(1500)
    keys, s = state(g); check('going back works', back in keys, str(keys)); check('progress is kept after going back', s == 20)
    check('no errors', not errors, str(errors)); b.close()
shutil.rmtree(OLD, ignore_errors=True); print('ALL PASSED' if not fails else f'{fails} FAILED'); raise SystemExit(bool(fails))
