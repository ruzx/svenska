"""Headless browser test of the audiobook page. Sounds are tones, so no recordings are needed; the text and the page are the real ones.

    pip install playwright && python -m playwright install chromium       (and ffmpeg)
    python tools/test_book.py [--shots DIR] [--chrome PATH] [--files book.mp3 book.srt … or book.zip]     --files: also open this real book"""
import argparse, http.server, json, os, socketserver, subprocess, tempfile, threading
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser()
for a in ('--shots', '--chrome'): ap.add_argument(a, default='')
ap.add_argument('--files', nargs='*', default=[]); args = ap.parse_args()
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); TMP = tempfile.mkdtemp(prefix='svbook_')
if args.shots: os.makedirs(args.shots, exist_ok=True)
def tone(path, d, *enc): subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', f'sine=frequency=300:duration={d}', *enc, path], check=True)
tone(f'{TMP}/pack.mp3', 1, '-ac', '1', '-ar', '24000', '-b:a', '48k', '-write_xing', '0', '-id3v2_version', '0'); size = os.path.getsize(f'{TMP}/pack.mp3')
books = json.load(open(f'{ROOT}/data/book.json', encoding='utf-8')); c = books[0]['ch'][0]; site = f"[data-ch={c['id']}]"
ids = [f"{p}bk_{c['id']}_{i}" for i in range(len(c['s'])) for p in ('', 'sv@')] + [f"sv@bk_{k}{c['id']}_{i}" for i in range(len(c['q'])) for k in 'qa'] + [f"bk_{c['id']}_p{i}" for i in range(len(c['parts']))] \
    + [p + w[0] for w in c['w'] for p in ('bk_w_', 'sv@bk_w_')] + ['bk_say_' + x for x in 'words again story marks none q'.split()]
EN = json.dumps({'packs': [{'h': 'x', 'b': size}], 'clips': {i: [0, 0, size] for i in ids}}).encode()
# a book of 40 min as 44.1 kHz stereo with a changing bit rate; lines of 2 cues; Latin-1 text; the translation has other times
def st(t): return f'{int(t // 3600):02d}:{int(t // 60 % 60):02d}:{t % 60:06.3f}'.replace('.', ',')
tone(f'{TMP}/min bok.mp3', 2400, '-ac', '2', '-ar', '44100', '-q:a', '9')
# a book with hard lines (even ones: three words the game does not know) and an English voice for them, as my_book.py makes it
tone(f'{TMP}/svår bok.mp3', 60, '-ac', '1', '-ar', '24000', '-b:a', '48k')
hard = [(n * 6 + .5, n * 6 + 4, 'Pojken såg en blorf snirp gnask.' if n % 2 == 0 else 'Pojken såg en katt.') for n in range(10)]
open(f'{TMP}/svår bok.srt', 'w', encoding='utf-8').write('\n'.join(f'{k}\n{st(a)} --> {st(b)}\n{t}\n' for k, (a, b, t) in enumerate(hard, 1)))
open(f'{TMP}/svår bok.en.srt', 'w', encoding='utf-8').write('\n'.join(f'{n + 1}\n{st(a)} --> {st(b)}\nEnglish {n}.\n' for n, (a, b, _) in enumerate(hard)))
tone(f'{TMP}/svår bok.extra.mp3', 12, '-ac', '1', '-ar', '24000', '-b:a', '48k')
open(f'{TMP}/svår bok.extra.srt', 'w', encoding='utf-8').write('\n'.join(f'{k + 1}\n{st(k * 2)} --> {st(k * 2 + 1.5)}\ne{n}\n' for k, n in enumerate(range(0, 10, 2))))
sv = [x for n in range(400) for x in ((n * 6 + .5, n * 6 + 2, 'Pojken såg en gammal'), (n * 6 + 2, n * 6 + 4, f'spegel på väggen.'))]
open(f'{TMP}/min bok.srt', 'w', encoding='latin-1').write('\n'.join(f'{k}\n{st(a)} --> {st(b)}\n{t}\n' for k, (a, b, t) in enumerate(sv, 1)))
open(f'{TMP}/min bok.en.srt', 'w', encoding='utf-8').write('\n'.join(f'{n + 1}\n{st(n * 6 + .3)} --> {st(n * 6 + 4.2)}\nLine {n}: the boy saw an old mirror.\n' for n in range(400)))
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=ROOT, **k)
    def do_GET(self):
        if self.path.split('?')[0].endswith('data/en.json'): self.send_response(200); self.send_header('Content-Length', str(len(EN))); self.end_headers(); self.wfile.write(EN); return
        super().do_GET()
    def translate_path(self, path): q = super().translate_path(path).replace(os.sep, '/'); return f'{TMP}/pack.mp3' if '/audio/' in q else q
    def log_message(self, *a): pass
