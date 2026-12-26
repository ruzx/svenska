"""Builds the site's data/*.json from the editable sources in tools/src/.

    python tools/build_data.py            # build
    python tools/build_data.py --report   # also print every unknown word with its sentence

What it does
  1. reads lemmas (tools/src/lemmas_*.txt) and generates every inflected form (morphology below)
  2. ranks lemmas by corpus frequency (wordfreq, CC BY-SA 4.0) and, if tools/cache/kelly.json exists
     (made by tools/fetch_sources.py), takes CEFR levels and ranks from the Swedish Kelly list (CC BY 4.0)
  3. tokenises and lemmatises every sentence, chunk example and text; detects grammar points and chunks
  4. estimates a difficulty for every lemma, sentence and text on one scale (ln of frequency rank)
  5. writes data/lex.json, sentences.json, texts.json, grammar.json, chunks.json, sounds.json, and
     tools/build_report.txt (coverage, unknown words)

Optional extra sources (made by tools/fetch_sources.py on your PC): tools/cache/tatoeba_extra.tsv —
Tatoeba pairs that are fully covered by the lemma list are added as extra sentences (with attribution).
"""
import json, math, os, re, sys, hashlib, unicodedata, bisect
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'tools', 'src')
CACHE = os.path.join(ROOT, 'tools', 'cache')
OUT = os.path.join(ROOT, 'data')
REPORT = '--report' in sys.argv
VOW = set('aeiouyåäöéü')

# ------------------------------------------------------------------ helpers
def slug(s):
    s = s.lower().replace('å', 'aa').replace('ä', 'ae').replace('ö', 'oe').replace('é', 'e').replace('ü', 'u')
    s = unicodedata.normalize('NFKD', s).encode('ascii', 'ignore').decode()
    return re.sub(r'[^a-z0-9]+', '_', s).strip('_')

def sid(text):
    return hashlib.sha1(text.strip().encode('utf-8')).hexdigest()[:8]

def rows(path, sep='|'):
    for ln in open(path, encoding='utf-8'):
        ln = ln.rstrip('\n')
        if not ln.strip() or ln.lstrip().startswith('#'):
            continue
        yield [c.strip() for c in ln.split(sep)]

CEFR = ['A1', 'A2', 'B1', 'B2', 'C1']
def cefr_from_b(b):
    # b = ln(rank). A1 ≤ ~600, A2 ≤ 1500, B1 ≤ 3000, B2 ≤ 5000
    for lim, lab in ((6.4, 'A1'), (7.3, 'A2'), (8.0, 'B1'), (8.5, 'B2')):
        if b <= lim:
            return lab
    return 'C1'
LEVEL_B = {'A1': 6.0, 'A2': 7.0, 'B1': 7.7, 'B2': 8.3, 'C1': 8.8}

# ------------------------------------------------------------------ morphology
def noun_forms(lemma, code):
    g, _, c = code.partition(' ')
    out = [(lemma, 'sg')]
    if c.startswith('='):
        parts = (c[1:].split(',') + ['', '', ''])[:3]
        for f, t in zip(parts, ('sg.def', 'pl', 'pl.def')):
            if f:
                out.append((f, t))
        return g, out
    base = lemma
    if lemma.endswith('rum'):
        base = lemma + 'm'                       # rum → rummet, rummen
    ends_v = lemma[-1] in VOW
    if g == 'en':
        dsg = lemma + 'n' if (ends_v or lemma.endswith(('tor', 'sor'))) else base + 'en'
    else:
        dsg = (lemma + 'et') if (ends_v and (len(lemma) <= 2 or lemma[-1] in 'iyéu')) else (lemma + 't' if ends_v else base + 'et')
    out.append((dsg, 'sg.def'))
    if c == 'x':
        return g, out
    if c == 'or':
        pl = (lemma[:-1] if lemma.endswith('a') else lemma) + 'or'
    elif c == 'ar':
        pl = (lemma[:-1] if lemma.endswith('e') else lemma) + 'ar'
    elif c == 'er':
        pl = lemma + ('r' if lemma.endswith('e') else 'er')      # händelse → händelser
    elif c == 'r':
        pl = lemma + 'r'
    elif c == 'n':
        pl = lemma + 'n'
    else:
        pl = lemma
    out.append((pl, 'pl'))
    if c in ('or', 'ar', 'er', 'r'):
        pld = pl + 'na'
    elif c == 'n':
        pld = pl + 'a'
    elif g == 'en':
        pld = lemma[:-1] + 'na' if lemma.endswith('e') else (lemma + 'na' if lemma.endswith('er') else lemma + 'en')
    else:
        pld = base + 'en'
    out.append((pld, 'pl.def'))
    return g, out

