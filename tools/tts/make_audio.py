"""Swedish voice clips for the site — run on your own PC (the .bat files do everything).

  --samples                 a few test sentences with every engine/voice → tools/tts/samples/index.html
  --engine piper|supertonic --voice NAME   generate clips:
        audio/s/<sentence id>.mp3    every sentence (data/sentences.json)
        audio/t/<text id>_<n>.mp3    every sentence of every graded text
        audio/w/<lemma id>.mp3       every word (base form)
        audio/p/<word>.mp3           minimal pairs / accent / sj-tj words
  --only s,t,w,p            limit to some folders     --force   regenerate existing files
  --verify                  check all clips (frame analysis + optional speech recognition) → tools/tts/report.html
  --redo-flagged            regenerate the clips the last --verify flagged (other speed / seed)

Every clip is cleaned: silence trimmed, a short separate "uh"-like burst before the speech is cut off
(some TTS models add one), loudness normalised, then encoded to MP3 (mono 24 kHz 48 kbit/s).
Finally data/audio.json ({"v":2,"s":{id: hash8},...} of available clips) and data/files.json + sw.js version are updated.
"""
import argparse, hashlib, json, os, re, shutil, subprocess, sys, tempfile, unicodedata, urllib.request, webbrowser
import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
AUDIO = os.path.join(ROOT, 'audio'); DATA = os.path.join(ROOT, 'data')
MODELS = os.path.join(HERE, 'models')
PIPER_VOICES = {   # rhasspy/piper-voices (MIT); NST Swedish recordings
    'sv_SE-nst-medium': 'https://huggingface.co/rhasspy/piper-voices/resolve/main/sv/sv_SE/nst/medium/sv_SE-nst-medium',
    'sv_SE-lisa-medium': 'https://huggingface.co/rhasspy/piper-voices/resolve/main/sv/sv_SE/lisa/medium/sv_SE-lisa-medium',
}
ap = argparse.ArgumentParser()
ap.add_argument('--samples', action='store_true')
ap.add_argument('--engine', default='piper', choices=['piper', 'supertonic'])
ap.add_argument('--voice', default='')
ap.add_argument('--only', default='s,t,w,p')
ap.add_argument('--force', action='store_true')
ap.add_argument('--speed', type=float, default=1.0, help='speaking rate (1 = normal; 0.9 = a little slower)')
ap.add_argument('--steps', type=int, default=16, help='Supertonic quality steps')
ap.add_argument('--verify', action='store_true')
ap.add_argument('--whisper', default='small', help='faster-whisper model for --verify (tiny/base/small/medium, "" = no ASR)')
ap.add_argument('--redo-flagged', action='store_true')
ap.add_argument('--limit', type=int, default=0, help='only the first N clips per folder (testing)')
args = ap.parse_args()

try:
    import imageio_ffmpeg; FFMPEG = imageio_ffmpeg.get_ffmpeg_exe()
except Exception:
    FFMPEG = shutil.which('ffmpeg') or 'ffmpeg'

def slug(w):
    w = w.lower().replace('å', 'aa').replace('ä', 'ae').replace('ö', 'oe').replace('é', 'e')
    return re.sub(r'[^a-z0-9]+', '_', unicodedata.normalize('NFKD', w).encode('ascii', 'ignore').decode()).strip('_')

# ------------------------------------------------------------------ what to say
def jobs():
    S = json.load(open(os.path.join(DATA, 'sentences.json'), encoding='utf-8'))
    T = json.load(open(os.path.join(DATA, 'texts.json'), encoding='utf-8'))
    L = json.load(open(os.path.join(DATA, 'lex.json'), encoding='utf-8'))
    snd = json.load(open(os.path.join(DATA, 'sounds.json'), encoding='utf-8'))
    out = {'s': [(s['id'], s['sv']) for s in S],
           't': [(f"{t['id']}_{i}", s['sv']) for t in T for i, s in enumerate(t['s'])],
           'w': [(x['id'], x['l']) for x in L],
           'p': []}
    seen = set()
    for p in snd['pairs']:
        for w in (p['a'], p['b']):
            if w not in seen: seen.add(w); out['p'].append((slug(w), w))
    for x in snd['sorts']:
        if x['w'] not in seen: seen.add(x['w']); out['p'].append((slug(x['w']), x['w']))
    return out

