"""Packs the recordings of the Listen page: many clips per file, so the site gets a few files and not thousands.

    python tools/pack_english.py CLIPS_DIR      

CLIPS_DIR has English clips <sentence id>.mp3, <text id>_<n>.mp3, b_<grammar>_<n>.mp3 and b_<grammar>_tip.mp3 (tools/src/builders.txt),
p_<pair>_<0|1>.mp3, say_*.mp3; Swedish extras sv@<id>.mp3 (b_…, q_/a_ = story questions); phrases over music beat@<chunk id>.mp3.

Writes audio/en/NN.mp3 and data/en.json. Existing packs stay as they are; only clips that are not in a pack yet are added, sorted
by difficulty so that one session needs few files. Clips must be mono, 24 kHz, 48 kbit/s MP3 like the Swedish ones.
Run tools/list_files.py afterwards."""
import hashlib, json, os, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZE = 1_500_000
out = os.path.join(ROOT, 'audio', 'en'); os.makedirs(out, exist_ok=True)
index = os.path.join(ROOT, 'data', 'en.json')
man = json.load(open(index, encoding='utf-8')) if os.path.exists(index) else {'packs': [], 'clips': {}}
load = lambda f: json.load(open(os.path.join(ROOT, 'data', f), encoding='utf-8'))
order = [f"{t['id']}_{i}" for t in load('texts.json') for i in range(len(t['s']))], [s['id'] for s in sorted(load('sentences.json'), key=lambda s: s['b'])]
known = set(order[0]) | set(order[1])
rest = sorted(f[:-4] for f in os.listdir(sys.argv[1]) if f.endswith('.mp3') and f[:-4] not in known)
order = (order[0], [i for i in rest if not i.startswith('beat@')], [i for i in rest if i.startswith('beat@')], order[1])
def write(ids, data):
    n = len(man['packs']); pos = 0
    open(os.path.join(out, f'{n:02d}.mp3'), 'wb').write(b''.join(data))
    for i, d in zip(ids, data): man['clips'][i] = [n, pos, len(d)]; pos += len(d)
    man['packs'].append({'h': hashlib.md5(b''.join(data)).hexdigest()[:8], 'b': pos})
added = 0
for group in order:                                  # stories, extras, music and sentences in separate packs
    ids, data = [], []
    for i in group:
        p = os.path.join(sys.argv[1], i + '.mp3')
        if i in man['clips'] or not os.path.exists(p): continue
        ids.append(i); data.append(open(p, 'rb').read()); added += 1
        if sum(map(len, data)) > SIZE: write(ids, data); ids, data = [], []
    if ids: write(ids, data)
json.dump(man, open(index, 'w', encoding='utf-8'), separators=(',', ':'))
print(added, 'clips added;', len(man['clips']), 'in', len(man['packs']), 'packs,', round(sum(p['b'] for p in man['packs']) / 1e6, 1), 'MB')