NO_PASSIVE = {'vara', 'ha', 'bli', 'gå', 'heta', 'må', 'dö', 'le', 'bo', 'stå', 'komma', 'ligga', 'sitta', 'sova', 'finnas'}
MODALS = {'kunna', 'vilja', 'ska', 'måste', 'böra', 'få'}
def verb_forms(lemma, code):
    out = [(lemma, 'inf')]
    if code == 'dep':
        b = lemma[:-1]
        out += [(lemma, 'pres'), (b + 'des', 'past'), (b + 'ts', 'sup')]
        return out
    imp = None
    if code == '1':
        pres, past, sup, imp = lemma + 'r', lemma + 'de', lemma + 't', lemma
        part = (lemma + 'd', lemma + 't', lemma + 'de')
        pas = (lemma + 's', lemma + 'des', lemma + 'ts')
    elif code in ('2a', '2b'):
        st = lemma[:-1]
        pres = st if st.endswith('r') else st + 'er'
        imp = st[:-1] if st.endswith('mm') else st
        if code == '2a':
            if st.endswith('nd'):
                past, sup = st + 'e', st[:-1] + 't'
            elif st.endswith(('mm', 'nn')):               # drömma → drömde, bränna → brände
                past, sup = st[:-1] + 'de', st[:-1] + 't'
            elif st.endswith('d'):                        # inleda → inledde, inlett
                past, sup = st + 'de', st[:-1] + 'tt'
            else:
                past, sup = st + 'de', st + 't'
            b = st if st.endswith('nd') else past[:-2]
            part = (b if b.endswith('nd') else b + 'd', sup, b + 'a' if b.endswith('nd') else b + 'da')
        else:
            if st.endswith('t'):
                past, sup = st + 'te', st + 't'
            else:
                past, sup = st + 'te', st + 't'
            part = (sup, sup, sup + 'a')
        pas = ((st + 'es') if st.endswith('s') else imp + 's', past + 's', sup + 's')
    elif code == '3':
        pres, past, sup, imp = lemma + 'r', lemma + 'dde', lemma + 'tt', lemma
        part = (lemma + 'dd', lemma + 'tt', lemma + 'dda')
        pas = (lemma + 's', past + 's', sup + 's')
    elif code.startswith('='):
        pres, past, sup = (code[1:].split(',') + ['', '', ''])[:3]
        if lemma not in MODALS:
            if lemma == pres + 'a':
                imp = pres
            elif pres == lemma + 'r':
                imp = lemma
            elif pres.endswith('er'):
                imp = pres[:-2]
                if imp.endswith('mm'):
                    imp = imp[:-1]
        if sup.endswith('it'):
            s = sup[:-2]
            part = (s + 'en', s + 'et', (s[:-1] if s.endswith('nn') else s) + 'na')
        elif sup.endswith('tt') and past.endswith('dde'):   # förbereda: förberedd, förberett, förberedda
            part = (past[:-1], sup, past[:-1] + 'a')
        elif sup.endswith('tt') and lemma.endswith(('gå', 'stå')):
            part = (lemma + 'dd', sup, lemma + 'dda')
        elif sup.endswith('tt') and lemma.endswith('ge'):  # uppge: uppgiven, uppgivet, uppgivna
            part = (lemma[:-1] + 'iven', lemma[:-1] + 'ivet', lemma[:-1] + 'ivna')
        elif sup.endswith('tt') and lemma.endswith('se'):
            part = (lemma + 'dd', sup, lemma + 'dda')
        elif sup.endswith('tt'):
            part = (sup, sup, sup + 'a')
        elif sup.endswith('t'):
            part = (sup[:-1] + 'd', sup, sup[:-1] + 'da')
        else:
            part = ()
        if lemma == pres + 'a':
            pp = pres + 's'
        elif pres == lemma + 'r':
            pp = lemma + 's'
        elif pres.endswith('er'):
            pp = pres[:-2] + 's'
        else:
            pp = ''
        pas = (pp, past + 's' if past else '', sup + 's' if sup else '')
        if lemma in MODALS:
            part, pas = (), ('', '', '')
    else:
        raise ValueError(f'verb code {code} for {lemma}')
    out += [(pres, 'pres'), (past, 'past'), (sup, 'sup')]
    if imp:
        out.append((imp, 'imp'))
    for f, t in zip(part, ('part', 'part.n', 'part.pl')):
        out.append((f, t))
    for f, t in zip(pas, ('pass.pres', 'pass.past', 'pass.sup')):
        out.append((f, t))
    if lemma in NO_PASSIVE:
        out = [(f, t) for f, t in out if not t.startswith(('pass', 'part'))]
    elif lemma not in MODALS and code != 'dep' and any(pas):
        out.append((lemma + 's', 'pass.inf'))
    return [(f, t) for f, t in out if f and f != '-']

def adj_forms(lemma, code):
    out = [(lemma, 'pos')]
    if code == 'i':
        return out
    comp = sup = None
    if code.startswith('='):
        parts = code[1:].split(',')
        neut, pl = parts[0], parts[1]
        if len(parts) >= 4:
            comp, sup = parts[2], parts[3]
        elif lemma[-1] not in VOW:
            st = lemma[:-2] + lemma[-1] if (len(lemma) > 4 and lemma[-2:] in ('el', 'er', 'en')) else lemma
            if pl == lemma + 'ma': st = lemma + 'm'       # dum, dumma → dummare
            comp, sup = st + 'are', st + 'ast'
    else:
        L = lemma
        if L[-1] in VOW:
            neut, pl = L + 'tt', L + 'a'
        elif L.endswith('d') and L[-2] in VOW:
            neut, pl = L[:-1] + 'tt', L + 'a'
        elif L.endswith('d'):
            neut, pl = L[:-1] + 't', L + 'a'
        elif L.endswith('t'):
            neut, pl = L, L + 'a'
        elif len(L) > 4 and L[-2:] in ('el', 'er', 'en'):
            neut = L[:-1] + 't' if L.endswith('en') else L + 't'
            pl = L[:-2] + L[-1] + 'a'
        else:
            neut, pl = L + 't', L + 'a'
        st = L[:-2] + L[-1] if (len(L) > 4 and L[-2:] in ('el', 'er', 'en')) else L
        comp, sup = st + 'are', st + 'ast'
    out += [(neut, 'pos.n'), (pl, 'pos.pl')]
    if comp:
        out += [(comp, 'comp'), (sup, 'sup'), (sup + ('e' if sup.endswith('ast') else 'a'), 'sup.def')]
    return out

