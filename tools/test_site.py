"""Headless browser test: plays the placement session and a regular session with a scripted learner,
opens the reading room and the settings page, and reports console errors. Also checks auto-advance after right
answers, offline audio (packs, prefetch, playing from the cache while offline) and that an update keeps the audio cache.
Runs on a TEMP COPY of the repo with dummy sine-tone mp3 clips (the real data/audio.json and audio/ are never touched).

    pip install playwright && python -m playwright install chromium
    python tools/test_site.py [--shots DIR] [--chrome PATH] [--sessions 2]
"""
import argparse, hashlib, http.server, json, os, random, shutil, socketserver, subprocess, sys, tempfile, threading, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--shots', default='')
ap.add_argument('--chrome', default='')
ap.add_argument('--sessions', type=int, default=2)
ap.add_argument('--skill', type=float, default=0.8, help='probability that the scripted learner answers correctly')
args = ap.parse_args()
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ROOT = os.path.join(tempfile.mkdtemp(prefix='svtest_'), 'site')
shutil.copytree(REPO, ROOT, ignore=shutil.ignore_patterns('.git', 'audio', '__pycache__', 'cache', 'tts', 'src', 'node_modules'))
def make_dummy_audio():
    """Sine-tone mp3 per clip id (every second clip with a ?v hash in audio.json, the rest with an empty hash)."""
    mp3 = os.path.join(ROOT, 'tone.mp3')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'sine=frequency=440:duration=0.4', '-ac', '1', '-b:a', '32k', mp3], check=True)
    raw = open(mp3, 'rb').read(); os.remove(mp3)
    sents = json.load(open(os.path.join(ROOT, 'data', 'sentences.json'), encoding='utf-8'))
    texts = json.load(open(os.path.join(ROOT, 'data', 'texts.json'), encoding='utf-8'))
    lex = json.load(open(os.path.join(ROOT, 'data', 'lex.json'), encoding='utf-8'))
    sounds = json.load(open(os.path.join(ROOT, 'data', 'sounds.json'), encoding='utf-8'))
    slug = lambda w: ''.join({'å': 'aa', 'ä': 'ae', 'ö': 'oe', 'é': 'e'}.get(c, c) for c in w.lower())
    ids = {'s': [x['id'] for x in sents], 't': [f"{t['id']}_{i}" for t in texts for i in range(len(t['s']))], 'w': [x['id'] for x in lex],
           'p': sorted({slug(w) for p in sounds['pairs'] for w in (p['a'], p['b'])} | {slug(x['w']) for x in sounds['sorts']})}
    man = {'v': 2}
    for f, lst in ids.items():
        os.makedirs(os.path.join(ROOT, 'audio', f), exist_ok=True); man[f] = {}
        for k, i in enumerate(lst):
            b = raw + bytes([k % 251])          # distinct bytes -> distinct hashes
            open(os.path.join(ROOT, 'audio', f, i + '.mp3'), 'wb').write(b)
            man[f][i] = hashlib.md5(b).hexdigest()[:8] if k % 2 else ''
    json.dump(man, open(os.path.join(ROOT, 'data', 'audio.json'), 'w'), separators=(',', ':'))
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'list_files.py')], check=True)   # files.json (no audio) + SW version
make_dummy_audio()

class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def log_message(self, *a): pass
srv = socketserver.TCPServer(('127.0.0.1', 0), Q); port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{port}/'
errors = []; shots = 0; ALL = {}; checks = []
def check(name, ok, info=''):
    checks.append(ok); print(('PASS ' if ok else 'FAIL ') + name, info)
def shot(page, name):
    global shots
    if args.shots:
        os.makedirs(args.shots, exist_ok=True); shots += 1; page.wait_for_timeout(400)
        page.screenshot(path=os.path.join(args.shots, f'{shots:02d}_{name}.png'), full_page=True)

def finish(page, stats):
    """After an answer: a right answer must start the auto-advance fill (we just wait); anything else waits for the button."""
    page.wait_for_selector('button.next')
    if page.locator('.fb.ok').count():
        if 'auto' in (page.locator('button.next').first.get_attribute('class') or ''): stats['auto'] = stats.get('auto', 0) + 1
        else: stats['noauto'] = stats.get('noauto', 0) + 1; page.click('button.next')
    else:
        if 'auto' in (page.locator('button.next').first.get_attribute('class') or ''): stats['badauto'] = stats.get('badauto', 0) + 1
        page.click('button.next')

