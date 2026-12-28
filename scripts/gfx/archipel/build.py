# What stands on L'Archipel and is built, not modelled: thatched huts, shelters, rope bridges, coral walls, screens, boats, the lighthouse.
# Drawn on the boxes of src/world/maps/archipel.js: up to head height nothing leaves its box by more than 25 cm.
#   node scripts/gfx/archipel/plan.mjs > plan.json && python3 scripts/gfx/archipel/build.py plan.json map_raw.glb     (pip install bpy)
# then scripts/gfx/archipel/pack.mjs. One mesh map_<material> per material; uv in tiles of the scan, colours at the vertices.
import bpy, bmesh, json, math, random, sys
from mathutils import Vector, noise as NN
PLAN, OUT = json.load(open(sys.argv[1])), sys.argv[2]
R = random.Random(7); C_, S_, TAU = math.cos, math.sin, 2 * math.pi
TILE = dict(planche=1.7, ecorce=1.3, natte=2.4, bambou=2.2, peint=2.2, corail=2.4, marche=2.4, chaume=1.5, chaux=3, uni=1)

class Geo:
    all = {}
    def __init__(s): s.v, s.f, s.uv, s.c = [], [], [], []
class M:
    """a brush: one material, one colour"""
    def __init__(s, mat, c=(1, 1, 1)): s.g = Geo.all.setdefault(mat, Geo()); s.k = 1 / TILE[mat]; s.c = c
    def dim(s, k): m = object.__new__(M); m.g, m.k, m.c = s.g, s.k, tuple(v * k for v in s.c); return m
    def quad(s, a, b, c, d, uv=None):
        g = s.g; i = len(g.v); tri = Vector(c) == Vector(d); pts = (a, b, c) if tri else (a, b, c, d)
        if uv is None:
            va, vb, vd = Vector(a), Vector(b), Vector(d); n = (vb - va).cross(vd - va)
            if abs(n.y) > .7 * n.length: uv = [(p[0], -p[2]) for p in (a, b, c, d)]
            elif abs(n.x) > abs(n.z): q = -1 if n.x > 0 else 1; uv = [(p[2] * q, p[1]) for p in (a, b, c, d)]
            else: q = 1 if n.z > 0 else -1; uv = [(p[0] * q, p[1]) for p in (a, b, c, d)]
        g.v += [(p[0], -p[2], p[1]) for p in pts]; g.f.append(tuple(range(i, i + len(pts)))); g.uv += [(u * s.k, v * s.k) for u, v in uv[:len(pts)]]; g.c += [s.c] * len(pts)
    def box(s, x0, y0, z0, x1, y1, z1, skip='ny'):
        x0, x1 = sorted((x0, x1)); z0, z1 = sorted((z0, z1)); q = s.quad
        if 'pz' not in skip: q((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1))
        if 'nz' not in skip: q((x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0))
        if 'px' not in skip: q((x1, y0, z1), (x1, y0, z0), (x1, y1, z0), (x1, y1, z1))
        if 'nx' not in skip: q((x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0))
        if 'py' not in skip: q((x0, y1, z1), (x1, y1, z1), (x1, y1, z0), (x0, y1, z0))
        if 'ny' not in skip: q((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1))
    def tube(s, pts, r, n=6, r1=None, cap=True):
        r1 = r if r1 is None else r1; rings = []
        for i, p in enumerate(pts):
            d = (Vector(pts[min(i + 1, len(pts) - 1)]) - Vector(pts[max(i - 1, 0)])).normalized()
            u = d.cross(Vector((0, 1, 0)) if abs(d.y) < .9 else Vector((1, 0, 0))).normalized(); w = d.cross(u); q = r + (r1 - r) * i / max(1, len(pts) - 1)
            rings.append([Vector(p) + (u * C_(k * TAU / n) + w * S_(k * TAU / n)) * q for k in range(n)])
        L, c = 0, TAU * r / n
        for i in range(len(rings) - 1):
            l = (Vector(pts[i + 1]) - Vector(pts[i])).length
            for k in range(n): j = (k + 1) % n; s.quad(rings[i][k], rings[i][j], rings[i + 1][j], rings[i + 1][k], [(k * c, L), ((k + 1) * c, L), ((k + 1) * c, L + l), (k * c, L + l)])
            L += l
        if cap:
            for ring, turn in ((rings[0], 1), (rings[-1], 0)):
                for k in range(1, n - 1): a = (ring[0], ring[k + 1], ring[k]) if turn else (ring[0], ring[k], ring[k + 1]); s.quad(*a, a[2], uv=[(v[0], v[2]) for v in (*a, a[2])])
