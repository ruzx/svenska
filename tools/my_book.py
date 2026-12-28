"""Your own books for the audiobook page. Double-click tools\\my_book.bat, or drag a file onto it. It runs by itself to the end.

    my_book.py book.mp3      makes what is missing next to it: book.srt (speech recognition), book.en.srt (computer translation, unless there is
                             a book.en.srt or book.ru.srt), book.extra.mp3/.srt (an English voice) and book.zip with everything
    my_book.py book.mp4      the same for other sound or video files (.mp4 .m4a .m4b .webm .ogg .opus .wav .flac .mkv): first made into book.mp3
    my_book.py text.txt      reads a text aloud in Swedish and makes the same files (format: tools/BOOK.md)
    without a file           does all of my-books/ and my-books/src/ that is not done yet
    --no-voice               without the English voice (faster)

Results are in my-books/<name>/. my-books is not in git and not on the site. It can be stopped at any time; finished parts are kept."""
import argparse, glob, hashlib, json, os, re, shutil, subprocess, sys, time, zipfile
from types import SimpleNamespace
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); OUT = os.path.join(ROOT, 'my-books')
ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
ap.add_argument('files', nargs='*'); ap.add_argument('--no-voice', action='store_true'); args = ap.parse_args()
sys.path.insert(0, os.path.join(HERE, 'tts')); sys.argv = sys.argv[:1]
import numpy as np
import new_audio as A                                  # voices, cleaning, speech recognition and MP3 settings of the site
from book_text import analysis, first_sense, hard_words
SR = A.SR; said = []
def log(m): said.append(m); print(m, flush=True)
def stamp(t): ms = round(max(0, t) * 1000); return f'{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}'
def write_srt(path, cues):
    with open(path + '.new', 'w', encoding='utf-8') as f: f.write(''.join(f'{n}\n{stamp(a)} --> {stamp(b)}\n{t}\n\n' for n, (a, b, t) in enumerate(cues, 1)))
    os.replace(path + '.new', path)
def read_srt(path):
    raw = open(path, 'rb').read()
    try: s = raw.decode('utf-8-sig')
    except UnicodeDecodeError: s = raw.decode('cp1252')
    sec = lambda x: sum(float(v) * k for v, k in zip(reversed(x.replace(',', '.').split(':')), (1, 60, 3600))); out = []
    for b in re.split(r'\n\s*\n', s.replace('\r', '')):
        m = re.search(r'([\d:]+[.,]\d+)\s*-->\s*([\d:]+[.,]\d+)[^\n]*\n(.*)', b, re.S)
        if m: out.append((sec(m[1]), sec(m[2]), re.sub(r'<[^>]*>|\s+', lambda k: ' ' if k[0].isspace() else '', m[3]).strip()))
    return [c for c in out if c[2]]
def sentences(cues):                                   # the same rule as sentences() in js/book/own.js
    out = []; c = None
    for a, b, t in cues:
        if not re.search(r'[^\W\d_]', t): continue
        if c and (re.search(r'[.!?…]["”»\')]*$', c[2]) or a - c[1] > 1.5 or b - c[0] > 15 or len(c[2]) > 200): out.append(c); c = None
        c = [c[0], b, c[2] + ' ' + t] if c else [a, b, t]
    return out + ([c] if c else [])

# ------------------------------------------------------------------ voices, with a store of finished clips
class Voice:
    def __init__(self, folder): self.dir = os.path.join(folder, 'parts'); os.makedirs(self.dir, exist_ok=True); self.v = {}; self.ear = A.Ear(); self.weak = []
    def clip(self, lang, voice, text, check=True):
        p = os.path.join(self.dir, hashlib.md5(f'{lang}|{voice}|{text}'.encode()).hexdigest()[:16] + '.npy')
        if os.path.exists(p): return np.load(p)
        v = self.v.get(lang) or self.v.setdefault(lang, {'sv': A.Swedish, 'en': A.English}[lang]()); best = None; spoken = A.spoken(text) if lang == 'sv' else text
        for take in range(4 if check else 1):
            raw, sr = v.say(spoken, voice, take); x = A.clean(raw, sr, lang == 'sv' and len(text) > 3)
            if x is None: continue
            n = int(len(x) * SR / sr); x = np.interp(np.arange(n) * sr / SR, np.arange(len(x)), x).astype(np.float32) if sr != SR else x
            q, h = self.ear.hears(x, SR, (spoken, text), lang) if check else (1, '')
            if best is None or q > best[0]: best = (q, h, x)
            if q >= .93: break
        if best is None: raise RuntimeError(f'the voice says nothing for "{text}"')
        if best[0] < .85: self.weak.append(f'{text}  (heard: {best[1]})')
        np.save(p, best[2]); return best[2]