class Server(socketserver.ThreadingTCPServer): daemon_threads = True; request_queue_size = 64
srv = Server(('127.0.0.1', 0), Handler); URL = f'http://127.0.0.1:{srv.server_address[1]}/'; threading.Thread(target=srv.serve_forever, daemon=True).start()
fails = 0
def check(name, ok, info=''):
    global fails; fails += not ok; print('PASS' if ok else 'FAIL', name, info, flush=True)
with sync_playwright() as p:
    b = p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'], **({'executable_path': args.chrome} if args.chrome else {}))
    g = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True).new_page(); errors = []
    g.on('pageerror', lambda e: errors.append(str(e))); g.on('console', lambda m: m.type in ('error', 'warning') and errors.append(m.text))
    shot = lambda n: args.shots and g.screenshot(path=f'{args.shots}/{n}.png')
    g.goto(URL); g.evaluate("localStorage.setItem('sv:test','1');localStorage.setItem('sv:model',JSON.stringify({v:1,theta:7.4,n:120,placed:true,items:{},log:{},miss:[]}))")
    g.goto(URL); check('tile on the home page', g.locator('a[href="book.html"]').count() > 0)
    g.goto(URL + 'book.html'); g.wait_for_selector(site + ' .go'); shot('start')
    st_ = lambda: g.evaluate("(()=>{const r=bookTest.run,g=r.track.segs[r.i];return {stage:r.stage,phase:g.phase,i:g.i,rate:bookTest.audio.playbackRate,paused:bookTest.audio.paused,t:bookTest.audio.currentTime,over:r.over}})()")
    marks = lambda ch: g.evaluate("(id)=>JSON.parse(localStorage.getItem('sv:model')).book.ch[id].marks", ch)
    jump = lambda phase, i=None, d=1.8: (g.evaluate("([p,i,d])=>{const s=bookTest.run.track.segs.find(x=>x.phase===p&&(i==null||x.i===i));bookTest.audio.currentTime=s.t+Math.min(d,s.end-s.t-0.05)}", [phase, i, d]), g.wait_for_timeout(350))
    press = lambda k: (g.evaluate("(k)=>bookTest.run.media[k]()", k), g.wait_for_timeout(250))
    until = lambda js, ms=20000: g.wait_for_function(js, timeout=ms, polling=100)
    # --- the book of the site
    g.locator(site + ' .go').click(); g.wait_for_selector('.l-card'); g.wait_for_timeout(1500)
    n = g.evaluate("new Set(bookTest.run.track.segs.filter(s=>s.x).map(s=>s.x.id)).size"); check('words before the chapter', 5 <= n <= 8, n)
    w = g.evaluate("bookTest.run.track.segs.find(s=>s.phase==='story').t"); check('  about a minute', 25 < w < 90, round(w)); jump('word'); shot('word')
    jump('story', 5, .7); press('nexttrack'); check('"next" on the headphones marks', len(marks(c['id'])) == 1 and st_()['stage'] == 'story' and not st_()['paused'], marks(c['id'])); shot('story')
    check('  soon after the start of a line it means the line before', marks(c['id']) == [4], marks(c['id']))
    jump('story', 20, .9); press('pause'); check('pause pauses', st_()['paused']); press('play'); check('pause and play at once marks too', len(marks(c['id'])) == 2 and not st_()['paused'], marks(c['id']))
    press('pause'); g.wait_for_timeout(2700); press('play'); check('  a longer pause does not', len(marks(c['id'])) == 2)
    g.click('#exit'); g.wait_for_selector('.summary'); g.locator('.summary .btn.primary').click(); g.locator(site + ' .go-on').click(); g.wait_for_selector('.l-card'); g.wait_for_timeout(700)
    check('goes on at the same line, with the marks', 18 <= (st_()['i'] or 0) <= 22 and g.locator('.b-list li').count() == 2, st_())
    until("performance.now()>0&&bookTest.run.after"); g.evaluate("bookTest.audio.currentTime=bookTest.run.track.dur-0.4"); until("bookTest.run.stage==='after'"); g.wait_for_timeout(1500)
    check('at the end the marked places follow by themselves', not st_()['paused'])
    ph = g.evaluate("bookTest.run.track.segs.filter(s=>s.first||s.phase==='en'&&!s.quiet).map(s=>s.phase+(s.i??''))"); check('  slowly, English; then questions', ph[:4] == ['slow4', 'en4', 'slow19', 'en19'] and ph.count('question') == len(c['q']), ph)
    jump('slow', None, .4); check('  slower', st_()['rate'] == .8, st_()['rate']); jump('en', None, .3); shot('after'); check('  at normal speed again', st_()['rate'] == 1)
    g.evaluate("bookTest.audio.currentTime=bookTest.run.track.dur-0.3"); g.wait_for_selector('.summary'); shot('done')
    plan = g.evaluate("JSON.parse(localStorage.getItem('sv:listen')).sent"); check('marked lines are planned for later days', f"bk_{c['id']}_4" in plan and len(plan) == 7, len(plan))
    g.evaluate("(()=>{const s=JSON.parse(localStorage.getItem('sv:listen'));for(const x of Object.values(s.sent))x.due=1;localStorage.setItem('sv:listen',JSON.stringify(s))})()")
    # Listen brings them back: the test packs have no ordinary sentences, so whatever plays comes from the book
    g.goto(URL + 'listen.html?kind=sentences&min=1'); g.wait_for_selector('#go'); g.click('#go'); g.wait_for_selector('.l-card', timeout=30000); g.wait_for_timeout(1500)
    t = g.locator('.l-sv').inner_text().strip(); check('Listen plays them on a later day', any(s['sv'] == t for s in c['s']), t)
    # --- your own book
    g.goto(URL + 'book.html'); g.wait_for_selector('#files', state='attached'); g.set_input_files('#files', [f'{TMP}/min bok.mp3']); g.wait_for_selector('#said'); check('a missing .srt is explained', '.srt' in g.locator('#said').inner_text(), g.locator('#said').inner_text())
    g.set_input_files('#files', [f'{TMP}/min bok.{e}' for e in ('mp3', 'srt', 'en.srt')]); g.wait_for_selector('[data-book="own-min-bok"]', timeout=30000); shot('own')
    check('own book: opened, long file in parts', g.locator('[data-book="own-min-bok"] .b-chapter').count() == 2, g.locator('#said').inner_text())
    ch = '[data-ch="own-min-bok-2"]'; g.locator(ch + ' .go').click(); g.wait_for_selector('.l-card', timeout=30000); g.wait_for_timeout(500)
    if st_()['stage'] == 'words': g.evaluate("bookTest.audio.currentTime=bookTest.run.track.dur-0.2"); until("bookTest.run.stage==='story'")
    g.wait_for_timeout(900); a = st_(); check('  part 2 starts at its place in the file', 700 < a['t'] < 1500 and not a['paused'], a); jump('story', 7, 2.5); press('nexttrack')
    check('  two subtitle lines are one sentence', g.locator('.b-list li span').first.inner_text() == 'Pojken såg en gammal spegel på väggen.', g.locator('.b-list').inner_text()); shot('own-story')
    until("bookTest.run.after"); g.wait_for_timeout(1500); g.evaluate("bookTest.audio.currentTime=bookTest.run.track.dur-0.6"); until("bookTest.run.stage==='after'"); g.wait_for_timeout(800)
    x = g.evaluate("(()=>{const r=bookTest.run;return r.track.segs.filter(s=>s.phase==='slow'&&!s.quiet).map(s=>[s.i,+(s.end-s.t).toFixed(2)])})()"); check('  the marked place is cut out of the file', x == [[7, 3.77]], x)
    jump('en', None, 1); check('  with the right translation', 'Line' in g.locator('.l-en').inner_text(), g.locator('.l-en').inner_text())
    loud = g.evaluate("(async()=>{const r=bookTest.run;const s=r.track.segs.find(x=>x.phase==='slow');const a=await new OfflineAudioContext(1,1,24000).decodeAudioData(await r.track.blob.arrayBuffer());const d=a.getChannelData(0).subarray((s.t+.2)*24000|0,(s.end-.2)*24000|0);return Math.sqrt(d.reduce((p,q)=>p+q*q,0)/d.length)})()"); check('  and it has sound', loud > .02, round(loud, 3))
    g.evaluate("bookTest.audio.currentTime=bookTest.run.track.dur-0.3"); g.wait_for_selector('.summary')
    g.evaluate("(()=>{const s=JSON.parse(localStorage.getItem('sv:listen'));for(const x of Object.values(s.sent))x.due=1;localStorage.setItem('sv:listen',JSON.stringify(s))})()")
    g.reload(); g.wait_for_selector(ch + ' .review'); g.locator(ch + ' .review').click(); g.wait_for_selector('.l-card', timeout=30000); g.wait_for_timeout(1200); check('  review on a later day', st_()['stage'] == 'review'); shot('review'); g.click('#exit'); g.wait_for_selector('.summary')
    # --- a real book
    if args.files:
        g.locator('.summary .btn.primary').click(); g.set_input_files('#files', args.files); g.wait_for_selector('#said', timeout=30000); check('real book opened', '✓' in g.locator('#said').inner_text(), g.locator('#said').inner_text())
        r = g.locator('[data-book]').first; shot('real'); r.locator('.go').first.click(); g.wait_for_selector('.l-card', timeout=60000); g.wait_for_timeout(1500); print('   ', st_(), g.locator('.l-sv').inner_text()); shot('real-words')
        if st_()['stage'] == 'words': print('    words:', g.evaluate("[...new Set(bookTest.run.track.segs.filter(s=>s.x).map(s=>s.x.l))].join(', ')+' · '+Math.round(bookTest.run.track.dur)+' s'")); g.evaluate("bookTest.audio.currentTime=bookTest.run.track.dur-0.2"); until("bookTest.run.stage==='story'")
        jump('story', 12, 2); press('nexttrack'); shot('real-story'); until("bookTest.run.after"); g.wait_for_timeout(2500); g.evaluate("bookTest.audio.currentTime=bookTest.run.track.dur-0.3"); until("bookTest.run.stage==='after'"); g.wait_for_timeout(800)
        ph = g.evaluate("bookTest.run.track.segs.filter(s=>!s.quiet).map(s=>s.phase+(s.i??''))"); check('  after it: English voice and questions', any(x.startswith('en') for x in ph) and 'question' in ph, ph); jump('en', None, .5); shot('real-after')
    # --- English during the story
    g.goto(URL + 'book.html'); g.wait_for_selector('#files', state='attached'); g.select_option('select[name=help]', '3'); g.select_option('select[name=enSpeed]', '1.3')
    g.set_input_files('#files', [f'{TMP}/svår bok.{e}' for e in ('mp3', 'srt', 'en.srt', 'extra.mp3', 'extra.srt')]); g.wait_for_selector('[data-book="own-svår-bok"]', timeout=30000)
    hb = '[data-book="own-svår-bok"]'
    def open_hard():
        g.locator(hb + ' .go').click(); g.wait_for_selector('.l-card', timeout=30000); g.wait_for_timeout(500)
        if st_()['stage'] == 'words': g.evaluate("bookTest.audio.currentTime=bookTest.run.track.dur-0.2"); until("bookTest.run.stage==='story'")
        g.wait_for_timeout(400)
    open_hard(); hl = g.evaluate("[...bookTest.run.help].sort((a,b)=>a-b)"); check('help: the hard lines are found', hl == [0, 2, 4, 6, 8] and g.locator('#helpN').count() == 1, hl)
    seg = lambda: g.evaluate("(()=>{const r=bookTest.run;const g=r.track.segs.find(x=>bookTest.audio.currentTime<x.end)||{};return {ph:g.phase,i:g.i,own:!!r.track.own,paused:bookTest.audio.paused,rate:+bookTest.audio.playbackRate.toFixed(2),label:document.querySelector('.l-phase').textContent,en:document.querySelector('.l-en').textContent}})()")
    order = g.evaluate("bookTest.run.track.segs.filter(s=>!s.quiet).map(s=>s.phase[0]+s.i).join(' ')")
    check('  your file with English clips: one track, English after each hard line', seg()['own'] is False and order.startswith('s0 h0 s1 s2 h2 s3') and 'h1 ' not in order, order[:40])
    hs = g.evaluate("bookTest.run.track.segs.find(s=>s.phase==='help'&&s.i===2&&!s.quiet).t")
    g.evaluate(f"bookTest.audio.currentTime={hs}+0.2"); g.wait_for_timeout(700); x = seg(); shot('help')
    check('  during the English: shown, at the English speed, the story does not stop', x['ph'] == 'help' and x['i'] == 2 and not x['paused'] and 'English 2' in x['en'] and x['rate'] == 1.3, x)
    press('nexttrack'); check('  "next" during the English marks that line', 2 in marks('own-svår-bok-1'), marks('own-svår-bok-1'))
    g.wait_for_timeout(300); g.evaluate("bookTest.run.back()"); g.wait_for_timeout(500); x = seg(); check('  "previous" repeats the line (then its English again)', x['ph'] == 'story' and x['i'] == 2 and x['rate'] == 1, x)
    g.click('#exit'); g.wait_for_selector('.summary'); g.locator('.summary .btn.primary').click()
    g.wait_for_selector(hb); g.select_option('select[name=helpAt]', 'before'); g.locator(hb + ' .go').click(); g.wait_for_selector('.l-card', timeout=30000); g.wait_for_timeout(500)
    if st_()['stage'] == 'words': g.evaluate("bookTest.audio.currentTime=bookTest.run.track.dur-0.2"); until("bookTest.run.stage==='story'")
    order = g.evaluate("bookTest.run.track.segs.filter(s=>!s.quiet).map(s=>s.phase[0]+s.i).join(' ')"); check('  "before": the English comes before the line (the first line too)', order.startswith('h0 s0 s1 h2 s2'), order[:40])
    side = lambda: g.evaluate("(()=>{const r=bookTest.run;return {side:r.side&&r.side.i,main:bookTest.audio.paused,aside:!bookTest.aside.paused,t:+bookTest.audio.currentTime.toFixed(2),ph:document.querySelector('.l-phase').textContent,en:document.querySelector('.l-en').textContent}})()")
    g.click('#exit'); g.wait_for_selector('.summary'); g.locator('.summary .btn.primary').click(); g.wait_for_selector(hb); r = g.locator(hb + ' > .link'); r.click(); r.click(); g.wait_for_timeout(600)
    g.select_option('select[name=helpAt]', 'after'); g.set_input_files('#files', [f'{TMP}/svår bok.{e}' for e in ('mp3', 'srt', 'en.srt')]); g.wait_for_selector(hb, timeout=30000); open_hard()
    g.evaluate("bookTest.audio.currentTime=12.5+3.2"); until("bookTest.run.helped.has(2)", 5000); until("!bookTest.run.side&&!bookTest.audio.paused", 12000)
    check('  without an English voice file: the browser voice (or nothing), then the story goes on', 15.9 <= side()['t'] < 18, side())
    g.click('#exit'); g.wait_for_selector('.summary'); g.locator('.summary .btn.primary').click(); g.wait_for_selector(hb); r = g.locator(hb + ' > .link'); r.click(); r.click(); g.wait_for_timeout(600)
    # the book of the site: the English clips go into the track
    g.select_option('select[name=help]', '2'); g.select_option('select[name=helpAt]', 'after'); g.locator(site + ' .go').click(); g.wait_for_selector('.l-card'); g.wait_for_timeout(1500)
    ph = g.evaluate("bookTest.run.track.segs.filter(s=>s.phase==='story'||s.phase==='help'&&!s.quiet).map(s=>s.phase[0]+s.i)")
    hs = [p for p in ph if p[0] == 'h']; check('  site book: English clips after the hard lines', hs and all(ph[ph.index(p) - 1] == 's' + p[1:] for p in hs), f'{len(hs)} of {ph.count("s" + "") or len([p for p in ph if p[0]=="s"])}')
    g.click('#exit'); g.wait_for_selector('.summary'); g.locator('.summary .btn.primary').click(); g.wait_for_selector(site); g.select_option('select[name=help]', '0')
    # --- reading mode
    g.locator(site + ' .read').first.click(); g.wait_for_selector('.rd-s'); n = g.locator('.rd-s').count(); shot('read')
    g.select_option('select[name=readEn]', 'all'); g.wait_for_timeout(200); ne = g.locator('.rd-en').count()
    g.select_option('select[name=readEn]', 'off'); g.locator('.rd-s').nth(2).locator('.rd-b', has_text='EN').click(); g.wait_for_timeout(200)
    check('reading: every line, English for all or for one line', n > 10 and ne > n * 0.8 and g.locator('.rd-en').count() == 1, (n, ne))
    g.locator('.rd-s').nth(3).locator('.rd-b', has_text='▶').click(); g.wait_for_selector('.rd-s.now', timeout=30000); g.wait_for_timeout(2500)
    x = g.evaluate("[document.querySelector('.rd-s.now').dataset.i, document.querySelector('#readPlay').textContent]"); shot('read-play')
    check('  ▶ reads aloud from that line, the line is marked', int(x[0]) >= 3 and '⏸' in x[1], x)
    g.evaluate("document.querySelectorAll('.rd-s')[3].querySelector('.rd-b:last-child').click()"); g.wait_for_timeout(300); g.click('#readPlayer'); g.wait_for_selector('.l-card', timeout=30000); g.wait_for_timeout(1200)
    x = g.evaluate("(()=>{const r=bookTest.run;const g=r.track.segs.find(x=>bookTest.audio.currentTime<x.end)||{};return [r.stage,g.i]})()")
    check('  🎧 opens the player at that line', x == ['story', 3], x); g.click('#exit'); g.wait_for_selector('.summary'); g.locator('.summary .btn.primary').click(); g.wait_for_selector(site)
    g.goto(URL + 'book.html'); g.wait_for_selector('[data-book="own-min-bok"]'); r = g.locator('[data-book="own-min-bok"] > .link'); r.click(); r.click(); g.wait_for_timeout(600); check('own book removed', g.locator('[data-book="own-min-bok"]').count() == 0)
    # --- a list of known words (settings): known lemmas and other forms
    open(f'{TMP}/known.csv', 'w', encoding='utf-8').write('Morph-Lemma,Morph-Inflection\nbil,bilen\nblorf,blorf\nhello,hello\n')
    g.on('dialog', lambda d: d.accept()); g.goto(URL + 'settings.html'); g.wait_for_selector('#knownFile', state='attached'); g.set_input_files('#knownFile', f'{TMP}/known.csv'); g.wait_for_timeout(800)
    k = g.locator('#knownInfo').inner_text(); check('known words: imported', '1 words of the game' in k and '4 forms' in k, k)
    x = g.evaluate("(async()=>{const {loadData}=await import('./js/core/data.js');const M=await import('./js/core/model.js');const tr=await import('./js/book/tracks.js');const own=await import('./js/book/own.js');const D=await loadData();const s={sv:'Pojken såg en blorf snirp gnask.'};s.tk=own.tokens(D,s.sv);return [M.pKnown(D,'l:bil_n'),tr.newWords(D,s)]})()")
    check('  a known lemma is known, a known form is not new', x[0] >= 0.9 and x[1] == 2, x)
    g.click('#knownRemove'); g.wait_for_timeout(400); check('  and the list can be removed', g.locator('#knownRemove').count() == 0)
    check('no errors', not errors, errors[:4]); b.close()
print('ALL PASSED' if not fails else f'{fails} FAILED'); raise SystemExit(bool(fails))