# ------------------------------------------------------------------ engines
class Piper:
    def __init__(self, voice):
        try: from piper_tts import PiperVoice
        except ImportError: from piper import PiperVoice
        voice = voice or 'sv_SE-nst-medium'
        os.makedirs(MODELS, exist_ok=True)
        onnx = os.path.join(MODELS, voice + '.onnx')
        if not os.path.exists(onnx):
            url = PIPER_VOICES.get(voice)
            if not url: sys.exit(f'Unknown Piper voice {voice}. Put {voice}.onnx and .onnx.json into {MODELS}.')
            for ext in ('.onnx', '.onnx.json'):
                print('downloading', voice + ext, '…'); urllib.request.urlretrieve(url + ext + '?download=true', onnx.replace('.onnx', ext))
        self.v = PiperVoice.load(onnx); self.sr = self.v.config.sample_rate; self.name = 'piper:' + voice
    def say(self, text, speed=1.0, seed=0):
        length = 1.0 / max(0.5, speed)
        try:                                   # piper-tts ≥ 1.3
            try: from piper_tts import SynthesisConfig
            except ImportError: from piper import SynthesisConfig
            cfg = SynthesisConfig(length_scale=length, noise_scale=0.667 + 0.02 * seed, noise_w_scale=0.8)
            return np.concatenate([c.audio_float_array for c in self.v.synthesize(text, syn_config=cfg)]).astype(np.float32)
        except ImportError:                    # piper-tts 1.2
            import io, wave
            buf = io.BytesIO()
            with wave.open(buf, 'wb') as wf:
                self.v.synthesize(text, wf, length_scale=length)
            buf.seek(0); x, _ = sf.read(buf, dtype='float32'); return x

class Supertonic:
    def __init__(self, voice):
        from supertonic import TTS
        print('Loading Supertonic-3 (first run downloads the model, ~300 MB)…')
        self.t = TTS(model='supertonic-3'); self.sr = self.t.sample_rate
        self.voices = list(self.t.voice_style_names); voice = (voice or 'F1').upper()
        if voice not in self.voices: sys.exit(f'Unknown voice {voice}: {self.voices}')
        self.style = self.t.get_voice_style(voice); self.name = 'supertonic:' + voice; self.vname = voice
    def say(self, text, speed=1.0, seed=0):
        try:
            wav, _ = self.t.synthesize(text, voice_style=self.style, total_steps=args.steps + 2 * seed, speed=speed, lang='sv')
        except Exception as e:
            sys.exit(f'Supertonic could not speak Swedish ({e}). Use --engine piper.')
        return np.asarray(wav, np.float32).reshape(-1)

def engine(name, voice):
    return Piper(voice) if name == 'piper' else Supertonic(voice)

# ------------------------------------------------------------------ cleaning & analysis
def frames(x, sr, ms=10):
    w = max(1, int(sr * ms / 1000)); n = len(x) // w
    e = np.array([np.sqrt(np.mean(x[i * w:(i + 1) * w] ** 2)) + 1e-9 for i in range(n)])
    return w, 20 * np.log10(e / (e.max() + 1e-9))

def segments(db, thr=-35, min_gap=4):
    """voiced segments [(start_frame, end_frame)] separated by ≥ min_gap quiet frames"""
    on = db > thr; segs = []; i = 0; n = len(on)
    while i < n:
        if on[i]:
            j = i
            while j < n and (on[j] or (j + min_gap < n and on[j:j + min_gap].any())): j += 1
            segs.append((i, j)); i = j
        else: i += 1
    return segs

