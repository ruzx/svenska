"""Writes data/files.json — every file the service worker pre-caches for offline use — and bumps the
cache VERSION in sw.js so installed apps update.   python tools/list_files.py"""
import os, json, re
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = []
for d in ['js', 'css', 'icons', 'data', 'audio']:
    for base, _, files in os.walk(os.path.join(ROOT, d)):
        for f in files:
            if f.endswith(('.txt', '.md', '.wav')) or f == 'files.json':
                continue
            out.append(os.path.relpath(os.path.join(base, f), ROOT).replace(os.sep, '/'))
out += ['./', 'index.html', 'play.html', 'read.html', 'settings.html', 'manifest.webmanifest']
json.dump(sorted(out), open(os.path.join(ROOT, 'data', 'files.json'), 'w'), indent=0)
sw = os.path.join(ROOT, 'sw.js'); s = open(sw, encoding='utf-8').read()
s = re.sub(r"svenska-v(\d+)", lambda m: f"svenska-v{int(m.group(1)) + 1}", s, count=1)
open(sw, 'w', encoding='utf-8').write(s)
print(len(out), 'files; sw.js', re.search(r"svenska-v\d+", s).group(0))