# ------------------------------------------------------------------ lemmas
lemmas = {}          # id -> entry
order = []
for fn in sorted(os.listdir(SRC)):
    if not (fn.startswith('lemmas_') and fn.endswith('.txt')):
        continue
    for r in rows(os.path.join(SRC, fn)):
        if len(r) < 5:
            continue
        lemma, pos, infl, en, ru = r[:5]
        topics = r[5] if len(r) > 5 else ''
        if not lemma:
            continue
        key = (lemma, pos)
        lid = slug(lemma) + ('' if pos in ('n', 'v', 'adj') else '')
        lid = f'{slug(lemma)}_{pos}'
        if lid in lemmas:                       # duplicate: merge glosses
            e = lemmas[lid]
            if en not in e['en']:
                e['en'] += '; ' + en
            if ru not in e['ru']:
                e['ru'] += '; ' + ru
            continue
        extra = []
        if ';' in infl:
            infl, _, ex = infl.partition(';')
            infl = infl.strip()
            extra = [(x.strip(), 'alt') for x in ex.split(',') if x.strip()]
        e = dict(id=lid, l=lemma, p=pos, en=en, ru=ru, src=fn)
        forms = [(lemma, 'base')]
        if pos == 'n':
            g, forms = noun_forms(lemma, infl)
            e['g'] = g
        elif pos == 'v':
            forms = verb_forms(lemma, infl)
        elif pos == 'adj':
            forms = adj_forms(lemma, infl)
        elif infl.startswith('f:'):
            forms += [(f.strip(), 'form') for f in infl[2:].split(',') if f.strip()]
        e['forms'] = forms + extra
        lemmas[lid] = e
        order.append(lid)

# form index: lowercase form -> [(lid, tag)]; multiword lemmas separately
FORM = defaultdict(list)
MULTI = {}
for lid in order:
    for f, t in lemmas[lid]['forms']:
        f = f.lower()
        if ' ' in f:
            MULTI[tuple(f.split())] = (lid, t)
        elif (lid, t) not in FORM[f]:
            FORM[f].append((lid, t))
MAXMULTI = max((len(k) for k in MULTI), default=1)

# ------------------------------------------------------------------ frequency ranks
kelly = {}
kp = os.path.join(CACHE, 'kelly.json')
if os.path.exists(kp):
    kelly = json.load(open(kp, encoding='utf-8'))      # {lemma_lower: {"rank":int,"cefr":"A1",...}}
    _cm = {'1': 'A1', '2': 'A2', '3': 'B1', '4': 'B2', '5': 'C1', '6': 'C2'}     # older kelly.json cache stored digits
    for _v in kelly.values():
        if _v.get('cefr') in _cm: _v['cefr'] = _cm[_v['cefr']]
try:
    from wordfreq import word_frequency, top_n_list
    top = top_n_list('sv', 60000)
    freqs = sorted(word_frequency(w, 'sv') for w in top)
    def global_rank(F):
        return len(freqs) - bisect.bisect_left(freqs, F) + 1
    HAVE_WF = True
except Exception:
    HAVE_WF = False
    print('wordfreq not installed — ranks fall back to file order (pip install wordfreq)')

share = Counter(f.lower() for lid in order for f in {x for x, _ in lemmas[lid]['forms']})
for i, lid in enumerate(order):
    e = lemmas[lid]
    k = kelly.get(e['l'].lower())
    if HAVE_WF:
        F = sum(word_frequency(f, 'sv') / share[f.lower()] for f in {x for x, _ in e['forms']})
        rank = max(1, round(global_rank(F) / 1.5)) if F > 0 else 20000
    else:
        rank = 50 + i * 6
    if k and k.get('rank'):
        rank = round((rank + k['rank']) / 2)
    e['rank'] = rank
    e['b'] = round(math.log(rank + 30), 3)          # +30 keeps the very top words from being "free"
    e['cefr'] = (k or {}).get('cefr') or cefr_from_b(e['b'])

# ------------------------------------------------------------------ tokenizer & tagger
TOK = re.compile(r"[A-Za-zÅÄÖåäöÉéÜü]+(?:[:\-][A-Za-zåäöÅÄÖ]+)*|\d+(?:[.,:]\d+)*|[^\sA-Za-zÅÄÖåäöÉéÜü\d]")
SUBJ = {'jag', 'du', 'han', 'hon', 'vi', 'ni', 'de', 'dom', 'man', 'det', 'den', 'hen'}
REFL = {'mig', 'mej', 'dig', 'dej', 'sig', 'sej', 'oss', 'er'}
MODAL_FORMS = {'kan', 'kunde', 'vill', 'ville', 'ska', 'skulle', 'måste', 'får', 'fick', 'bör', 'borde', 'brukar', 'brukade'}
ART = {'en', 'ett', 'den', 'det', 'de', 'min', 'mitt', 'mina', 'din', 'ditt', 'dina', 'sin', 'sitt', 'sina', 'vår', 'vårt', 'våra',
       'er', 'ert', 'era', 'hans', 'hennes', 'deras', 'denna', 'detta', 'dessa', 'någon', 'något', 'några', 'ingen', 'inget', 'inga',
       'varje', 'alla', 'all', 'allt', 'samma', 'hela', 'två', 'tre', 'fyra', 'fem', 'många', 'flera', 'båda'}