def analyse(x, sr, text):
    """→ dict of problems found by frame analysis"""
    w, db = frames(x, sr)
    segs = segments(db)
    dur = len(x) / sr; issues = []
    if not segs: return {'dur': dur, 'issues': ['silent']}
    # an isolated short burst before the speech = the typical "uh" artefact
    if len(segs) >= 2:
        a, b = segs[0]; c, _ = segs[1]
        if (b - a) * w / sr < 0.18 and (c - b) * w / sr > 0.06 and len(text) > 3:
            issues.append('leading-burst')
    letters = len(re.sub(r'[^A-Za-zÅÄÖåäöé]', '', text))
    expected = 0.25 + letters * 0.075
    if dur < expected * 0.45: issues.append('too-short')
    if dur > expected * 2.4 + 0.6: issues.append('too-long')
    if np.mean(np.abs(x) > 0.985) > 0.002: issues.append('clipping')
    # long pause inside a short clip
    gaps = [(segs[k + 1][0] - segs[k][1]) * w / sr for k in range(len(segs) - 1)]
    if gaps and max(gaps) > 0.9: issues.append('long-pause')
    return {'dur': round(dur, 2), 'issues': issues}

def clean(x, sr, text):
    if not len(x): return x
    w, db = frames(x, sr); segs = segments(db)
    if not segs: return x
    first = 0
    if len(segs) >= 2:
        a, b = segs[0]; c, _ = segs[1]
        if (b - a) * w / sr < 0.18 and (c - b) * w / sr > 0.06 and len(text) > 3:
            first = 1                       # drop the leading burst
    a = max(0, segs[first][0] * w - int(0.03 * sr)); b = min(len(x), segs[-1][1] * w + int(0.08 * sr))
    x = x[a:b].copy()
    fi, fo = int(0.008 * sr), int(0.04 * sr)
    if len(x) > fi + fo: x[:fi] *= np.linspace(0, 1, fi); x[-fo:] *= np.linspace(1, 0, fo)
    peak = np.abs(x).max()
    return (x / peak * 0.89).astype(np.float32) if peak > 0 else x

