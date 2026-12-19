"""Headless test of drill.html: runs each mode briefly and checks for console errors.
    python tools/test_drill.py [--shots /tmp/drill_shots] [--chrome /usr/bin/google-chrome]
"""
import argparse, http.server, json, os, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--shots', default='/tmp/drill_shots'); ap.add_argument('--chrome', default='/usr/bin/google-chrome')
ap.add_argument('--sec', type=int, default=25)
args = ap.parse_args()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), Q); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{port}/drill.html'
os.makedirs(args.shots, exist_ok=True)
lex = json.load(open(os.path.join(ROOT, 'data/lex.json')))
now = int(time.time() * 1000)
items = {}
for i, x in enumerate(lex[60:140]):   # weak words: due cards, lapses
    items['l:' + x['id']] = dict(b=x['b'], n=4, ok=1, st=2, last=now - 9e8, lapse=2,
        card=dict(s=1.0, d=6, due=now - 1e8, last=now - 9e8, reps=3, lapses=2))
for g in ['v2', 'inversion', 'past']:
    items['g:' + g] = dict(b=6.0, n=3, ok=0, st=1)
MODEL = json.dumps(dict(v=1, theta=7.3, n=40, placed=True, items=items))
errors = []; fails = []

def run_mode(p, mode, extra=''):
    ctx = p.chromium.launch(executable_path=args.chrome, headless=True, args=['--autoplay-policy=no-user-gesture-required', '--no-sandbox']) if False else None

with sync_playwright() as p:
    br = p.chromium.launch(executable_path=args.chrome, headless=True, args=['--autoplay-policy=no-user-gesture-required', '--no-sandbox'])
    for mode in ['hands', 'speak', 'type']:
        for vp, tag in [({'width': 390, 'height': 780}, 'm'), ({'width': 1100, 'height': 800}, 'd')]:
            if tag == 'd' and mode == 'speak': continue
            ctx = br.new_context(viewport=vp, locale='en-US'); page = ctx.new_page()
            page.add_init_script(f"if(!localStorage.getItem('sv:model')) localStorage.setItem('sv:model', JSON.stringify({MODEL})); localStorage.setItem('sv:test','1');")
            page.on('console', lambda m: errors.append((mode, m.type, m.text)) if m.type == 'error' and '404' not in m.text else None)  # 404: manifest lists clips absent from this checkout (falls back to TTS)
            page.on('pageerror', lambda e: errors.append((mode, 'pageerror', str(e))))
            page.goto(URL + f'?fast=1&sec={args.sec}&mode={mode}'); page.wait_for_selector('#go', timeout=15000)
            if tag == 'm' and mode == 'hands': page.screenshot(path=f'{args.shots}/start.png', full_page=True)
            page.click('#go')
            t0 = time.time(); k = 0
            try:
                while time.time() - t0 < args.sec + 40 and not page.locator('.summary').count():
                    k += 1
                    if mode == 'type' and page.locator('.d-card[data-answer]').count() and page.locator('.d-extra input').count():
                        ans = page.locator('.d-card').get_attribute('data-answer')
                        page.fill('.d-extra input', ans if k % 3 else ans.split(' ')[0]); page.keyboard.press('Enter')
                        page.wait_for_timeout(300)
                        if k == 4: page.screenshot(path=f'{args.shots}/{mode}_{tag}_feedback.png', full_page=True)
                        page.keyboard.press('Enter')
                    elif page.locator('.d-btn[data-key=k1]:not([disabled])').count() and k % 4:
                        page.keyboard.press('1' if k % 3 else '2')
                    if k in (3, 8): page.screenshot(path=f'{args.shots}/{mode}_{tag}_{k}.png', full_page=True)
                    if k % 5 == 0: page.keyboard.press(' ')
                    page.wait_for_timeout(600)
                    if time.time() - t0 > args.sec and k % 10 == 0 and not page.locator('.summary').count(): page.click('#exit')
            except Exception as e:
                fails.append((mode, tag, repr(e)))
            ok = page.locator('.summary').count() > 0
            if not ok: fails.append((mode, tag, 'no summary'))
            else: page.screenshot(path=f'{args.shots}/{mode}_{tag}_summary.png', full_page=True)
            hist = page.evaluate("JSON.parse(localStorage.getItem('sv:drill')||'null')")
            mdl = page.evaluate("JSON.parse(localStorage.getItem('sv:model')).n")
            print(mode, tag, 'summary' if ok else 'NO SUMMARY', 'hist', (hist or {}).get('hist', [])[-1:], 'model.n', mdl)
            ctx.close()
    br.close()
for e in errors: print('CONSOLE', e)
for f in fails: print('FAIL', f)
print('errors', len(errors), 'fails', len(fails)); sys.exit(1 if errors or fails else 0)
