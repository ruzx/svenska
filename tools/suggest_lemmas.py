"""Suggests the next words to add: frequent Kelly-list lemmas (by CEFR level) that are not yet in tools/src/lemmas_*.txt,
with an English gloss from Folkets lexikon. Writes tools/src/suggested.txt in the lemma format — check the
inflection code and add a Russian gloss, then rename it to lemmas_6_*.txt and run build_data.py.

    python tools/fetch_sources.py && python tools/suggest_lemmas.py --level B2 --n 200
"""
import argparse, json, os, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--level', default='B1'); ap.add_argument('--n', type=int, default=150); a = ap.parse_args()
kelly = json.load(open(os.path.join(ROOT, 'tools', 'cache', 'kelly.json'), encoding='utf-8'))
fp = os.path.join(ROOT, 'tools', 'cache', 'folkets.json')
folk = json.load(open(fp, encoding='utf-8')) if os.path.exists(fp) else {}
have = set()
src = os.path.join(ROOT, 'tools', 'src')
for fn in os.listdir(src):
    if fn.startswith('lemmas_'):
        for ln in open(os.path.join(src, fn), encoding='utf-8'):
            if '|' in ln and not ln.startswith('#'): have.add(ln.split('|')[0].strip().lower())
POS = {'nn': 'n', 'vb': 'v', 'jj': 'adj', 'ab': 'adv', 'pp': 'prep'}
rows = [(w, k) for w, k in kelly.items() if w not in have and (k.get('cefr') or '') == a.level.upper() and re.fullmatch(r"[a-zåäöé\-]+", w)]
rows.sort(key=lambda r: r[1]['rank'])
with open(os.path.join(src, 'suggested.txt'), 'w', encoding='utf-8') as f:
    f.write('# lemma | pos | inflection | English | Russian | topics   (generated — CHECK pos/inflection, add Russian)\n')
    for w, k in rows[: a.n]:
        fo = folk.get(w, {}); pos = POS.get((fo.get('pos') or '')[:2], 'n')
        infl = {'n': 'en ar', 'v': '1', 'adj': ''}.get(pos, '')
        f.write(f"{w} | {pos} | {infl} | {'; '.join(fo.get('en', [])[:3])} |  |\n")
print('wrote tools/src/suggested.txt with', min(a.n, len(rows)), 'words')
