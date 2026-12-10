#!/bin/sh
# Rebuilds data/alfabeto/strokes.json (letter forms) and strokes-words.json (A1 words).
# Needs: Node with Playwright, Python 3 with numpy, Pillow and scikit-image.
# Review the result on the hidden page #/tratti, fix wrong ones in overrides.json.
set -e
cd "$(dirname "$0")/../.."
TMP=${TMPDIR:-/tmp}/arabito-strokes
mkdir -p "$TMP"
[ -f "$TMP/naskh.ttf" ] || curl -sL -o "$TMP/naskh.ttf" "https://fonts.gstatic.com/s/notonaskharabic/v44/RrQ5bpV-9Dd1b1OAGA6M9PkyDuVBePeKNaxcsss0Y7bwj85krA.ttf"
python3 - "$TMP/words.json" <<'PY'
import json, glob, re, sys
ws = set()
for f in glob.glob('data/a1/unit-*.json'):
    for it in json.load(open(f))['items']:
        w = re.sub(r'[ً-ْٰ؟?]', '', it['ar']).strip()
        if w and ' ' not in w and len(w) <= 7:
            ws.add(w)
json.dump(sorted(ws), open(sys.argv[1], 'w'), ensure_ascii=False)
PY
NODE_PATH=${NODE_PATH:-$(npm root -g)} node tools/strokes/render.mjs "$TMP/naskh.ttf" "$TMP/masks" "$TMP/words.json"
python3 tools/strokes/skeleton.py "$TMP/masks" "$TMP/all.json" tools/strokes/overrides.json
python3 - "$TMP/all.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
dump = lambda o, f: json.dump(o, open(f, 'w'), ensure_ascii=False, separators=(',', ':'))
dump({k: v for k, v in d.items() if not k.startswith('w.')}, 'data/alfabeto/strokes.json')
dump({k[2:]: v for k, v in d.items() if k.startswith('w.')}, 'data/alfabeto/strokes-words.json')
PY
echo "Done. Contact sheet: python3 tools/strokes/sheet.py $TMP/all.json sheet.png"