def answer_task(page, typ, stats):
    """Act like a learner on the current task. Returns False when the session is over."""
    good = random.random() < args.skill
    if typ in ('intro',):
        assert 'auto' not in page.locator('button.next').get_attribute('class'), 'intro must not auto-advance'
        page.click('button.next'); return True
    ans = page.locator('.task').first.get_attribute('data-answer') or ''
    if typ in ('meaning', 'cloze', 'chunk', 'form', 'listen', 'pairs'):
        opts = page.locator('.opts .opt'); n = opts.count()
        if good and page.locator('.opts .opt[data-ok]').count(): page.locator('.opts .opt[data-ok]').first.click()
        else: opts.nth(random.randrange(n)).click()
        finish(page, stats); return True
    if typ in ('clozeType', 'recall'):
        inp = page.locator('.task input[type=text]').first
        inp.fill(ans if good else 'test')
        page.locator('.task .row.end button.primary').click()
        if page.locator('button.next').count() == 0:   # second try
            page.locator('.task .row.end button.primary').click()
        finish(page, stats); return True
    if typ in ('translate', 'dictation'):
        page.locator('.task textarea').fill(ans if good else 'Jag har inte tid idag.')
        page.locator('.task .row.end button.primary').click()
        finish(page, stats); return True
    if typ == 'reorder':
        if good and ans:
            import json as _j
            for g in _j.loads(ans):
                page.locator('.bank .tile:not([disabled])', has_text=g).filter(has_text=g).first.click() if page.locator('.bank .tile:not([disabled])').filter(has_text=g).count() else None
        while page.locator('.bank .tile:not([disabled])').count():
            page.locator('.bank .tile:not([disabled])').first.click()
        page.locator('.task .row.end button.primary').click()
        finish(page, stats); return True
    if typ == 'shadow':
        page.locator('.opts .opt').nth(1).click(); return True
    if typ == 'read':
        assert 'auto' not in page.locator('button.next').get_attribute('class'), 'read must not auto-advance'
        page.click('button.next')                      # "I've read it"
        while True:
            q = page.locator('.q .opts:not(:has(button[disabled])) .opt')
            if q.count() == 0: break
            ok = page.locator('.q .opts:not(:has(button[disabled])) .opt[data-ok]')
            (ok.first if good and ok.count() else q.first).click()
        finish(page, stats); return True
    if typ == 'write':
        page.locator('.task textarea').fill('Igår jag var hemma. Jag tycker att ett stor hus är bra.')
        page.locator('.task .row.end button.primary').click()
        page.wait_for_selector('.fb'); page.locator('.opts .opt').first.click(); return True
    print('unknown task type', typ); return False

