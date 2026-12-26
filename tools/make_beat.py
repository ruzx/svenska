"""Makes the "Phrases with music" pieces for the Listen page: each phrase is spoken in rhythm over calm music made here from
scratch (no samples). Every piece is exactly 12 bars of 3 s, and the music repeats every 4 bars, so any order of pieces plays
as one continuous song.

    python tools/make_beat.py CLIPS_DIR     (needs numpy, soundfile, ffmpeg)

Reads English c_<chunk>.mp3 / x_<chunk>.mp3 and Swedish sv@c_<chunk>.mp3 / sv@x_<chunk>.mp3 from CLIPS_DIR and writes
beat@<chunk>.mp3 there; then run tools/pack_english.py. The MP3s use no bit reservoir, so they can be cut between frames."""
import json, os, subprocess, sys
import numpy as np
SR, BAR, BARS, FRAME = 24000, 3.0, 12, 144
MUSIC = 0.42      # how loud the music is
N = int(BAR * SR); BEAT = N // 4
FFMPEG = os.environ.get('FFMPEG', 'ffmpeg')          # tools/tts/new_audio.py passes its own
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
rng = np.random.default_rng(7)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)

def note(midi, dur, attack=0.01, decay=1.2, parts=((1, 1), (2, .35), (3, .12), (4, .05))):
    t = np.arange(int(dur * SR)) / SR
    x = sum(a * np.sin(2 * np.pi * hz(midi) * k * t) * np.exp(-t * (k - 1) * 1.5) for k, a in parts)
    fade = np.minimum(1, (dur - t) / 0.08)
    return x * np.minimum(1, t / attack) * np.exp(-t / decay) * np.clip(fade, 0, 1)
def add(x, at, y, gain):
    y = y[:len(x) - at]; x[at:at + len(y)] += gain * y
def lowpass(x, cut):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); return np.fft.irfft(X / (1 + (f / cut) ** 4), len(x))

CHORDS = [(45, [57, 60, 64, 67]), (41, [57, 60, 64, 65]), (48, [55, 59, 60, 64]), (43, [55, 59, 62, 64])]     # Am7 Fmaj7 Cmaj7 G6
def music(style):
    """36 s of backing; every sound has faded out at the end of its bar"""
    x = np.zeros(N * BARS)
    for b in range(BARS):
        root, tones = CHORDS[b % 4]; o = b * N
        for k, m in enumerate(tones):                                       # soft electric piano
            add(x, o + k * 240, note(m, BAR - k * 0.01 - 0.05, 0.02, 1.4), 0.10)
            pad = note(m, BAR - 0.03, 0.7, 6, ((1, 1), (2, .15))); add(x, o, pad, 0.035)
        for beat, g in ((0, 1), (2.5, .7)): add(x, o + int(beat * BEAT), note(root - 12 + 12 * (root < 43), 0.9, 0.01, 0.6, ((1, 1), (2, .3))), 0.22 * g)
        t = np.arange(int(.25 * SR)) / SR
        for beat in (0, 2): add(x, o + int(beat * BEAT), np.sin(2 * np.pi * (48 * t + 2.2 * (1 - np.exp(-t * 28)))) * np.exp(-t * 14), 0.32)
        ns = rng.standard_normal(int(.12 * SR)); tn = np.arange(len(ns)) / SR
        for beat in (1, 3): add(x, o + int(beat * BEAT), lowpass(ns, 3500) * np.exp(-tn * 32), 0.12)
        hat = np.diff(rng.standard_normal(int(.05 * SR) + 1)); th = np.arange(len(hat)) / SR
        for e in range(8): add(x, o + int((e / 2 + (0.08 if e % 2 else 0)) * BEAT), hat * np.exp(-th * 90), 0.018 if e % 2 else 0.028)
        if style and b % 2 == style % 2:                                    # a small melody, different in each style
            for j, beat in enumerate(((0.5, 1.5, 3), (1, 2.5, 3.25), (0, 1.75, 2.5))[style % 3]):
                m = tones[(j * style + b) % 4] + 12
                add(x, o + int(beat * BEAT), note(m, min(1.2, BAR - beat * .75 - .05), 0.005, 0.5, ((1, 1), (3, .1))), 0.05)
    return lowpass(x, 6000)

def load(p, tempo=1):
    raw = subprocess.run([FFMPEG, '-v', 'error', '-i', p, '-af', f'atempo={tempo}', '-f', 'f32le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, np.float32); fit = len(x) / SR / (BAR - .15)
    if fit > 1 and tempo == 1: return load(p, round(fit, 3))              # a long example is spoken a little faster, so it stays in its bar
    return x / (np.sqrt(np.mean(x[np.abs(x) > .02] ** 2)) + 1e-9) * 0.16
PLAN = [(0, 'en'), (1, 'sv'), (2, 'sv'), (4, 'en'), (6, 'sv'), (7, 'xen'), (8, 'xsv'), (9, 'xsv'), (11, 'sv')]        # bars 3, 5 and 10: your turn

if __name__ == '__main__':
    d = sys.argv[1]; back = [music(s) for s in range(4)]; done = 0
    for i, c in enumerate(json.load(open(os.path.join(ROOT, 'data', 'chunks.json'), encoding='utf-8'))):
        f = {'en': f"c_{c['id']}", 'sv': f"sv@c_{c['id']}", 'xen': f"x_{c['id']}", 'xsv': f"sv@x_{c['id']}"}
        out = os.path.join(d, f"beat@{c['id']}.mp3")
        if os.path.exists(out) or not all(os.path.exists(os.path.join(d, v + '.mp3')) for v in f.values()): continue
        v = {k: load(os.path.join(d, p + '.mp3')) for k, p in f.items()}
        voice = np.zeros(N * BARS)
        for bar, k in PLAN: add(voice, bar * N + int(.12 * SR), v[k], 1.0)
        env = np.convolve(np.abs(voice) > .01, np.ones(4800) / 4800, 'same')                    # music steps back a little under the voice
        m = back[i % 4] * (1 - 0.35 * np.clip(env * 2, 0, 1)); x = m * MUSIC + voice; x = np.tanh(x * 1.05)
        ctx = np.concatenate([back[i % 4][-N:] * MUSIC, x, back[i % 4][:N] * MUSIC]).astype(np.float32)  # neighbours, so that cut edges fit
        mp3 = subprocess.run([FFMPEG, '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', '48k', '-reservoir', '0',
                              '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'], input=ctx.tobytes(), capture_output=True, check=True).stdout
        a = round(BAR / .024) + 1; n = round(BAR * BARS / .024)                                  # +1: the encoder's own delay
        open(out, 'wb').write(mp3[a * FRAME:(a + n) * FRAME]); done += 1
    print(done, 'pieces')