def save_mp3(x, sr, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    pad = np.zeros(int(0.05 * sr), np.float32)
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as t:
        sf.write(t.name, np.concatenate([pad, x, pad]), sr)
    subprocess.run([FFMPEG, '-y', '-loglevel', 'error', '-i', t.name, '-ac', '1', '-ar', '24000', '-b:a', '48k', path], check=True)
    os.unlink(t.name)

def load_mp3(path):
    with tempfile.NamedTemporaryFile(suffix='.wav', delete=False) as t: name = t.name
    subprocess.run([FFMPEG, '-y', '-loglevel', 'error', '-i', path, '-ac', '1', '-ar', '16000', name], check=True)
    x, sr = sf.read(name, dtype='float32'); os.unlink(name); return x, sr

def write_manifest():
    import hashlib
    man = {'v': 2}      # {"v":2,"s":{id: md5(mp3)[:8]}}: the hash becomes ?v= on the clip URL, so a regenerated clip is re-downloaded
    for f in ('s', 't', 'w', 'p'):
        d = os.path.join(AUDIO, f)
        names = sorted(n[:-4] for n in os.listdir(d) if n.endswith('.mp3')) if os.path.isdir(d) else []
        man[f] = {n: hashlib.md5(open(os.path.join(d, n + '.mp3'), 'rb').read()).hexdigest()[:8] for n in names}
    json.dump(man, open(os.path.join(DATA, 'audio.json'), 'w'), separators=(',', ':'))
    subprocess.run([sys.executable, os.path.join(ROOT, 'tools', 'list_files.py')], check=False)
    print('data/audio.json:', {k: len(v) for k, v in man.items() if k != 'v'})

# ------------------------------------------------------------------ samples page
if args.samples:
    out = os.path.join(HERE, 'samples'); os.makedirs(out, exist_ok=True)
    tests = ['Hej! Hur mår du idag?', 'Jag har bott i Sverige i fem år.', 'Försäkringskassan har skickat ett brev.',
             'anden', 'tomten', 'tak', 'tack', 'sjö', 'kjol', 'Igår regnade det hela dagen.']
    rows = []
    engines = []
    for v in PIPER_VOICES:
        try: engines.append(Piper(v))
        except Exception as e: print('Piper', v, 'failed:', e)
    try:
        st = Supertonic('F1'); engines.append(st)
        for v in st.voices[1:]:
            e2 = Supertonic.__new__(Supertonic); e2.t, e2.sr, e2.voices = st.t, st.sr, st.voices
            e2.style = st.t.get_voice_style(v); e2.name = 'supertonic:' + v; engines.append(e2)
    except SystemExit as e: print(e)
    except Exception as e: print('Supertonic failed:', e)
    for E in engines:
        cells = []
        for i, t in enumerate(tests):
            try:
                raw = E.say(t); x = clean(raw, E.sr, t); a = analyse(raw, E.sr, t)
                f = f'{slug(E.name)}_{i}.mp3'; save_mp3(x, E.sr, os.path.join(out, f))
                flag = f"<br><b style='color:#b4443a'>{', '.join(a['issues'])}</b>" if a['issues'] else ''
                cells.append(f'<td><audio controls preload="none" src="{f}"></audio><br><small>{t}</small>{flag}</td>')
            except SystemExit as e:
                cells.append(f'<td>{e}</td>'); break
        rows.append(f'<tr><th>{E.name}</th>{"".join(cells)}</tr>'); print('done', E.name)
    html = f'''<!doctype html><meta charset="utf-8"><title>Swedish voices</title>
<style>body{{font-family:sans-serif;padding:16px}}td,th{{padding:6px;border-bottom:1px solid #ddd;vertical-align:top}}audio{{width:150px}}</style>
<h2>Swedish voices — choose one, then run 2_make_all_audio.bat</h2>
<p>Red text = problems found automatically (e.g. a short noise before the speech). Listen especially to
<i>anden</i>/<i>tomten</i> (word accent) and <i>tak/tack</i> (vowel length).</p><table>{"".join(rows)}</table>'''
    open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(html)
    webbrowser.open('file:///' + os.path.join(out, 'index.html').replace('\\', '/'))
    sys.exit(0)

# ------------------------------------------------------------------ verify
FLAGS = os.path.join(HERE, 'flagged.json')
def norm_words(s): return re.sub(r'[^a-zåäöé0-9 ]', ' ', s.lower()).split()
def wer(ref, hyp):
    r, h = norm_words(ref), norm_words(hyp)
    d = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        prev, d[0] = d[0], i
        for j in range(1, len(h) + 1):
            prev, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, prev + (r[i - 1] != h[j - 1]))
    return d[len(h)] / max(1, len(r))