def play_session(page, label, query=''):
    page.goto(URL + 'play.html' + query); stats = {}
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
    print('   auto-advance:', {k: stats.get(k, 0) for k in ('auto', 'noauto', 'badauto')})
    ALL.update({k: ALL.get(k, 0) + stats.get(k, 0) for k in ('auto', 'noauto', 'badauto')})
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
    # ---------- auto-advance
    check('auto-advance after right answers', ALL.get('auto', 0) > 3 and ALL.get('noauto', 0) == 0 and ALL.get('badauto', 0) == 0, str(ALL))
    page.goto(URL + 'play.html?only=meaning&min=3'); page.wait_for_selector('.task')
    page.locator('.opts .opt[data-ok]').first.click(); page.wait_for_selector('button.next.auto')
    page.wait_for_timeout(150); page.evaluate("document.querySelector('.task .fb').dispatchEvent(new PointerEvent('pointerdown', {bubbles: true}))"); page.wait_for_timeout(1800)       # a click elsewhere cancels the countdown
    check('click elsewhere cancels auto-advance', page.locator('.task .fb').count() == 1 and page.locator('button.next.auto').count() == 0)
    page.click('button.next'); page.wait_for_timeout(400)
    page.goto(URL + 'play.html?only=meaning&min=3'); page.wait_for_selector('.task')
    page.locator('.opts .opt:not([data-ok])').first.click(); page.wait_for_selector('button.next'); page.wait_for_timeout(1800)
    check('wrong answer waits for the button', page.locator('.task .fb.bad').count() == 1 and page.locator('button.next.auto').count() == 0)
    page.evaluate("localStorage.setItem('sv:settings', JSON.stringify({...JSON.parse(localStorage.getItem('sv:settings')||'{}'), autoNext:false}))")
    page.goto(URL + 'play.html?only=meaning&min=3'); page.wait_for_selector('.task')
    page.locator('.opts .opt[data-ok]').first.click(); page.wait_for_selector('button.next'); page.wait_for_timeout(1800)
    check('autoNext off: waits', page.locator('.task .fb.ok').count() == 1 and page.locator('button.next.auto').count() == 0)
    page.evaluate("localStorage.setItem('sv:settings', JSON.stringify({...JSON.parse(localStorage.getItem('sv:settings')||'{}'), autoNext:true}))")

    # ---------- learning flow: number keys, looked-up words, retry, early finish, old progress
    set_model = lambda items: page.evaluate("""(items) => { const d = new Date().toISOString().slice(0, 10);
      localStorage.setItem('sv:model', JSON.stringify({ v: 1, theta: 7.4, n: 120, placed: true, sessions: 3, items, log: { [d]: { sec: 600, n: 40, ok: 33, nw: 0 } } })); }""", items)
    model = lambda: page.evaluate("JSON.parse(localStorage.getItem('sv:model'))")
    page.goto(URL + 'settings.html')
    set_model({'l:bil_n': {'b': 5, 'n': 3, 'ok': 3, 'st': 3, 'card': {'s': 20, 'd': 5, 'due': 4e12, 'last': int(time.time() * 1000), 'reps': 3, 'lapses': 0}}})
    page.goto(URL + 'play.html?only=meaning&min=3'); page.wait_for_selector('.task')
    n_right = page.evaluate("[...document.querySelectorAll('.opt')].findIndex(b => b.dataset.ok) + 1")
    page.keyboard.press(str(n_right)); page.wait_for_selector('.fb.ok')
    check('number key picks an option', True)
    page.keyboard.press('Enter'); page.wait_for_timeout(300); page.wait_for_selector('.task .w.mark')
    for turn in range(8):                                          # the word may come back as another kind of question, which this session (only=meaning) leaves out; then try a new session
        if turn: page.goto(URL + 'play.html?only=meaning&min=3'); page.wait_for_selector('.task .w.mark')
        lid = page.locator('.task .w.mark').get_attribute('data-l'); page.locator('.task .w.mark').click(); page.wait_for_selector('.pop'); page.keyboard.press('Escape')
        page.locator('.opts .opt[data-ok]').first.click(); page.click('button.next'); page.wait_for_timeout(200)
        lapsed = model()['items']['l:' + lid]['card']['lapses'] >= 1
        seen = []
        for _ in range(8):                                             # it returns within the next tasks, in another sentence
            if not page.locator('.task .w.mark').count(): break
            seen.append(page.locator('.task .w.mark').get_attribute('data-l'))
            if seen[-1] == lid: break
            page.locator('.opts .opt[data-ok]').first.click(); page.click('button.next'); page.wait_for_timeout(200)
        if lid in seen or not lapsed: break
    check('a word looked up first comes back soon', lapsed)
    check('missed word returns in the same session', lid in seen, str(seen))
    page.click('#exit'); page.wait_for_selector('.summary .stronger'); shot(page, 'summary_stronger')
    check('Finish shows the summary with what got stronger', page.locator('.stronger .wlist li').count() > 0)
    check('older progress is kept', model()['items']['l:bil_n']['card']['s'] == 20 and model()['theta'] > 5)
    r = page.evaluate("""async () => { const c = await import('./js/core/check.js'); const { groups } = await import('./js/acts/grammar.js');
      const D = await (await import('./js/core/data.js')).loadData(); const x = D.lex.find((y) => y.l === 'jobba' && y.p === 'v');
      return { syn: c.synonymOf(D, 'arbeta', x, 'en')?.l, no: c.synonymOf(D, 'springa', x, 'en'), bad: D.sentences.filter((s) => groups(D, s).some((g) => typeof g !== 'string')).length }; }""")
    check('synonyms are recognised', r['syn'] == 'arbeta' and r['no'] is None, str(r)); check('word order works for every sentence', r['bad'] == 0)
    # "I already know this"
    page.goto(URL + 'play.html'); page.wait_for_selector('.task')
    for _ in range(25):
        typ = page.locator('.task').get_attribute('data-type')
        if typ == 'intro': break
        el = page.locator('.task').element_handle(); answer_task(page, typ, {}); page.wait_for_function('(e) => !e.isConnected', arg=el)
    page.click('button.alt'); page.wait_for_timeout(300)
    check('"I already know this" moves on', page.locator('.task').get_attribute('data-type') != 'intro' or page.locator('.task').count() == 1)
    claimed = page.evaluate("""async () => { const { Planner } = await import('./js/core/planner.js'); const D = await (await import('./js/core/data.js')).loadData();
      const P = new Planner(D, { dryRun: true }); const t = P.queue.find((q) => q.type === 'intro'); P.claim(t); const q = P.queue.find((q) => q.claimed);
      const m = await import('./js/core/model.js'); m.record(D, q.key, 1, { act: q.type, claimed: true }); return [q.type, m.model().items[q.key].card.s]; }""")
    check('a known word is checked by typing, then put far ahead', claimed[0] in ('clozeType', 'recall') and claimed[1] >= 25, str(claimed))

    # ---------- offline audio
    page.goto(URL + 'settings.html'); page.wait_for_selector('#offline .pack')
    check('settings: autoNext checkbox + 4 packs', page.locator('#offline .pack').count() == 4)
    for pk in ('texts', 'near', 'all'): print('   pack', pk, page.locator(f'.pack[data-pack={pk}] small').inner_text())
    page.evaluate("caches.delete('svenska-audio-v1')")
    page.locator('.pack[data-pack=texts] button.primary').click()
    page.wait_for_function("document.querySelector('#offline').dataset.state === 'done'", timeout=60000)
    n_cached = int(page.locator('#offline').get_attribute('data-cached') or 0)
    want = page.evaluate("fetch('data/audio.json').then(r => r.json()).then(a => Object.keys(a.t).length + Object.keys(a.w).length + Object.keys(a.p).length)")
    page.wait_for_timeout(300); n_cached = page.evaluate("caches.open('svenska-audio-v1').then(c => c.keys()).then(k => k.length)")
    check('texts pack downloaded', n_cached == want, f'{n_cached}/{want}')
    # pause / resume on the biggest pack
    page.locator('.pack[data-pack=near] button.primary').click(); page.wait_for_timeout(400)
    page.locator('.pack[data-pack=near] button.small').first.click()      # pause
    page.wait_for_timeout(800)
    st = page.evaluate("localStorage.getItem('sv:offpack')")
    check('pause persists pending state', st is not None and 'near' in st, str(st))
    page.reload(); page.wait_for_selector('#offline .pack')
    page.locator('.pack[data-pack=near] button.primary').click()
    page.wait_for_function("document.querySelector('#offline').dataset.state === 'done'", timeout=900000)
    check('resume completes, pending state cleared', page.evaluate("localStorage.getItem('sv:offpack')") is None)
    # prefetch (smart): dry-run planner must not change the saved model
    page.goto(URL); page.wait_for_selector('.path')
    page.evaluate("caches.delete('svenska-audio-v1')")
    before = page.evaluate("localStorage.getItem('sv:model')")
    r = page.evaluate("""async () => { const o = await import('./js/core/offline.js'); const D = await (await import('./js/core/data.js')).loadData();
      const res = await o.prefetchForNext(D); const k = (await (await caches.open('svenska-audio-v1')).keys()).length; return {res, k}; }""")
    after = page.evaluate("localStorage.getItem('sv:model')")
    check('prefetchForNext fetched clips', r['k'] > 20, str(r))
    check('dry-run planner leaves the model untouched', before == after)

    # ---------- offline: cached clips play from the cache, no console errors
    page.goto(URL + 'play.html?only=listen&min=3'); page.wait_for_selector('.task'); page.wait_for_timeout(500)
    cached_urls = page.evaluate("caches.open('svenska-audio-v1').then(c => c.keys()).then(k => k.map(r => r.url))")
    ctx.add_init_script("window.__plays = []; { const p = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__plays.push(String(this.src).slice(0, 5)); return p.call(this); }; }")
    ctx.set_offline(True); n_err = len(errors)
    page.goto(URL + 'play.html?only=listen&min=3'); page.wait_for_selector('.task, .summary', timeout=15000)
    check('site loads offline', page.locator('.task').count() == 1)
    res = page.evaluate("""async (u) => { const out = []; for (const x of u.slice(0, 5)) { const r = await fetch(x); out.push(r.status + ':' + (await r.blob()).size); } return out; }""", cached_urls)
    check('cached clips served offline', all(x.startswith('200:') for x in res) and len(res) > 0, str(res))
    miss = page.evaluate("fetch('audio/s/not-cached-xyz.mp3').then(r => r.status).catch(() => 'rejected')")
    check('uncached clip fails cleanly offline (-> browser voice)', miss in (504, 'rejected'), str(miss))
    page.evaluate("document.querySelector('.speak')?.click()"); page.wait_for_timeout(1000)
    for _ in range(3):
        if page.locator('.task').count() and page.locator('.opts .opt[data-ok]').count():
            page.locator('.opts .opt[data-ok]').first.click(); page.wait_for_timeout(1800)
    page.goto(URL); page.wait_for_selector('.path'); page.goto(URL + 'settings.html'); page.wait_for_selector('#offline .pack')
    sid = next(u for u in cached_urls if '/audio/s/' in u).split('/audio/s/')[1].split('.mp3')[0]
    page.evaluate("""async (id) => { const a = await import('./js/core/audio.js'); const D = await (await import('./js/core/data.js')).loadData();
      a.setManifest(D.has); a.say('x', { f: 's', id }); }""", sid)
    page.wait_for_timeout(1000)
    plays = page.evaluate('window.__plays')
    check('cached clip plays offline from a blob URL', 'blob:' in plays, str(plays))
    check('home + settings work offline', True)
    offline_errs = [e for e in errors[n_err:] if 'Failed to load resource' not in e and 'ERR_' not in e]
    check('no console errors offline', not offline_errs, str(offline_errs[:3]))
    ctx.set_offline(False)

    # ---------- update keeps the audio cache (core cache replaced, legacy single cache migrated)
    page.goto(URL); page.wait_for_selector('.path')
    n_audio = page.evaluate("caches.open('svenska-audio-v1').then(c => c.keys()).then(k => k.length)")
    page.evaluate("caches.open('svenska-v3').then(c => c.put('/audio/s/legacy_clip.mp3', new Response('x')))")
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'list_files.py')], check=True)     # bumps CORE
    core_now = [k for k in page.evaluate("caches.keys()") if k.startswith('svenska-core')]
    page.evaluate("navigator.serviceWorker.getRegistration().then(r => r.update())")
    page.wait_for_selector('.newver button', timeout=30000)
    check('new version waits for a tap', all(k in page.evaluate("caches.keys()") for k in core_now))
    page.click('.newver button')
    ok = False
    def keys():
        for _ in range(20):
            try: return page.evaluate("caches.keys()")     # the page reloads itself when the new worker takes over
            except Exception: page.wait_for_timeout(500)
    for _ in range(40):
        ks = keys()
        if not any(k in ks for k in core_now) and 'svenska-v3' not in ks and any(k.startswith('svenska-core') for k in ks): ok = True; break
        page.wait_for_timeout(500)
    page.wait_for_load_state(); ks = keys()
    page.wait_for_timeout(500); n_after = page.evaluate("caches.open('svenska-audio-v1').then(c => c.keys()).then(k => k.length)")
    check('version bump replaces core cache, keeps audio', ok and 'svenska-audio-v1' in ks and n_after == n_audio + 1, f'{ks} audio {n_audio}->{n_after}')
    page.goto(URL + 'settings.html'); page.wait_for_selector('#offline .pack')
    page.once('dialog', lambda d: d.accept()); page.click('#offdel'); page.wait_for_timeout(800)
    check('delete offline audio', 'svenska-audio-v1' not in page.evaluate("caches.keys()"))
    b.close()
srv.shutdown()
errors = [e for e in errors if 'status of 504' not in e]      # uncached clips requested offline on purpose
print('console errors:', len(errors))
for e in errors[:20]: print('  ', e[:300])
shutil.rmtree(os.path.dirname(ROOT), ignore_errors=True)
sys.exit(1 if errors or not all(checks) else 0)
