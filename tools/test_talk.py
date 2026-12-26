"""Headless browser test of the situations and puzzle stories: every situation in all three rounds and every story, silent, then one of each with
(dummy) recordings; the moving words in word-order tasks; phone width; errors.

    python tools/build_x_talk.py && python tools/test_talk.py [--shots DIR]      needs playwright + ffmpeg, like test_listen.py"""
import argparse, http.server, json, os, socketserver, subprocess, tempfile, threading
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument('--shots', default=''); ap.add_argument('--chrome', default=''); ap.add_argument('--part', default='1/1', help='1/4 ... 4/4: a quarter each, to run at the same time'); args = ap.parse_args()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); TMP = tempfile.mkdtemp(prefix='svtalk_')
load = lambda *p: json.load(open(os.path.join(ROOT, *p), encoding='utf-8')); talks = sorted(load('data', 'talks.json'), key=lambda t: t['kind'] != 'talk')
PART, PARTS = map(int, args.part.split('/')); mine = talks[PART - 1::PARTS]; last = PART == PARTS
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=0.3', '-ac', '1', '-ar', '24000', '-b:a', '48k', '-write_xing', '0', '-id3v2_version', '0', f'{TMP}/tone.mp3'], check=True)
tone = open(f'{TMP}/tone.mp3', 'rb').read(); asked = []
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def do_GET(self):
        p = self.path.split('?')[0]; body = None
        if p == '/data/audio.json': a = load('data', 'audio.json'); a.setdefault('t', {}).update({f"{t['id']}_{i}": '0' for t in talks for i in range(len(t['s']))}); body = json.dumps(a).encode()
        elif p.startswith('/audio/'): body = tone; asked.append(p)
        if body is None: return super().do_GET()
        self.send_response(200); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass
class Server(socketserver.ThreadingTCPServer): daemon_threads = True; request_queue_size = 64
srv = Server(('127.0.0.1', 0), Handler); URL = f'http://127.0.0.1:{srv.server_address[1]}/'; threading.Thread(target=srv.serve_forever, daemon=True).start()
fails = 0
def check(name, ok, info=''):
    global fails; fails += not ok; print('PASS' if ok else 'FAIL', name, info, flush=True)
SET = "(x)=>localStorage.setItem('sv:settings',JSON.stringify({...JSON.parse(localStorage.getItem('sv:settings')||'{}'),...x}))"
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': args.chrome} if args.chrome else {}))
    g = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block').new_page(); errors = []; g.set_default_timeout(12000)
    g.on('pageerror', lambda e: errors.append(str(e))); g.on('response', lambda r: r.status > 399 and errors.append(f'{r.status} {r.url}')); g.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    def shot(n):
        if args.shots: os.makedirs(args.shots, exist_ok=True); g.wait_for_timeout(350); g.screenshot(path=f'{args.shots}/{n}.png')
    def step(wrong=False):
        """does what the page asks for now → its kind, or 'end'"""
        g.wait_for_selector('.opts:not(:has(button:disabled)) .opt, .bank .tile:not(:disabled), .tk-show, .tk-now .next, .tk-end, .tk-now textarea')
        if g.locator('.tk-end').count(): return 'end'
        if g.locator('.tk-now .next').count(): g.locator('.tk-now .next').first.click(); return 'next'
        if g.locator('.tk-show').count(): g.click('.tk-show'); g.locator('.opt[data-ok]').first.click(); return 'say'
        if g.locator('.bank .tile').count():
            want = json.loads(g.locator('.task[data-answer]').get_attribute('data-answer')); want = want[1:] + want[:1] if wrong else want
            for w in want: g.locator('.bank .tile:not(:disabled)').filter(has_text=w).evaluate_all("(els,w)=>els.find(e=>e.lastChild.textContent===w).click()", w)
            g.click('.task .dock .primary')
            if wrong: g.wait_for_selector('.tile.moves'); shot('moves')
            g.locator('.task .next').click(); return 'build'
        o = g.locator('.opts:not(:has(button:disabled)) .opt'); (o.locator('xpath=self::*[not(@data-ok)]') if wrong else o.locator('xpath=self::*[@data-ok]')).first.click(); return 'choose'
    g.goto(URL + 'settings.html'); g.evaluate("localStorage.setItem('sv:test','1')"); g.evaluate(SET, {'muted': True}); g.goto(URL + 'talk.html'); g.wait_for_selector('.tk-card'); shot('list')
    check('list', g.locator('.tk-card').count() == len(talks)); check('nothing sticks out on a phone', g.evaluate('document.documentElement.scrollWidth<=innerWidth'))
    for x in mine:
        for mode in ((1, 2, 3) if x['kind'] == 'talk' else (0,)):
            g.goto(URL + 'talk.html?t=' + x['id']); g.wait_for_selector('.btn.huge')
            if mode: g.locator('.tk-modes .chip').nth(mode - 1).click()
            first = x is talks[0]
            if first and mode == 1: shot('intro')
            g.click('.btn.huge'); seen = []
            for k in range(80):
                if (first or x['id'] == 'mys-ljuset') and k in (1, 2, 5): shot(f"{x['id']}_{mode}_{k}")
                seen.append(step(wrong=first and k in (0, 2)))
                if seen[-1] == 'end': break
            n = g.locator('.tk-b,.tk-line').count(); check(f"{x['id']} {mode or ''}", seen[-1] == 'end' and n == len(x['s']), f'{len(seen)} steps')
            if x['id'] in (talks[0]['id'], 'mys-ljuset') and mode in (0, 3): shot(f"{x['id']}_end")
            if not mode: check('  guesses at the end', g.locator('.tk-gl li').count() == sum('guess' in q for q in x['q']))
    g.goto(URL + 'talk.html'); g.wait_for_selector('.tk-card'); check('marked as done', all(g.locator(f".tk-card[href$='{x['id']}'] .tk-dots i:not(.on)").count() == 0 for x in mine))
    g.goto(URL + 'settings.html'); g.evaluate(SET, {'muted': False, 'fx': False, 'ui': 'ru', 'gloss': 'ru'})
    for x in (talks[0], next(t for t in talks if t['kind'] == 'mystery')) if last else ():
        asked.clear(); g.goto(URL + 'talk.html?t=' + x['id']); g.click('.btn.huge')
        while step() != 'end': pass
        got = {a.split('/')[-1] for a in asked}; check('plays every line: ' + x['id'], all(f"{x['id']}_{i}.mp3" in got for i in range(len(x['s']))), len(got))
    shot('russian_end'); g.goto(URL + 'index.html'); g.wait_for_selector('.tiles'); shot('home'); check('tile on the home page', g.locator('.tiles a[href="talk.html"]').count() == 1)
    g.goto(URL + 'talk.html?t=' + talks[0]['id']); g.wait_for_selector('.chip b'); g.locator('.card .chip').first.click(); check('a word can be looked up', g.locator('.pop').is_visible())
    check('no errors', not errors, errors[:5]); b.close()
print('all passed' if not fails else f'{fails} FAILED'); raise SystemExit(bool(fails))
