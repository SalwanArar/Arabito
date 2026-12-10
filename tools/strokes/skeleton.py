"""Turns the glyph masks from render.mjs into stroke paths for tracing.

For each glyph: split dots from the body, thin the body to a one-pixel
centre line, follow that line into strokes (starting at the right and top,
as Arabic is written) and simplify it. Writes strokes.json in em units
(1 = font size), y down, origin at the glyph's left edge and baseline.

    python3 tools/strokes/skeleton.py <masksDir> <out.json> [overrides.json]

Overrides fix what the automatic order gets wrong, per glyph key:
  {"start": [x, y]}          start the first stroke at the endpoint nearest (em units)
  {"reverse": [0, 2]}        reverse these strokes
  {"order": [1, 0]}          reorder body strokes
  {"merge": [[0, 1]]}        join stroke 1 onto the end of stroke 0
"""
import json
import math
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from skimage.measure import label, regionprops
from skimage.morphology import skeletonize, closing, disk

NB = [(-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)]


def neighbours(p, pix):
    y, x = p
    return [(y + dy, x + dx) for dy, dx in NB if (y + dy, x + dx) in pix]


def build_graph(pix):
    """Nodes are clusters of pixels whose degree is not 2; edges are pixel chains."""
    deg = {p: len(neighbours(p, pix)) for p in pix}
    special = {p for p, d in deg.items() if d != 2}
    # Cluster adjacent special pixels into one node.
    node_of, nodes = {}, []
    for p in special:
        if p in node_of:
            continue
        stack, members = [p], []
        node_of[p] = len(nodes)
        while stack:
            q = stack.pop()
            members.append(q)
            for r in neighbours(q, pix):
                if r in special and r not in node_of:
                    node_of[r] = len(nodes)
                    stack.append(r)
        nodes.append(members)
    edges, used = [], set()
    for ni, members in enumerate(nodes):
        for m in members:
            for start in neighbours(m, pix):
                if start in special or (m, start) in used:
                    continue
                chain, prev, cur = [m, start], m, start
                while cur not in special:
                    nxt = [r for r in neighbours(cur, pix) if r != prev and r not in chain[-3:]]
                    if not nxt:
                        break
                    prev, cur = cur, nxt[0]
                    chain.append(cur)
                used.add((m, start))
                if cur in special:
                    used.add((cur, chain[-2]))
                    edges.append({'a': ni, 'b': node_of[cur], 'px': chain})
    # Pure loops with no node: cut at the top pixel.
    covered = set(p for e in edges for p in e['px']) | special
    rest = pix - covered
    while rest:
        top = min(rest, key=lambda p: (p[0], -p[1]))
        loop, prev, cur = [top], None, top
        seen = {top}
        while True:
            nxt = [r for r in neighbours(cur, pix) if r in rest and r not in seen]
            if not nxt:
                break
            # Go anticlockwise first from the top: towards the left.
            nxt.sort(key=lambda r: r[1])
            cur = nxt[0]
            loop.append(cur)
            seen.add(cur)
        loop.append(top)
        nodes.append([top])
        edges.append({'a': len(nodes) - 1, 'b': len(nodes) - 1, 'px': loop})
        rest -= seen
    return nodes, edges


def prune(pix, min_len):
    """Remove short spurs left by thinning."""
    for _ in range(3):
        ends = [p for p in pix if len(neighbours(p, pix)) == 1]
        changed = False
        for e in ends:
            if e not in pix:
                continue
            branch, prev, cur = [e], None, e
            while True:
                nb = [r for r in neighbours(cur, pix) if r != prev and r not in branch]
                if len(nb) != 1 or len(neighbours(nb[0], pix)) > 2:
                    break
                prev, cur = cur, nb[0]
                branch.append(cur)
            junction = [r for r in neighbours(cur, pix) if r not in branch and len(neighbours(r, pix)) > 2]
            if len(branch) < min_len and junction:
                pix -= set(branch)
                changed = True
        if not changed:
            break
    return pix


def centre(members):
    ys, xs = zip(*members)
    return (sum(ys) / len(ys), sum(xs) / len(xs))


def angle(v):
    return math.atan2(v[0], v[1])


def walk(nodes, edges, sw=10, retrace=True):
    """Cover all edges with as few strokes as possible, preferring straight continuations."""
    left = set(range(len(edges)))
    inc = {}
    for i, e in enumerate(edges):
        inc.setdefault(e['a'], []).append(i)
        if e['b'] != e['a']:
            inc.setdefault(e['b'], []).append(i)
    degree = {n: len(v) for n, v in inc.items()}

    def score(n):
        y, x = centre(nodes[n])
        return x - 0.15 * y + (1000 if degree.get(n) == 1 else 0)

    strokes = []
    while left:
        cands = {n for i in left for n in (edges[i]['a'], edges[i]['b'])}
        node = max(cands, key=score)
        path, direction = [], None
        while True:
            opts = [i for i in inc.get(node, []) if i in left]
            if not opts:
                break
            # A short dead end (a tooth, the stem of a medial lam) is written
            # up and back down inside the same stroke.
            if retrace and path and len(opts) > 1:
                for i in opts:
                    e = edges[i]
                    other = e['b'] if e['a'] == node else e['a']
                    if other != node and degree.get(other) == 1 and len(e['px']) < 7 * sw:
                        px = e['px'] if e['a'] == node else e['px'][::-1]
                        path.extend(px[1:] + px[::-1][1:])
                        left.discard(i)
                opts = [i for i in inc.get(node, []) if i in left]
                if not opts:
                    break

            def turn(i):
                e = edges[i]
                px = e['px'] if e['a'] == node else e['px'][::-1]
                k = min(6, len(px) - 1)
                v = (px[k][0] - px[0][0], px[k][1] - px[0][1])
                if direction is None:
                    return -v[1]  # first move: prefer going left
                d = abs(angle(v) - direction)
                return min(d, 2 * math.pi - d)
            i = min(opts, key=turn)
            e = edges[i]
            px = e['px'] if e['a'] == node else e['px'][::-1]
            left.discard(i)
            path.extend(px if not path else px[1:])
            k = max(0, len(px) - 7)
            direction = angle((px[-1][0] - px[k][0], px[-1][1] - px[k][1]))
            node = e['b'] if e['a'] == node else e['a']
        strokes.append(path)
    return strokes