def loft(m, rings, cap=False, close=True, us=1, top=False):
    n = len(rings[0]); L = [0]; m_ = n if close else n - 1
    for a, b in zip(rings, rings[1:]): L.append(L[-1] + sum((Vector(p) - Vector(q)).length for p, q in zip(a, b)) / n)
    mid = max(rings, key=lambda r: sum((Vector(r[k]) - Vector(r[(k + 1) % n])).length for k in range(n))); U = [0]
    for k in range(n): U.append(U[-1] + (Vector(mid[k]) - Vector(mid[(k + 1) % n])).length)
    for i in range(len(rings) - 1):
        for k in range(m_): q = (k + 1) % n; m.quad(rings[i][k], rings[i][q], rings[i + 1][q], rings[i + 1][k], [(p[0], -p[2]) for p in (rings[i][k], rings[i][q], rings[i + 1][q], rings[i + 1][k])] if top else [(U[k] * us, L[i]), (U[k + 1] * us, L[i]), (U[k + 1] * us, L[i + 1]), (U[k] * us, L[i + 1])])
    if cap:
        c = sum((Vector(p) for p in rings[-1]), Vector()) / n
        for k in range(n): a = (rings[-1][k], rings[-1][(k + 1) % n], c); m.quad(*a, a[2], uv=[(p[0], -p[2]) for p in (*a, a[2])])
def lathe(m, prof, n=28): loft(m, [[(r * C_(-k * TAU / n), y, r * S_(-k * TAU / n)) for k in range(n)] for r, y in prof])
def rrect(hx, hz, r, k, n):
    """point k / n along a rounded rectangle, counter-clockwise from above"""
    r = min(r, hx, hz); a, b = 2 * (hx - r), 2 * (hz - r); q = math.pi / 2 * r; e = max(r, 1e-6); s = (1 - k / n) % 1 * (2 * a + 2 * b + 4 * q)
    for L, f in ((a, lambda u: (hx - r - u, hz)), (q, lambda u: (-hx + r - r * S_(u / e), hz - r + r * C_(u / e))), (b, lambda u: (-hx, hz - r - u)), (q, lambda u: (-hx + r - r * C_(u / e), -hz + r - r * S_(u / e))),
                 (a, lambda u: (-hx + r + u, -hz)), (q, lambda u: (hx - r + r * S_(u / e), -hz + r - r * C_(u / e))), (b, lambda u: (hx, -hz + r + u)), (q, lambda u: (hx - r + r * C_(u / e), hz - r + r * S_(u / e)))):
        if s <= L: return f(s)
        s -= L
    return hx - r, hz
nz = lambda x, y, z, f: NN.noise(Vector((x * f, y * f, z * f)))
def wall(m, b, y0, h, seed=0, rag=0., round_=.2, step=.45, K=5, corner=9):
    """worn wall with rounded ends and top, on the footprint b"""
    cx, cz, hx, hz = (b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[1] - b[0]) / 2, (b[3] - b[2]) / 2; mn = min(hx, hz); n = max(16, int((hx + hz) * 4 / step)); rings = []
    for i in range(K + 4):
        if i <= K: y, ins = y0 + (h - round_) * i / K, -.05 * (1 - i / K) ** 2
        else: a = (i - K) / 3 * math.pi / 2; y, ins = y0 + h - round_ + round_ * S_(a), (1 - C_(a)) * mn * .8
        t = max(0, (y - y0) / h); ring = []
        for k in range(n):
            x, z = rrect(hx - ins, hz - ins, max(.02, min(corner, (mn - ins) * .8)), k, n); q = nz(x + cx + seed, y, z + cz, 1.7) * .06; l = math.hypot(x, z) or 1
            u = max(0, (abs(x) if hx > hz else abs(z)) / max(hx, hz) - .45); ring.append((cx + x + x / l * q, y + (nz(x + cx + seed, 3, z + cz, 1.1) * rag * t ** 3 - 1.7 * rag * u ** 1.3 * t * t), cz + z + z / l * q))
        rings.append(ring)
    loft(m, rings[:K + 2]); loft(m, rings[K + 1:], cap=True, top=True)

