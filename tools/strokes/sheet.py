"""Contact sheet of strokes.json for review: start dot, stroke number, arrow at the end.

    python3 tools/strokes/sheet.py <strokes.json> <out.png> [prefix]
"""
import json
import math
import sys

from PIL import Image, ImageDraw

COLS = ['#D9467A', '#2E2A5C', '#E0A43A', '#1F7A5C', '#463C82', '#B3364A']
data = json.load(open(sys.argv[1]))
keys = [k for k in data if len(sys.argv) < 4 or k.startswith(sys.argv[3])]
CELL, PER = 190, 8
rows = math.ceil(len(keys) / PER)
img = Image.new('RGB', (CELL * PER, CELL * rows), 'white')
d = ImageDraw.Draw(img)
for n, k in enumerate(keys):
    g = data[k]
    ox, oy = (n % PER) * CELL, (n // PER) * CELL
    w, h = g['w'], g['bottom'] - g['top']
    s = (CELL - 50) / max(w, h, 0.3)
    tx = lambda p: (ox + 25 + p[0] * s, oy + 30 + (p[1] - g['top']) * s)
    d.rectangle([ox, oy, ox + CELL - 1, oy + CELL - 1], outline='#ddd')
    d.text((ox + 4, oy + 4), k, fill='black')
    for st in g['strokes']:
        d.line([tx(p) for p in st], fill='#F2C6CF', width=max(3, int(g['sw'] * s)), joint='curve')
    for i, st in enumerate(g['strokes']):
        c = COLS[i % len(COLS)]
        pts = [tx(p) for p in st]
        d.line(pts, fill=c, width=2)
        x, y = pts[0]
        d.ellipse([x - 5, y - 5, x + 5, y + 5], fill=c)
        d.text((x + 6, y - 12), str(i + 1), fill=c)
        if len(pts) > 1:
            (x1, y1), (x2, y2) = pts[-2], pts[-1]
            a = math.atan2(y2 - y1, x2 - x1)
            for da in (2.6, -2.6):
                d.line([(x2, y2), (x2 + 9 * math.cos(a + da), y2 + 9 * math.sin(a + da))], fill=c, width=2)
    for x, y, r in g['dots']:
        X, Y = tx((x, y))
        d.ellipse([X - r * s, Y - r * s, X + r * s, Y + r * s], outline='#2E2A5C', width=2)
img.save(sys.argv[2])
print(len(keys))