names_seen = Counter()
NAMES = set()
if os.path.exists(os.path.join(SRC, 'names.txt')):
    NAMES = {x.strip() for x in open(os.path.join(SRC, 'names.txt'), encoding='utf-8') if x.strip() and not x.startswith('#')}
unknown = Counter()
unknown_ex = {}

LANG_V = {'prata', 'tala', 'kunna', 'förstå', 'lära', 'läsa', 'plugga', 'studera', 'skriva', 'på', 'till', 'om'}
def pick(cands, prev, nxt, idx, toks_low, text=''):
    if len(cands) == 1:
        return cands[0]
    pos_of = lambda c: lemmas[c[0]]['p']
    def prefer(pred):
        m = [c for c in cands if pred(c)]
        return m[0] if m else None
    tok = toks_low[idx] if idx < len(toks_low) else ''
    # words from lemmas_*_more.txt share some forms with older words: in these the older word is nearly always meant
    is_more = lambda c: lemmas[c[0]]['src'].endswith('_more.txt')
    if tok in ('för', 'ont', 'engelska', 'finska', 'mätt', 'kön', 'faktiskt') and any(not is_more(c) for c in cands):
        cands = [c for c in cands if not is_more(c)]
        if len(cands) == 1: return cands[0]
    if tok in ('nämnd', 'innehåll') and prev not in ('är', 'blev', 'blir', 'inte'):      # the nouns, not "named" / "contain!"
        c = prefer(lambda c: pos_of(c) == 'n')
        if c: return c
    if tok == 'rädda':                             # "de är rädda" / "rädda Tom"
        c = prefer(lambda c: pos_of(c) == ('adj' if prev in ('är', 'var', 'blir', 'blev', 'varit', 'så', 'mycket') else 'v'))
        if c: return c
    if tok == 'bort':                              # "ta bort", not the past form of "böra"
        c = prefer(lambda c: pos_of(c) == 'adv')
        if c: return c
    c = prefer(lambda c: pos_of(c) in ('pron', 'det') and lemmas[c[0]]['l'].lower() == tok)
    if c: return c
    if idx == 0 and text.rstrip().endswith('!'):
        c = prefer(lambda c: c[1] == 'imp')
        if c: return c
    prev_lem = {lemmas[x[0]]['l'] for x in FORM.get(prev, [])} | {prev}
    if prev_lem & LANG_V:
        c = prefer(lambda c: pos_of(c) == 'n')
        if c: return c
    if prev in ('har', 'hade', 'ha', 'haft'):
        c = prefer(lambda c: c[1] == 'sup')
        if c: return c
    if prev in MODAL_FORMS or prev == 'att':
        c = prefer(lambda c: c[1] == 'inf')
        if c: return c
    if prev in ART:
        c = prefer(lambda c: pos_of(c) in ('n', 'adj'))
        if c: return c
    if prev in SUBJ or prev in ('inte',):
        c = prefer(lambda c: c[1] in ('pres', 'past'))
        if c: return c
    if tok not in ('steg', 'försök', 'stöd', 'uttryck', 'håll', 'hållet', 'självklart', 'modern', 'syns', 'inför', 'besök') and any(not is_more(c) for c in cands):
        cands = [c for c in cands if not is_more(c)]
    best = min(cands, key=lambda c: lemmas[c[0]]['rank'])
    same = [c for c in cands if c[0] == best[0]]
    if len(same) > 1:                              # same lemma, several forms: prefer a finite verb form
        for t in ('pres', 'past', 'sg', 'pos', 'sup'):
            for c in same:
                if c[1] == t:
                    return c
    return best

def prefix_lemma(pre):
    for cand in (pre, pre[:-1] if pre.endswith('s') else None, (pre[:-2] + 'a') if pre.endswith('es') else None,
                 (pre[:-1] + 'a') if pre.endswith(('s', 'e')) else None, (pre[:-1] + 'e') if pre.endswith('s') else None,
                 pre + 'a', pre + 'e', pre[:-1] if pre.endswith('e') else None):
        if cand and len(cand) >= 2 and cand in FORM:
            c = [x for x in FORM[cand] if lemmas[x[0]]['p'] in ('n', 'adj', 'v', 'num', 'adv', 'prep')]
            if c:
                return min(c, key=lambda x: lemmas[x[0]]['rank'])[0]
    return None

def split_compound(w):
    if w.startswith('jätte') and w[5:] in FORM:
        return min(FORM[w[5:]], key=lambda x: lemmas[x[0]]['rank']), 'jaette_adv'
    for i in range(2, len(w) - 2):          # longest head first
        head = w[i:]
        if head not in FORM:
            continue
        hc = [x for x in FORM[head] if lemmas[x[0]]['p'] in ('n', 'adj', 'v')]
        if not hc:
            continue
        pre = prefix_lemma(w[:i])
        if pre:
            return min(hc, key=lambda x: lemmas[x[0]]['rank']), pre
    return None