W = (1, 1, 1); PALES = [(.95, .95, .95), (.78, .77, .75), (1, .97, .92), (.66, .65, .62)]
TURQ, CORAIL, JAUNE, VERT, BLANC, SABLE = (.13, .62, .68), (.92, .27, .16), (.95, .60, .13), (.20, .52, .28), (.98, .96, .90), (.93, .80, .58)
plank = [M('planche', c) for c in PALES]; beam = M('planche', (.62, .5, .38)); log, slim = M('ecorce'), M('ecorce', (.8, .72, .62)); coral, stone = M('corail'), M('marche')
rope, cane, knot, dark, metal = M('uni', (.30, .20, .09)), M('bambou', (.92, .74, .42)), M('uni', (.17, .09, .025)), M('planche', (.02, .032, .036)), M('uni', (.10, .12, .13))
thatch, straw = M('chaume'), M('chaume', (.82, .74, .62)); white, red = M('chaux', (1, .99, .96)), M('chaux', (.80, .10, .055))
at = lambda f, u, y, o: (u, y, f[1] + f[2] * o) if f[0] == 'x' else (f[1] + f[2] * o, y, u) # f: a face (axis it runs along, place, side it looks to, from, to)
sides = lambda b: (('x', b[2], -1, b[0], b[1]), ('x', b[3], 1, b[0], b[1]), ('z', b[0], -1, b[2], b[3]), ('z', b[1], 1, b[2], b[3]))
right = lambda f: (f[0] == 'x') == (f[2] > 0)
def fbox(m, f, u0, u1, y0, y1, o0, o1, skip='ny'): a, b = at(f, u0, y0, o0), at(f, u1, y1, o1); m.box(a[0], y0, a[2], b[0], y1, b[2], skip)
def fquad(m, f, u0, u1, y0, y1, o): l, r = (u0, u1) if right(f) else (u1, u0); m.quad(at(f, l, y0, o), at(f, r, y0, o), at(f, r, y1, o), at(f, l, y1, o))
def two(m, *q): # both faces of a cloth, a little apart: the weld at the end would drop one of them
    q = [Vector(p) for p in q]; o = (q[1] - q[0]).cross(q[3] - q[0]).normalized() * .003 if (q[3] - q[0]).length > 1e-6 else (q[1] - q[0]).cross(q[2] - q[0]).normalized() * .003; m.quad(*[p + o for p in q]); m.quad(*[p - o for p in q[::-1]])
def bamboo(p, q, r): cane.tube([p, q], r, 5); p, q = Vector(p), Vector(q); d = (q - p).normalized(); [knot.tube([p.lerp(q, t) - d * .015, p.lerp(q, t) + d * .015], r * 1.12, 5, cap=False) for t in (.35, .74)]
def lash(p, r, ax=(0, 1, 0)): a = Vector(ax) * .07; rope.tube([Vector(p) - a, Vector(p) + a], r, 7)

