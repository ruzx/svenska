"""Downloads the open resources the build can use, into tools/cache/ (run on your PC; needs internet).

    python tools/fetch_sources.py            # Kelly + Tatoeba + Folkets lexikon
    python tools/fetch_sources.py --only kelly

Then run  python tools/build_data.py  — it picks up whatever is in tools/cache/:
  kelly.json           Swedish Kelly list (Språkbanken Text, CC BY 4.0): CEFR level + frequency rank per lemma.
                       Averaged with the wordfreq rank; CEFR replaces the estimated level.
  tatoeba_extra.tsv    Tatoeba Swedish sentences with English/Russian translations (CC BY 2.0 FR).
                       The build adds only sentences whose every word is in the lemma list, with attribution.
  folkets.json         Folkets lexikon sv→en (KTH, CC BY-SA 2.5): used by tools/suggest_lemmas.py.

Licences: keep the attribution lines in README.md when you publish.
"""
import argparse, bz2, csv, io, json, os, re, sys, urllib.request, xml.etree.ElementTree as ET
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', 'cache'); os.makedirs(CACHE, exist_ok=True)
ap = argparse.ArgumentParser(); ap.add_argument('--only', default='kelly,tatoeba,folkets'); args = ap.parse_args()
UA = {'User-Agent': 'svenska-learning-site/1.0 (+github)'}

def get(url, name):
    path = os.path.join(CACHE, name)
    if os.path.exists(path) and os.path.getsize(path) > 1000:
        print('  cached', name); return path
    print('  downloading', url)
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r, open(path, 'wb') as f:
        while True:
            b = r.read(1 << 20)
            if not b: break
            f.write(b)
    return path

def local(el):  # tag without namespace
    return el.tag.rsplit('}', 1)[-1]

CEFR_MAP = {'1': 'A1', '2': 'A2', '3': 'B1', '4': 'B2', '5': 'C1', '6': 'C2'}   # Kelly stores CEFR as digits
if 'kelly' in args.only:
    print('Kelly list')
    p = get('https://svn.spraakbanken.gu.se/sb-arkiv/pub/lmf/kelly/kelly.xml', 'kelly.xml')
    out = {}; rows = []
    for _, el in ET.iterparse(p):
        if local(el) != 'LexicalEntry': continue
        feats = {}
        for f in el.iter():
            if local(f) == 'feat': feats[f.get('att')] = f.get('val')
            if local(f) in ('FormRepresentation', 'Lemma') and f.get('writtenForm'): feats.setdefault('writtenForm', f.get('writtenForm'))
        w = (feats.get('writtenForm') or '').strip()
        cefr = next((feats[k] for k in feats if k.lower().startswith('cefr')), None)
        wpm = next((feats[k] for k in feats if k.lower() in ('wpm', 'wordpermillion', 'raw_freq', 'rawfreq')), None)
        if w:
            try: wpm = float(str(wpm).replace(',', '.').replace(' ', ''))
            except Exception: wpm = 0.0
            rows.append((w, cefr, wpm))
        el.clear()
    rows.sort(key=lambda r: -r[2])
    for i, (w, cefr, wpm) in enumerate(rows):
        k = w.lower()
        if k not in out: out[k] = {'rank': i + 1, 'cefr': CEFR_MAP.get(str(cefr or '').strip().upper()[:2], (cefr or '').upper()[:2] or None)}
    json.dump(out, open(os.path.join(CACHE, 'kelly.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print(f'  kelly.json: {len(out)} lemmas')

if 'tatoeba' in args.only:
    print('Tatoeba')
    base = 'https://downloads.tatoeba.org/exports/per_language/'
    def sentences(lang):
        p = get(f'{base}{lang}/{lang}_sentences.tsv.bz2', f'{lang}_sentences.tsv.bz2')
        d = {}
        with bz2.open(p, 'rt', encoding='utf-8') as f:
            for ln in f:
                a = ln.rstrip('\n').split('\t')
                if len(a) >= 3: d[a[0]] = a[2]
        return d
    sv, en, ru = sentences('swe'), sentences('eng'), sentences('rus')
    links = defaultdict(dict)
    for other, store in (('eng', en), ('rus', ru)):
        try:
            p = get(f'{base}swe/swe-{other}_links.tsv.bz2', f'swe-{other}_links.tsv.bz2')
        except Exception as e:
            print('  no links file for', other, e); continue
        with bz2.open(p, 'rt', encoding='utf-8') as f:
            for ln in f:
                a = ln.rstrip('\n').split('\t')
                if len(a) >= 2 and a[0] in sv and a[1] in store: links[a[0]].setdefault(other, store[a[1]])
    n = 0
    with open(os.path.join(CACHE, 'tatoeba_extra.tsv'), 'w', encoding='utf-8') as f:
        for sid, s in sv.items():
            tr = links.get(sid, {})
            if 'eng' not in tr: continue
            nw = len(s.split())
            if not 4 <= nw <= 14 or '\t' in s: continue
            f.write(f"{s}\t{tr['eng']}\t{tr.get('rus', '')}\t{sid}\n"); n += 1
    print(f'  tatoeba_extra.tsv: {n} sentence pairs (the build keeps only fully covered ones)')

if 'folkets' in args.only:
    print('Folkets lexikon')
    p = get('https://folkets-lexikon.csc.kth.se/folkets/folkets_sv_en_public.xml', 'folkets_sv_en.xml')
    out = {}
    for _, el in ET.iterparse(p):
        if local(el) != 'word': continue
        w = el.get('value'); cls = el.get('class') or ''
        trs = [t.get('value') for t in el if local(t) == 'translation' and t.get('value')]
        if w and trs: out.setdefault(w.lower(), {'pos': cls, 'en': []})['en'] += [t for t in trs if t not in out.get(w.lower(), {}).get('en', [])]
        el.clear()
    json.dump(out, open(os.path.join(CACHE, 'folkets.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print(f'  folkets.json: {len(out)} headwords')
print('Done. Now run: python tools/build_data.py')