def tag_tokens(text):
    """→ list of dicts {t:surface, s:start, e:end, l:lemma id or None, g:form tag, k:kind}"""
    raw = [(m.group(0), m.start(), m.end()) for m in TOK.finditer(text)]
    words = [(i, w) for i, w in enumerate(raw) if re.match(r'[A-Za-zÅÄÖåäöÉéÜü]', w[0])]
    out = [dict(t=w, s=s, e=e, l=None, g=None, k='p') for w, s, e in raw]
    low = [w[0].lower() for w in raw]
    j = 0
    while j < len(words):
        i, (w, s, e) = words[j]
        # multiword lemmas
        hit = None
        for n in range(min(MAXMULTI, len(words) - j), 1, -1):
            seq = tuple(words[j + k][1][0].lower() for k in range(n))
            if seq in MULTI:
                hit = (n, MULTI[seq]); break
        if hit:
            n, (lid, t) = hit
            for k in range(n):
                ii = words[j + k][0]
                out[ii].update(l=lid, g=t, k='w', m=k)          # m = position in multiword
            j += n; continue
        lw = w.lower()
        prev = words[j - 1][1][0].lower() if j > 0 else ''
        nxt = words[j + 1][1][0].lower() if j + 1 < len(words) else ''
        cands = FORM.get(lw)
        if not cands and '-' in lw:
            cands = FORM.get(lw.split('-')[-1])
        if not cands and lw.endswith('s') and lw[:-1] in FORM:            # genitive: kommunens, årets
            g = [x for x in FORM[lw[:-1]] if lemmas[x[0]]['p'] in ('n', 'pron', 'det')]
            if g:
                cands = [(g[0][0], 'gen')]
        cmp = None if cands else split_compound(lw)
        if cands:
            lid, t = pick(cands, prev, nxt, i, low, text)
            out[i].update(l=lid, g=t, k='w')
        elif cmp and w not in NAMES:
            (lid, t), pre = cmp
            out[i].update(l=lid, g=t, k='w', c=pre)
        elif w[0].isupper() and (j > 0 or w in NAMES):
            out[i].update(k='name'); names_seen[w] += 1
        else:
            out[i].update(k='unk'); unknown[lw] += 1; unknown_ex.setdefault(lw, text)
        j += 1
    for d in out:
        if re.match(r'\d', d['t']):
            d['k'] = 'num'
    return out

# ------------------------------------------------------------------ grammar detection
G = {g['id']: g for g in json.load(open(os.path.join(SRC, 'grammar.json'), encoding='utf-8'))}
SUBJUNCT = {'att', 'om', 'när', 'eftersom', 'innan', 'medan', 'fast', 'fastän', 'tills', 'sedan', 'som', 'ifall', 'därför', 'trots'}
SUBOPEN = {'när', 'om', 'eftersom', 'innan', 'medan', 'fast', 'fastän', 'trots', 'sedan', 'så', 'ju', 'hade', 'tills'}
MID_ADV = {'inte', 'aldrig', 'alltid', 'ofta', 'redan', 'bara', 'också', 'nog', 'ju', 'väl', 'kanske', 'verkligen', 'gärna', 'sällan', 'ibland'}
WH = {'var', 'vad', 'vem', 'när', 'hur', 'varför', 'vilken', 'vilket', 'vilka', 'vart', 'om'}
ASKV = {'veta', 'undra', 'fråga', 'förstå', 'förklara', 'säga', 'berätta', 'tänka'}
DEP = {lid for lid, e in lemmas.items() if e['p'] == 'v' and e['l'].endswith('s')}

def finite(d):
    return d['k'] == 'w' and lemmas[d['l']]['p'] == 'v' and d['g'] in ('pres', 'past', 'imp', 'pass.pres', 'pass.past')

