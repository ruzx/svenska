"""The last step of svenska, done by the PC alone: records what is still missing, checks everything, sets the version, tests the pages and
writes one plain line: ready to push, or what is missing.

    double-click tools\\tts\\6_record_and_finish.bat       also after a restart of the PC: it goes on where it stopped

5_new_audio.bat starts it by itself when it ends, so nobody has to remember it. It works in the background; the window may be closed.
Result: tools\\tts\\new_audio_report.READY.txt (opens at the end). Details: work\\finish.log. Nothing is published.
    --start   start in the background and return        --check   only look: checks and tests, changes nothing (report: ...rehearsal.txt)"""
import ctypes, glob, hashlib, json, os, re, shutil, subprocess, sys, time, zipfile
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); TOOLS = os.path.join(ROOT, 'tools'); WORK = os.path.join(HERE, 'work')
CHECK = '--check' in sys.argv; NT = os.name == 'nt'; NOWIN = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
REPORT = os.path.join(HERE, 'new_audio_report.' + ('rehearsal' if CHECK else 'READY') + '.txt'); os.makedirs(WORK, exist_ok=True)

def start():
    """runs this program on its own, so that it goes on when the window (or Claude) that started it is closed"""
    cmd = [sys.executable, os.path.abspath(__file__)]; std = dict(cwd=ROOT, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    if not NT: subprocess.Popen(cmd, start_new_session=True, **std); return
    for flags in (NOWIN | 0x200 | 0x01000000, NOWIN | 0x200):              # 0x01000000: leave the job of the starting program, where that is allowed
        try: subprocess.Popen(cmd, creationflags=flags, **std); return
        except OSError: pass
if '--start' in sys.argv:
    start(); print(f'It works in the background now. You may close this window.\nWhen it is done, this file opens: {REPORT}'); sys.exit(0)

lock = open(os.path.join(WORK, 'finish.check.lock' if CHECK else 'finish.lock'), 'a+')
try:
    if NT: import msvcrt; lock.seek(0); msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
    else: import fcntl; fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
except OSError: sys.exit(0)                                                 # it is already running
log = open(os.path.join(WORK, 'finish.log'), 'a', encoding='utf-8', buffering=1)
def say(t): log.write(time.strftime('%Y-%m-%d %H:%M  ') + t + '\n')
def write(first, more=()):
    with open(REPORT + '.new', 'w', encoding='utf-8-sig') as f: f.write('\n'.join([first, time.strftime('(%Y-%m-%d %H:%M)'), '', *more]) + '\n')
    os.replace(REPORT + '.new', REPORT)
if NT: ctypes.windll.kernel32.SetThreadExecutionState(ctypes.c_uint(0x80000001))      # the PC stays awake until this program ends
load = lambda *p: json.load(open(os.path.join(ROOT, *p), encoding='utf-8'))
md5 = lambda p: hashlib.md5(open(p, 'rb').read()).hexdigest()[:8]

# ------------------------------------------------------------------ 1. recording
def busy():
    if not NT: return subprocess.run(['pgrep', '-f', r'^\S*python\S* .*(new_audio|run_all)\.py'], capture_output=True).returncode == 0
    r = subprocess.run(['powershell', '-NoProfile', '-Command', "@(Get-CimInstance Win32_Process -Filter \"Name like 'python%'\" | ? { $_.CommandLine -match '(new_audio|run_all)\\.py' }).Count"], capture_output=True, text=True, creationflags=NOWIN)
    return r.stdout.strip() != '0'                                          # when in doubt, wait
def recorded():
    """did the recording end with nothing left, and has nothing been written for it since?"""
    p = os.path.join(HERE, 'new_audio_report.all.txt')
    if not os.path.exists(p) or 'DONE' not in (open(p, encoding='utf-8').read().strip().splitlines() or [''])[-1]: return False
    src = glob.glob(os.path.join(TOOLS, 'src', '*')) + glob.glob(os.path.join(TOOLS, 'build_*.py')); return os.path.getmtime(p) > max(map(os.path.getmtime, src))
def record():
    write('svenska is NOT ready yet: the recording is still running.', ['This file changes by itself when it is done.', 'After a restart of the PC: double-click tools\\tts\\6_record_and_finish.bat, it goes on where it stopped.'])
    while busy(): time.sleep(60)
    for n in range(3):
        if recorded(): return True
        say(f'recording what is missing, round {n + 1}'); subprocess.run([sys.executable, os.path.join(HERE, 'run_all.py')], cwd=ROOT, stdin=subprocess.DEVNULL, stdout=log, stderr=log, creationflags=NOWIN)
        while busy(): time.sleep(20)
    return recorded()

# ------------------------------------------------------------------ 2. files
def files():
    """→ (problems, repaired, facts)"""
    bad, fixed = [], []
    for p in glob.glob(os.path.join(ROOT, 'data', '*.json')):
        try: json.load(open(p, encoding='utf-8'))
        except ValueError as e: bad.append(f'data/{os.path.basename(p)} is damaged ({e}).')
    if bad: return bad, fixed, []
    man, en = load('data', 'audio.json'), load('data', 'en.json'); n = lost = 0
    for f in 'stwp':
        if not isinstance(man.get(f), dict): continue
        for i, h in list(man[f].items()):
            p = os.path.join(ROOT, 'audio', f, i + '.mp3'); n += 1
            if not os.path.exists(p) or os.path.getsize(p) < 500: lost += 1; del man[f][i]
            elif h and md5(p) != h: man[f][i] = md5(p); fixed.append(i)
    if lost: fixed.append(f'{lost} lost')
    if fixed and not CHECK:
        p = os.path.join(ROOT, 'data', 'audio.json'); json.dump(man, open(p + '.new', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':')); os.replace(p + '.new', p)
    for i, x in enumerate(en['packs']):
        p = os.path.join(ROOT, 'audio', 'en', f'{i:02d}.mp3')
        if not os.path.exists(p): bad.append(f'audio/en/{i:02d}.mp3 is missing.')
        elif md5(p) != x['h']:
            b = open(p, 'rb').read()                                       # a pack may have an ID3 tag in front that is not counted
            if len(b) < x['b']: bad.append(f'audio/en/{i:02d}.mp3 is damaged.')
    for p in sorted(glob.glob(os.path.join(WORK, 'clips_*.json'))):
        c = json.load(open(p, encoding='utf-8')); miss = [k for k, *_ in c if (k[2:] not in man.get(k[0], {}) if k[1:2] == '/' else k not in en['clips'])]
        if miss: bad.append(f"{os.path.basename(p)[6:-5]} page: {len(miss)} of {len(c)} recordings are missing (first: {miss[0]}).")
    total = 0
    for d, _, fs in os.walk(os.path.join(ROOT, 'audio')):
        for f in fs:
            s = os.path.getsize(os.path.join(d, f)); total += s
            if s > 95e6: bad.append(f'{f} is over 95 MB, GitHub refuses it.')
    if total > 950e6: bad.append(f'The audio is {total / 1e6:.0f} MB; GitHub Pages allows 1 GB for the whole site.')
    return bad, fixed, [f'{n} Swedish clips and {len(en["clips"])} packed clips checked, {total / 1e6:.0f} MB of audio.']

# ------------------------------------------------------------------ 3. version
def version():
    """lists the files for the offline app; the version goes up only when something changed"""
    sw, fl = os.path.join(ROOT, 'sw.js'), os.path.join(ROOT, 'data', 'files.json'); a, b = open(sw, 'rb').read(), open(fl, 'rb').read(); saved = load('data', 'files.json')
    r = subprocess.run([sys.executable, os.path.join(TOOLS, 'list_files.py')], capture_output=True, text=True, encoding='utf-8', errors='replace', creationflags=NOWIN)
    if r.returncode: open(sw, 'wb').write(a); open(fl, 'wb').write(b); raise RuntimeError('list_files.py: ' + r.stderr[-300:])
    if load('data', 'files.json') == saved: open(sw, 'wb').write(a); open(fl, 'wb').write(b)
    else:
        p = os.path.join(TOOLS, 'cache', time.strftime('before-finish-%Y-%m-%d-%H%M%S.zip')); os.makedirs(os.path.dirname(p), exist_ok=True)
        with zipfile.ZipFile(p, 'w') as z: z.writestr('sw.js', a); z.writestr('data/files.json', b)
    return re.search(r'svenska-core-(v\d+)', open(sw, encoding='utf-8').read())[1]

# ------------------------------------------------------------------ 4. tests in a real browser (Edge or Chrome of this PC), hidden
def tests():
    """→ (failed, not run, passed)"""
    try: import playwright
    except ImportError:
        r = subprocess.run([sys.executable, '-m', 'pip', 'install', '--quiet', 'playwright'], capture_output=True, text=True, errors='replace', creationflags=NOWIN)
        if r.returncode: say(r.stderr[-800:]); return [], ['all page tests (the test program could not be installed)'], []
    dirs = [os.environ.get(k, '') for k in ('ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA')]
    found = [p for p in [os.environ.get('SV_BROWSER', '')] + [os.path.join(d, *x) for x in (('Google', 'Chrome', 'Application', 'chrome.exe'), ('Microsoft', 'Edge', 'Application', 'msedge.exe')) for d in dirs if d] if p and os.path.exists(p)]
    if not found: return [], ['all page tests (no Edge or Chrome found)'], []
    path = os.environ['PATH']
    if not shutil.which('ffmpeg'):
        import imageio_ffmpeg; b = os.path.join(WORK, 'bin'); os.makedirs(b, exist_ok=True); f = os.path.join(b, 'ffmpeg.exe' if NT else 'ffmpeg')
        if not os.path.exists(f): shutil.copy(imageio_ffmpeg.get_ffmpeg_exe(), f)
        path = b + os.pathsep + path
    if not shutil.which('git'):                                             # GitHub Desktop has its own Git
        g = sorted(glob.glob(os.path.join(os.environ.get('LOCALAPPDATA', ''), 'GitHubDesktop', 'app-*', 'resources', 'app', 'git', 'cmd', 'git.exe')), key=os.path.getmtime)
        if g: path = os.path.dirname(g[-1]) + os.pathsep + path
    bad, skipped, good = [], [], []
    for t in sorted(glob.glob(os.path.join(TOOLS, 'test_*.py'))):
        name = os.path.basename(t)[5:-3]; src = open(t, encoding='utf-8').read()
        if "'git'" in src and not shutil.which('git', path=path): skipped.append(f'{name} (needs Git)'); continue
        cmd = [sys.executable, t] + (['--chrome', found[0]] if '--chrome' in src else []) + (['--shots', os.path.join(WORK, 'shots', name)] if '--shots' in src else [])
        for attempt in range(1, 7):                                         # a busy PC can make one try too slow, and test_site.py is sometimes unlucky with its random words
            try: r = subprocess.run(cmd, cwd=ROOT, stdin=subprocess.DEVNULL, capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=2400, env={**os.environ, 'PATH': path, 'PYTHONUTF8': '1'}, creationflags=NOWIN); out, code = r.stdout + r.stderr, r.returncode
            except subprocess.TimeoutExpired: out, code = 'took more than 40 minutes', 1
            say(f'test {name}, try {attempt}: ' + ('passed' if not code else 'FAILED\n' + out[-3000:]))
            if not code or 'the same version number' in out: break
        if code and 'the same version number' in out: skipped.append(f'{name} (nothing new since your last commit)')
        elif code: fail = [l.strip() for l in out.splitlines() if 'FAIL' in l] or [l.strip() for l in out.splitlines() if re.match(r'\S*Error\b', l)][-1:] or out.strip().splitlines()[-1:]; bad.append(f'Test "{name}": ' + ' / '.join(fail)[:300])
        else: good.append(name)
    return bad, skipped, good

def main():
    say('started' + (' (only checking)' if CHECK else '')); bad, more, ver = [], [], ''
    if not CHECK:
        if not record(): bad.append('Some recordings are missing. The last lines of tools\\tts\\new_audio_report.all.txt say why.')
        write('svenska is NOT ready yet: everything is recorded, now the pages are checked (up to an hour).')
    b, fixed, facts = files()
    if fixed and not CHECK:
        say(f'repaired the clip list: {fixed[:20]}')
        if 'lost' in fixed[-1]: subprocess.run([sys.executable, os.path.join(HERE, 'run_all.py')], cwd=ROOT, stdin=subprocess.DEVNULL, stdout=log, stderr=log, creationflags=NOWIN); b, fixed, facts = files()
    bad += b; more += facts
    if not CHECK: ver = version()
    failed, skipped, good = tests(); bad += failed
    if not CHECK: ver = version()                                           # again: a file saved while the tests ran must be listed too
    more += ([f'Version: {ver}'] if ver else []) + ([f'Tests passed: {", ".join(good)}'] if good else []) + ([f'Not tested: {", ".join(skipped)}'] if skipped else [])
    q = os.path.join(HERE, 'new_audio_report.html')
    if os.path.exists(q): more.append('Clips the computer did not understand are listed in tools\\tts\\new_audio_report*.html. They do not stop the push.')
    if bad: write('svenska is NOT ready to push. What is missing:', ['- ' + x for x in bad] + ['', 'To try again: double-click tools\\tts\\6_record_and_finish.bat', ''] + more)
    else: write('svenska is READY TO PUSH.' + (' The pages could not be tested on this PC.' if not good else ''), ['Commit and push it in GitHub Desktop.', ''] + more)
    say('ended: ' + open(REPORT, encoding='utf-8-sig').readline().strip()); return bool(bad)
if __name__ == '__main__':
    try: code = main()
    except Exception as e:
        import traceback; say(traceback.format_exc()); code = 1
        write('svenska is NOT ready to push: the last step stopped by a mistake.', [f'{type(e).__name__}: {e}', 'Double-click tools\\tts\\6_record_and_finish.bat to try again. Details: tools\\tts\\work\\finish.log'])
    if NT and not CHECK and '--quiet' not in sys.argv:
        try: os.startfile(REPORT)
        except OSError: pass
    sys.exit(code)
