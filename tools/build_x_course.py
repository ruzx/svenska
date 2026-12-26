"""Course page: tools/src/course_*.txt → data/course.json and the list of lines to record (tools/tts/work/clips_course.json).

    python tools/build_x_course.py        (5_new_audio.bat runs it by itself)      Guide: tools/COURSE.md

A missing part, an unknown speaker or a word without a translation stops it with the file and line; nothing is written then."""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC = os.path.join(ROOT, 'tools', 'src')
sys.stdout.reconfigure(encoding='utf-8', errors='replace'); sys.stderr.reconfigure(encoding='utf-8', errors='replace')

# The word and grammar analysis is the one of build_data.py: its first part (morphology, tagging, grammar) is run as it is, without writing data.
code = open(os.path.join(ROOT, 'tools', 'build_data.py'), encoding='utf-8').read(); cut = code.find('\nsentences = []\n')
if cut < 0: sys.exit('build_x_course.py: build_data.py has changed ("sentences = []" is gone); the word analysis cannot be reused.')
B = {'__file__': os.path.join(ROOT, 'tools', 'build_data.py'), '__name__': 'build_data'}; exec(compile(code[:cut], 'build_data.py', 'exec'), B)

bad, clips, lessons, units = [], [], [], []
where = ''
def problem(msg): bad.append(f'{where}: {msg}')
def parts(s, n, form):
    p = [x.strip() for x in s.split('||')]
    if len(p) != n or not all(p): problem(f'should be: {form}\n      {s[:110]}'); return None
    return p
def sentence(sv, en, ru):
    toks = B['tag_tokens'](sv)
    for t in toks:
        if t['t'].lower() in fixes: t['l'], t['g'] = fixes[t['t'].lower()]
        if t['k'] == 'unk': problem(f'no translation for "{t["t"]}": add it to tools/src/lemmas_7_course.txt (or to "names:")')
    return dict(sv=sv, en=en, ru=ru, tk=B['pack_tokens'](toks))
said, fixes = {}, {}
def clip(key, voice, text, reuse=None):
    """asks for a recording; the same words in the same place (reuse) are recorded once → clip id"""
    if reuse is not None and (reuse, text) in said: return said[reuse, text]
    if reuse is not None: said[reuse, text] = key
    clips.append(['t/' + key, 'sv', voice, text]); return key
def english(key, text): clips.append([key, 'en', 'am_michael', text])

