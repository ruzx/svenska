"""Listen page: writes data/builders.json from tools/src/builders.txt and, with OUT_DIR, the lists of lines to record.

    python tools/build_listen.py [OUT_DIR]

OUT_DIR gets en.json, sv.json and svm.json (story questions, a second voice): [[clip id, text], ...]. Record them with any
English / Swedish voice, name Swedish files sv@<id>.mp3, then run make_beat.py (music), pack_english.py and list_files.py."""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
load = lambda f: json.load(open(os.path.join(ROOT, 'data', f), encoding='utf-8'))
stop = lambda s: s if s[-1] in '?!' else s + '.'
gloss = lambda s: re.sub(r'\(.*?\)', '', s).split(';')[0].strip()       # "to agree (with); to go along" -> "to agree"
en, sv, svm, ladders, cur = [], [], [], [], None
for line in open(os.path.join(ROOT, 'tools', 'src', 'builders.txt'), encoding='utf-8'):
    line = line.strip()
    if '|' not in line: continue
    a, b = (x.strip() for x in line.lstrip('# ').split('|', 1))
    if line.startswith('#'):
        if ' ' in a: continue                                            # a comment about the format, not "# <grammar id> | tip"
        cur = {'g': a, 'tip': b, 's': []}; ladders.append(cur); en.append([f'b_{a}_tip', b])
    else:
        i = f"b_{cur['g']}_{len(cur['s'])}"; cur['s'].append([a, b]); en.append([i, stop(a)]); sv.append([i, stop(b)])
json.dump(ladders, open(os.path.join(ROOT, 'data', 'builders.json'), 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(ladders), 'ladders,', sum(len(x['s']) for x in ladders), 'steps')
if len(sys.argv) > 1:
    for t in load('texts.json'):
        en += [[f"{t['id']}_{i}", s['en']] for i, s in enumerate(t['s'])]
        for i, q in enumerate(t['q']): svm.append([f"q_{t['id']}_{i}", q['q']]); a = q['a']; sv.append([f"a_{t['id']}_{i}", a[0].upper() + a[1:] + '.'])
    for c in load('chunks.json'):
        en += [['c_' + c['id'], stop(gloss(c['en']).capitalize())], ['x_' + c['id'], c['exen']]]
        sv += [['c_' + c['id'], c['c'] + '.'], ['x_' + c['id'], c['ex']]]
    for p in load('sounds.json')['pairs']:
        en += [[f"p_{p['id']}_{k}", stop(gloss(p['en'][k]).rstrip('!').capitalize())] for k in (0, 1)]
    en += [['say_which', 'Which word do you hear?'], ['say_pairs', 'Listen to two similar words.'],
           ['mix_sentences', 'First, some sentences. Listen, and say them in Swedish.'], ['mix_mistakes', 'Now, a few things you got wrong lately.'],
           ['mix_build', "Now, let's build longer sentences."], ['mix_story', 'Now, a short story.'], ['mix_shadow', 'Now, speak along with the voice.'],
           ['mix_beat', 'And now, phrases with music.'], ['say_q', 'Now a few questions about the story.'], ['say_build', 'Say each sentence in Swedish.']]
    en += [[s['id'], s['en']] for s in load('sentences.json')]
    os.makedirs(sys.argv[1], exist_ok=True)
    for n, x in (('en', en), ('sv', sv), ('svm', svm)):
        json.dump(x, open(os.path.join(sys.argv[1], n + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0); print(n, len(x), 'lines')