silence = lambda s: np.zeros(int(s * SR), np.float32)
class Track:
    def __init__(self): self.x = []; self.t = 0; self.cues = []
    def add(self, x, label=None):
        if label: self.cues.append((self.t, self.t + len(x) / SR, label))
        self.x.append(x); self.t += len(x) / SR
    def save(self, path): A.mp3(np.concatenate(self.x), SR, path)

SAY = dict(say_words='First, a few words from this chapter.', say_again='Once more. Do you remember them?', say_story='Now the story. Just listen.', say_marks='Now the places you marked.',
           say_none='You marked nothing. Here are a few good sentences from the chapter.', say_q='And now, some questions about the story.')
def extras(V, base, english, words, questions):
    """book.extra.mp3 + .srt: label → place. e<n> = sentence n in English, w <id> / W <id> = a word in Swedish / English, q<n> a<n> = question, answer"""
    T = Track(); L = analysis()['lemmas']; t0 = time.time()
    def put(label, *a, **k): T.add(V.clip(*a, **k), label); T.add(silence(.35))
    for k, t in SAY.items(): put(k, 'en', 'am_michael', t)
    for l in words: put('w ' + l, 'sv', 'F2', L[l]['l'], check=False); put('W ' + l, 'en', 'am_michael', first_sense(L[l]['en']), check=False)
    for n, q in enumerate(questions): put(f'q{n}', 'sv', 'M1', q['q']); put(f'a{n}', 'sv', 'F2', q['a'])
    for n, e in enumerate(english):
        if e: put(f'e{n}', 'en', 'am_michael', e, check=False)
        if n % 50 == 49: print(f'  English voice: {n + 1} of {len(english)}, about {round((time.time() - t0) / (n + 1) * (len(english) - n - 1) / 60)} min left', flush=True)
    T.save(base + '.extra.mp3'); write_srt(base + '.extra.srt', T.cues)
def describe(base, title, ss, questions=(), best=()):
    """book.json: what the subtitle files cannot hold. ss = sentences → the words used more rarely"""
    B = analysis(); site = {x['id'] for x in json.load(open(os.path.join(ROOT, 'data', 'lex.json'), encoding='utf-8'))}; new = {}; unknown = {}
    s = []
    for n, t in enumerate(ss):
        toks = B['tag_tokens'](t); tk = B['pack_tokens'](toks)
        for k in toks:
            if k['k'] == 'unk': unknown.setdefault(k['t'], t)
        for k in tk:
            if k[4] == 'w' and k[2] and k[2] not in site: new[k[2]] = B['lemmas'][k[2]]
        s.append(dict(sv=t, tk=tk, **({'best': 1} if n in best else {})))
    def entry(i, e):
        f = {}
        for w, tag in e['forms']: f.setdefault(tag, w)
        return dict(id=i, l=e['l'], p=e['p'], g=e.get('g'), en=e['en'], ru=e['ru'], rank=e['rank'], b=e['b'], cefr=e['cefr'], f=f)
    lex = [entry(i, e) for i, e in new.items()]
    A.dump(dict(title=title[0], title_en=title[1], title_ru=title[2], s=s, q=list(questions), lex=lex), base + '.json', separators=(',', ':'))
    return [w[0] for w in hard_words(s)], unknown
def pack(folder, name):
    z = os.path.join(folder, name + '.zip')
    with zipfile.ZipFile(z + '.new', 'w', zipfile.ZIP_STORED) as f:
        for p in sorted(glob.glob(os.path.join(glob.escape(folder), glob.escape(name) + '.*'))):
            if not p.endswith(('.zip', '.new', '.tmp', '.txt')): f.write(p, os.path.basename(p))
    os.replace(z + '.new', z); return z