if args.verify:
    J = jobs(); asr = None
    if args.whisper:
        try:
            from faster_whisper import WhisperModel
            print('Loading faster-whisper', args.whisper, '(first run downloads it)…')
            asr = WhisperModel(args.whisper, device='cpu', compute_type='int8')
        except Exception as e:
            print('No speech recognition (pip install faster-whisper):', e)
    flagged = []; n = 0
    for f in args.only.split(','):
        for cid, text in J.get(f, [])[: args.limit or None]:
            p = os.path.join(AUDIO, f, cid + '.mp3')
            if not os.path.exists(p): continue
            x, sr = load_mp3(p); a = analyse(x, sr, text); n += 1
            if asr and f in ('s', 't') or (asr and f in ('w', 'p') and a['issues']):
                segs, _ = asr.transcribe(p, language='sv', beam_size=1, vad_filter=False)
                hyp = ' '.join(s.text for s in segs).strip(); a['heard'] = hyp
                e = wer(text, hyp); a['wer'] = round(e, 2)
                if f in ('s', 't') and e > 0.25: a['issues'].append(f'asr-mismatch')
                if norm_words(hyp)[:1] and norm_words(hyp)[0] in ('öh', 'eh', 'äh', 'ah', 'öhm', 'mm') : a['issues'].append('asr-filler')
            if a['issues']:
                flagged.append({'f': f, 'id': cid, 'text': text, **a})
            if n % 200 == 0: print(f'  checked {n}, flagged {len(flagged)}')
    json.dump(flagged, open(FLAGS, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    rows = ''.join(f"<tr><td>{x['f']}/{x['id']}</td><td><audio controls preload='none' src='../../audio/{x['f']}/{x['id']}.mp3'></audio></td>"
                   f"<td>{x['text']}</td><td>{x.get('heard', '')}</td><td><b>{', '.join(x['issues'])}</b></td></tr>" for x in flagged)
    html = f'''<!doctype html><meta charset="utf-8"><title>Audio check</title>
<style>body{{font-family:sans-serif;padding:16px}}td{{padding:4px 8px;border-bottom:1px solid #ddd;vertical-align:top}}audio{{width:180px}}</style>
<h2>Audio check: {len(flagged)} of {n} clips flagged</h2><p>Run <code>4_redo_flagged.bat</code> to regenerate them, or delete a file to fall back to the browser voice.</p>
<table><tr><th>clip</th><th></th><th>text</th><th>speech recognition heard</th><th>problem</th></tr>{rows}</table>'''
    open(os.path.join(HERE, 'report.html'), 'w', encoding='utf-8').write(html)
    print(f'\n{len(flagged)} of {n} clips flagged → tools/tts/report.html')
    webbrowser.open('file:///' + os.path.join(HERE, 'report.html').replace('\\', '/'))
    sys.exit(0)

# ------------------------------------------------------------------ generate
cfg_path = os.path.join(HERE, 'last_voice.json')
if args.redo_flagged:
    if not os.path.exists(FLAGS): sys.exit('Run --verify first.')
    flagged = json.load(open(FLAGS, encoding='utf-8'))
    if os.path.exists(cfg_path) and not args.voice:
        c = json.load(open(cfg_path)); args.engine, args.voice = c['engine'], c['voice']
    E = engine(args.engine, args.voice)
    for k, x in enumerate(flagged):
        best = None
        for seed, spd in ((1, args.speed * 0.95), (2, args.speed), (3, args.speed * 0.9)):
            raw = E.say(x['text'], spd, seed); a = analyse(raw, E.sr, x['text'])
            if best is None or len(a['issues']) < len(best[1]['issues']): best = (raw, a)
            if not a['issues']: break
        save_mp3(clean(best[0], E.sr, x['text']), E.sr, os.path.join(AUDIO, x['f'], x['id'] + '.mp3'))
        print(f"  {k + 1}/{len(flagged)} {x['f']}/{x['id']}: {best[1]['issues'] or 'ok'}")
    write_manifest(); sys.exit(0)

E = engine(args.engine, args.voice)
json.dump({'engine': args.engine, 'voice': args.voice}, open(cfg_path, 'w'))
J = jobs(); total = 0; problems = 0
for f in args.only.split(','):
    items = J.get(f, [])[: args.limit or None]
    print(f'{f}: {len(items)} clips')
    for k, (cid, text) in enumerate(items):
        path = os.path.join(AUDIO, f, cid + '.mp3')
        if os.path.exists(path) and not args.force: continue
        speed = args.speed * (0.9 if f in ('w', 'p') else 1.0)
        raw = E.say(text, speed); a = analyse(raw, E.sr, text)
        if a['issues'] and a['issues'] != ['leading-burst']:          # one retry with another seed
            raw2 = E.say(text, speed * 0.95, 1); a2 = analyse(raw2, E.sr, text)
            if len(a2['issues']) < len(a['issues']): raw, a = raw2, a2
        if a['issues']: problems += 1
        save_mp3(clean(raw, E.sr, text), E.sr, path); total += 1
        if (k + 1) % 100 == 0: print(f'  {k + 1}/{len(items)}')
print(f'\nGenerated {total} clips with {E.name} ({problems} with possible problems — run 3_verify_audio.bat).')
write_manifest()
