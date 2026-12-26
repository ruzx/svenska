"""Turns a short word list into a lemma file for tools/src and leaves out the words that are already there.
If the lemma file exists, the new words are added at its end.

    python tools/pack_words.py list.txt [list2.txt ...] tools/src/lemmas_9_more.txt

A list has headers and short lines:   #n en ar      hund|dog|собака      himmel=en =himlen,himlar,himlarna|sky|небо
                                      #adj          bred|=brett,breda|wide|широкий      #v   hota|1|threaten|угрожать      #adv   illa|badly|плохо"""
import glob, os, re, sys
*src, out = sys.argv[1:]; have = set(); here = os.path.dirname(os.path.abspath(__file__))
for f in glob.glob(os.path.join(here, 'src', 'lemmas_*.txt')):
    for l in open(f, encoding='utf-8'):
        q = [x.strip() for x in l.split('|')]
        if len(q) > 3 and l[0] != '#': have.add((q[0].lower(), q[1]))
rows, old, bad = {}, 0, []
for f in src:
    for n, l in enumerate(open(f, encoding='utf-8'), 1):
        l = l.strip()
        if not l: continue
        if l[0] == '#': pos, _, code = l[1:].partition(' '); continue
        q = [x.strip() for x in l.split('|')]
        if pos == 'n' and len(q) == 3: w, _, c = q[0].partition('='); c = c or code; q = [w, c, q[1], q[2]]
        elif pos in ('adv', 'prep') and len(q) == 3: q = [q[0], '', q[1], q[2]]
        if len(q) != 4 or not q[2] or not q[3]: bad.append(f'{f}, line {n}: {l}'); continue
        if (q[0].lower(), pos) in have: old += 1; continue
        rows[(q[0], pos)] = f'{q[0]} | {pos} | {q[1]} | {q[2]} | {q[3]} |'
if bad: sys.exit('\n'.join(bad))
head = '' if os.path.exists(out) else '# The next common words (Kelly list), added by tools/pack_words.py: lemma | pos | inflection | English | Russian | topics\n'
if rows: open(out, 'a', encoding='utf-8').write(head + '\n'.join(rows.values()) + '\n')
print(len(rows), 'new words,', old, 'were there already')
