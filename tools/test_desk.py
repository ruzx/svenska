"""Headless test of desk.html ("Type what you hear" + video): plays site lines by typing, checks auto-continue and
'any key cancels', the translate variant, the word bank, then loads a generated .srt + a small local test video
(made with ffmpeg in /tmp), plays cues, toggles skip, and checks a failing YouTube API is handled gracefully.

    python tools/test_desk.py [--shots /tmp/desk_shots] [--chrome /usr/bin/google-chrome]
"""
import argparse, http.server, json, os, re, socketserver, subprocess, sys, tempfile, threading
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--shots', default='/tmp/desk_shots')
ap.add_argument('--chrome', default='/usr/bin/google-chrome')
args = ap.parse_args()
REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.makedirs(args.shots, exist_ok=True)
MEDIA = tempfile.mkdtemp(prefix='deskmedia_')            # test media stays outside the repo

# ---- test media: 5 cues + a 24 s video with a beep per cue -------------------------------------------------
CUES = [(1.0, 3.2, 'Hej, hur mår du idag?'), (4.0, 6.0, 'Jag har en stor bil.'), (7.0, 7.8, '[musik]'), (8.5, 11.0, 'Vi ska äta middag klockan sex.'),
        (12.0, 14.5, 'Det är mycket kallt ute i dag.'), (15.0, 18.0, 'Kan du hjälpa mig med läxorna?')]
def ts(t): return '%02d:%02d:%02d,%03d' % (t // 3600, t // 60 % 60, int(t) % 60, round((t % 1) * 1000))
srt = os.path.join(MEDIA, 'test.srt')
open(srt, 'w', encoding='utf-8-sig').write('\n\n'.join(f'{i + 1}\n{ts(a)} --> {ts(b)}\n{t}' for i, (a, b, t) in enumerate(CUES)) + '\n')
vid = os.path.join(MEDIA, 'test.mp4')
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=size=320x180:rate=15:duration=24', '-f', 'lavfi', '-i', 'sine=frequency=500:duration=24',
                '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', vid], check=True)

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a, **k): super().__init__(*a, directory=REPO, **k)
    def log_message(s, *a): pass
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H); srv.daemon_threads = True
PORT = srv.server_address[1]; threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{PORT}/'

errors, fails = [], []
def check(cond, msg):
    print(('ok   ' if cond else 'FAIL ') + msg)
    if not cond: fails.append(msg)

def type_line(page, mistakes=0, reveal=False):
    """Plays the current game: first letter of every word, key (dotted) words in full. Returns the line."""
    page.wait_for_selector('.dk-game:not(.done) .dk-w', timeout=15000)
    ans = page.eval_on_selector('.dk-game', 'e => e.dataset.answer')
    words = re.findall(r"[\w]+(?:['’-][\w]+)*", ans)
    modes = page.eval_on_selector_all('.dk-line .dk-w', 'els => els.map(e => e.classList.contains("given") ? "given" : e.classList.contains("kw") ? "key" : "first")')
    assert len(words) == len(modes), (words, modes)
    phys = {'å': '[', 'ö': ';', 'ä': "'"}
    def press(c): page.keyboard.press(phys.get(c.lower(), c.lower()), delay=15)
    if mistakes:
        page.keyboard.press('q' if words[0][0].lower() != 'q' else 'z')           # a wrong first letter
    first = True
    for w, m in zip(words, modes):
        if m == 'given': continue
        if reveal and first: page.keyboard.press('Tab'); first = False; continue
        first = False
        letters = [c for c in w if c.isalnum()] if m == 'key' else [w[0]]
        for c in letters: press(c)
    return ans