# ------------------------------------------------------------------ a text
def from_text(path):
    name = os.path.splitext(os.path.basename(path))[0]; folder = os.path.join(OUT, name); os.makedirs(folder, exist_ok=True); base = os.path.join(folder, name)
    title = [name, '', '']; voices = {}; lines = []; best = set(); qs = []; bad = []; B = analysis()
    for n, l in enumerate(open(path, encoding='utf-8-sig'), 1):
        l = l.strip()
        if l.startswith('##'): lines.append(None); continue
        if not l or l[0] == '#': continue
        if l.startswith('title:'): title = ([x.strip() for x in l[6:].split('|')] + ['', ''])[:3]; continue
        if l.startswith('names:'): B['NAMES'].update(x.strip() for x in l[6:].split(',')); continue
        if l.startswith('voices:'): voices = dict(x.strip().split('=') for x in l[7:].split(',')); continue
        p = [x.strip() for x in l.lstrip('*?').split('||')]
        if l[0] == '?':
            if len(p) != 6: bad.append(f'line {n}: ? question || right || wrong || wrong || question en || right en'); continue
            qs.append(dict(q=p[0], a=p[1], d=p[2:4], en=p[4], aen=p[5])); continue
        if len(p) > 2 or not p[0]: bad.append(f'line {n}: svenska || English'); continue
        m = re.match(r'(\w+): ', p[0]); who = 'F2'
        if m and m[1] in voices: who = voices[m[1]]; p[0] = p[0][m.end():]
        if l[0] == '*': best.add(sum(x is not None for x in lines))
        lines.append((who, p[0], p[1] if len(p) > 1 else ''))
    if bad: log(f'{name}: there is a mistake, nothing was made.\n   ' + '\n   '.join(bad)); return
    V = Voice(folder); T = Track(); T.add(silence(.5)); en = []; done = 0; total = sum(x is not None for x in lines)
    for l in lines:
        if l is None:
            if T.cues: T.add(silence(.9))
            continue
        T.add(V.clip('sv', l[0], l[1]), l[1]); T.add(silence(.15 if l[1].endswith(':') else .4)); en.append(l[2]); done += 1
        if done % 10 == 0: print(f'  Swedish voice: {done} of {total}', flush=True)
    T.add(silence(.6)); T.save(base + '.mp3'); write_srt(base + '.srt', T.cues)
    if any(en): write_srt(base + '.en.srt', [(a, b, e) for (a, b, _), e in zip(T.cues, en) if e])
    words, unknown = describe(base, title, [c[2] for c in T.cues], qs, best)
    if not args.no_voice: extras(V, base, en, words, qs)
    z = pack(folder, name); log(f'{name}: {T.t / 60:.1f} min, {total} lines. Open this in the game: {z}')
    if unknown: log(f'   {len(unknown)} words cannot be tapped, because the game does not know them: ' + ', '.join(list(unknown)[:40]))
    if V.weak: log('   Please listen to these lines, speech recognition was not sure:\n      ' + '\n      '.join(V.weak))

# ------------------------------------------------------------------ an MP3
def listen(mp3, task):
    from faster_whisper import WhisperModel
    # Swedish: the model of the National Library of Sweden (KBLab), better than the ordinary one; it cannot translate, so that is done by the ordinary one
    print(f'  {"writing down the text" if task == "transcribe" else "translating"} (the model is downloaded the first time)…', flush=True)
    m = WhisperModel('KBLab/kb-whisper-small' if task == 'transcribe' else 'small', device='cpu', compute_type='int8'); t0 = time.time(); at = shown = 0.0
    # The file is read in parts of 20 minutes, so that a book of many hours does not fill the memory. The last piece of a part may be cut in the middle: the next part starts with it.
    while True:
        x = read_part(mp3, at); last = len(x) < PART * 16000 - 1600; held = None
        if len(x) < 1600: return
        for s in m.transcribe(x, language='sv', task=task, beam_size=5, vad_filter=True, word_timestamps=task == 'transcribe', condition_on_previous_text=False)[0]:
            if held: yield held
            held = SimpleNamespace(start=s.start + at, end=s.end + at, text=s.text, words=[SimpleNamespace(start=w.start + at, end=w.end + at, word=w.word) for w in s.words or []])
            if held.end - shown > 300: shown = held.end; print(f'  {shown / 60:.0f} min of the book done, {(time.time() - t0) / 60:.0f} min of work', flush=True)
        if last:
            if held: yield held
            return
        if held and held.start > at + PART / 2: at = held.start
        else:
            if held: yield held
            at += PART
PART = 1200
def read_part(mp3, at):
    r = subprocess.run([A.FFMPEG, '-loglevel', 'error', '-ss', f'{at:.3f}', '-t', str(PART), '-i', mp3, '-vn', '-ac', '1', '-ar', '16000', '-f', 's16le', '-'], stdout=subprocess.PIPE, check=True)
    return np.frombuffer(r.stdout, np.int16).astype(np.float32) / 32768
