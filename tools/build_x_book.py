"""Audiobook page: tools/src/book_*.txt → data/book.json and the list of lines to record (tools/tts/work/clips_book.json).

    python tools/build_x_book.py          (5_new_audio.bat runs it by itself)      Guide: tools/BOOK.md

A missing part or a word without a translation stops it with the file and line; nothing is written then."""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); SRC = os.path.join(ROOT, 'tools', 'src')
sys.stdout.reconfigure(encoding='utf-8', errors='replace'); sys.stderr.reconfigure(encoding='utf-8', errors='replace')

from book_text import analysis, first_sense, hard_words
B = analysis()

NARRATOR, ASKS, EN = 'F2', 'M1', 'am_michael'
bad, clips, books = [], [], []; where = ''; fixes = {}
def problem(m): bad.append(f'{where}: {m}')
def parts(s, n, form):
    p = [x.strip() for x in s.split('||')]
    if len(p) != n or not all(p): problem(f'should be: {form}\n      {s[:110]}'); return None
    return p
def tokens(sv):
    toks = B['tag_tokens'](sv)
    for t in toks:
        if t['t'].lower() in fixes: t['l'], t['g'] = fixes[t['t'].lower()]
        if t['k'] == 'unk': problem(f'no translation for "{t["t"]}": add it to tools/src/lemmas_8_book.txt (or to "names:")')
    return B['pack_tokens'](toks)
def sv(key, voice, text): clips.append(['sv@bk_' + key, 'sv', voice, text])
def en(key, text): clips.append(['bk_' + key, 'en', EN, text])

for f in sorted(x for x in os.listdir(SRC) if re.fullmatch(r'book_.*\.txt', x)):
    book = ch = None; fixes.clear()
    for n, line in enumerate(open(os.path.join(SRC, f), encoding='utf-8-sig'), 1):
        where = f'{f}, line {n}'; line = line.strip()
        if not line or (line[0] == '#' and not line.startswith('##')): continue
        if line.startswith('book:'):
            p = [x.strip() for x in line[5:].split('|')]
            if len(p) != 5 or not re.fullmatch('[a-z0-9]+', p[0]): problem('should be: book: id | title sv | en | ru | author, year'); continue
            book = dict(id=p[0], title=p[1], title_en=p[2], title_ru=p[3], by=p[4], ch=[]); books.append(book)
        elif line.startswith('names:'): B['NAMES'].update(x.strip() for x in line[6:].split(','))
        elif line.startswith('fix:'):
            w, l = (x.strip() for x in line[4:].split('=')); fixes[w] = tuple(l.split())
            if l.split()[0] not in B['lemmas']: problem(f'unknown word id "{l}"')
        elif line.startswith('==='):
            p = [x.strip() for x in line[3:].split('|')]
            if not book or len(p) != 5 or not p[0].isdigit(): problem('should be: === number | level | title sv | en | ru   (after a book: line)'); continue
            ch = dict(id=f"{book['id']}{p[0]}", lv=p[1], title=p[2], title_en=p[3], title_ru=p[4], parts=[], s=[], q=[]); book['ch'].append(ch)
        elif ch is None: problem('this line stands before the first ===')
        elif line.startswith('##'):
            p = [x.strip() for x in line[2:].split('|')]
            if len(p) != 2 or not all(p): problem('should be: ## part title | short English summary'); continue
            en(f"{ch['id']}_p{len(ch['parts'])}", p[1]); ch['parts'].append(dict(at=len(ch['s']), sv=p[0], en=p[1]))
        elif line[0] == '?':
            p = parts(line[1:], 6, '? question || right || wrong || wrong || question en || right en')
            if not p: continue
            k = f"{ch['id']}_{len(ch['q'])}"; sv('q' + k, ASKS, p[0]); sv('a' + k, NARRATOR, p[1])
            ch['q'].append(dict(q=p[0], a=p[1], d=p[2:4], en=p[4], aen=p[5]))
        else:
            p = parts(line.lstrip('*'), 2, 'svenska || English')
            if not p: continue
            if not ch['parts']: problem('a chapter starts with a ## part'); continue
            k = f"{ch['id']}_{len(ch['s'])}"; sv(k, NARRATOR, p[0]); en(k, p[1])
            ch['s'].append(dict(sv=p[0], en=p[1], tk=tokens(p[0]), **({'best': 1} if line[0] == '*' else {})))
words = {}
for b in books:
    for c in b['ch']:
        where = f"{b['id']} chapter {c['id']}"
        if not c['s'] or not c['q']: problem('needs sentences and ? questions')
        c['w'] = hard_words(c['s'])
        for l, _, _ in c['w']: words[l] = B['lemmas'][l]
for l, x in sorted(words.items()): en('w_' + l, first_sense(x['en'])); sv('w_' + l, NARRATOR, x['l'])
en('say_words', 'First, a few words from this chapter.'); en('say_again', 'Once more. Do you remember them?'); en('say_story', 'Now the story. Just listen.')
en('say_marks', 'Now the places you marked.'); en('say_none', 'You marked nothing. Here are a few good sentences from the chapter.'); en('say_q', 'And now, some questions about the story.')
if bad: sys.exit('There is a mistake in the audiobook, so nothing was changed:\n   ' + '\n   '.join(dict.fromkeys(bad)))
def dump(obj, *path):
    p = os.path.join(ROOT, *path); os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p + '.new', 'w', encoding='utf-8') as h: json.dump(obj, h, ensure_ascii=False, separators=(',', ':'))
    os.replace(p + '.new', p)
dump(books, 'data', 'book.json'); dump(clips, 'tools', 'tts', 'work', 'clips_book.json')
print(f"{len(books)} books, {sum(len(b['ch']) for b in books)} chapters, {sum(c[1] == 'sv' for c in clips)} Swedish and {sum(c[1] == 'en' for c in clips)} English lines")
