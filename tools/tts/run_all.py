"""Everything that has to be recorded, one after the other, without anybody watching.

    tools\\tts\\.venv\\Scripts\\python.exe tools\\tts\\run_all.py

1. waits until a recording that is already running has finished   2. speaks the fast-speech test clips   3. records everything that is new
(5_new_audio.bat), again if it was cut short, until nothing is left. The PC does not go to sleep while it works. Progress: work\\run_all.log,
the result at the end: new_audio_report.all.txt. Stopped half-way? Start it again, it goes on. Nothing is published."""
import ctypes, os, re, shutil, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); W = lambda n: os.path.join(HERE, 'work', n)
sys.stdout = sys.stderr = open(W('run_all.log'), 'a', encoding='utf-8', buffering=1); lines = []
def note(t): lines.append(time.strftime('%Y-%m-%d %H:%M  ') + t); print(lines[-1]); open(os.path.join(HERE, 'new_audio_report.all.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
def busy():
    r = subprocess.run(['powershell', '-NoProfile', '-Command', "@(Get-CimInstance Win32_Process -Filter \"Name like 'python%'\" | ? { $_.CommandLine -like '*new_audio.py*' }).Count"], capture_output=True, text=True, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    return r.stdout.strip() != '0'                      # when in doubt, wait
if os.name == 'nt': ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)      # stay awake until this program ends
note('Started. Waiting for the recording that is running now.')
t0 = time.time()
while busy():
    if time.time() - t0 > 12 * 3600: note('GAVE UP: the other recording did not finish in 12 hours. Nothing was recorded.'); sys.exit(1)
    time.sleep(60)
time.sleep(90)
nxt = os.path.join(HERE, 'new_audio_next.py')           # a newer new_audio.py that had to wait for the other recording
if os.path.exists(nxt): os.replace(nxt, os.path.join(HERE, 'new_audio.py')); note('The new new_audio.py is in place.')
py = os.path.join(HERE, '.venv', 'Scripts', 'python.exe'); fast = os.path.join(HERE, 'test_fast_speech.py')
if os.path.exists(fast) and not os.path.exists(os.path.join(HERE, 'samples', 'fast', 'report.txt')):
    try: c = subprocess.run([py, fast], cwd=ROOT, stdin=subprocess.DEVNULL, stdout=sys.stdout, stderr=sys.stderr, timeout=3600).returncode
    except Exception as e: c = e
    note('Fast-speech test: ' + ('done, listen in samples\\fast\\index.html' if c == 0 else f'did not work ({c}), see work\\run_all.log'))
for n in range(1, 9):
    log = W(f'run_all_{n}.log')
    with open(log, 'w', encoding='utf-8') as f:
        c = subprocess.run([os.path.join(HERE, '5_new_audio.bat'), '--no-open'], cwd=ROOT, stdin=subprocess.DEVNULL, stdout=f, stderr=f, env={**os.environ, 'NOPAUSE': '1', 'PYTHONUNBUFFERED': '1', 'PYTHONIOENCODING': 'utf-8'}, shell=False).returncode
    t = open(log, encoding='utf-8', errors='replace').read(); m = re.search(r'To record: (\d+) Swedish, (\d+) English', t)
    if m and 'Nothing is published' in t:
        shutil.copy(os.path.join(HERE, 'new_audio_report.html'), os.path.join(HERE, f'new_audio_report.run{n}.html')) if m[0].split(': ')[1] != '0 Swedish, 0 English' else None
        note(f'Run {n}: {m[1]} Swedish and {m[2]} English clips were missing at the start; it ended normally.')
        if m[1] == m[2] == '0': note('DONE: everything is recorded. Nothing is published.'); break
    else: note(f'Run {n} stopped early (code {c}): ' + ' / '.join(t.strip().splitlines()[-3:])[:400]); time.sleep(600)
else: note('NOT FINISHED after 8 runs. The last lines above say why.')