def detect(tokens, text):
    W = [d for d in tokens if d['k'] in ('w', 'name', 'unk', 'num')]
    low = [d['t'].lower() for d in W]
    L = [d.get('l') for d in W]
    pos = [lemmas[l]['p'] if l else None for l in L]
    tags = set()
    q = text.rstrip().endswith('?')
    if q:
        tags.add('question')
    n = len(W)
    fin = [i for i, d in enumerate(W) if finite(d)]
    if not q and n >= 3 and fin:
        f0 = fin[0]
        first = low[0]
        if f0 == 1 and first not in SUBJ and pos[0] not in ('n', 'pron') and W[0]['k'] != 'name' and n > 2 and (low[2] in SUBJ or pos[2] in ('n', 'pron')):
            tags.update(('inversion', 'v2'))
        elif first in SUBOPEN and ',' in text:
            tags.update(('inversion', 'v2'))
        elif f0 >= 2 and pos[0] in ('prep', 'adv') and first not in SUBJ:
            # "Efter mötet åt vi" — fronted phrase
            if f0 + 1 < n and (low[f0 + 1] in SUBJ or pos[f0 + 1] in ('n', 'pron')):
                tags.update(('inversion', 'v2'))
        elif f0 + 1 < n and low[f0 + 1] in MID_ADV:
            tags.add('v2')
    for i in fin:
        if i + 1 < n and low[i + 1] in ('inte', 'aldrig') and (i == 0 or low[i - 1] not in SUBJUNCT):
            tags.add('neg_main')
        if i + 2 < n and low[i + 1] in SUBJ and low[i + 2] in ('inte', 'aldrig'):
            tags.add('neg_main')
    for i in range(n - 2):
        if low[i] in SUBJUNCT - {'sedan', 'därför', 'trots'}:
            for k in range(i + 1, min(n - 1, i + 4)):
                if low[k] in ('inte', 'aldrig', 'alltid', 'ofta', 'redan', 'bara', 'också') and k + 1 < n and finite(W[k + 1]):
                    tags.add('subclause'); break
    for i in range(1, n - 1):
        if L[i - 1] and lemmas[L[i - 1]]['l'] in ASKV and low[i] in WH and i > 1:
            tags.add('indirect_q')
    for i in range(n):
        if pos[i] == 'n':
            g = W[i]['g'] or ''
            if g.endswith('def'):
                tags.add('definite')
            if g.startswith('pl'):
                tags.add('plural')
            for k in range(max(0, i - 3), i):
                if low[k] in ('en', 'ett'):
                    tags.add('gender')
        if pos[i] == 'adj':
            g = W[i]['g'] or ''
            if g in ('pos.n', 'pos.pl') and not (i > 0 and low[i - 1] in ('den', 'det', 'de', 'denna', 'detta', 'dessa')):
                tags.add('adj_agree')
            if g in ('comp', 'sup', 'sup.def') or 'än' in low:
                tags.add('comparison')
            if i > 0 and low[i - 1] in ('den', 'det', 'de') and i + 1 < n and pos[i + 1] == 'n' and (W[i + 1]['g'] or '').endswith('def'):
                tags.add('adj_def')
        if pos[i] == 'v':
            g = W[i]['g']
            lem = lemmas[L[i]]['l']
            if g == 'past' and lem not in ('ska',):
                tags.add('past')
            if g and g.startswith('pass') and L[i] not in DEP:
                tags.add('s_passive')
            if L[i] in DEP:
                tags.add('deponent')
            if lem == 'ha' and g in ('pres', 'past', 'inf'):
                for k in range(i + 1, min(n, i + 4)):
                    if W[k]['g'] == 'sup':
                        tags.add('pluperfect' if low[i] == 'hade' else 'perfect'); break
            if lem in ('kunna', 'vilja', 'ska', 'måste', 'böra', 'få') and g in ('pres', 'past'):
                for k in range(i + 1, min(n, i + 4)):
                    if W[k]['g'] == 'inf':
                        tags.add('modal'); break
            if low[i] in ('ska',):
                tags.add('future')
            if low[i] == 'kommer' and i + 2 < n and low[i + 1] == 'att':
                tags.add('future')
            if low[i] == 'skulle':
                tags.add('conditional')
            if lem == 'bli' and i + 1 < n and (W[i + 1]['g'] or '').startswith('part'):
                tags.add('bli_passive')
            if i + 1 < n and low[i + 1] in REFL and g in ('pres', 'past', 'inf', 'imp', 'sup'):
                tags.add('reflexive')
            if i + 2 < n and low[i + 1] in SUBJ and low[i + 2] in REFL - {'er'}:
                tags.add('reflexive')
    if n and W[0]['g'] == 'imp' and not q and (n < 2 or low[1] not in SUBJ):
        tags.add('imperative')
    if 'sin_pron' in L:
        tags.add('possessive')
    t = ' ' + ' '.join(low) + ' '
    if re.search(r' för .{1,25} sedan ', t) or re.search(r' om (en|ett|två|tre|fem|tio|\d+) (minut|minuter|timme|timmar|dag|dagar|vecka|veckor|månad|månader|år|kvart)', t) \
       or re.search(r' i (\w+dags|somras|vintras|höstas|våras|julas|morse) ', t) or re.search(r' på (måndag|tisdag|onsdag|torsdag|fredag|lördag|söndag)', t) \
       or re.search(r' i (en|ett|två|tre|fem|tio|många|\d+) (minut|minuter|timme|timmar|dag|dagar|vecka|veckor|månad|månader|år)', t) or ' sedan i ' in t:
        tags.add('time_prep')
    if re.search(r' (på|hos) (jobbet|bio|landet|stationen|semester|apoteket|banken|kontoret|universitetet|läkaren|tandläkaren|frisören|gymmet)', t) or re.search(r' i (skolan|stan|köket|sverige|stockholm|skogen|parken|centrum) ', t):
        tags.add('place_prep')
    if re.search(r' det (finns|fanns|står|ligger|kommer|hände) ', t):
        tags.add('det_finns')
    for i in range(1, n):
        if low[i] == 'som' and pos[i - 1] in ('n', 'pron') and low[i - 1] not in ('samma',):
            tags.add('relative')
    if re.search(r' inte .* utan ', t) or ' eftersom ' in t or t.startswith(' därför ') or ' därför att ' in t:
        tags.add('conjunction')
    if ' ju ' in t and ' desto ' in t:
        tags.add('ju_desto')
    return sorted(tags)

