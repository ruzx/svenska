"""Situations and puzzle stories: tools/src/talks_*.txt and mysteries_*.txt → data/talks.json, and the lines to record.

    python tools/build_x_talk.py [work folder]       (tools/tts/new_audio.py runs it by itself)

The format is explained at the top of talks_1.txt and mysteries_1.txt. A mistake stops it with the file and the line."""
import glob, json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
work = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'tts', 'work')
VOICES = {f'{a}{n}' for a in 'FM' for n in range(1, 6)}

out, bad, ids = [], [], set()
for f in sorted(glob.glob(os.path.join(HERE, 'src', 'talks_*.txt')) + glob.glob(os.path.join(HERE, 'src', 'mysteries_*.txt'))):
    kind = 'talk' if os.path.basename(f).startswith('talks') else 'mystery'; cur = None
    for n, l in enumerate(open(f, encoding='utf-8-sig'), 1):
        l = l.strip()
        if not l or l.startswith('#'): continue
        def need(parts, k, form):
            if len(parts) == k and all(parts): return True
            bad.append(f'{os.path.basename(f)}, line {n}: it should be: {form}\n      {l[:110]}'); return False
        cut = lambda s, sep='||': [x.strip() for x in s.split(sep)]
        if l.startswith('==='):
            p = cut(l.strip('= '), '|'); cur = None
            if not need(p, 6, '=== id | picture | level | title sv | en | ru'): continue
            if not re.fullmatch(r'(talk|mys)-[a-z0-9-]+', p[0]) or p[0] in ids: bad.append(f'{os.path.basename(f)}, line {n}: the id must be new and look like talk-abc or mys-abc'); continue
            ids.add(p[0]); cur = dict(id=p[0], kind=kind, icon=p[1], lv=p[2], title=p[3], title_en=p[4], title_ru=p[5], who={}, s=[], q=[]); out.append(cur)
        elif cur is None: bad.append(f'{os.path.basename(f)}, line {n}: a line before the first ===')
        elif l.startswith('i:'):
            p = cut(l[2:])
            if need(p, 2, 'i: English || Russian'): cur['i'] = dict(en=p[0], ru=p[1])
        elif l.startswith('@'):
            m = re.match(r'@\s*([A-Z])\s*=\s*(\w+)\s*\|(.*)', l); p = cut(m[3], '|') if m else []
            if need(p, 3, '@ A = F3 | who sv | en | ru'):
                if m[1] == 'J' or m[2] not in VOICES: bad.append(f'{os.path.basename(f)}, line {n}: voices are F1-F5 and M1-M5, and J is always the learner')
                cur['who'][m[1]] = dict(v=m[2], sv=p[0], en=p[1], ru=p[2])
        elif l == '---': cur['s'][-1]['end'] = 1                       # last line of a part
        elif l.startswith('?'):
            guess = l.startswith('??'); p = cut(l.lstrip('?'))
            if need(p, 4, '? question || right || wrong || wrong'): cur['q'].append(dict(at=len(cur['s']) - 1, q=p[0], a=p[1:], **({'guess': 1} if guess else {})))
        elif l.startswith('W:'):
            p = cut(l[2:])
            if need(p, 2, 'W: task || model answer'): cur['w'] = dict(q=p[0], a=p[1])
        else:
            m = re.match(r'([A-Z]):\s*(.*)', l); who, t = (m[1], m[2]) if m else ('', l); p = cut(t)
            if need(p, 3, 'svenska || English || Russian'):
                if who and who != 'J' and who not in cur['who']: bad.append(f'{os.path.basename(f)}, line {n}: who is "{who}"? Add a line "@ {who} = ..."')
                if kind == 'talk' and not who: bad.append(f'{os.path.basename(f)}, line {n}: start the line with A: or J:')
                cur['s'].append(dict(w=who, sv=p[0], en=p[1], ru=p[2]))
for t in out:
    if 'i' not in t: bad.append(f"{t['id']}: the line i: is missing")
    if t['kind'] == 'mystery' and 'w' not in t: bad.append(f"{t['id']}: the line W: is missing")
if bad: sys.exit('\n'.join(bad))

import contextlib, io                      # the word list and the tagger of the exercises
with contextlib.redirect_stdout(io.StringIO()): import build_data as B
unknown, clips = {}, []
for t in out:
    use = {}
    for i, s in enumerate(t['s']):
        s['tk'] = B.pack_tokens(B.tag_tokens(s['sv']))
        for k in s['tk']:
            if k[4] == 'unk': unknown.setdefault(s['sv'][k[0]:k[1]], s['sv'])
            if k[4] == 'w': use[k[2]] = use.get(k[2], 0) + 1
        clips.append([f"t/{t['id']}_{i}", 'sv', t['who'][s['w']]['v'] if s['w'] in t['who'] else 'F2', s['sv']])
    t['words'] = sorted((w for w in use if B.lemmas[w]['p'] in ('n', 'v', 'adj', 'adv')), key=lambda w: -B.lemmas[w]['b'])[:8]      # the rarest words, shown before the start
    t['lem'] = use
os.makedirs(work, exist_ok=True)
def dump(x, p):
    with open(p, 'w', encoding='utf-8') as fh: json.dump(x, fh, ensure_ascii=False, separators=(',', ':'))
dump(out, os.path.join(B.OUT, 'talks.json')); dump(clips, os.path.join(work, 'clips_talk.json')); dump(unknown, os.path.join(work, 'unknown_talk.json'))
if __name__ == '__main__' and '-v' in sys.argv: print('\n'.join(f'{a}: {b}' for a, b in unknown.items()))
print(f"situations: {sum(t['kind'] == 'talk' for t in out)}, puzzle stories: {sum(t['kind'] == 'mystery' for t in out)}, lines: {len(clips)}, words without a translation: {len(unknown)}")
