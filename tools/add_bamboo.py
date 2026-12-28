# Append bamboo (kawayan) groves to baked maps that have none, without touching existing resources
# (old saves index resources by position in res[], so we only append). Sprites are copied from the ilog atlas.
import json, random, sys
from PIL import Image
import numpy as np
root = sys.argv[1]; targets = sys.argv[2:]; T = 16; COLS, ROWS = 128, 96
src = open(root + '/js/data/maps.js').read(); i = src.index('{'); j = src.rindex('}')
P = json.loads(src[i:j + 1]); M = {m['id']: m for m in P['maps']}
il = M['ilog']; ilS = Image.open(root + '/' + il['atlas']).convert('RGBA'); ilH = Image.open(root + '/' + il['shade']).convert('RGBA')
seen, var = set(), []
for r in il['res']:
    if r[0] == 'kawayan' and r[3] not in seen and r[4] is not None:
        seen.add(r[3]); var.append(r)
    if len(var) == 8: break
def crop(im, q): return im.crop((q[0], q[1], q[0] + q[2], q[1] + q[3]))
for mid in targets:
    m = M[mid]; S = Image.open(root + '/' + m['atlas']).convert('RGBA'); H = Image.open(root + '/' + m['shade']).convert('RGBA')
    G = np.array(Image.open(root + '/' + m['ground']).convert('RGB')).astype(int)
    def addrow(atlas, items):
        h = max(it.height for it in items) + 2; out = Image.new('RGBA', (atlas.width, atlas.height + h), (0, 0, 0, 0)); out.paste(atlas, (0, 0))
        x, pos = 0, []
        for it in items: out.paste(it, (x, atlas.height + 1)); pos.append((x, atlas.height + 1)); x += it.width + 1
        return out, pos
    sprs = [crop(ilS, il['spr'][r[3]]) for r in var]; shds = [crop(ilH, il['shd'][r[4]]) for r in var]
    S, sp = addrow(S, sprs); H, hp = addrow(H, shds)
    si0, hi0 = len(m['spr']), len(m['shd'])
    for k, r in enumerate(var):
        a = il['spr'][r[3]]; b = il['shd'][r[4]]
        m['spr'].append([sp[k][0], sp[k][1], a[2], a[3], a[4], a[5]]); m['shd'].append([hp[k][0], hp[k][1], b[2], b[3], b[4], b[5]])
    taken = set(t for r in m['res'] for t in r[5]); trees = set(t for r in m['res'] if r[0] not in ('boulder', 'outcrop') for t in r[5])
    sx, sy = m['start']
    def ok(tx, ty):
        if not (2 <= tx < COLS - 2 and 2 <= ty < ROWS - 2): return False
        t = ty * COLS + tx
        if m['tiles'][t] != '0' or t in taken or abs(tx - sx) + abs(ty - sy) < 9: return False
        p = G[ty * T + 8, tx * T + 8]; return p[1] > p[0] + 12 and p[1] > p[2] + 20     # grass only: no sand, path, mud
    def near(tx, ty, r): return any((ty + dy) * COLS + tx + dx in trees for dy in range(-r, r + 1) for dx in range(-r, r + 1))
    def neartree(tx, ty): return near(tx, ty, 6) and not near(tx, ty, 2)     # jungle edge, in the open (visible, not under canopy)
    rnd = random.Random(hash(mid) & 0xffff); placed = []; tries = 0
    cands = [(tx, ty) for ty in range(ROWS) for tx in range(COLS) if ok(tx, ty) and neartree(tx, ty)]
    while len(placed) < 92 and tries < 4000 and cands:
        tries += 1; cx, cy = rnd.choice(cands)
        for _ in range(rnd.randint(3, 6)):                       # a grove: 3-6 clumps close together
            tx, ty = cx + rnd.randint(-3, 3), cy + rnd.randint(-2, 2)
            if not ok(tx, ty) or any(abs(tx - a) < 2 and abs(ty - b) < 2 for a, b in placed): continue
            k = rnd.randrange(len(var)); r = var[k]
            ox = r[1] % T; oy = (r[2] - 2) % T
            m['res'].append(['kawayan', tx * T + ox, ty * T + 2 + oy, si0 + k, hi0 + k, [ty * COLS + tx]])
            taken.add(ty * COLS + tx); placed.append((tx, ty))
    S.save(root + '/' + m['atlas']); H.save(root + '/' + m['shade'])
    print(mid, 'added', len(placed), 'kawayan; res now', len(m['res']))
open(root + '/js/data/maps.js', 'w').write(src[:i] + json.dumps(P, separators=(',', ':')) + src[j + 1:])