# ------------------------------------------------------------------ chunks
chunks = []
for r in rows(os.path.join(SRC, 'chunks.txt')):
    if len(r) < 7:
        continue
    ch, lvl, en, ru, ex, exen, exru = r[:7]
    parts = [p for p in ch.split() if p not in ('ngn', 'ngt')]
    pat = []
    for p in parts:
        if p == 'sig':
            pat.append(('REFL', REFL))
        else:
            ids = {lid for lid, _ in FORM.get(p, [])}
            pat.append((p, ids))
    chunks.append(dict(id=slug(ch), c=ch, lvl=lvl, en=en, ru=ru, ex=ex, exen=exen, exru=exru, pat=pat,
                       b=LEVEL_B[lvl] + 0.2))

def find_chunks(tokens):
    W = [d for d in tokens if d['k'] != 'p']
    found = []
    for ch in chunks:
        pat = ch['pat']
        for i, d in enumerate(W):
            def ok(d, p):
                surf, ids = p
                tl = d['t'].lower()
                if surf == 'REFL':
                    return tl in REFL
                return tl == surf or (d.get('l') in ids and lemmas[d['l']]['p'] in ('v', 'n', 'adj'))
            if not ok(d, pat[0]):
                continue
            j, gaps, k = i + 1, 0, 1
            idxs = [i]
            while k < len(pat) and j < len(W) and gaps <= 2:
                if ok(W[j], pat[k]):
                    idxs.append(j); k += 1
                else:
                    gaps += 1
                j += 1
            if k == len(pat):
                found.append((ch['id'], idxs)); break
    return found

# ------------------------------------------------------------------ sentences
def difficulty(tokens, gtags, nwords):
    bs = sorted(lemmas[d['l']]['b'] for d in tokens if d['k'] == 'w')
    if not bs:
        return 6.0
    lex = bs[-2] if len(bs) >= 2 else bs[-1]
    gram = max([LEVEL_B[G[t]['level']] for t in gtags if t in G] or [6.0])
    return round(max(lex, gram - 0.3) + 0.03 * max(0, nwords - 8), 3)

def pack_tokens(tokens):
    # compact: [start, end, lemmaId|"" , formTag|"", kind]
    return [[d['s'], d['e'], d.get('l') or '', d.get('g') or '', d['k']] + ([d['c']] if d.get('c') else []) for d in tokens if d['k'] != 'p']

sentences = []
seen = set()
def add_sentence(sv, en, ru, topic, src, extra_tags=(), chunk_id=None, attrib=None):
    if sv in seen:
        return None
    seen.add(sv)
    toks = tag_tokens(sv)
    g = detect(toks, sv)
    chs = find_chunks(toks)
    if chs:
        if any(c for c, _ in chs):
            pass
    words = [d for d in toks if d['k'] != 'p']
    s = dict(id=sid(sv), sv=sv, en=en, ru=ru, topic=topic, src=src, g=sorted(set(g) | set(extra_tags)),
             ch=[c for c, _ in chs], tk=pack_tokens(toks))
    if any(c in ('particle',) for c in s['g']) or chs:
        pv = [c for c, _ in chs if any(c.startswith(slug(v)) for v in ())]
    # particle verbs: chunk starting with a verb lemma and with a particle word
    for c, idx in chs:
        chd = next(x for x in chunks if x['id'] == c)
        first = chd['c'].split()[0]
        if any(lemmas[l]['p'] == 'v' for l, _ in FORM.get(first, [])) and len(chd['c'].split()) >= 2:
            if chd['c'].split()[1] == 'sig':
                s['g'] = sorted(set(s['g']) | {'reflexive'})
            else:
                s['g'] = sorted(set(s['g']) | {'particle'})
    s['b'] = difficulty(toks, s['g'], len(words))
    s['lv'] = cefr_from_b(s['b'])
    if attrib:
        s['attr'] = attrib
    sentences.append(s)
    return s

for fn in sorted(os.listdir(SRC)):
    if not (fn.startswith('sentences_') and fn.endswith('.txt')):
        continue
    topic = 'everyday'
    for ln in open(os.path.join(SRC, fn), encoding='utf-8'):
        ln = ln.strip()
        if ln.startswith('# topic:'):
            topic = ln.split(':', 1)[1].strip(); continue
        if not ln or ln.startswith('#'):
            continue
        p = [x.strip() for x in ln.split('|')]
        if len(p) >= 3:
            add_sentence(p[0], p[1], p[2], topic, fn)

for ch in chunks:
    s = add_sentence(ch['ex'], ch['exen'], ch['exru'], 'chunks', 'chunks.txt')
    if s and ch['id'] not in s['ch']:
        s['ch'].append(ch['id'])

# optional Tatoeba sentences (fully covered by our lemmas only)
tp = os.path.join(CACHE, 'tatoeba_extra.tsv')
n_tat = 0
MORE_N = Counter()
if os.path.exists(tp):
    for ln in open(tp, encoding='utf-8'):
        p = ln.rstrip('\n').split('\t')
        if len(p) < 4:
            continue
        sv, en, ru, sidt = p[:4]
        before = sum(unknown.values())
        toks = tag_tokens(sv)
        if any(d['k'] == 'unk' for d in toks):
            continue
        # words from lemmas_*_more.txt open up thousands of sentences: keep the first 2 for each word, enough to practise it
        more = {d['l'] for d in toks if d.get('l') and lemmas[d['l']]['src'].endswith('_more.txt')}
        was_there = all(not (d.get('l') and lemmas[d['l']]['src'].endswith('_more.txt')) or (d['t'][0].isupper() and d is not toks[0]) or split_compound(d['t'].lower())
                        or any(not lemmas[c[0]]['src'].endswith('_more.txt') for c in FORM.get(d['t'].lower(), [])) for d in toks)      # it did not need the new words
        if more and not was_there and all(MORE_N[l] >= 2 for l in more):
            continue
        MORE_N.update(more)
        s = add_sentence(sv, en, ru, 'tatoeba', 'tatoeba', attrib=f'Tatoeba #{sidt} (CC BY 2.0 FR)')
        if s:
            n_tat += 1

