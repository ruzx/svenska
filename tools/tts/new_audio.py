"""One run after you changed something in tools/src: builds the exercises, records what is new or changed, checks it, packs it.

    double-click tools\\tts\\5_new_audio.bat        (or: python tools/tts/new_audio.py)
    --dry            only say what would be recorded
    --more-english N also record English for N more Tatoeba sentences, so that Listen can use them
    --no-build       do not rebuild data/*.json from tools/src

Swedish: Supertonic-3, voice F2 (story questions: M1). English: Kokoro v0.19, voice am_michael. Every sentence is heard by speech
recognition (faster-whisper) and spoken again, a little differently, until it is understood; the best take is kept.
It may be stopped at any time (close the window); the next run goes on where it stopped. Only one run at a time.
It works quietly, with half of the processor. speed_full.bat makes it faster and louder, speed_quiet.bat quiet again, also while it runs. Nothing is published.
tools/tts/recorded.json remembers which text each clip says, so a changed line is recorded again."""
import argparse, difflib, glob, hashlib, html, json, os, random, re, shutil, subprocess, sys, tarfile, time, unicodedata, urllib.request, webbrowser, zipfile
import numpy as np
import soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import speed

HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(os.path.dirname(HERE)); TOOLS = os.path.join(ROOT, 'tools')
DATA, AUDIO, MODELS = os.path.join(ROOT, 'data'), os.path.join(ROOT, 'audio'), os.path.join(HERE, 'models')
TODO, LAST = os.path.join(HERE, 'work', 'todo'), os.path.join(HERE, 'work', 'last')      # waiting for the pack / packed by the last run
KOKORO = 'kokoro-en-v0_19'
KOKORO_URL = f'https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/{KOKORO}.tar.bz2'
SR = 24000

# ------------------------------------------------------------------ the English voice runs as its own process: its DLLs and those of
# Supertonic / faster-whisper do not get along in one
def english_worker():
    import sherpa_onnx; speed.apply()
    d = os.path.join(MODELS, KOKORO); f = lambda n: os.path.join(d, n)
    k = sherpa_onnx.OfflineTtsKokoroModelConfig(model=f('model.onnx'), voices=f('voices.bin'), tokens=f('tokens.txt'), data_dir=f('espeak-ng-data'))
    tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(kokoro=k, num_threads=speed.threads())))
    print('ready', flush=True)
    for line in sys.stdin:
        j = json.loads(line); a = tts.generate(j['text'], sid=6, speed=j['speed'])
        sf.write(j['out'], np.asarray(a.samples, np.float32), a.sample_rate); print('ok', flush=True)
if '--english-worker' in sys.argv:
    english_worker(); sys.exit(0)

ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('--dry', action='store_true'); ap.add_argument('--no-build', action='store_true'); ap.add_argument('--no-open', action='store_true')
ap.add_argument('--more-english', type=int, default=0, metavar='N')
args = ap.parse_args()
try:
    import imageio_ffmpeg; FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
except Exception:
    FFMPEG = shutil.which('ffmpeg') or sys.exit('ffmpeg is missing. Run 5_new_audio.bat, it installs everything.')
os.environ['FFMPEG'] = FFMPEG; os.environ['PYTHONIOENCODING'] = 'utf-8'
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
load = lambda p: json.load(open(p, encoding='utf-8'))
data = lambda n: load(os.path.join(DATA, n + '.json'))
def dump(x, p, **k):
    with open(p + '.new', 'w', encoding='utf-8') as f: json.dump(x, f, ensure_ascii=False, **k)
    os.replace(p + '.new', p)
