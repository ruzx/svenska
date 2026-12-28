"""Headless browser test of the course page: every lesson and every grammar drill, with recordings (dummy tones) and without.

    python tools/build_x_course.py && python tools/test_course.py [--shots DIR]      needs playwright + ffmpeg, like test_listen.py"""
import argparse, http.server, json, os, socketserver, subprocess, tempfile, threading
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument('--shots', default=''); ap.add_argument('--chrome', default=''); args = ap.parse_args()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); TMP = tempfile.mkdtemp(prefix='svcourse_')
load = lambda *p: json.load(open(os.path.join(ROOT, *p), encoding='utf-8'))
course, clips = load('data', 'course.json'), load('tools', 'tts', 'work', 'clips_course.json'); recorded = True
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=300:duration=0.6', '-ac', '1', '-ar', '24000', '-b:a', '48k', '-write_xing', '0', '-id3v2_version', '0', f'{TMP}/tone.mp3'], check=True)
tone = open(f'{TMP}/tone.mp3', 'rb').read()
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def do_GET(self):                                                        # the lists say that every course clip is recorded; each clip is a tone
        p = self.path.split('?')[0]; body = None
        if p == '/data/audio.json' and recorded: a = load('data', 'audio.json'); a.setdefault('t', {}).update({c[0][2:]: '0' for c in clips if c[1] == 'sv'}); body = json.dumps(a).encode()
        elif p == '/data/en.json' and recorded: e = load('data', 'en.json'); e['packs'].append({'h': 'x', 'b': len(tone)}); e['clips'].update({c[0]: [len(e['packs']) - 1, 0, len(tone)] for c in clips if c[1] == 'en'}); body = json.dumps(e).encode()
        elif p == '/data/audio.json': a = load('data', 'audio.json'); a['t'] = {k: v for k, v in a.get('t', {}).items() if not k.startswith('course-')}; body = json.dumps(a).encode()      # and at the end: that none is
        elif p.startswith('/audio/'): body = tone
        if body is None: return super().do_GET()
        self.send_response(200); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)
    def log_message(self, *a): pass
class Server(socketserver.ThreadingTCPServer): daemon_threads = True; request_queue_size = 64
srv = Server(('127.0.0.1', 0), Handler); URL = f'http://127.0.0.1:{srv.server_address[1]}/'; threading.Thread(target=srv.serve_forever, daemon=True).start()
fails = 0
def check(name, ok, info=''):
    global fails; fails += not ok; print('PASS' if ok else 'FAIL', name, info, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': args.chrome} if args.chrome else {}))
    g = b.new_context(viewport={'width': 390, 'height': 844}, service_workers='block').new_page(); errors = []; g.set_default_timeout(15000)
    g.on('pageerror', lambda e: errors.append(str(e))); g.on('response', lambda r: r.status > 399 and errors.append(f'{r.status} {r.url}')); g.on('console', lambda m: m.type == 'error' and not m.location.get('url', '').startswith('blob:') and errors.append(m.text))      # blob: = a sound that was cut off by the next click
    def shot(n):
        if args.shots: os.makedirs(args.shots, exist_ok=True); g.screenshot(path=f'{args.shots}/{n}.png')
    g.goto(URL + 'settings.html'); g.evaluate("localStorage.setItem('sv:test','1')")
    g.goto(URL + 'course.html'); g.wait_for_selector('#go'); shot('home'); check('list', g.locator('.textcard').count() == len(course['lessons']) + len(course['grammar']))
    for x in course['lessons']:
        g.goto(URL + f"course.html?l={x['n']}"); g.wait_for_selector('.c-player audio'); dur = g.evaluate("new Promise(r=>{const a=document.querySelector('.c-player audio');a.duration>0?r(a.duration):a.onloadedmetadata=()=>r(a.duration)})")
        check(f"lesson {x['n']}: one track", abs(dur - len(x['s']) * 1.08) < 3, f'{dur:.1f} s'); check('  text is hidden at first', not g.locator('#text').is_visible())
        if x['n'] == 1:
            g.evaluate("(()=>{const a=document.querySelector('.c-player audio');a.muted=true;return a.play()})()"); g.wait_for_selector('.c-line.now', state='attached'); check('  the line that plays is marked', True); shot('hear')
        g.click('#nexttab'); check('  read: text, translation, notes', g.locator('.c-line').count() == len(x['s']) and g.locator('.c-line .tr').first.is_visible() and g.locator('.c-notes li').count() == len(x['notes'])); shot(f"read{x['n']}")
        g.click('#nexttab'); g.click('#nexttab')
        for i in range(len(x['f'])): e = g.locator('.c-ex input').nth(i); e.fill(e.get_attribute('data-answer') if i else 'xxxx'); e.press('Enter')
        check('  exercise 2', g.locator('.res.ok').count() == len(x['f']) - 1 and g.locator('.res.bad').count() == 1)
        if x['n'] == 1: shot('exercises')
        g.click('#finish'); g.wait_for_selector('.summary')
    g.goto(URL + 'course.html'); g.wait_for_selector('.c-list'); check('all done; lessons 1-4 come back', g.locator('.done', has_text='say it now').count() == 4); shot('home_done')
    g.goto(URL + 'course.html?l=1&tab=say'); g.wait_for_selector('#reveal'); check('hands-free version is offered', g.locator('details.card').count() == 1)
    for i, s in enumerate(course['lessons'][0]['s']):
        if i == 1: g.locator('input[type=text]').fill(s['sv'])
        g.click('#reveal'); g.wait_for_selector('#good')
        if i == 1: check('typed answer accepted', g.locator('.fb.ok').count() == 1 and 'null' not in g.locator('#app').inner_text()); shot('say')
        g.click('#no' if i == 0 else '#good')
    g.click('#redo'); g.click('#reveal'); g.click('#good'); g.wait_for_selector('#after'); check('missed ones repeated', True)
    for u in course['grammar']:
        g.goto(URL + f"course.html?g={u['g']}"); g.wait_for_selector('#reveal')
        if u is course['grammar'][0]:
            g.click('details.card summary'); g.click('details.card button'); g.wait_for_selector('.c-player audio'); g.locator('details.card summary').click()
        for i in range(len(u['d'])):
            e = g.locator('input[type=text]'); e.fill(e.get_attribute('data-answer')); e.press('Enter'); g.wait_for_selector('#good')
            if not i: shot('ear_' + u['g'])
            if not g.locator('.fb.ok').count(): check('answer refused: ' + e.input_value(), False)
            g.click('#good')
        g.click('#after')
        for i in range(len(u['l'])): g.click('.opt[data-ok="1"]'); g.click('#nextq')
        g.wait_for_selector('#home'); check('grammar ' + u['g'], f"{len(u['d']) + len(u['l'])} of {len(u['d']) + len(u['l'])}" in g.locator('.card').last.inner_text())
    recorded = False
    g.goto(URL + 'course.html?l=2'); g.wait_for_selector('.c-player button'); check('not recorded: the browser voice is offered', g.locator('.c-player audio').count() == 0)
    g.evaluate("localStorage.setItem('sv:settings',JSON.stringify({ui:'ru',gloss:'ru'}))"); g.goto(URL + 'course.html?l=4&tab=read'); g.wait_for_selector('.c-line'); shot('ru'); check('Russian', 'записка' in g.locator('.c-line').first.inner_text())
    check('no overflow on a phone', g.evaluate('document.documentElement.scrollWidth <= innerWidth'), ''); check('no errors', not errors, str(errors[:3])); b.close()
print('ALL PASSED' if not fails else f'{fails} FAILED'); raise SystemExit(bool(fails))