def write_down(mp3):
    cues = []; c = None
    for s in listen(mp3, 'transcribe'):
        for w in s.words or []:
            t = w.word
            if c and (re.search(r'[.!?…]["”»\')]*$', c[2]) or w.start - c[1] > 1.2 or (w.end - c[0] > 12 and c[2].endswith((',', ';', ':')))): cues.append(c); c = None
            c = [c[0], w.end, c[2] + t] if c else [w.start, w.end, t.lstrip()]
    return [tuple(x) for x in cues + ([c] if c else [])]
OTHER = ('.mp4', '.m4a', '.m4b', '.webm', '.ogg', '.opus', '.wav', '.flac', '.mkv', '.aac')
def to_mp3(path):
    """Any sound or video file → book.mp3 next to it (mono, 64 kbit/s: speech needs no more; a picture in a video is dropped)."""
    out = os.path.splitext(path)[0] + '.mp3'
    if not os.path.exists(out):
        import imageio_ffmpeg
        log(f'{os.path.basename(path)}: making {os.path.basename(out)} (a few minutes for a long book)')
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-v', 'error', '-y', '-i', path, '-vn', '-ac', '1', '-ar', '24000', '-b:a', '64k', out + '.tmp.mp3'], check=True)
        os.replace(out + '.tmp.mp3', out)
    return out
def from_mp3(path):
    if path.lower().endswith(OTHER): path = to_mp3(path)
    name = os.path.splitext(os.path.basename(path))[0]; src = os.path.dirname(os.path.abspath(path)); folder = os.path.join(OUT, name); os.makedirs(folder, exist_ok=True); base = os.path.join(folder, name)
    for e in ('.mp3', '.srt', '.sv.srt', '.en.srt', '.ru.srt'):
        f = os.path.join(src, name + e)
        if os.path.exists(f) and os.path.abspath(f) != os.path.abspath(base + e): shutil.copy2(f, base + e)
    own = next((base + e for e in ('.sv.srt', '.srt') if os.path.exists(base + e)), None); made = []
    if not own: own = base + '.srt'; write_srt(own, write_down(base + '.mp3')); made.append('the Swedish text')
    if not any(os.path.exists(base + e) for e in ('.en.srt', '.ru.srt')):
        write_srt(base + '.en.srt', [(s.start, s.end, s.text.strip()) for s in listen(base + '.mp3', 'translate')]); made.append('the English translation (by computer, expect mistakes)')
    ss = sentences(read_srt(own))
    words, unknown = hard_words([dict(tk=analysis()['pack_tokens'](analysis()['tag_tokens'](s[2]))) for s in ss]), 0
    if not args.no_voice and not os.path.exists(base + '.extra.mp3'):
        en = [''] * len(ss); k = 0
        for a, b, t in (read_srt(base + '.en.srt') if os.path.exists(base + '.en.srt') else []):       # each line to the sentence it overlaps most
            while k < len(ss) - 1 and ss[k][1] <= a: k += 1
            near = [(min(b, s[1]) - max(a, s[0]), i) for i, s in enumerate(ss[k:k + 12], k)]; o, i = max(near) if near else (0, 0)
            if o > 0: en[i] = (en[i] + ' ' + t).strip()
        extras(Voice(folder), base, en, [w[0] for w in words], []); made.append('the English voice')
    z = pack(folder, name); log(f"{name}: made {', '.join(made) or 'nothing new'}. Open this in the game: {z}")

if __name__ == '__main__':
    todo = args.files or [f for f in glob.glob(os.path.join(OUT, 'src', '*.txt')) + [f for f in glob.glob(os.path.join(OUT, '*.*')) if f.lower().endswith(('.mp3',) + OTHER) and not (f.lower().endswith(OTHER) and os.path.exists(os.path.splitext(f)[0] + '.mp3'))] if not os.path.exists(os.path.join(OUT, os.path.splitext(os.path.basename(f))[0], os.path.splitext(os.path.basename(f))[0] + '.zip'))]
    if not todo: log('Nothing to do. Put book.mp3 (and book.srt, book.en.srt if you have them) into my-books, or drag a file onto my_book.bat.')
    for f in todo:
        print(os.path.basename(f), flush=True)
        try: (from_text if f.lower().endswith('.txt') else from_mp3)(f)
        except Exception as e: log(f'{os.path.basename(f)}: stopped, {type(e).__name__}: {e}')
    os.makedirs(OUT, exist_ok=True); open(os.path.join(OUT, 'report.txt'), 'w', encoding='utf-8').write(time.strftime('%Y-%m-%d %H:%M\n') + '\n'.join(said) + '\n')
