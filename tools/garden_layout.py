#!/usr/bin/env python3
"""Lay out the stone garden on the home page (the Projects section) and print its CSS.

The garden is one close group of round stones sized in the ratio 5 : 3 : 2:
    size 5  big projects        diameter 25 (wide) / 55 (phone)
    size 3  smaller projects    diameter 15 (wide) / 33 (phone)
    size 2  plain grey stones   diameter 10 (wide) / 22 (phone)
All numbers are percentages of the garden's width. The wide garden is 16:9 (100 x 56.25); the phone garden
is taller, and this tool picks its height.

Rules the layout must keep (this tool enforces them and fails loudly if it can't):
  - a hovered or focused project stone grows 1.08x; even two stones grown at once keep a gap of at least
    1% of the garden's width
  - every stone stays inside the garden
  - the group is centred on the garden's vertical and horizontal centre lines

How to use it:
  1. Edit STONES below: one line per stone, (x, y, size) for the wide layout and the phone layout. x and y
     are the stone's centre, as percentages of the garden's width. A new stone needs only a rough spot near
     where you want it; the tool nudges stones apart (big ones move least) and re-centres the group.
  2. Run:  python3 tools/garden_layout.py
  3. Paste the two printed blocks over the matching lines in css/style.css: the wide block replaces the
     `.garden .project-grid > .project-...` and `.garden .stone-N` lines just above
     `@media (max-width: 760px) {`, and the phone block replaces that media query's lines, including its
     `.garden { width: 100%; aspect-ratio: 100 / H; }` line.
  4. Copy the printed positions back into STONES, so the next run starts from the real layout.

Keys: a project uses its class suffix (shpruce for .project-shpruce); a grey stone is s1, s2 ... and needs
a matching <span class="stone stone-N"></span> in index.html's .stones div.
"""
import itertools, math, sys

SIZES = {5: (25, 55), 3: (15, 33), 2: (10, 22)}      # diameter by size: (wide, phone)
SCALE, GAP = 1.08, 1.0                                # hover scale; gap kept between two grown stones
WIDE_H = 56.25

# (wide x, wide y), (phone x, phone y), size -- the layout as of December 2026
STONES = {
    'shpruce':   ((37.37, 24.34), (34.94, 28.88), 5),
    'game':      ((64.59, 31.11), (63.39, 83.76), 5),
    'clock':     ((21.32, 40.33), (83.5, 28.08), 3),
    'succseat':  ((78.73, 13.37), (16.5, 96.45), 3),
    'displaced': ((17.97, 12.66), (40.0, 144.12), 3),
    's1':        ((84.53, 30.57), (13.53, 65.74), 2),
    's2':        ((46.54, 46.09), (84.0, 122.13), 2),
}

def relax(P, H):
    for _ in range(5000):
        worst = 0.0
        for a, b in itertools.combinations(P, 2):
            (x1, y1, d1), (x2, y2, d2) = P[a], P[b]
            need = SCALE * (d1 + d2) / 2 + GAP + .05
            dx, dy = x2 - x1, y2 - y1
            dist = math.hypot(dx, dy) or 1e-6
            if dist < need:
                push = need - dist; worst = max(worst, push)
                ux, uy = dx / dist, dy / dist
                wa, wb = d2 / (d1 + d2), d1 / (d1 + d2)       # the bigger stone moves less
                P[a][0] -= ux * push * wa; P[a][1] -= uy * push * wa
                P[b][0] += ux * push * wb; P[b][1] += uy * push * wb
        for k, (x, y, d) in P.items():
            P[k][0] = min(max(x, d / 2), 100 - d / 2)
            if H: P[k][1] = min(max(y, d / 2), H - d / 2)
            else: P[k][1] = max(y, d / 2)
        if worst < 1e-3: return P
    sys.exit('Could not space the stones apart; move the new stone to a roomier spot and try again.')

def box(P):
    return (min(x - d / 2 for x, y, d in P.values()), max(x + d / 2 for x, y, d in P.values()),
            min(y - d / 2 for x, y, d in P.values()), max(y + d / 2 for x, y, d in P.values()))

def centre(P, H):
    x0, x1, y0, y1 = box(P)
    dx, dy = 50 - (x0 + x1) / 2, H / 2 - (y0 + y1) / 2
    return {k: (round(x + dx, 2), round(y + dy, 2), d) for k, (x, y, d) in P.items()}

def check(P, H, name):
    for (a, (x1, y1, d1)), (b, (x2, y2, d2)) in itertools.combinations(P.items(), 2):
        if math.hypot(x1 - x2, y1 - y2) < SCALE * (d1 + d2) / 2 + GAP - .02:
            sys.exit(f'{name}: {a} and {b} would touch when grown')
    for k, (x, y, d) in P.items():
        if x - d / 2 < -.02 or x + d / 2 > 100.02 or y - d / 2 < -.02 or y + d / 2 > H + .02:
            sys.exit(f'{name}: {k} is outside the garden')

def css(P, H, indent=''):
    out = []
    for k, (x, y, d) in P.items():
        sel = f'.garden .stone-{k[1:]}' if k[0] == 's' and k[1:].isdigit() else f'.garden .project-grid > .project-{k}'
        out.append(f'{indent}{sel} {{ --d: {d}; left: {x - d / 2:.2f}%; top: {(y - d / 2) / H * 100:.2f}%; width: {d}%; }}')
    return '\n'.join(out)

wide = centre(relax({k: [w[0], w[1], SIZES[s][0]] for k, (w, p, s) in STONES.items()}, WIDE_H), WIDE_H)
check(wide, WIDE_H, 'wide')
phone = relax({k: [p[0], p[1], SIZES[s][1]] for k, (w, p, s) in STONES.items()}, None)
x0, x1, y0, y1 = box(phone)
PHONE_H = math.ceil(y1 - y0 + 2)
phone = centre({k: [x, y - y0 + 1, d] for k, (x, y, d) in phone.items()}, PHONE_H)
check(phone, PHONE_H, 'phone')

print('/* wide (16:9) */')
print(css(wide, WIDE_H))
print('\n/* phones: inside @media (max-width: 760px) */')
print(f'    .garden {{ width: 100%; aspect-ratio: 100 / {PHONE_H}; }}')
print(css(phone, PHONE_H, '    '))
print('\n# positions to copy back into STONES')
for k in STONES:
    print(f"    '{k}': (({wide[k][0]}, {wide[k][1]}), ({phone[k][0]}, {phone[k][1]}), {STONES[k][2]}),")
