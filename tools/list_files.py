"""Writes data/files.json — every file the service worker pre-caches in the core cache (not audio) — and bumps the
cache CORE in sw.js so installed apps update. Each file has a short content hash, so an update downloads only what changed.
Run it after EVERY change: visitors keep the saved copy until the version number goes up.   python tools/list_files.py"""
import os, json, re, hashlib
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
out = []
for d in ['js', 'css', 'icons', 'data']:     # audio is NOT listed: it lives in its own cache (see js/core/offline.js)
    for base, _, files in os.walk(os.path.join(ROOT, d)):
        for f in files:
            if f.endswith(('.txt', '.md', '.wav')) or f == 'files.json':
                continue
            out.append(os.path.relpath(os.path.join(base, f), ROOT).replace(os.sep, '/'))
out += ['./', 'manifest.webmanifest'] + sorted(f for f in os.listdir(ROOT) if f.endswith('.html'))
def digest(f):
    b = open(os.path.join(ROOT, 'index.html' if f == './' else f), 'rb').read()
    if not f.endswith('.png'):
        b = b.replace(b'\r\n', b'\n')       # same hash whatever the line endings of the checkout
    return hashlib.md5(b).hexdigest()[:8]
json.dump({f: digest(f) for f in sorted(out)}, open(os.path.join(ROOT, 'data', 'files.json'), 'w'), indent=0)
sw = os.path.join(ROOT, 'sw.js'); s = open(sw, encoding='utf-8').read()
s = re.sub(r"svenska-core-v(\d+)", lambda m: f"svenska-core-v{int(m.group(1)) + 1}", s, count=1)
open(sw, 'w', encoding='utf-8').write(s)
print(len(out), 'files; sw.js', re.search(r"svenska-core-v\d+", s).group(0))