def roof(b, y, h, over):
    cx, cz = (b[0] + b[1]) / 2, (b[2] + b[3]) / 2; hx, hz = (b[1] - b[0]) / 2 + over, (b[3] - b[2]) / 2 + over; mn = min(hx, hz); n, rings, sd = 36, [], cx * .7 + cz
    for t, out in ((0, -.18), (0, .12), (.24, .02), (.25, .2), (.49, .02), (.5, .18), (.74, .02), (.75, .16), (1, 0)): # four thick layers of straw
        s = mn * .955 * t; yy = y + h * (t + .10 * S_(math.pi * t)) - (.10 if not rings else 0) - .12 * (1 - t) ** 3; ring = []
        for k in range(n): x, z = rrect(hx - s + out, hz - s + out, (mn - s) * .55 + .05, k, n); q = .12 * nz(x + sd, yy * 2, z, 1.1); ring.append((cx + x, yy + q, cz + z))
        rings.append(ring)
    loft(thatch, rings); lx = hx >= hz; r = max(hx, hz) - mn * .955; yr = y + h + .05; P0 = lambda u, yy, o: (cx + u, yy, cz + o) if lx else (cx + o, yy, cz + u)
    straw.tube([P0(-r - .35 + (2 * r + .7) * i / 4, yr + .04 * C_(i), 0) for i in range(5)], .26, 8)
    for u in (-r, r):
        for q in (-1, 1): cane.tube([P0(u - .1 * q, yr + .75, q * .42), P0(u + .12 * q, yr - .5, -q * .6)], .05, 5)
    n = int((hx + hz) * 4 / .17) # ragged edge: tufts hanging all around
    for k in range(n):
        x, z = rrect(hx + .08, hz + .08, mn * .55, k, n); x2, z2 = rrect(hx + .08, hz + .08, mn * .55, k + 1.15, n); yy = y - .05 + R.uniform(-.03, .03); L = R.uniform(.16, .36); mx, mz = (x + x2) / 2 * 1.012, (z + z2) / 2 * 1.012; a, c, d = (cx + x, yy, cz + z), (cx + x2, yy, cz + z2), (cx + mx, yy - L, cz + mz)
        u = R.random() * 3; m = straw if k % 3 else thatch; m.quad(a, c, d, d, [(u, .3), (u + .2, .3), (u + .1, 0), (u + .1, 0)]) # the straw is drawn on both sides