# ------------------------------------------------------------------ texts
texts = []
cur = None
for fn in sorted(os.listdir(SRC)):
    if not (fn.startswith('texts_') and fn.endswith('.txt')):
        continue
    for ln in open(os.path.join(SRC, fn), encoding='utf-8'):
        ln = ln.strip()
        if not ln or (ln.startswith('#') and not ln.startswith('===')):
            continue
        if ln.startswith('==='):
            p = [x.strip() for x in ln[3:].split('|')]
            cur = dict(id=p[0], topic=p[1], lv=p[2], title=p[3], title_en=p[4], title_ru=p[5], s=[], q=[], w=None)
            texts.append(cur); continue
        if ln.startswith('?'):
            p = [x.strip() for x in ln[1:].split('||')]
            cur['q'].append(dict(q=p[0], a=p[1], d=p[2:])); continue
        if ln.startswith('W:'):
            p = [x.strip() for x in ln[2:].split('||')]
            cur['w'] = dict(q=p[0], a=p[1] if len(p) > 1 else ''); continue
        p = [x.strip() for x in ln.split('||')]
        toks = tag_tokens(p[0])
        cur['s'].append(dict(sv=p[0], en=p[1], ru=p[2], g=detect(toks, p[0]), tk=pack_tokens(toks)))

for t in texts:
    cnt = Counter()
    bs = []
    nw = 0
    for s in t['s']:
        for tk in s['tk']:
            if tk[4] == 'w':
                cnt[tk[2]] += 1
                bs.append(lemmas[tk[2]]['b'])
            if tk[4] in ('w', 'unk'):
                nw += 1
    bs.sort()
    t['lem'] = dict(cnt)
    t['nw'] = nw
    t['b'] = round(bs[int(len(bs) * 0.92)] if bs else 7, 3)
    t['g'] = sorted({g for s in t['s'] for g in s['g']})

# ------------------------------------------------------------------ sounds
pairs, sorts = [], []
for r in rows(os.path.join(SRC, 'sounds.txt')):
    if r[0] == 'pair':
        pairs.append(dict(id=slug(r[2] + '_' + r[3]), kind=r[1], a=r[2], b=r[3], en=[r[4], r[5]], ru=[r[6], r[7]]))
    elif r[0] == 'sort':
        sorts.append(dict(id=slug(r[1] + '_' + r[2]), kind=r[1], w=r[2], ans=r[3], en=r[4], ru=r[5]))

# ------------------------------------------------------------------ usage & output
use = Counter()
for s in sentences:
    for tk in s['tk']:
        if tk[4] == 'w':
            use[tk[2]] += 1
for t in texts:
    for k, v in t['lem'].items():
        use[k] += v

lex = []
for lid in order:
    e = lemmas[lid]
    fm = {}
    for f, t in e['forms']:
        fm.setdefault(t, f)
    lex.append(dict(id=lid, l=e['l'], p=e['p'], g=e.get('g'), en=e['en'], ru=e['ru'], rank=e['rank'], b=e['b'],
                    cefr=e['cefr'], f=fm, n=use[lid]))

os.makedirs(OUT, exist_ok=True)
def dump(name, obj):
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as fh:
        json.dump(obj, fh, ensure_ascii=False, separators=(',', ':'))
dump('lex.json', lex)
dump('sentences.json', sentences)
dump('texts.json', texts)
dump('grammar.json', list(G.values()))
dump('chunks.json', [{k: v for k, v in c.items() if k != 'pat'} for c in chunks])
dump('sounds.json', dict(pairs=pairs, sorts=sorts))

# ------------------------------------------------------------------ report
gcount = Counter(g for s in sentences for g in s['g'])
lvl = Counter(s['lv'] for s in sentences)
lines = [f'lemmas: {len(lex)}   used in corpus: {sum(1 for x in lex if x["n"])}',
         f'sentences: {len(sentences)} (tatoeba: {n_tat})   texts: {len(texts)}   chunks: {len(chunks)}',
         f'sentence levels: {dict(sorted(lvl.items()))}',
         f'lemma CEFR: {dict(sorted(Counter(x["cefr"] for x in lex).items()))}',
         'grammar tags: ' + ', '.join(f'{k}={v}' for k, v in gcount.most_common()),
         'chunks matched: ' + str(sum(1 for s in sentences if s['ch'])),
         f'names: {", ".join(sorted(names_seen))}',
         f'UNKNOWN words ({len(unknown)}): ' + ', '.join(f'{w}({c})' for w, c in unknown.most_common())]
if REPORT:
    lines += ['', 'unknown in context:'] + [f'  {w}: {unknown_ex[w]}' for w, _ in unknown.most_common()]
open(os.path.join(ROOT, 'tools', 'build_report.txt'), 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
print('\n'.join(lines[:7]))
print(lines[-1][:3000] if not REPORT else '\n'.join(lines[7:])[:20000])
