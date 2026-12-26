"""The text of a book → sentences, words and questions. Used by build_x_book.py (book on the site) and my_book.py (your own books).
The word analysis is the one of build_data.py: its first part (forms, frequency, tagging) is run as it is, without writing data."""
import json, os, re, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HARD = 6.9                                    # words at least this rare may be taught before the chapter (scale: ln of the frequency rank)
_B = None
def analysis():
    global _B
    if _B is None:
        p = os.path.join(ROOT, 'tools', 'build_data.py'); code = open(p, encoding='utf-8').read(); cut = code.find('\nsentences = []\n')
        if cut < 0: sys.exit('book_text.py: build_data.py has changed ("sentences = []" is gone); the word analysis cannot be reused.')
        _B = {'__file__': p, '__name__': 'build_data'}; exec(compile(code[:cut], 'build_data.py', 'exec'), _B)
    return _B
def hard_words(sentences):
    """[[word id, how often, first sentence]] of the rarer words"""
    B = analysis(); count = {}
    for i, s in enumerate(sentences):
        for t in s['tk']:
            if t[4] == 'w' and t[2]: count.setdefault(t[2], []).append(i)
    return [[l, len(at), at[0]] for l, at in count.items() if B['lemmas'][l]['p'] in ('n', 'v', 'adj', 'adv') and B['lemmas'][l]['b'] >= HARD]
def first_sense(g): return re.sub(r'\s*\([^)]*\)', '', re.split(r'[;,]', g)[0]).strip()