with sync_playwright() as pw:
    br = pw.chromium.launch(executable_path=args.chrome, headless=True, args=['--autoplay-policy=no-user-gesture-required', '--no-sandbox'])
    ctx = br.new_context(viewport={'width': 1280, 'height': 860}, accept_downloads=True)
    ctx.add_init_script("try{localStorage.setItem('sv:test','1');localStorage.setItem('sv:desk.cfg',JSON.stringify({phys:true,sound:false,auto:true}));}catch(e){}")
    ctx.route(re.compile(r'https://(www\.)?(youtube|ytimg|google)[^/]*/.*'), lambda r: r.abort())      # external network is blocked
    page = ctx.new_page()
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'youtube' not in m.text.lower() and 'Failed to load resource' not in m.text else None)
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    shot = lambda n: page.screenshot(path=os.path.join(args.shots, n + '.png'))

    # ---------- menu ----------
    page.goto(BASE + 'desk.html'); page.wait_for_selector('#dk-start', timeout=20000); shot('1_menu')
    check(page.locator('header.top .brand').count() == 1, 'header present')

    # ---------- site lines, listen variant ----------
    page.click('#dk-start'); page.wait_for_selector('.dk-game')
    shot('2_game_start')
    a1 = type_line(page)
    page.wait_for_selector('.dk-res', timeout=8000); shot('3_result')
    check(page.locator('.dk-stars .on').count() == 3, 'perfect typing gives 3 stars')
    page.wait_for_function('(a) => document.querySelector(".dk-game") && document.querySelector(".dk-game").dataset.answer !== a', arg=a1, timeout=6000)
    check(True, 'auto-continued to the next line after a good result')
    a2 = type_line(page, mistakes=1)
    page.wait_for_selector('.dk-res', timeout=8000)
    check(page.locator('.dk-stars .on').count() <= 2, 'a wrong letter costs a star')
    page.keyboard.press('x')                                   # any key cancels auto-continue
    page.wait_for_timeout(2600)
    check(page.locator('.dk-res').count() == 1, 'any key cancels auto-continue')
    page.keyboard.press('Space'); page.wait_for_selector('.dk-game:not(.done)')
    a3 = type_line(page, reveal=True)
    page.wait_for_selector('.dk-res', timeout=8000)
    check(page.locator('.dk-final .hint').count() >= 1, 'Tab reveals a word (shown as revealed)')
    n0 = page.locator('.dk-final .banked').count()            # the revealed word was saved automatically
    page.locator('.dk-final span[data-i]:not(.banked)').last.click()
    check(page.locator('.dk-final .banked').count() == n0 + 1 and n0 >= 1, 'trouble words are auto-saved and tapping another word saves it too')
    page.wait_for_timeout(300); shot('4_result_tap')
    page.keyboard.press('Escape'); page.wait_for_timeout(100)
    page.click('.dk-statbar .chip'); page.wait_for_selector('.dk-modal:not([hidden]) .dk-brow'); shot('5_bank')
    check(page.locator('.dk-brow').count() >= 1, 'word bank lists saved words')
    page.keyboard.press('Escape')
    model_n = page.evaluate("() => Object.keys(JSON.parse(localStorage.getItem('sv:model')||'{}').items||{}).filter(k=>k.startsWith('l:')).length")
    check(model_n > 0, f'learner model recorded {model_n} lemma results')
    check(page.evaluate("() => !!localStorage.getItem('sv:desk.lines') && !!localStorage.getItem('sv:desk.stats')"), 'line levels and stats stored')
    page.click('#exit'); page.wait_for_selector('.dk-summary'); shot('6_summary')

    # ---------- translate variant ----------
    page.click('text=' + 'Menu'); page.wait_for_selector('#dk-start')
    page.check('input[name=v][value=translate]'); page.click('#dk-start'); page.wait_for_selector('.dk-game.translate')
    check(len(page.inner_text('.dk-prompt').strip()) > 3, 'translate variant shows the L1 prompt')
    shot('7_translate'); type_line(page); page.wait_for_selector('.dk-res', timeout=8000); shot('8_translate_result')
    page.click('#exit'); page.wait_for_selector('.dk-summary'); page.click('text=Menu'); page.wait_for_selector('#dk-start')

    # ---------- video: local file + .srt ----------
    page.click('.dk-tab:nth-child(2)'); page.wait_for_selector('#dk-load'); shot('9_video_setup')
    page.set_input_files('#dk-vid-file', vid); page.set_input_files('#dk-sub-file', srt); page.click('#dk-load')
    page.wait_for_selector('.dk-cue'); page.wait_for_selector('.dk-game video, video.dk-video')
    check(page.locator('.dk-cue').count() == len(CUES), f'{len(CUES)} cues parsed (BOM + SRT)')
    check(page.locator('.dk-cue.skip').count() == 1, 'auto-skip rule skips the [musik] cue')
    page.wait_for_function("() => document.querySelector('video').currentTime > 1 && document.querySelector('video').paused", timeout=8000)
    t = page.evaluate("() => document.querySelector('video').currentTime")
    paused = page.evaluate("() => document.querySelector('video').paused")
    check(3.0 < t < 4.2 and paused, f'segment played and paused after cue end (t={t:.2f}, paused={paused})')
    shot('10_video_game')
    page.locator('.dk-cue').nth(1).locator('input').uncheck()                   # skip cue 2 manually
    page.keyboard.press('Space')                                              # smart space = replay
    ans = type_line(page); check(ans.startswith('Hej'), 'first cue is played first')
    page.wait_for_selector('.dk-res', timeout=8000)
    page.wait_for_function('() => document.querySelector(".dk-cue.cur") && document.querySelector(".dk-cue.cur").dataset.i !== "0"', timeout=6000)
    cur = int(page.get_attribute('.dk-cue.cur', 'data-i'))
    check(cur == 3, f'auto-continued to the next non-skipped cue (skipping 2 and [musik]); now cue {cur + 1}')
    page.wait_for_selector('.dk-game:not(.done)'); type_line(page); page.wait_for_selector('.dk-res', timeout=8000); shot('11_video_result')
    saved = page.evaluate("() => Object.keys(localStorage).filter(k => k.startsWith('sv:desk.v.')).map(k => JSON.parse(localStorage.getItem(k)))")
    check(len(saved) == 1 and saved[0]['man'].get('1') is True and saved[0]['st'].get('0') is not None, 'video progress saved (skip set, stars)')
    page.click('#dk-off-plus'); check('+0.1' in page.inner_text('.dk-vside'), 'offset adjust works')
    with page.expect_download() as dl: page.click('text=Export progress')
    check(json.load(open(dl.value.path()))['hash'] == saved[0]['hash'], 'progress export JSON')
    page.check('#dk-showtext'); page.wait_for_timeout(200); shot('12_video_texts')
    page.click('#exit'); page.wait_for_selector('#dk-load')

    # ---------- subtitles only + a YouTube link whose API cannot load ----------
    page.fill('#dk-yt-url', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'); page.fill('#dk-sub-text', open(srt, encoding='utf-8-sig').read()); page.click('#dk-load')
    page.wait_for_selector('.dk-game', timeout=20000); page.wait_for_selector('.dk-notice')
    check('YouTube' in page.inner_text('.dk-notice'), 'failed YouTube API shows a friendly notice and falls back to browser voice')
    type_line(page); page.wait_for_selector('.dk-res', timeout=8000); shot('13_youtube_fallback')
    page.click('#exit'); page.wait_for_selector('#dk-load')
    page.fill('#dk-yt-url', 'nonsense'); page.click('#dk-load'); check(page.inner_text('#dk-vid-err') != '', 'bad YouTube URL is rejected')

    # ---------- Russian UI ----------
    page.evaluate("() => localStorage.setItem('sv:settings', JSON.stringify({ui:'ru'}))"); page.goto(BASE + 'desk.html'); page.wait_for_selector('h2')
    check('Печатай' in page.inner_text('h2'), 'Russian UI strings'); shot('14_ru_menu')
    br.close()

check(not errors, 'no console errors' + ('' if not errors else ': ' + '; '.join(errors[:5])))
print('\nFAILED: %d' % len(fails) if fails else '\nall checks passed')
sys.exit(1 if fails else 0)