def rdp(points, eps):
    if len(points) < 3:
        return points
    a, b = np.array(points[0], float), np.array(points[-1], float)
    ab = b - a
    n = np.linalg.norm(ab)
    pts = np.array(points, float)
    if n == 0:
        d = np.linalg.norm(pts - a, axis=1)
    else:
        rel = pts - a
        d = np.abs(ab[0] * rel[:, 1] - ab[1] * rel[:, 0]) / n
    i = int(np.argmax(d))
    if d[i] > eps:
        return rdp(points[: i + 1], eps)[:-1] + rdp(points[i:], eps)
    return [points[0], points[-1]]


def process(mask, meta, ov):
    img = np.array(Image.open(mask).convert('L')) < 128
    size, base = meta['size'], meta['baseline']
    lab = label(img, connectivity=2)
    regions = regionprops(lab)
    main_area = max(r.area for r in regions)
    stroke_w = None
    bodies, dots = [], []
    for r in regions:
        h = r.bbox[2] - r.bbox[0]
        w = r.bbox[3] - r.bbox[1]
        is_dot = r.area < 0.35 * main_area and 0.45 < w / max(h, 1) < 2.2 and r.solidity > 0.85
        if is_dot:
            cy, cx = r.centroid
            dots.append({'x': cx, 'y': cy, 'r': math.sqrt(r.area / math.pi)})
        else:
            bodies.append(r)
    out_strokes = []
    for r in sorted(bodies, key=lambda r: (-r.area > -0.12 * main_area, -r.bbox[3])):
        comp = lab == r.label
        comp = closing(comp, disk(2)).astype(bool)
        if stroke_w is None:
            # Average thickness: area / skeleton length of the largest body.
            sk0 = skeletonize(comp)
            stroke_w = comp.sum() / max(sk0.sum(), 1)
        sk = skeletonize(comp)
        pix = set(zip(*np.nonzero(sk)))
        pix = prune(pix, int(stroke_w * 1.1))
        if len(pix) < 3:
            continue
        nodes, edges = build_graph(pix)
        for s in walk(nodes, edges, stroke_w, not ov.get('noretrace')):
            if len(s) >= max(4, stroke_w * 0.6):
                out_strokes.append(s)
    # Body strokes right to left (big first within a group is handled by walk).
    big = [s for s in out_strokes if len(s) > stroke_w * 2]
    small = [s for s in out_strokes if len(s) <= stroke_w * 2]
    out_strokes = big + small

    def em(p):
        return [round((p[1] - 20) / size, 3), round((p[0] - base) / size, 3)]

    strokes = [[em(p) for p in rdp([tuple(map(float, q)) for q in s], 1.2)] for s in out_strokes]
    if 'order' in ov:
        strokes = [strokes[i] for i in ov['order']] + [s for i, s in enumerate(strokes) if i not in ov['order']]
    for i in ov.get('reverse', []):
        strokes[i] = strokes[i][::-1]
    if 'start' in ov and strokes:
        sx, sy = ov['start']
        s0 = strokes[0]
        if math.dist(s0[-1], (sx, sy)) < math.dist(s0[0], (sx, sy)):
            strokes[0] = s0[::-1]
    for a, b in ov.get('merge', []):
        strokes[a] = strokes[a] + strokes[b]
    strokes = [s for i, s in enumerate(strokes) if i not in {b for _, b in ov.get('merge', [])}]
    if 'strokes' in ov:  # hand-written paths in em units, for shapes the walk gets wrong
        strokes = ov['strokes']
    dots = sorted(dots, key=lambda d: -d['x'])
    dot_em = [[round((d['x'] - 20) / size, 4), round((d['y'] - base) / size, 4), round(d['r'] / size, 4)] for d in dots]
    return {
        'w': round((meta['w'] - 40) / size, 4),
        'top': round((20 - base) / size, 4),
        'bottom': round((meta['h'] - 20 - base) / size, 4),
        'sw': round(stroke_w / size, 4) if stroke_w else 0.06,
        'strokes': strokes,
        'dots': dot_em,
    }


def main():
    src, dst = Path(sys.argv[1]), Path(sys.argv[2])
    overrides = json.loads(Path(sys.argv[3]).read_text()) if len(sys.argv) > 3 else {}
    meta = json.loads((src / 'masks.json').read_text())
    out = {}
    for key, m in meta.items():
        out[key] = process(src / f'{key}.png', m, overrides.get(key, {}))
    dst.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
    print(len(out), 'glyphs,', dst.stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
