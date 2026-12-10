"""Headless browser test: plays the placement session and a regular session with a scripted learner,
opens the reading room and the settings page, and reports console errors.

    pip install playwright && python -m playwright install chromium
    python tools/test_site.py [--shots DIR] [--chrome PATH] [--sessions 2]
"""
import argparse, http.server, os, random, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--shots', default='')
ap.add_argument('--chrome', default='')
ap.add_argument('--sessions', type=int, default=2)
ap.add_argument('--skill', type=float, default=0.8, help='probability that the scripted learner answers correctly')
args = ap.parse_args()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), Q); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{port}/'
errors = []; shots = 0
def shot(page, name):
    global shots
    if args.shots:
        os.makedirs(args.shots, exist_ok=True); shots += 1; page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(args.shots, f'{shots:02d}_{name}.png'), full_page=True)

def answer_task(page, typ, stats):
    """Act like a learner on the current task. Returns False when the session is over."""
    good = random.random() < args.skill
    if typ in ('intro',):
        page.click('button.next'); return True
    ans = page.locator('.task').first.get_attribute('data-answer') or ''
    if typ in ('meaning', 'cloze', 'chunk', 'form', 'listen', 'pairs'):
        opts = page.locator('.opts .opt'); n = opts.count()
        if good and page.locator('.opts .opt[data-ok]').count(): page.locator('.opts .opt[data-ok]').first.click()
        else: opts.nth(random.randrange(n)).click()
        page.wait_for_selector('button.next'); page.click('button.next'); return True
    if typ in ('clozeType', 'recall'):
        inp = page.locator('.task input[type=text]').first
        inp.fill(ans if good else 'test')
        page.locator('.task .row.end button.primary').click()
        if page.locator('button.next').count() == 0:   # second try
            page.locator('.task .row.end button.primary').click()
        page.wait_for_selector('button.next'); page.click('button.next'); return True
    if typ in ('translate', 'dictation'):
        page.locator('.task textarea').fill(ans if good else 'Jag har inte tid idag.')
        page.locator('.task .row.end button.primary').click()
        page.wait_for_selector('button.next'); page.click('button.next'); return True
    if typ == 'reorder':
        if good and ans:
            import json as _j
            for g in _j.loads(ans):
                page.locator('.bank .tile:not([disabled])', has_text=g).filter(has_text=g).first.click() if page.locator('.bank .tile:not([disabled])').filter(has_text=g).count() else None
        while page.locator('.bank .tile:not([disabled])').count():
            page.locator('.bank .tile:not([disabled])').first.click()
        page.locator('.task .row.end button.primary').click()
        page.wait_for_selector('button.next'); page.click('button.next'); return True
    if typ == 'shadow':
        page.locator('.opts .opt').nth(1).click(); return True
    if typ == 'read':
        page.click('button.next')                      # "I've read it"
        while True:
            q = page.locator('.q .opts:not(:has(button[disabled])) .opt')
            if q.count() == 0: break
            ok = page.locator('.q .opts:not(:has(button[disabled])) .opt[data-ok]')
            (ok.first if good and ok.count() else q.first).click()
        page.wait_for_selector('button.next'); page.click('button.next'); return True
    if typ == 'write':
        page.locator('.task textarea').fill('Igår jag var hemma. Jag tycker att ett stor hus är bra.')
        page.locator('.task .row.end button.primary').click()
        page.wait_for_selector('.fb'); page.locator('.opts .opt').first.click(); return True
    print('unknown task type', typ); return False

def play_session(page, label):
    page.goto(URL + 'play.html'); stats = {}
    t0 = time.time(); seen = []
    while time.time() - t0 < 600:
        page.wait_for_selector('.task, .summary', timeout=15000)
        if page.locator('.summary').count():
            break
        typ = page.locator('.task').first.get_attribute('data-type')
        seen.append(typ)
        if len(seen) in (1, 3) or seen.count(typ) == 1: shot(page, f'{label}_{len(seen):02d}_{typ}')
        before = page.locator('.task').first.element_handle()
        answer_task(page, typ, stats)
        try:
            page.wait_for_function('(el) => !el.isConnected', arg=before, timeout=8000)
        except Exception:
            print('  task did not advance:', typ); shot(page, f'{label}_stuck_{typ}'); break
    shot(page, f'{label}_summary')
    rep = [a == b for a, b in zip(seen, seen[1:])]
    print(f'{label}: {len(seen)} tasks, {len(set(seen))} activity types, repeats-in-a-row: {sum(rep)}')
    print('   ', ' '.join(seen))
    return seen

with sync_playwright() as p:
    kw = {'executable_path': args.chrome} if args.chrome else {}
    b = p.chromium.launch(**kw)
    ctx = b.new_context(viewport={'width': 1000, 'height': 900})
    page = ctx.new_page()
    page.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL); page.evaluate("localStorage.setItem('sv:test', '1')")
    page.goto(URL); page.wait_for_selector('.btn.huge'); shot(page, 'home_new')
    for i in range(args.sessions):
        play_session(page, f's{i + 1}')
        th = page.evaluate("JSON.parse(localStorage.getItem('sv:model')).theta")
        placed = page.evaluate("JSON.parse(localStorage.getItem('sv:model')).placed")
        print(f'   theta={th:.2f} placed={placed}')
    page.goto(URL); page.wait_for_selector('.path'); shot(page, 'home_after')
    page.goto(URL + 'read.html'); page.wait_for_selector('.textcard'); shot(page, 'library')
    fits = page.locator('.fit').all_inner_texts(); print('library fit labels:', {f: fits.count(f) for f in set(fits)})
    page.goto(URL + 'read.html?t=fika-b1'); page.wait_for_selector('.reader')
    page.locator('.reader .w').nth(5).click(); page.wait_for_selector('.pop'); shot(page, 'reader_popup')
    page.keyboard.press('Escape')
    page.locator('.row.end button.primary').click()
    while page.locator('.q .opts:not(:has(button[disabled])) .opt').count():
        page.locator('.q .opts:not(:has(button[disabled])) .opt').first.click()
    page.wait_for_selector('.task textarea'); page.locator('.task textarea').fill('Fikan hjälper eftersom man lär känna kollegorna.')
    page.locator('.task .row.end button.primary').click(); page.wait_for_selector('.task .fb'); shot(page, 'reader_done')
    page.locator('.task .opts .opt').first.click()
    page.goto(URL + 'settings.html'); page.wait_for_selector('.glist'); shot(page, 'settings')
    # Russian UI
    page.evaluate("localStorage.setItem('sv:settings', JSON.stringify({...JSON.parse(localStorage.getItem('sv:settings')||'{}'), ui:'ru', gloss:'ru'}))")
    page.goto(URL); page.wait_for_selector('.path'); shot(page, 'home_ru')
    page.goto(URL + 'play.html?only=reorder&min=3'); page.wait_for_selector('.task'); shot(page, 'ru_reorder')
    b.close()
srv.shutdown()
print('console errors:', len(errors))
for e in errors[:20]: print('  ', e[:300])
sys.exit(1 if errors else 0)