def run(*a):
    r = subprocess.run([sys.executable, *a], capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode: raise RuntimeError(f'{os.path.basename(a[0])} stopped:\n{(r.stderr or r.stdout)[-1500:]}')
    return r.stdout
def slug(w):          # the same as in make_audio.py
    w = w.lower().replace('å', 'aa').replace('ä', 'ae').replace('ö', 'oe').replace('é', 'e')
    return re.sub(r'[^a-z0-9]+', '_', unicodedata.normalize('NFKD', w).encode('ascii', 'ignore').decode()).strip('_')

# ------------------------------------------------------------------ 1. exercises
# Parts with their own page (situations, course ...) bring their own script tools/build_x_<name>.py. It is run with the work folder as its argument, writes
# data/<name>.json (or whatever its page needs) and work/clips_<name>.json = [[key, 'sv' or 'en', voice, text], ...], and may write work/unknown_<name>.json =
# {word without a translation: its sentence}. A key "t/<id>" becomes audio/t/<id>.mp3, a key without a slash goes to the packs in audio/en.
# If the script ends with an error, its message is shown, the old data come back and nothing is recorded.
EXTRA = [os.path.basename(f)[8:-3] for f in sorted(glob.glob(os.path.join(TOOLS, 'build_x_*.py')))]
def extra(kind, empty):
    return [(n, load(p) if os.path.exists(p) else empty) for n in EXTRA for p in [os.path.join(HERE, 'work', f'{kind}_{n}.json')]]
def snapshot(): return {os.path.basename(f)[:-5]: open(f, 'rb').read() for f in glob.glob(os.path.join(DATA, '*.json')) if os.path.basename(f) not in ('audio.json', 'en.json', 'files.json')}
def put_back(before):
    for n in snapshot():
        if n not in before: os.remove(os.path.join(DATA, n + '.json'))
    for n, b in before.items(): open(os.path.join(DATA, n + '.json'), 'wb').write(b)
def backup():
    p = os.path.join(TOOLS, 'cache', time.strftime('before-new-audio-%Y-%m-%d-%H%M%S.zip')); os.makedirs(os.path.dirname(p), exist_ok=True)
    with zipfile.ZipFile(p, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in glob.glob(os.path.join(DATA, '*.json')) + [os.path.join(ROOT, 'sw.js'), os.path.join(HERE, 'recorded.json')]:
            if os.path.exists(f): z.write(f, os.path.relpath(f, ROOT))
    return p
def check_sources():
    """a line with a missing part would be skipped or break the build without a clear message, so look first → [problem]"""
    bad, seen = [], {}; src = os.path.join(TOOLS, 'src')
    for f in sorted(os.listdir(src)):
        kind = re.match(r'(sentences|texts|chunks|sounds|builders|lemmas)[_.]?.*\.txt$', f)
        if not kind: continue
        kind = kind[1]
        for n, l in enumerate(open(os.path.join(src, f), encoding='utf-8-sig'), 1):
            l = l.strip()
            if not l or l.startswith('#'): continue
            if kind == 'texts': need, sep, form = ((6, '|', '=== id | topic | level | title sv | en | ru') if l.startswith('===') else (3, '||', '? question || right || wrong || wrong') if l.startswith('?')
                                                   else (2, '||', 'W: prompt || model answer') if l.startswith('W:') else (3, '||', 'svenska || English || русский'))
            else: need, sep, form = {'sentences': (3, '|', 'svenska | English | русский'), 'chunks': (7, '|', 'phrase | level | English | русский | example sv | en | ru'), 'builders': (2, '|', 'English | svenska'),
                                     'lemmas': (5, '|', 'word | kind | forms | English | русский | topics'), 'sounds': (8 if l.startswith('pair') else 1, '|', 'pair | kind | A | B | en A | en B | ru A | ru B')}[kind]
            parts = [x.strip() for x in l.split(sep)]; empty = [i for i in range(min(need, len(parts))) if not parts[i] and kind != 'lemmas']
            if len(parts) < need or empty: bad.append(f'{f}, line {n}: a part is missing. It should be: {form}\n      {l[:110]}')
            if kind == 'chunks' or l.startswith('==='):
                k = (kind, parts[0].lower())
                if k in seen: bad.append(f'{f}, line {n}: "{parts[0]}" is already in line {seen[k]}')
                seen[k] = n
    return bad
def build():
    try: import wordfreq                                                  # without it every level would be wrong
    except ImportError: sys.exit('wordfreq is missing. Run 5_new_audio.bat, it installs everything.')
    before = snapshot()
    try:
        run(os.path.join(TOOLS, 'build_data.py')); run(os.path.join(TOOLS, 'build_listen.py'), os.path.join(HERE, 'work'))
        for n in EXTRA: print('  ', run(os.path.join(TOOLS, f'build_x_{n}.py'), os.path.join(HERE, 'work')).strip().split('\n')[-1])
    except RuntimeError as e:
        put_back(before)
        sys.exit(f'There is a mistake in tools\\src, so nothing was changed.\n{e}')
    return [n for n, b in snapshot().items() if b != before.get(n)]
def unknown_words():
    out = {}
    for x in [s for s in data('sentences') if not s.get('attr')] + [s for t in data('texts') for s in t['s']]:
        for k in x['tk']:
            if k[4] == 'unk': out.setdefault(x['sv'][k[0]:k[1]], x['sv'])
    for _, u in extra('unknown', {}): out.update({a: b for a, b in u.items() if a not in out})
    return out

# ------------------------------------------------------------------ 2. what is new
def readings():
    p = os.path.join(TOOLS, 'src', 'readings.txt'); out = []
    if os.path.exists(p):
        for l in open(p, encoding='utf-8'):
            if '=' in l and not l.startswith('#'): a, b = l.split('=', 1); out.append((re.compile(rf'(?<!\w){re.escape(a.strip())}(?!\w)'), b.strip()))
    return out
READ = readings()
def spoken(s):
    for a, b in READ: s = a.sub(lambda _: b, s)
    return s[:1].upper() + s[1:]
digest = lambda *t: hashlib.md5('|'.join(t).encode('utf-8')).hexdigest()[:8]
def wanted():
    """every clip the site can use: {key: (language, voice, text)}; key = folder/id for single files, otherwise the id in the packs"""
    W = {}
    for s in data('sentences'): W['s/' + s['id']] = ('sv', 'F2', s['sv'])
    for t in data('texts'):
        for i, s in enumerate(t['s']): W[f"t/{t['id']}_{i}"] = ('sv', 'F2', s['sv'])
    for x in data('lex'): W['w/' + x['id']] = ('sv', 'F2', x['l'])
    snd = data('sounds')
    for w in [p[k] for p in snd['pairs'] for k in 'ab'] + [x['w'] for x in snd['sorts']]: W.setdefault('p/' + slug(w), ('sv', 'F2', w))
    for n, lines in extra('clips', []):
        for k, lang, voice, text in lines:
            if k in W: sys.exit(f'build_x_{n}.py: the clip name "{k}" is used twice. Nothing was recorded.')
            W[k] = (lang, voice, text)
    work = os.path.join(HERE, 'work'); own = {s['id'] for s in data('sentences') if not s.get('attr')}; packed = set(data('en')['clips'])
    en = load(os.path.join(work, 'en.json')); spare = [i for i, _ in en if 's/' + i in W and i not in own and i not in packed]
    random.Random(1).shuffle(spare); more = set(spare[:args.more_english])
    for i, t in en:
        if 's/' + i not in W or i in own or i in packed or i in more: W[i] = ('en', 'am_michael', t)
    for i, t in load(os.path.join(work, 'sv.json')): W['sv@' + i] = ('sv', 'F2', t)
    for i, t in load(os.path.join(work, 'svm.json')): W['sv@' + i] = ('sv', 'M1', t)
    return W, max(0, len(spare) - len(more))
say = lambda w: spoken(w[2]) if w[0] == 'sv' else w[2]
beat_text = lambda W, c: digest(*(say(W[k]) for k in (f'c_{c}', f'x_{c}', f'sv@c_{c}', f'sv@x_{c}')))
single = lambda k: k[:2] in ('s/', 't/', 'w/', 'p/')
def missing(W, rec, todo):
    packed = data('en')['clips']; man = data('audio'); have = {f: {n[:-4] for n in os.listdir(os.path.join(AUDIO, f)) if n.endswith('.mp3')} if os.path.isdir(os.path.join(AUDIO, f)) else set() for f in 'stwp'}
    out = []
    for k, w in W.items():
        d = digest(say(w))
        if single(k): ok = k[2:] in have[k[0]] and k[2:] in man.get(k[0], {}) and (rec.get(k, d) == d if spoken(w[2])[1:] == w[2][1:] else rec.get(k) == d)
        else: ok = (k in packed and rec.get(k, d) == d) or (todo.get(k) == d and os.path.exists(os.path.join(TODO, k + '.mp3')))
        if not ok: out.append(k)
    return out

# ------------------------------------------------------------------ 3. voices, cleaning, listening
class Swedish:
    TAKES = ((1, 16), (.9, 16), (1, 24), (.85, 24), (.95, 16), (1.05, 32), (.8, 16))
    def __init__(self):
        from supertonic import TTS
        print('  starting the Swedish voice (the first time it downloads about 300 MB)…'); self.t = TTS(model='supertonic-3', intra_op_num_threads=speed.threads()); self.styles = {}
    def say(self, text, voice, take, slow=1):
        speed, steps = self.TAKES[take]
        if voice not in self.styles: self.styles[voice] = self.t.get_voice_style(voice)
        x, _ = self.t.synthesize(text, voice_style=self.styles[voice], total_steps=steps, speed=speed * slow, lang='sv')
        return np.asarray(x, np.float32).reshape(-1), self.t.sample_rate
class English:
    TAKES = (1, .85, .92, 1.06, .8)
    def __init__(self):
        d = os.path.join(MODELS, KOKORO)
        if not os.path.exists(os.path.join(d, 'model.onnx')):
            os.makedirs(MODELS, exist_ok=True); p = d + '.tar.bz2'; print('  downloading the English voice (about 300 MB, only once)…')
            urllib.request.urlretrieve(KOKORO_URL, p + '.part'); os.replace(p + '.part', p)
            with tarfile.open(p) as t: t.extractall(MODELS, filter='data')
            os.remove(p)
        print('  starting the English voice…'); self.err = open(os.path.join(HERE, 'work', 'english.log'), 'w', encoding='utf-8')
        self.p = subprocess.Popen([sys.executable, os.path.abspath(__file__), '--english-worker'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=self.err, text=True, encoding='utf-8')
        self.wait('ready')
    def wait(self, word):
        for l in self.p.stdout:
            if l.strip() == word: return
        raise RuntimeError('the English voice stopped; see tools/tts/work/english.log')
    def say(self, text, voice, take, slow=1):
        out = os.path.join(HERE, 'work', 'english.wav')
        self.p.stdin.write(json.dumps({'text': text, 'speed': self.TAKES[take] * slow, 'out': out}) + '\n'); self.p.stdin.flush(); self.wait('ok')
        return sf.read(out, dtype='float32')
def level(x, sr, ms=10):
    w = max(1, sr * ms // 1000); n = len(x) // w; e = np.sqrt((x[:n * w].reshape(n, w) ** 2).mean(1)) + 1e-9; return w, 20 * np.log10(e / e.max())
def clean(x, sr, burst):
    """trims silence, drops a short noise before the speech, evens out the loudness"""
    if len(x) < max(1, sr // 10) or np.abs(x).max() < 1e-3: return None
    w, db = level(x, sr); on = np.where(db > -38)[0]; a = on[0]
    if burst:
        gap = np.where(np.diff(on) > 6)[0]
        if len(gap) and (on[gap[0]] - a) * w / sr < 0.18: a = on[gap[0] + 1]
    x = x[max(0, a * w - int(.04 * sr)):(on[-1] + 1) * w + int(.1 * sr)].copy(); k = int(.03 * sr); x[-k:] *= np.linspace(1, 0, k)
    v = x[np.abs(x) > .022 * np.abs(x).max()]; x *= 10 ** (-14.6 / 20) / np.sqrt((v ** 2).mean()); m = np.abs(x)
    x = np.where(m > .65, np.sign(x) * (.65 + .27 * np.tanh((m - .65) / .27)), x); pad = np.zeros(int(.05 * sr)); return np.concatenate([pad, x, pad]).astype(np.float32)
def mp3(x, sr, path):
    os.makedirs(os.path.dirname(path), exist_ok=True); tmp = path + '.tmp'
    subprocess.run([FFMPEG, '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(sr), '-ac', '1', '-i', '-', '-ar', str(SR), '-b:a', '48k', '-write_xing', '0', '-id3v2_version', '0',
                    '-map_metadata', '-1', '-f', 'mp3', tmp], input=x.tobytes(), check=True)
    os.replace(tmp, path)
def plain(s, lang):
    from num2words import num2words
    s = re.sub(r'(?<=\d)[ \u00a0](?=\d{3})', '', s.lower()).replace('%', ' procent' if lang == 'sv' else ' percent')
    s = re.sub(r'\d+', lambda m: num2words(int(m[0]), lang=lang), s); return re.sub(r'[^a-zåäöéü]', '', s)
class Ear:
    def __init__(self): self.m = {}
    def hears(self, x, sr, texts, lang):
        if lang not in self.m:
            from faster_whisper import WhisperModel
            n = {'sv': 'small', 'en': 'base.en'}[lang]; print(f'  starting speech recognition ({n}; downloaded the first time)…'); self.m[lang] = WhisperModel(n, device='cpu', compute_type='int8', cpu_threads=speed.threads())
        n = int(len(x) * 16000 / sr); y = np.interp(np.arange(n) * sr / 16000, np.arange(len(x)), x).astype(np.float32)
        seg, _ = self.m[lang].transcribe(y, language=lang, beam_size=1, vad_filter=False, condition_on_previous_text=False)
        h = ' '.join(s.text for s in seg).strip(); return max(difflib.SequenceMatcher(None, plain(t, lang), plain(h, lang), False).ratio() for t in texts), h

def one_run_only():
    """holds tools/tts/work/lock while this window is open; Windows lets go of it by itself when the program ends or is closed"""
    f = open(os.path.join(HERE, 'work', 'lock'), 'a+')
    try:
        if os.name == 'nt': import msvcrt; f.seek(0); msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)
        else: import fcntl; fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except OSError: sys.exit('Another recording is already running. Wait until it has finished, nothing was changed.')
    return f
def order(W, own=()):
    """what to record first: the pages made by build_x_*.py, then our own lines, then the many Tatoeba sentences"""
    pages = {l[0] for _, lines in extra('clips', []) for l in lines}
    return lambda k: (0 if k in pages else 1 if not k.startswith('s/') or k[2:] in own else 2, W[k][0] != 'sv')
def record(W, keys, rec, todo, saved):
    """→ {key: (score, heard)}"""
    voices, ear, out, t0 = {}, Ear(), {}, time.time(); new = {'sv': Swedish, 'en': English}; failed = {}; pace = speed.mode()
    man = data('audio'); keys = sorted(keys, key=order(W, {s['id'] for s in data('sentences') if not s.get('attr')})); done = 0
    def save(): dump(rec, REC, separators=(',', ':'), indent=0, sort_keys=True); dump(todo, os.path.join(TODO, 'todo.json')); dump(man, os.path.join(DATA, 'audio.json'), separators=(',', ':'))
    for k in keys:
        lang, voice, _ = W[k]; text = say(W[k])
        if lang in failed: continue
        if speed.mode() != pace:                                           # somebody chose another speed: the voices start again with it
            pace = speed.mode(); print(f'  speed: {pace}', flush=True)
            if 'en' in voices: voices['en'].p.terminate()
            voices.clear(); ear = Ear(); speed.apply()
        try: v = voices.get(lang) or voices.setdefault(lang, new[lang]())
        except Exception as e: failed[lang] = str(e); print(f'  ! the {"Swedish" if lang == "sv" else "English"} voice could not start: {e}'); continue
        word = k[:2] in ('w/', 'p/'); best = None
        for take in range(3 if word else len(v.TAKES)):          # recognition of a single word is a lottery: there only the length counts
            raw, sr = v.say(text, voice, take, .9 if word else 1); x = clean(raw, sr, lang == 'sv' and len(text) > 3)
            if x is None: continue
            need = len(re.sub(r'\W', '', text)) * .075 + .25; fits = need * .45 < len(x) / sr < need * 2.4 + .7
            q, h = (1, '') if word else ear.hears(x, sr, (text, W[k][2]), lang)
            q = q if fits else q * .5
            if best is None or q > best[0]: best = (q, h, x, sr)
            if q >= .95: break
        if best is None: out[k] = (0, '(silence)'); continue
        q, h, x, sr = best; out[k] = (q, h)
        path = os.path.join(AUDIO, k + '.mp3') if single(k) else os.path.join(TODO, k + '.mp3')
        if single(k) and os.path.exists(path):                             # the old recording goes into the copy as well
            with zipfile.ZipFile(saved, 'a') as z: z.write(path, os.path.relpath(path, ROOT))
        mp3(x, sr, path)
        if single(k): man.setdefault(k[0], {})[k[2:]] = hashlib.md5(open(path, 'rb').read()).hexdigest()[:8]; rec[k] = digest(text)
        else: todo[k] = digest(text)
        done += 1
        if done % 20 == 0 or done == 3:
            save(); left = (time.time() - t0) / done * (len(keys) - done); print(f'  {done} of {len(keys)}, about {max(1, round(left / 60))} min left', flush=True)
    save(); return out, failed

# ------------------------------------------------------------------ 4. music and packs
def unpack(k, clips, packs={}):
    p, off, n = clips[k]
    if p not in packs:
        b = open(os.path.join(AUDIO, 'en', f'{p:02d}.mp3'), 'rb').read(); tag = 10 + sum((b[6 + i] & 127) << (21 - 7 * i) for i in range(4)) if b[:3] == b'ID3' else 0; packs[p] = b[tag:]
    return packs[p][off:off + n]
def pack(W, rec, todo):
    en = data('en'); clips = en['clips']; music = {}
    for c in data('chunks'):
        k, parts = 'beat@' + c['id'], [f"c_{c['id']}", f"x_{c['id']}", f"sv@c_{c['id']}", f"sv@x_{c['id']}"]; d = beat_text(W, c['id'])
        if (k in clips and rec.get(k, d) == d) or not all(p in todo or p in clips for p in parts): continue
        music[k] = d
        for p in parts:
            f = os.path.join(TODO, p + '.mp3')
            if not os.path.exists(f): open(f, 'wb').write(unpack(p, clips))
        if os.path.exists(os.path.join(TODO, k + '.mp3')): os.remove(os.path.join(TODO, k + '.mp3'))
    if music: print(f'  mixing {len(music)} phrases with music…'); run(os.path.join(TOOLS, 'make_beat.py'), TODO)
    fresh = {k: d for k, d in {**todo, **music}.items() if os.path.exists(os.path.join(TODO, k + '.mp3'))}
    if fresh:
        for k in fresh: clips.pop(k, None)                                 # a changed clip gets a new place; the old one is just not used any more
        for f in glob.glob(os.path.join(TODO, '*.mp3')):
            if os.path.basename(f)[:-4] not in fresh: os.remove(f)
        dump(en, os.path.join(DATA, 'en.json'), separators=(',', ':')); run(os.path.join(TOOLS, 'pack_english.py'), TODO); rec.update(fresh); dump(rec, REC, separators=(',', ':'), indent=0, sort_keys=True)
        shutil.rmtree(LAST, ignore_errors=True); os.makedirs(LAST)
        for k in fresh: os.replace(os.path.join(TODO, k + '.mp3'), os.path.join(LAST, k + '.mp3'))
        todo.clear(); dump(todo, os.path.join(TODO, 'todo.json'))
    return len(music)

def report(W, res, lines, words):
    bad = sorted((k for k, (q, _) in res.items() if q < .8), key=lambda k: res[k][0]); rest = [k for k in res if k not in set(bad)][:400]
    row = lambda k: (f"<tr><td><audio controls preload='none' src='{('../../audio/' + k if single(k) else 'work/last/' + k)}.mp3'></audio></td><td>{html.escape(say(W[k]))}</td>"
                     f"<td>{html.escape(res[k][1])}</td><td><small>{html.escape(k)}</small></td></tr>")
    table = lambda ks: '<table><tr><th></th><th>text</th><th>the computer heard</th><th></th></tr>' + ''.join(map(row, ks)) + '</table>'
    body = ''.join(f'<p>{html.escape(l)}</p>' for l in lines)
    if words: body += '<h3>Words without a translation</h3><p>Learners cannot tap these. Add each to a tools/src/lemmas_*.txt file and run again.</p><ul>' + ''.join(f'<li><b>{html.escape(a)}</b>: {html.escape(b)}</li>' for a, b in words.items()) + '</ul>'
    if bad: body += f'<h3>Please listen to these {len(bad)}</h3><p>Speech recognition did not understand them. Names and very short phrases are often fine. If one is wrong, write how to say it in tools/src/readings.txt and run again.</p>' + table(bad)
    if rest: body += '<h3>New recordings</h3>' + table(rest)
    page = f'''<!doctype html><meta charset="utf-8"><title>New audio</title><style>body{{font-family:sans-serif;padding:16px;max-width:1000px}}td,th{{padding:4px 8px;border-bottom:1px solid #ddd;text-align:left}}audio{{width:190px}}</style><h2>New audio, {time.strftime('%Y-%m-%d %H:%M')}</h2>{body}'''
    p = os.path.join(HERE, 'new_audio_report.html'); open(p, 'w', encoding='utf-8').write(page)
    open(os.path.join(HERE, 'new_audio_report.txt'), 'w', encoding='utf-8').write('\n'.join(lines + [f'no translation: {a} ({b})' for a, b in words.items()] + [f'listen: {k}: {say(W[k])} | heard: {res[k][1]}' for k in bad]) + '\n')
    if not args.no_open: webbrowser.open('file:///' + p.replace('\\', '/'))
    return len(bad)

# ------------------------------------------------------------------ run
REC = os.path.join(HERE, 'recorded.json')
if __name__ == '__main__':
    os.makedirs(TODO, exist_ok=True); lock = one_run_only(); speed.apply(); lines = []
    print('1. Exercises'); bad = [] if args.no_build else check_sources()
    if bad: sys.exit('There is a mistake in tools\\src, so nothing was changed:\n   ' + '\n   '.join(bad[:20]))
    saved = None if args.dry else backup(); old = snapshot()
    if args.no_build: changed = []; run(os.path.join(TOOLS, 'build_listen.py'), os.path.join(HERE, 'work'))
    else: changed = build()
    words = unknown_words(); print('   changed: ' + (', '.join(changed) or 'nothing'))
    for a, b in list(words.items())[:20]: print(f'   ! no translation for "{a}" ({b})')
    rec = load(REC) if os.path.exists(REC) else {}; t = os.path.join(TODO, 'todo.json'); todo = load(t) if os.path.exists(t) else {}
    W, unused = wanted(); todo = {k: d for k, d in todo.items() if k in W}; keys = missing(W, rec, todo)
    n = {l: sum(W[k][0] == l for k in keys) for l in ('sv', 'en')}; print(f"2. To record: {n['sv']} Swedish, {n['en']} English")
    if args.dry:
        for k in keys[:60]: print('  ', k, '|', say(W[k]))
        put_back(old)
        print('Only looked, nothing was changed.'); sys.exit(0)
    res, failed = record(W, keys, rec, todo, saved) if keys else ({}, {})
    print('3. Music and packs'); music = pack(W, rec, todo)
    if changed or res or music: print('  ', run(os.path.join(TOOLS, 'list_files.py')).strip())
    if not (changed or res or music or failed): os.remove(saved); saved = None      # nothing happened, so no copy is needed
    lines = [f"Exercises changed: {', '.join(changed) or 'nothing'}.", f"Recorded: {sum(W[k][0] == 'sv' for k in res)} Swedish and {sum(W[k][0] == 'en' for k in res)} English clips, {music} phrases with music.",
             *(f"NOT recorded, the {'Swedish' if l == 'sv' else 'English'} voice could not start: {e}" for l, e in failed.items()),
             *([f'Copy of the old data: {os.path.relpath(saved, ROOT)}'] if saved else []), f'{unused} Tatoeba sentences have no English recording yet (--more-english 500 records some).']
    bad = report(W, res, lines, words); print('\n' + '\n'.join(lines)); print(f'{bad} clips to listen to: tools\\tts\\new_audio_report.html' if bad else 'All clips were understood by speech recognition.' if res else '')
    fin = os.path.join(HERE, 'finish.py')          # the last step: checks, version, tests; it waits until this run has ended and writes if the site is ready to push
    if os.path.exists(fin): lock.close(); subprocess.run([sys.executable, fin, '--start'], stdout=subprocess.DEVNULL)
    print('\nNothing is published. Whether the site is ready to push: tools\\tts\\new_audio_report.READY.txt (it opens when the last checks are done).'); sys.exit(1 if failed else 0)