PAINT = [BLANC, TURQ, CORAIL, JAUNE, (.62, .80, .82), (.95, .72, .55)]
def hut(i, b, h):
    skin = (M('natte'), M('peint', PAINT[i % 6]), M('bambou'), M('peint', PAINT[(i + 2) % 6]))[i % 4]; tall = h > 4; wall(coral, (b[0] - .1, b[1] + .1, b[2] - .1, b[3] + .1), -.3, .75, i, round_=.06, step=.4, K=1, corner=.12)
    for f in sides(b):
        a, c = f[3], f[4]; n = max(1, int((c - a - .7) / 2.3)); fquad(skin, f, a, c, .4, h, 0)
        for s in range(2 if tall else 1):
            for k in range(n):
                u = (a + c) / 2 + (k - (n - 1) / 2) * 2.3; y0, y1 = 1.05 + s * 2.7, 2.25 + s * 2.7; fquad(dark, f, u - .55, u + .55, y0, y1, .012)
                for e in (u - .6, u + .6): fbox(beam, f, e - .05, e + .05, y0 - .06, y1 + .06, 0, .08, 'nypy')
                for y in (y0 - .06, y1 + .06): fbox(beam, f, u - .72, u + .72, y - .05, y + .05, 0, .10, '')
                sh = M('peint', PAINT[(i + 1 + s + k // 2) % 6])
                if k % 3 == 0: # a shutter held open by a stick, above the heads: one walks along the wall
                    q = [at(f, u - .55, y1, .1), at(f, u + .55, y1, .1), at(f, u + .55, y1 - .28, .8), at(f, u - .55, y1 - .28, .8)]; two(sh, *q); slim.tube([at(f, u - .35, y1 - .28, .76), at(f, u - .35, y1 - .52, .06)], .02, 4, cap=False)
                else:
                    for g in (-1, 1): fbox(sh, f, *sorted((u + g * .66, u + g * 1.14)), y0, y1, 0, .055)
        fbox(beam, f, a, c, h - .22, h, 0, .08)
        if tall: fbox(beam, f, a - .05, c + .05, 2.95, 3.13, 0, .12, '')
    for x in (b[0], b[1]):
        for z in (b[2], b[3]): log.tube([(x, .3, z), (x, h, z)], .14, 7, .12, cap=False); lash((x, h - .35, z), .155)
    roof(b, h + .12, 1.75 + min(b[1] - b[0], b[3] - b[2]) * .2, 1.0)
def shelter(b):
    for x in (b[0] + .2, (b[0] + b[1]) / 2, b[1] - .2):
        for z in (b[2] + .2, b[3] - .2): log.tube([(x, -.2, z), (x, 3.05, z)], .16, 8, .13, cap=False); lash((x, 2.75, z), .165)
    for z in (b[2] + .2, b[3] - .2): log.tube([(b[0] - .4, 3.02, z), (b[1] + .4, 3.02, z)], .11, 7)
    for i in range(int((b[1] - b[0]) / .5)): x = b[0] + i * .5; plank[i % 4].box(x + .008, -.05, b[2], x + .492, .015 + R.uniform(0, .01), b[3])
    n = 9
    for i in range(n): x = b[0] - .5 + (b[1] - b[0] + 1) * i / (n - 1); slim.tube([(x, 3.12, b[2] - .5), (x, 3.12, b[3] + .5)], .05, 4)
    roof(b, 3.05, 2.5, 1.0)
def bridge(b):
    x = b[1] - b[0] > b[3] - b[2]; a, c, o = (b[0], b[1], (b[2] + b[3]) / 2) if x else (b[2], b[3], (b[0] + b[1]) / 2); pt = lambda u, y, q: (u, y, o + q) if x else (o + q, y, u); n = int((c - a) / .3); d = (c - a) / n
    for k in range(n):
        u = a + k * d; w0, w1 = 3 + R.uniform(-.12, .14), 3 + R.uniform(-.12, .14); y = R.uniform(-.022, .004); p, q = pt(u + .008, y, -w0), pt(u + d - .008, y, w1); m = plank[R.randrange(4)]; X0, X1, Z0, Z1 = *sorted((p[0], q[0])), *sorted((p[2], q[2])); v = R.random() * 3
        m.quad(*((X0, y, Z1), (X1, y, Z1), (X1, y, Z0), (X0, y, Z0)), uv=[(v, 0), (v + .3, 0), (v + .3, 6), (v, 6)] if x else [(v, 0), (v, 6), (v + .3, 6), (v + .3, 0)])
        m.dim(.6).box(X0, y - .06, Z0, X1, y, Z1, 'py')
    for q in (-2.4, 0, 2.4): slim.tube([pt(a, -.17, q), pt(c, -.17, q)], .11, 5, cap=False)
    for q in (-2.93, 2.93): # rails, open where one steps off onto the sand
        cuts = sorted({a, c, *[e for l in PLAN['LAND'] for e in (l[:2] if x else l[2:]) if a < e < c]}); land = lambda u: any(l[0] < p[0] < l[1] and l[2] < p[2] < l[3] for p in (pt(u, 0, q * 1.1),) for l in PLAN['LAND'])
        runs = []
        for s, e in zip(cuts, cuts[1:]):
            if land((s + e) / 2): continue
            if runs and runs[-1][1] == s: runs[-1][1] = e
            else: runs.append([s, e])
        for s, e in runs: rail(pt, s, e, q)
def rail(pt, a, c, q):
    m = max(1, round((c - a) / 2.8)); P = [a + (c - a) * k / m for k in range(m + 1)]
    for i, u in enumerate(P): log.tube([pt(u, -3.2 if i % 2 == 0 else -.4, q), pt(u, 1.15 + R.uniform(0, .12), q)], .095, 6, .08); lash(pt(u, .97, q), .11)
    for h, s in ((1.0, .22), (.55, .16)): rope.tube([pt(u + (v - u) * t / 4, h - s * 4 * (t / 4) * (1 - t / 4) * .6, q) for u, v in zip(P, P[1:]) for t in range(4)] + [pt(c, h, q)], .026, 4, cap=False)
    for u, v in zip(P, P[1:]):
        for t in (1 / 3, 2 / 3): e = u + (v - u) * t; rope.tube([pt(e, 1.0 - .53 * t * (1 - t), q), pt(e, 0, q)], .013, 3, cap=False)
def screen(b, y, h, k): # bamboo or matting between two posts
    x = b[1] - b[0] > b[3] - b[2]; a, c, o = (b[0], b[1], (b[2] + b[3]) / 2) if x else (b[2], b[3], (b[0] + b[1]) / 2); pt = lambda u, yy, q=0: (u, yy, o + q) if x else (o + q, yy, u)
    for u in (a + .1, c - .1): log.tube([pt(u, y - .3), pt(u, y + h + .2)], .115, 7, .1)
    for q in (.2, h - .1): slim.tube([pt(a - .1, y + q), pt(c + .1, y + q)], .075, 6); [lash(pt(u, y + q), .15) for u in (a + .1, c - .1)]
    if k % 2:
        p, q = pt(a + .1, 0, -.035), pt(c - .1, 0, .035); M('natte').box(p[0], y + .06, p[2], q[0], y + h - .05, q[2])
        for t in (.33, .67):
            for g in (-1, 1): bamboo(pt(a + (c - a) * t, y + .05, .08 * g), pt(a + (c - a) * t, y + h, .08 * g), .04)
    else:
        u = a + .24
        while u < c - .2: bamboo(pt(u, y), pt(u + R.uniform(-.02, .02), y + h + R.uniform(-.05, .22)), .085); u += .165
def boat(b, y, s, col): # an outrigger pulled up on the sand
    x = b[1] - b[0] > b[3] - b[2]; o = Vector(((b[0] + b[1]) / 2, y, (b[2] + b[3]) / 2)); D = Vector((1, 0, 0)) if x else Vector((0, 0, 1)); Z = Vector((-D.z, 0, D.x)); n = 12; m, rim = M('peint', col), M('planche', (.6, .45, .3)); Q = [-1 + i / 5 for i in range(11)]
    def pr(t, q, ins=0): wd = (1 - abs(t) ** 2.6) ** .75 * .30 * 1.1 - ins if abs(t) < 1 else 0; v = abs(q); sh = .62 + .24 * t * t; return o + D * t * 2.0 * s + Z * math.copysign(max(0, wd) * S_(v * 1.45) ** .8, q) * s + Vector((0, (sh * (1 - C_(v * 1.45)) ** .9 + .10 * t * t + ins * .6) * s, 0))
    T = [-1 + 2 * i / n for i in range(n + 1)]; loft(m, [[pr(t, q) for q in Q[::-1]] for t in T], close=False); loft(plank[0], [[pr(t * .97, q, .035) for q in Q] for t in T], close=False)
    for g in (-1, 1): rim.tube([pr(t, g) for t in T], .035 * s, 5)
    for t in (-.5, 0, .5): p, q = pr(t, -.86), pr(t, .86); e = D * .13 * s; rim.quad(p - e, q - e, q + e, p + e); rim.quad(p + e, q + e, q - e, p - e)
def parasol(x, z, y, c):
    n, col = 16, (M('uni', c), M('uni', (.96, .93, .86))); slim.tube([(x, y - .3, z), (x + .06, y + 2.65, z)], .035, 6); f = lambda j, t: (x + .06 + 1.75 * t * C_(j * TAU / n), y + 2.68 - .62 * t ** 1.35, z + 1.75 * t * S_(j * TAU / n))
    for i in range(n):
        for t in range(3): two(col[(i // 2) % 2], f(i + 1, (t + 1) / 3), f(i, (t + 1) / 3), f(i, t / 3), f(i + 1, t / 3))
        p, q = Vector(f(i, 1)), Vector(f(i + 1, 1)); d = Vector((0, -.17, 0)); two(col[(i // 2) % 2], q, p, p + d, q + d)
    for sx in (.85, -.95): # loungers with a towel
        for e in (-.3, .3): plank[0].box(x + sx + e - .025, y + .27, z - .95, x + sx + e + .025, y + .33, z + .55, ''); [plank[0].box(x + sx + e - .025, y - .3, zz, x + sx + e + .025, y + .3, zz + .05) for zz in (-.85 + z, .4 + z)]
        for i in range(9): zz = z - .95 + i * .166; plank[2].box(x + sx - .33, y + .33, zz, x + sx + .33, y + .352, zz + .14, '')
        two(plank[2], (x + sx - .33, y + .34, z + .55), (x + sx + .33, y + .34, z + .55), (x + sx + .33, y + .9, z + 1.08), (x + sx - .33, y + .9, z + 1.08)); col[0].box(x + sx - .27, y + .353, z - .8, x + sx + .27, y + .375, z + .52)

def shore(ax, d, line, a, c, seen): # posts and two ropes: what stops the feet at the edge of the water
    pt = lambda u, y: (u, y, line) if ax == 'x' else (line, y, u); n = max(1, round((c - a) / 2.6)); P = [a + (c - a) * k / n for k in range(n + 1)]
    for u in P:
        k = (round(pt(u, 0)[0], 1), round(pt(u, 0)[2], 1))
        if k in seen: continue
        seen.add(k); t = 1.02 + R.uniform(-.05, .07); slim.tube([pt(u, -.5), pt(u, t)], .07, 6, .058); lash(pt(u, .88), .078)
    for h, s in ((.9, .14), (.48, .10)): rope.tube([pt(u + (v - u) * t / 3, h - s * 4 * (t / 3) * (1 - t / 3)) for u, v in zip(P, P[1:]) for t in range(3)] + [pt(c, h)], .024, 3, cap=False)

def lighthouse():
    # terrace: a coral wall, a wooden floor, four stairs between low walls
    for a, b in ((-12.02, -4.0), (4.0, 12.02)):
        for f in (('x', -12, -1, a, b), ('x', 12, 1, a, b), ('z', -12, -1, a, b), ('z', 12, 1, a, b)): fquad(coral, f, a, b, -.4, 2.86, .02); fbox(stone, f, a, b, 2.80, 3.0, -.35, .1, 'ny')
    for f in (('x', -12, -1), ('x', 12, 1), ('z', -12, -1), ('z', 12, 1)): fbox(stone, f, -4, 4, 2.7, 3.0, -.35, 0, 'ny') # sill at the top of the stairs
    for i in range(80):
        z = -11.7 + i * .2925; m, q = plank[R.randrange(4)], plank[R.randrange(4)]; m.box(-11.7, 2.9, z, -.01, 3.0 - R.uniform(0, .012), z + .28, 'nynxpx'); q.box(.01, 2.9, z, 11.7, 3.0 - R.uniform(0, .012), z + .28, 'nynxpx')
    for s in (-1, 1):
        for k in range(12):
            t, h = 18 - k * .5, (k + 1) * .25; a, b = s * t, s * (t - .5); stone.box(-4, h - .26, a, 4, h, b, 'nypxnx'); stone.box(a, h - .26, -4, b, h, 4, 'nypznz')
    # square foot, as wide as what stops the players; the round tower starts above the heads
    for f in (('x', -3, -1, -3, 3), ('x', 3, 1, -3, 3), ('z', -3, -1, -3, 3), ('z', 3, 1, -3, 3)): fquad(coral, f, -3, 3, 2.9, 6.0, 0)
    stone.box(-3.12, 5.95, -3.12, 3.12, 6.15, 3.12, ''); lathe(coral, [(2.95, 6.15), (2.9, 6.4), (2.7, 6.6), (2.55, 6.7)]); rad = lambda y: 1.72 + 1.1 * ((22 - y) / 18.3) ** 1.5; n = 6
    for k in range(6): y0 = 3.75 + k * 3.04; lathe(red if k % 2 else white, [(rad(y0 + 3.04 * i / 3), y0 + 3.04 * i / 3) for i in range(4)])
    lathe(white, [(rad(21.4) + .02, 21.4), (1.95, 21.7), (2.45, 21.95), (2.75, 22.1), (2.8, 22.35), (2.7, 22.42), (0, 22.42)]); lathe(white, [(1.35, 22.4), (1.35, 23.0), (1.42, 23.05), (1.1, 23.08)]); lathe(M('uni', (.35, .55, .60)), [(1.18, 23.05), (1.18, 24.9)], 16)
    lathe(red, [(1.6, 24.85), (1.62, 24.98), (1.45, 25.15), (1.2, 25.6), (.75, 26.0), (.25, 26.25), (.2, 26.45), (.28, 26.6), (.2, 26.8), (.04, 26.95), (.03, 27.9)], 20)
    for a in range(16):
        t = a * TAU / 16; metal.tube([(2.62 * C_(t), 22.4, 2.62 * S_(t)), (2.62 * C_(t), 23.45, 2.62 * S_(t))], .026, 4, cap=False)
        if a % 2 == 0: metal.tube([(1.2 * C_(t), 23, 1.2 * S_(t)), (1.2 * C_(t), 24.95, 1.2 * S_(t))], .04, 4, cap=False)
    for h in (23.45, 22.95): metal.tube([(2.62 * C_(a * TAU / 24), h, 2.62 * S_(a * TAU / 24)) for a in range(25)], .024, 4, cap=False)
    for k in range(3): # windows
        for a in (-math.pi / 2 + .5, math.pi / 2 + k, math.pi + .4 * k):
            y = 7.6 + k * 4.4 + a * .3; q = Vector((C_(a), 0, S_(a))); w = Vector((-q.z, 0, q.x)); c = q * rad(y) + Vector((0, y, 0)); arc = [c + w * (.42 * C_(t)) + Vector((0, .42 * S_(t) + .35, 0)) for t in [i * math.pi / 6 for i in range(7)]]; ring = [c + w * .42 - Vector((0, .55, 0))] + arc + [c - w * .42 - Vector((0, .55, 0))]
            white.tube([p + q * .06 for p in ring] + [ring[0] + q * .06], .085, 5); mid = c + q * .05
            for i in range(len(ring) - 1): p, r = ring[i] + q * .05, ring[i + 1] + q * .05; dark.quad(mid, r, p, p, [(0, 0)] * 4)
    for a in (0, math.pi / 2, math.pi, -math.pi / 2): # doors
        q = Vector((C_(a), 0, S_(a))); w = Vector((-q.z, 0, q.x)); X = lambda u, y, o: q * (2.92 + o) + w * u + Vector((0, y, 0)); arc = [X(.62 * C_(t), 4.75 + .62 * S_(t), .14) for t in [i * math.pi / 8 for i in range(9)]]; coral.tube([X(.62, 3, .14)] + arc + [X(-.62, 3, .14)], .15, 6); door = M('peint', TURQ)
        for i in range(8): door.quad(X(0, 4.75, .15), arc[i + 1], arc[i], arc[i])
        door.quad(X(.62, 3, .15), X(-.62, 3, .15), X(-.62, 4.75, .15), X(.62, 4.75, .15), [(0, 0), (1.2, 0), (1.2, 1.7), (0, 1.7)])

for i, b in enumerate(PLAN['HUTS']): # the small ones around the lighthouse stay low
    hut(i, b, 2.95 + (2.65 if (i * 5) % 8 in (0, 3) and max(map(abs, b)) > 30 else 0))
for i, b in enumerate(PLAN['GARDENS']): wall(coral, b, -.3, 2.4, i, .1, corner=.3)
for b in PLAN['SHELTERS']: shelter(b)
for b in PLAN['BRIDGES_AT']: bridge(b)
for i, (x0, x1, z0, z1, h, y, kind) in enumerate(PLAN['COVERS']):
    b = (x0, x1, z0, z1)
    if kind == 'panel': screen(b, y, h, i)
    elif kind == 'wall': wall(coral, b, y - .3, h + .5, i, .28, .3)
    elif kind == 'boat': boat(b, y - .05, 1.36, (BLANC, TURQ, CORAIL)[i % 3])
lighthouse(); posts = set()
for r in PLAN['SHORE']: shore(*r, posts)
for i in range(8): # beach: one parasol per base, off the walkable sand
    a, b = ((27.5, 89.3), (89.3, 27.5))[i % 2]; sx, sz = ((1, -1), (1, 1), (-1, 1), (-1, -1))[i // 2]; parasol(a * sx, b * sz, -.28, (TURQ, CORAIL, JAUNE)[i % 3])

bpy.ops.wm.read_factory_settings(use_empty=True); total = 0
for name, g in Geo.all.items():
    m = bpy.data.meshes.new('map_' + name); m.from_pydata(g.v, [], g.f); u = m.uv_layers.new(name='UVMap'); u.data.foreach_set('uv', [c for q in g.uv for c in q]); c = m.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); c.data.foreach_set('color', [v for q in g.c for v in (*q, 1)]); m.color_attributes.active_color = c
    bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.002); bm.to_mesh(m); bm.free(); m.shade_smooth(); m.set_sharp_from_angle(angle=math.radians(42)); mat = bpy.data.materials.new(name); m.materials.append(mat)
    o = bpy.data.objects.new('map_' + name, m); bpy.context.scene.collection.objects.link(o); t = sum(len(p.vertices) - 2 for p in m.polygons); total += t; print(name, t)
print('triangles', total); bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_materials='PLACEHOLDER', export_vertex_color='ACTIVE', export_apply=True)