for f in sorted(x for x in os.listdir(SRC) if re.fullmatch(r'course_.*\.txt', x)):
    voices, cur, kind = {}, None, ''; fixes.clear()
    for n, line in enumerate(open(os.path.join(SRC, f), encoding='utf-8-sig'), 1):
        where = f'{f}, line {n}'; line = line.strip()
        if not line or line.startswith('#'): continue
        if line.startswith('==='):
            p = [x.strip() for x in line[3:].split('|')]
            if len(p) == 6 and p[0].isdigit():
                if p[2] != '-' and p[2] not in B['G']: problem(f'unknown grammar id "{p[2]}"')
                if any(x['n'] == int(p[0]) for x in lessons): problem(f'lesson {p[0]} is there twice')
                kind = 'lesson'; cur = dict(n=int(p[0]), id='course-' + p[0], lv=p[1], g='' if p[2] == '-' else p[2], title=p[3], title_en=p[4], title_ru=p[5], s=[], notes=[], x=[], f=[]); lessons.append(cur)
            elif len(p) == 3:
                if p[0] not in B['G']: problem(f'unknown grammar id "{p[0]}"')
                kind = 'unit'; cur = dict(g=p[0], id='course-g-' + p[0], lv=B['G'].get(p[0], {}).get('level', ''), en=p[1], ru=p[2], d=[], l=[]); units.append(cur)
            else: problem('should be: === number | level | grammar id | title sv | en | ru   or   === grammar id | title en | ru'); cur = None
            continue
        head, sep, rest = line.partition(':'); rest = rest.strip()
        if head == 'voices': voices = dict(x.strip().split('=') for x in rest.split(',')); continue
        if head == 'names': B['NAMES'].update(x.strip() for x in rest.split(',')); continue
        if head == 'fix':                                                    # fix: fråga = fraaga_v inf      (the wrong one of two words was chosen)
            w, l = (x.strip() for x in rest.split('=')); fixes[w] = tuple(l.split())
            if l.split()[0] not in B['lemmas']: problem(f'unknown word id "{l}"')
            continue
        if cur is None: problem('this line stands before the first ==='); continue
        i = cur['id']
        if kind == 'lesson':
            if head == 'N':
                p = [x.strip() for x in rest.split('|')]
                if len(p) != 4 or not p[0].isdigit() or not all(p): problem('should be: N: line number | words | note en | note ru'); continue
                cur['notes'].append(dict(i=int(p[0]) - 1, w=p[1], en=p[2], ru=p[3]))
            elif head in ('X', 'F'):
                p = parts(rest, 3, f'{head}: svenska || English || русский')
                if not p: continue
                gap = re.search(r'\[(.+?)\]', p[0])
                if (head == 'F') != bool(gap): problem('F: needs one [word] in brackets, X: none'); continue
                s = sentence(p[0].replace('[', '').replace(']', ''), p[1], p[2]); k = 'x' if head == 'X' else 'f'
                if gap:
                    at = [j for j, t in enumerate(s['tk']) if t[0] == gap.start()]
                    if not at or s['tk'][at[0]][1] != gap.end() - 2: problem('the brackets must stand around exactly one word'); continue
                    s['gap'] = at[0]
                s['a'] = clip(f'{i}_{k}{len(cur[k])}', 'F2', s['sv'], reuse=i); cur[k].append(s)
            elif head in voices:
                p = parts(rest, 3, 'Name: svenska || English || русский')
                if not p: continue
                s = sentence(*p); s['who'] = head; s['a'] = clip(f"{i}_{len(cur['s'])}", voices[head], s['sv'], reuse=i); english(f"{i}_{len(cur['s'])}", s['en']); cur['s'].append(s)
            else: problem(f'unknown speaker or line kind "{head}" (speakers: {", ".join(voices)})')
        else:
            if head in ('T', 'I'):
                p = parts(rest, 2, f'{head}: English || русский')
                if p: cur['tip' if head == 'T' else 'do'] = dict(en=p[0], ru=p[1])
                if p and head == 'I': english(i + '_i', p[0])
            elif head == 'D':
                p = parts(rest, 4, 'D: what you hear || answer || English || русский')
                if not p: continue
                s = sentence(*p[1:]); s['cue'] = p[0]; k = len(cur['d']); s['ca'] = clip(f'{i}_c{k}', voices.get('cue', 'M1'), p[0]); s['a'] = clip(f'{i}_a{k}', voices.get('answer', 'F2'), s['sv']); cur['d'].append(s)
            elif head == 'L':
                p = [[y.strip() for y in x.split('|')] for x in rest.split('||')]
                if [len(x) for x in p] != [1, 3, 3]: problem('should be: L: svenska || question en | right | wrong || question ru | right | wrong'); continue
                cur['l'].append(dict(sv=p[0][0], en=p[1], ru=p[2], a=clip(f"{i}_l{len(cur['l'])}", voices.get('answer', 'F2'), p[0][0])))
            else: problem(f'unknown line kind "{head}" (T, I, D or L)')
for x in lessons:
    where = f"lesson {x['n']}"
    if not x['s'] or not x['x'] or not x['f']: problem('needs a text, X: and F: lines')
    for k in x['notes']:
        if not 0 <= k['i'] < len(x['s']): problem(f"note about line {k['i'] + 1}, but there are only {len(x['s'])} lines")
    x['lem'] = sorted({t[2] for s in x['s'] for t in s['tk'] if t[4] == 'w'})
for x in units:
    where = f"grammar {x['g']}"
    if 'tip' not in x or 'do' not in x or not x['d']: problem('needs T:, I: and D: lines')
if bad: sys.exit('There is a mistake in the course, so nothing was changed:\n   ' + '\n   '.join(dict.fromkeys(bad)))
lessons.sort(key=lambda x: x['n'])
def dump(obj, *path):
    p = os.path.join(ROOT, *path); os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p + '.new', 'w', encoding='utf-8') as h: json.dump(obj, h, ensure_ascii=False, separators=(',', ':'))
    os.replace(p + '.new', p)
dump(dict(lessons=lessons, grammar=units), 'data', 'course.json'); dump(clips, 'tools', 'tts', 'work', 'clips_course.json')
print(f"{len(lessons)} lessons, {len(units)} grammar units, {sum(c[1] == 'sv' for c in clips)} Swedish and {sum(c[1] == 'en' for c in clips)} English lines")
