"""Can the Swedish voices say everyday fast speech? Records each sentence as written and as people say it, listens with speech recognition, and
makes a page to compare: tools/tts/samples/fast/index.html. Changes nothing in the game.

    tools\\tts\\.venv\\Scripts\\python.exe tools\\tts\\test_fast_speech.py"""
import difflib, html, os, re, subprocess, sys
import numpy as np
sys.stdout.reconfigure(encoding='utf-8', errors='replace')
import imageio_ffmpeg, speed
speed.apply()
from supertonic import TTS
from faster_whisper import WhisperModel
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'samples', 'fast'); os.makedirs(OUT, exist_ok=True)
S = [('Jag ska gå nu.', 'Ja ska gå nu.'), ('Det är inte så dyrt.', 'De e inte så dyrt.'), ('Är det någon som vill ha kaffe och bullar?', 'E de nån som vill ha kaffe å bullar?'),
     ('Vad är det för något?', 'Va e de för nåt?'), ('Har du sett dem i dag?', 'Har du sett dom ida?'), ('Sedan sade han att han skulle ringa mig.', 'Sen sa han att han skulle ringa mej.'),
     ('Jag vet inte vad jag ska säga.', 'Ja vet inte va ja ska säja.'), ('Vi har varit och handlat.', 'Vi har vart å handlat.')]
tts = TTS(model='supertonic-3', intra_op_num_threads=speed.threads()); ear = WhisperModel('small', device='cpu', compute_type='int8', cpu_threads=speed.threads()); rows, lines = [], []
bare = lambda s: re.sub(r'[^a-zåäö]', '', s.lower())
for i, (written, fast) in enumerate(S):
    for k, text, voice, speed in (('a', written, 'F2', 1), ('b', fast, 'F2', 1.15), ('c', fast, 'M1', 1.15), ('d', fast, 'F4', 1.15)):
        x, _ = tts.synthesize(text, voice_style=tts.get_voice_style(voice), total_steps=16, speed=speed, lang='sv'); x = np.asarray(x, np.float32).reshape(-1); f = f'{i}{k}.mp3'
        subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-loglevel', 'error', '-f', 'f32le', '-ar', str(tts.sample_rate), '-ac', '1', '-i', '-', '-b:a', '64k', os.path.join(OUT, f)], input=x.tobytes(), check=True)
        seg, _ = ear.transcribe(np.interp(np.arange(int(len(x) * 16000 / tts.sample_rate)) * tts.sample_rate / 16000, np.arange(len(x)), x).astype(np.float32), language='sv', beam_size=1); heard = ' '.join(s.text for s in seg).strip()
        q = max(difflib.SequenceMatcher(None, bare(heard), bare(t), False).ratio() for t in (written, fast))
        lines.append(f'{q:.2f} {voice} {len(x) / tts.sample_rate:.1f}s {text} | heard: {heard}'); print(lines[-1], flush=True)
        rows.append(f'<tr><td>{voice}</td><td>{html.escape(text)}</td><td><audio controls preload=none src="{f}"></audio></td><td>{html.escape(heard)}</td><td>{q:.2f}</td></tr>')
open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write('<!doctype html><meta charset=utf-8><title>Fast Swedish</title><h2>As written, then as people say it</h2><table>' + ''.join(rows) + '</table>')
open(os.path.join(OUT, 'report.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
