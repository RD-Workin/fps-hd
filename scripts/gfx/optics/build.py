# The eight optics and the other attachments, modelled from scratch (no third-party model): step 1 of 2.
# usage: python build.py <out.glb> [id ...]     needs: pip install bpy (5.x). Step 2: pack.mjs
# Millimetres of the viewmodel, X right, Y forward (muzzle), Z up; the line of sight is the Y axis, y = 0 the middle.
# Nodes of an optic <id>: <id>_body, <id>_foot (clamp on the rail, authored for a rail at z = -FOOT[id]; the game moves it down),
# <id>_neck (between them, 10 mm tall under its origin: placed at N and stretched by the game), <id>_lens (glasses), and for the scopes
# <id>_eye (the eyepiece alone, seen while aiming). Vertex colours = ambient occlusion.
import bpy, bmesh, sys, math, random
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree
out, only = sys.argv[1], sys.argv[2:]
bpy.ops.wm.read_factory_settings(use_empty=True)
C, T = bpy.context, math.tau
MATS = {}
def mat(name, col, rough, metal, emit=0):
    m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if emit: b.inputs['Emission Color'].default_value = (*col, 1); b.inputs['Emission Strength'].default_value = emit
    MATS[name] = m
mat('anod', (.021, .022, .025), .46, .55); mat('polymer', (.024, .024, .025), .7, 0); mat('rubber', (.012, .012, .012), .88, 0)
mat('steel', (.20, .20, .21), .34, .95); mat('dark', (.004, .004, .005), .85, 0); mat('tan', (.17, .115, .065), .58, .2); mat('green', (.075, .082, .058), .55, .3)
mat('red2', (.36, .02, .015), .5, 0); mat('brass', (.55, .36, .12), .32, .9); mat('mark', (.62, .62, .58), .7, 0); mat('red', (.55, .03, .02), .5, 0, .6); mat('glass', (.4, .5, .6), .05, 0)

# ---------- shapes ----------
def obj(bm, m, bevel=0, seg=2, ang=32):
    me = bpy.data.meshes.new('m'); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    o = bpy.data.objects.new('o', me); C.collection.objects.link(o); me.materials.append(MATS[m])
    if bevel: chamfer(o, bevel, seg, ang)
    return o
def apply(o):
    dg = C.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg)); o.modifiers.clear(); o.data = me
def chamfer(o, w, seg=2, ang=32):
    b = o.modifiers.new('b', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.angle_limit = math.radians(ang); b.use_clamp_overlap = True; b.miter_outer = 'MITER_ARC'; apply(o); return o
def cut(o, *tools, op='DIFFERENCE'):
    for t in tools:
        b = o.modifiers.new('c', 'BOOLEAN'); b.object = t; b.operation = op; b.solver = 'EXACT'; apply(o); bpy.data.objects.remove(t)
    return o
AX = {'y': lambda u, v, t: (u, t, v), 'x': lambda u, v, t: (t, u, v), 'z': lambda u, v, t: (u, v, t)} # profile planes: xz, yz, xy
def prism(m, pts, a, b, axis='y', bevel=.6, seg=2):
    bm = bmesh.new(); f = AX[axis]; A = [bm.verts.new(f(u, v, a)) for u, v in pts]; B = [bm.verts.new(f(u, v, b)) for u, v in pts]; n = len(pts)
    bm.faces.new(A); bm.faces.new(B[::-1])
    for i in range(n): bm.faces.new((A[i], B[i], B[(i + 1) % n], A[(i + 1) % n]))
    return obj(bm, m, bevel, seg)
def box(m, x0, x1, y0, y1, z0, z1, bevel=.8, seg=2): return prism(m, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)], y0, y1, 'y', bevel, seg)
def rrect(w, h, r, cz=0, cx=0, n=6, top=None): # half sizes; top = corner radius of the two upper corners
    p = []
    for k, (sx, sz) in enumerate([(1, 1), (-1, 1), (-1, -1), (1, -1)]):
        q = top if top is not None and sz > 0 else r
        for i in range(n + 1): a = k * T / 4 + i / n * T / 4; p.append((cx + sx * (w - q) + q * math.cos(a), cz + sz * (h - q) + q * math.sin(a)))
    return p
def lathe(m, prof, seg=56, axis='y', at=(0, 0, 0), bevel=0, close=True): # prof: (r, along); closed loop
    bm = bmesh.new(); f = AX[axis]; R = []
    for r, t in prof:
        if r < 1e-6: R.append([bm.verts.new(Vector(f(0, 0, t)) + Vector(at))])
        else: R.append([bm.verts.new(Vector(f(r * math.cos(i / seg * T), r * math.sin(i / seg * T), t)) + Vector(at)) for i in range(seg)])
    for a, b in zip(R, R[1:] + (R[:1] if close else [])):
        for i in range(seg):
            j = (i + 1) % seg
            q = [a[0]] if len(a) == 1 else [a[i], a[j]]; w = [b[0]] if len(b) == 1 else [b[j], b[i]]
            if len(q) + len(w) > 2: bm.faces.new(q + w)
    return obj(bm, m, bevel)
def cyl(m, r, a, b, axis='y', at=(0, 0, 0), bevel=.5, seg=40): return lathe(m, [(0, a), (r, a), (r, b), (0, b)], seg, axis, at, bevel, close=False)
def tube(m, prof_out, prof_in, seg=64, bevel=.35): return lathe(m, prof_out + prof_in[::-1], seg, bevel=bevel)
def gear(m, r, a, b, n=28, d=.7, axis='y', at=(0, 0, 0), bevel=.25): # knurled drum
    pts = []
    for i in range(n):
        for k, q in ((.0, r - d), (.22, r), (.62, r), (.84, r - d)): w = (i + k) / n * T; pts.append((q * math.cos(w), q * math.sin(w)))
    o = prism(m, pts, a, b, axis, 0); move(o, *at); return chamfer(o, bevel, 1, 50)
def loft(m, secs, bevel=0, n=14, step=2.0): # secs: (y, half w, half h, corner r, centre z), monotone cubic between them
    fine = []
    for i, (a, b) in enumerate(zip(secs, secs[1:])):
        p, q, k = secs[max(0, i - 1)], secs[min(len(secs) - 1, i + 2)], max(1, round((b[0] - a[0]) / step)); h = b[0] - a[0]
        for j in range(k):
            t = j / k; r = [a[0] + h * t]
            for c in range(1, 5):
                d = (b[c] - a[c]) / h; d0 = (a[c] - p[c]) / (a[0] - p[0]) if i else d; d1 = (q[c] - b[c]) / (q[0] - b[0]) if q is not b else d
                m0 = 0 if d0 * d <= 0 else 2 * d0 * d / (d0 + d); m1 = 0 if d1 * d <= 0 else 2 * d1 * d / (d1 + d)
                r.append(a[c] * (2 * t**3 - 3 * t * t + 1) + h * m0 * (t**3 - 2 * t * t + t) + b[c] * (3 * t * t - 2 * t**3) + h * m1 * (t**3 - t * t))
            fine.append(tuple(r))
    secs = fine + [secs[-1]]
    bm = bmesh.new(); R = [[bm.verts.new((u, y, v)) for u, v in rrect(w, h, min(r, w - .01, h - .01), cz, n=n)] for y, w, h, r, cz in secs]; k = len(R[0])
    for a, b in zip(R, R[1:]):
        for i in range(k): bm.faces.new((a[i], b[i], b[(i + 1) % k], a[(i + 1) % k]))
    bm.faces.new(R[0]); bm.faces.new(R[-1][::-1]); return obj(bm, m, bevel)
def move(o, x=0, y=0, z=0, rx=0, ry=0, rz=0):
    o.data.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(rz, 4, 'Z') @ Matrix.Rotation(ry, 4, 'Y') @ Matrix.Rotation(rx, 4, 'X')); return o
def turn(o, axis, c, a): # about the point c
    c = Vector(c); o.data.transform(Matrix.Translation(c) @ Matrix.Rotation(a, 4, axis.upper()) @ Matrix.Translation(-c)); return o
def screw(x, y, z, axis, r=2.4, h=1.2, sgn=1, slot=False, m='steel'):
    f = AX[axis]; at = {'x': (0, y, z), 'y': (x, 0, z), 'z': (x, y, 0)}[axis]; t = {'x': x, 'y': y, 'z': z}[axis]
    o = cyl(m, r, min(t - sgn, t + sgn * h), max(t - sgn, t + sgn * h), axis, at, .3, 24)
    lo, hi = sorted((t + sgn * h * .1, t + sgn * (h + 1)))
    if slot: s = prism('dark', [(-r * 1.2, -.35), (r * 1.2, -.35), (r * 1.2, .35), (-r * 1.2, .35)], lo, hi, axis, 0)
    else: s = prism('dark', [(r * .52 * math.cos(i * T / 6), r * .52 * math.sin(i * T / 6)) for i in range(6)], lo, hi, axis, 0)
    return cut(o, move(s, *at))
def text(s, size, at, face, m='mark'): # face: right (+x), left (-x), back (-y), top (+z)
    c = bpy.data.curves.new('t', 'FONT'); c.body = s; c.size = size; c.align_x = c.align_y = 'CENTER'; c.resolution_u = 2; c.extrude = 0
    t = bpy.data.objects.new('t', c); C.collection.objects.link(t); me = bpy.data.meshes.new_from_object(t.evaluated_get(C.evaluated_depsgraph_get())); bpy.data.objects.remove(t)
    o = bpy.data.objects.new('o', me); C.collection.objects.link(o); me.materials.clear(); me.materials.append(MATS[m])
    R = {'right': Matrix(((0, 0, 1), (1, 0, 0), (0, 1, 0))), 'left': Matrix(((0, 0, -1), (-1, 0, 0), (0, 1, 0))), 'back': Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0))), 'top': Matrix(((1, 0, 0), (0, 1, 0), (0, 0, 1)))}[face]
    me.transform(Matrix.Translation(at) @ R.to_4x4()); return o
def disc(m, r, y, dome=1.4, seg=40, sgn=1, squash=None): # lens, bulging towards sgn
    return lathe(m, [(0, y + sgn * dome), (r * .5, y + sgn * dome * .75), (r * .8, y + sgn * dome * .36), (r, y)], seg, close=False)
def pane(poly, y, tilt=0): # flat window
    bm = bmesh.new(); bm.faces.new([bm.verts.new((u, y + v * math.tan(tilt), v)) for u, v in poly]); return obj(bm, 'glass')

# ---------- clamps on the rail (rail top at z = -F) ----------
def clamp(F, L, w=15, m='anod', lever='left', y=0, tall=8.5):
    z = -F; o = prism(m, [(-w, z + 1.5), (-w + 2.2, z - 3.2), (-10.5, z - 5.2), (-10.5, z - .6), (10.5, z - .6), (10.5, z - 5.2), (w - 2.2, z - 3.2), (w, z + 1.5), (w - 1.5, z + tall - 2.5), (w - 4, z + tall), (-w + 4, z + tall), (-w + 1.5, z + tall - 2.5)], y - L / 2, y + L / 2, 'y', .55)
    for s in (-1, 1): cut(o, box('dark', s * (w - 1.8) - 1.6, s * (w - 1.8) + 1.6, y - L * .13, y + L * .13, z - 9, z + tall + 5, .5)) # relief in the jaws
    P = [o]; k = -1 if lever == 'left' else 1
    for d in (-.33, .33): P.append(screw(-k * (w - .6), y + d * L, z - .4, 'x', 2.6, 1.3, -k))
    # throw lever
    a = prism('anod', [(-4.2, -4.4), (13, -3.2), (19, -2.4), (20.5, 0), (19, 2.2), (13, 2.6), (-4.2, 4.4)], 0, 3.4, 'x', .7); a = cut(a, box('dark', -9, 9, 9.5, 16, -1.1, 1.0, .3))
    if k < 0: move(a, -3.4)
    P += [move(a, k * (w - .4), y - L * .12, z - .3), screw(k * (w + 2.9), y - L * .12, z - .3, 'x', 3.3, 1.1, k, True)]
    return P
def neck(w, L, m='anod', y=0): # 10 mm tall under z = 0: a waisted pillar with a groove at both ends (same section all along)
    a, l, c = w / 2 - 2, L / 2, 4.5; q = [(2.6, l), (a - c, l), (a, l - c), (a, l * .55), (a - 2.4, l * .38)]
    half = [(2.0, l - 2.4)] + q + [(x, -t) for x, t in q[::-1]] + [(2.0, -l + 2.4)]
    return [move(prism(m, half + [(-x, t) for x, t in half[::-1]], -10, 0, 'z', 0), 0, y)]

# ---------- optics: F = height over the rail, N = z of the neck's top (as `rail` and `neck` of OPTICS, src/weapon/attachparts.js) ----------
def reddot(): # closed micro red dot: short tube with a hood, battery cap and brightness dial on the right
    b = tube('anod', [(19.6, -27), (20.4, -26.2), (20.4, -21), (19.4, -19.6), (19.4, 14), (20.6, 16), (20.6, 29), (20, 30)], [(17, -27), (16.6, -22), (16.6, 18), (18, 21), (18, 30)])
    low = prism('anod', [(-11, -25), (11, -25), (13.6, -21), (13.6, -10), (17, -4), (-17, -4), (-13.6, -10), (-13.6, -21)], -19, 17, 'y', .9); low = cut(low, cyl('dark', 18.2, -60, 60, bevel=0, seg=64)); P = [b, low]
    for y in (-17.6, 11.6): P.append(tube('anod', [(20, y), (20.3, y + .4), (20.3, y + 2), (20, y + 2.4)], [(19, y), (19, y + 2.4)], bevel=0))
    P += [cyl('anod', 11.4, 16, 21.5, 'x', (0, -2, -3), .8, 56), gear('anod', 10.8, 21, 27.5, 30, .8, 'x', (0, -2, -3)), cyl('anod', 8.6, 27, 28.6, 'x', (0, -2, -3), .5)]
    P.append(cut(P.pop(), move(prism('dark', [(-5.6, -.8), (5.6, -.8), (5.6, .8), (-5.6, .8)], 28, 30, 'x', 0), 0, -2, -3)))
    P += [cyl('anod', 7.4, 17.5, 21.4, 'z', (0, -3, 0), .7), gear('anod', 6.6, 21, 26, 22, .6, 'z', (0, -3, 0)), cyl('dark', 1.1, 25.6, 26.2, 'z', (0, -3, 0), 0, 12)]
    P += [screw(-13.4, -11, -15.5, 'x', 2.2, .9, -1), screw(-13.4, 9, -15.5, 'x', 2.2, .9, -1), screw(13.4, -13, -17.5, 'x', 1.7, .7, 1), screw(13.4, 11, -17.5, 'x', 1.7, .7, 1)]
    P += [text('NOVA M2', 3.2, (-13.66, -1, -18), 'left')]
    # honeycomb ring of the hood
    P += [tube('rubber', [(21.4, 24), (21.8, 25), (21.8, 29.6), (21.2, 30.6)], [(17.8, 24), (17.8, 30.6)])]
    return dict(body=P, foot=clamp(30, 40), neck=neck(20, 34), lens=[disc('glass', 16.9, 19.5, 1.6), disc('glass', 16.7, -23, -.8)], F=30, N=-23)
def reflex(): # open reflex: low body, horned window at the front
    side = prism('anod', [(-25, -26), (20, -26), (21.5, -23.5), (21.5, -15), (7, -15), (4, -16.4), (-22, -18), (-26, -20.5), (-26, -25)], -16.4, 16.4, 'x', 1.1, 3)
    side = cut(side, box('dark', -9.5, 9.5, -19, 6, -18.6, -10, 1.2), *[box('dark', s * 16.6 - 1, s * 16.6 + 1, y - .6, y + .6, -24, -18, 0) for s in (-1, 1) for y in (-6, -3, 0, 3, 6)])
    fr = prism('anod', [(-17, -16), (17, -16), (17.6, 6), (16.8, 13.4), (13.6, 17), (8.2, 17.6), (5, 15.6), (-5, 15.6), (-8.2, 17.6), (-13.6, 17), (-16.8, 13.4), (-17.6, 6)], 8, 20.5, 'y', 1.1, 3)
    win = rrect(14.2, 13, 4.5, .2, top=6.5); fr = cut(fr, prism('dark', win, -5, 40, 'y', 0))
    fr = cut(fr, move(prism('dark', [(-30, 20), (30, 20), (30, 60), (-30, 60)], -30, 30, 'z', 0), 0, 0, 0, .23)) # raked front
    P = [side, fr, prism('dark', rrect(4.6, 2.2, 1.2, 0), 0, 0.6, 'y', 0)]; move(P[-1], 0, 5.6, -17)
    P += [cyl('red', 1.0, 6.0, 6.5, 'y', (0, 0, -16.7), 0, 14), screw(-12.6, -12, -17.3, 'z', 2.5, .7), screw(12.6, -12, -17.3, 'z', 2.5, .7), screw(0, -23.4, -18.2, 'z', 1.6, .5, slot=True), screw(17, 14, -8, 'x', 1.6, .6, slot=True)]
    for s, t in ((-1, '+'), (1, '-')): P += [move(prism('rubber', rrect(5, 3, 2.6), 0, 1.7, 'x', .5), s * 16.6 - (1.7 if s < 0 else 0), 13.4, -20.4), text(t, 5, (s * 18.45, 13.4, -20.4), 'left' if s < 0 else 'right')]
    return dict(body=P, foot=clamp(31, 36, 14.5, y=-2, tall=6), neck=neck(24, 36, y=-3), lens=[pane(win, 13.8, -.1)], F=31, N=-24)
def cobra(): # long open sight of the east: round hood cut on a slant over a deep window, battery tube on the side
    base = prism('anod', [(-38, -29), (30, -29), (34, -26), (34, -18), (31, -15.5), (-12, -15.5), (-20, -18), (-34, -18.6), (-39, -22)], -14, 14, 'x', 1.2, 3)
    base = cut(base, box('dark', -8, 8, -33, 5, -17.8, -10, 1))
    W, H = 18.6, 17.8; hood = prism('anod', rrect(W, H, 3, 0, top=15), -13, 32, 'y', .8); win = rrect(W - 2.7, H - 2.7, 2, .2, top=12.6)
    hood = cut(hood, prism('dark', win, -60, 60, 'y', 0)); sl = prism('dark', [(-60, 30), (-60, -14), (-13, -14), (2, 30)], -40, 40, 'x', 0); hood = cut(hood, sl)
    hood = cut(hood, *[move(prism('dark', rrect(6.5, 1.4, 1.3), -40, 40, 'x', 0), 0, 15, z) for z in (-9, -4.6, -.2)])
    fr = prism('anod', rrect(W - 1.4, H - 1.4, 2, 0, top=13.6), 17, 21, 'y', .5); fr = cut(fr, prism('dark', rrect(W - 4, H - 4, 2, .2, top=11.4), -60, 60, 'y', 0))
    P = [base, hood, fr]
    P += [cyl('anod', 8.2, -26, 22, 'y', (17.5, 0, -22), 1), gear('anod', 8.6, -35, -26, 24, .8, 'y', (17.5, 0, -22)), cut(cyl('anod', 6.6, -36.4, -34, 'y', (17.5, 0, -22)), box('dark', 11, 24, -38, -35.7, -22.8, -21.2, 0)), box('anod', 10, 18, -20, 16, -28, -17, 1)]
    P += [tube('steel', [(8.8, 14), (8.8, 16)], [(7.6, 14), (7.6, 16)], 40, .2)]; move(P[-1], 17.5, 0, -22)
    P += [move(prism('rubber', rrect(3.6, 2.6, 1.6), -.9, 1.2, 'y', .5), x, -38.6, -23) for x in (-8, 0)]
    P += [screw(0, 27, -15.6, 'z', 2.2, .6, slot=True), screw(-13.8, 24, -22, 'x', 2.4, 1, -1, True), screw(-13.8, -28, -23, 'x', 2.4, 1, -1, True), cyl('red', 1, 4, 5.2, 'y', (0, 0, -16.7), 0, 14)]
    P += [text('K-8', 5, (-14.08, -2, -22), 'left'), text('+', 3.4, (-8, -39.85, -23), 'back'), text('-', 3.4, (0, -39.85, -23), 'back')]
    return dict(body=P, foot=clamp(34, 46, 14, y=-4, tall=6), neck=neck(23, 50, y=-4), lens=[pane(rrect(W - 3.6, H - 3.6, 2, .2, top=11.8), 19, .06)], F=34, N=-27)
def holo(): # holographic: chamfered hood around a big window, nose with the battery across, buttons at the back
    B = prism('anod', [(-37, -33), (24, -33), (33, -30.5), (37, -25), (35.5, -18.5), (24, -17.4), (-33, -17.4), (-38, -20), (-38, -31)], -23, 23, 'x', 1.4, 3)
    B = cut(B, *[box('dark', s * 23.4 - 1, s * 23.4 + 1, -24, 14, z - .7, z + .7, 0) for s in (-1, 1) for z in (-29.6, -27, -24.4)])
    W, H = 27.4, 20.4; arch = lambda w, b, h, r, k: [(-w, b), (w, b), (w, h - r)] + [(w - r * k * (1 - math.cos(i / 10 * T / 4)), h - r + r * math.sin(i / 10 * T / 4)) for i in range(1, 10)] + [(w - r * k, h), (-w + r * k, h)] + [(-w + r * k * (1 - math.cos(i / 10 * T / 4)), h - r + r * math.sin(i / 10 * T / 4)) for i in range(9, 0, -1)] + [(-w, h - r)]
    inn = arch(23.4, -16.6, 16.9, 11, 1.25); hood = prism('anod', arch(W, -20, H, 13.5, 1.3), -20, 24, 'y', 0); hood = cut(hood, prism('dark', inn, -60, 60, 'y', 0))
    hood = cut(hood, prism('dark', [(-60, 40), (-60, -30), (-20, -30), (-20, -16), (-10, 24), (-10, 40)], -60, 60, 'x', 0), prism('dark', [(60, 40), (60, -14), (25, -14), (15, 24), (15, 40)], -60, 60, 'x', 0)) # raked front and back
    hood = cut(hood, *[prism('dark', [(-6, -7), (9, -7), (5.6, 6), (-2.6, 6)], s * 30 - 4.6, s * 30 + 4.6, 'x', .0) for s in (-1, 1)], *[box('dark', x - 1.6, x + 1.6, -6, 11, H - 1.2, H + 5, .4) for x in (-12, -4, 4, 12)])
    P = [B, hood]
    for s in (-1, 1): P += [screw(s * (W - .3), -11.5, -12.5, 'x', 2.1, .9, s), screw(s * (W - .3), 17, -12.5, 'x', 2.1, .9, s)]
    P += [cyl('anod', 8.4, -27, 23.5, 'x', (0, 27, -25), 1), gear('anod', 8.6, 23.4, 29.5, 24, .8, 'x', (0, 27, -25)), cut(cyl('anod', 6.4, 29, 30.8, 'x', (0, 27, -25)), box('dark', 30, 32, 21, 33, -25.8, -24.2, 0))]
    for x, t in ((-9.5, '-'), (9.5, '+')): P += [move(prism('rubber', rrect(6.2, 3.9, 2), -1.8, 1, 'y', .7), x, -37.8, -25.4), text(t, 6.4, (x, -39.68, -25.4), 'back')]
    P += [move(prism('rubber', rrect(2.4, 2.4, 2.3), -1.5, 1, 'y', .5), 0, -37.8, -25.4), text('NOVA', 4.4, (23.06, -3, -21), 'right'), text('HOLO  65 MOA', 2.8, (-23.06, -4, -21), 'left')]
    P += [cyl('red', 1, 14.6, 15.4, 'y', (0, 0, -17.6), 0, 14), screw(-18, -29, -17.5, 'z', 2, .6), screw(18, -29, -17.5, 'z', 2, .6)]
    return dict(body=P, foot=clamp(37, 48, 15.5, tall=5, y=-4), neck=neck(26, 48, y=-4), lens=[pane(inn, 11, .05), pane(inn, -8.6, -.1)], F=37, N=-31)
def holo2(): # compact holographic, one rounded shell, sand colour
    o = loft('tan', [(-31, 20, 22, 14, -9), (-27, 23, 25, 16, -7.6), (-8, 25, 27, 18, -6.6), (10, 25, 27, 18, -6.6), (24, 22.5, 24, 17, -8.6), (33, 17, 17, 13, -13.5)], n=18); win = rrect(19.8, 15.4, 7, 0, top=12.5, n=12)
    o = cut(o, prism('dark', win, -60, 60, 'y', 0)); o = cut(o, prism('dark', [(-70, 60), (-70, -16), (-30, -16), (-26, -10), (-20, 6), (-9, 60)], -60, 60, 'x', 0)); o = cut(o, prism('dark', [(20, 60), (27, 0), (34, -16.5), (70, -16.5), (70, 60)], -60, 60, 'x', 0))
    chamfer(o, .8, 3, 40)
    for s in (-1, 1): o = cut(o, *[turn(box('dark', s * 25.2 - 2, s * 25.2 + 2, y - 1.1, y + 1.1, -20, 5, .5), 'x', (0, y, -8), -.3) for y in (-9, -3, 3, 9, 15)])
    P = [o, prism('polymer', rrect(20.6, 16, 7.4, 0, top=13, n=12), 12, 14.5, 'y', 0)]; P[1] = cut(P[1], prism('dark', rrect(18.6, 14.2, 6, 0, top=11.4, n=12), -60, 60, 'y', 0))
    P += [prism('anod', [(-32, -31), (-12, -31), (-12, -18), (-28, -16.6), (-32, -19)], -19, 19, 'x', 1.6, 3)]
    P += [move(prism('rubber', rrect(9.5, 3.8, 3.6), -1.8, 1, 'y', .8), -6, -31.8, -24), text('-', 6, (-11, -33.66, -24), 'back'), text('+', 6, (-1, -33.66, -24), 'back'), move(prism('rubber', rrect(3.4, 3.4, 3.3), -1.6, 1, 'y', .7), 11, -31.8, -24), cyl('red', .8, -33.6, -33.1, 'y', (11, 0, -24), 0, 12)]
    P += [cyl('anod', 6.8, 18, 24.8, 'x', (0, 6, -25), .8), gear('anod', 6.4, 24.4, 28.6, 20, .7, 'x', (0, 6, -25)), cut(cyl('anod', 4.8, 28, 29.8, 'x', (0, 6, -25)), box('dark', 29, 31, 1, 11, -25.7, -24.3, 0))]
    P += [text('H2', 5, (-24.75, -18, -9), 'left', 'dark')]
    return dict(body=P, foot=clamp(37, 42, 15, tall=5), neck=neck(26, 40), lens=[pane(win, 13.4, .04), pane(win, -11, -.14)], F=37, N=-31)

def eyepiece(r, R, z): # what is seen while aiming, y from the eye's side (-z): cup, dioptre ring, stepped barrel in front of the glass
    P = [lathe('rubber', [(r + .3, -z + 1.6), (r + 1, -z + .5), (r + 1.8, -z), (R - .9, -z), (R - .2, -z + .5), (R, -z + 1.6), (R, -z + 6), (R - .8, -z + 7), (r + .3, -z + 7)], 96)]
    for i in range(3): q = r + 1.2 + (R - r - 1.6) * (i + .5) / 3; P.append(lathe('rubber', [(q - .22, -z - .0), (q, -z - .28), (q + .22, -z), (q, -z + .4)], 96))
    P += [lathe('anod', [(r + .3, -z + 3), (r, -z + 3.4), (r, -z + 5), (r - .35, -z + 5.4), (r - .35, -z + 8), (r + .3, -z + 8)], 96), cut(gear('anod', R + 1.7, -z + 7.2, -z + 12.5, 60, .7), cyl('dark', R - 1, -z, -z + 20, bevel=0, seg=96)), lathe('anod', [(R - 1, -z + 6.8), (R + .7, -z + 6.8), (R + .7, -z + 13.6), (R - 1, -z + 13.6)], 96)]
    return P
def rings(P, r, ys, m='anod', w=2.2, d=.7):
    for y in ys: P.append(tube(m, [(r, y), (r + d, y + .4), (r + d, y + w - .4), (r, y + w)], [(r - 1, y), (r - 1, y + w)], bevel=0))
def turret(P, z, y, axis, r=8, sgn=1, t='U'):
    at = {'z': (0, y, 0), 'x': (0, y, 0)}[axis]; k = lambda a, b: (min(sgn * a, sgn * b), max(sgn * a, sgn * b))
    P += [cyl('anod', r + 1.6, *k(z - 5, z + 1.6), axis, at, .8, 48), cyl('steel', r - .6, *k(z + 1.2, z + 2.6), axis, at, .2, 40), gear('anod', r, *k(z + 2.4, z + 8.4), 26, .75, axis, at), cyl('anod', r - 1.6, *k(z + 8, z + 9.2), axis, at, .4, 36)]
def cup(P, r, R, l, n=5): # rubber eye cup of the hip model, with folds
    pr = [(R - 1.5, -l + 14)]
    for i in range(n): y = -l + 13 - i * 2.4; pr += [(R + .4, y), (R + .4, y - 1.3), (R - .7, y - 1.8)]
    pr += [(R + .6, -l + .8), (R, -l), (r, -l), (r, -l + 14)]; P.append(lathe('rubber', pr, 64))
def scope2(): # short prism scope: stubby body, flat sides, caps
    l = 42; P = []
    P += [tube('anod', [(17.4, -30), (19.6, -28.5), (19.6, -19), (17, -16.5), (17, 14), (19.6, 17), (20.4, 19), (20.4, 41), (19.6, 42)], [(14, -30), (14, 16), (17.4, 20), (17.4, 42)])]; cup(P, 17, 19.8, l)
    h = loft('anod', [(-17, 15.5, 16, 5, -3), (-14, 18.4, 18.6, 5, -3), (11, 18.4, 18.6, 5, -3), (15, 15.5, 16, 5, -3)]); P.append(h)
    h2 = prism('anod', [(-9, 14), (9, 14), (10.6, 17), (8.4, 20.4), (-8.4, 20.4), (-10.6, 17)], -13, 11, 'y', .6); h2 = cut(h2, *[box('dark', -20, 20, y, y + 3, 18, 30, 0) for y in (-9.5, -3.5, 2.5)]); P.append(h2)
    turret(P, 18.6, -1, 'x', 7.4); P += [cyl('anod', 10.4, -23.6, -17, 'x', (0, -1, -3), .8), gear('anod', 9.6, -27.6, -23.4, 28, .7, 'x', (0, -1, -3)), cut(cyl('anod', 7, -28.8, -27, 'x', (0, -1, -3)), box('dark', -31, -28, -6, 4, -3.7, -2.3, 0))]
    rings(P, 20.2, (23, 27, 31), 'anod', 2.4, .8); rings(P, 19.4, (-27.6, -24.6, -21.6), 'anod', 1.8, .6)
    P += [screw(s * 18.2, y, -14, 'x', 2.2, .8, s) for s in (-1, 1) for y in (-10, 7)]; P += [text('2x20', 4, (18.44, 8.6, 9), 'right'), text('NOVA P2', 3.2, (-18.44, 0, 11), 'left')]
    return dict(body=P, foot=clamp(33, 42, tall=6), neck=neck(24, 28, y=-1), lens=[disc('glass', 17.2, 36, 3), disc('glass', 16.6, -37, 2, sgn=-1)], eye=eyepiece(20.5, 24.4, l), F=33, N=-19)
def scope3(): # compact combat scope: forged tapered body, light-collecting fibre on top
    l = 60; P = []
    b = loft('anod', [(-50, 13, 13, 12.9, 0), (-36, 13.5, 13.8, 12, 0), (-28, 16.5, 17, 7, -1.4), (-22, 18, 18.6, 6, -2), (4, 18, 18.6, 6, -2), (12, 16.6, 17, 8, -1), (24, 18.4, 18.4, 17, 0), (50, 21, 21, 20.9, 0)])
    b = cut(b, cyl('dark', 17.8, 40, 60, bevel=0), cyl('dark', 10, -70, -44, bevel=0)); chamfer(b, .6, 2, 40); P.append(b)
    P += [tube('anod', [(21, 47), (22.6, 49), (22.6, 60), (21.8, 61)], [(18.6, 47), (18.6, 61)]), tube('anod', [(13, -47), (19.4, -45), (19.8, -44), (19.8, -36), (14, -33)], [(11, -47), (11, -33)])]; cup(P, 17.4, 20, l)
    rings(P, 19.7, (-43, -40), 'anod', 2, .5)
    # fibre housing
    P += [prism('anod', [(-22, 14), (30, 16.5), (34, 18.4), (31, 21.4), (-18, 20.4), (-24, 17)], -5.4, 5.4, 'x', 1, 3), prism('red', [(-15, 20), (27, 21), (27, 22.6), (24, 23), (-12, 22), (-15, 21.6)], -2, 2, 'x', .8, 3)]
    P += [prism('anod', [(y - 1.4, 19), (y + 1.4, 19), (y + 1.2, 23.6), (y - 1.2, 23.6)], -3.4, 3.4, 'x', .5) for y in (-14, 6, 26)]
    turret(P, 18, -9, 'x', 7); P += [cyl('anod', 8.4, 10, 17.4, 'z', (0, -30, 0), .7), gear('anod', 6.8, 17, 22.5, 22, .7, 'z', (0, -30, 0))]
    P.append(prism('anod', [(-20, -8), (2, -8), (8, -1), (2, 4), (-20, 4)], -18.5, -16.7, 'x', .7)) # name plate
    P += [screw(-18.4, -16, -2, 'x', 2.3, .8, -1), screw(-18.4, 1, -2, 'x', 2.3, .8, -1), text('3x32', 4.6, (-18.56, -7.5, -.2), 'left'), text('NOVA T3', 2.4, (-18.56, -7.5, -5), 'left')]
    P += [screw(s * 17.9, y, -15, 'x', 2.4, .9, s) for s in (-1, 1) for y in (-19, 0)]
    f = clamp(34, 52, 15.5, y=-8, tall=8)
    for y in (-24, 9): f += [gear('steel', 6, 15, 22, 20, .7, 'x', (0, y, -34.6)), cyl('steel', 3, 21, 23.2, 'x', (0, y, -34.6), .4)]
    return dict(body=P, foot=f, neck=neck(20, 46, y=-9), lens=[disc('glass', 18.4, 54, 3.4), disc('glass', 17.2, -53, 2, sgn=-1)], eye=eyepiece(20.5, 24.2, l), F=34, N=-19)
def scope4(): # big battle scope: wide objective with a square hood, adjustable cradle, iron sights on top, olive
    l = 64; P = []
    b = loft('green', [(-52, 17, 17, 16.9, 0), (-40, 17.6, 17.6, 17, 0), (-32, 16, 17, 9, -1), (-24, 20, 20, 7, -1), (10, 20, 20, 7, -1), (22, 19.5, 19.5, 12, 0), (34, 24, 24, 20, 0), (58, 25.6, 25.6, 21, 0)])
    b = cut(b, cyl('dark', 21.8, 46, 80, bevel=0), cyl('dark', 14, -80, -46, bevel=0)); chamfer(b, .8, 2, 40)
    b = cut(b, *[box('dark', s * 20.6 - 1.6, s * 20.6 + 1.6, y - 1.3, y + 1.3, -12, 10, .5) for s in (-1, 1) for y in (-17, -11.5, 0, 5.5)]); P.append(b)
    P += [tube('rubber', [(25.4, 56), (27, 57.5), (27, 66), (26.2, 67)], [(22.2, 56), (22.2, 67)]), tube('anod', [(17, -50), (20.6, -48.5), (20.6, -41), (17, -39.5)], [(14, -50), (14, -39.5)])]; cup(P, 17.6, 20.6, l, 5)
    rings(P, 20.4, (-47.4, -44.4), 'anod', 2, .6)
    top = prism('anod', [(-10, 17), (10, 17), (11.6, 20), (9, 23.4), (-9, 23.4), (-11.6, 20)], -26, 20, 'y', .6); top = cut(top, *[box('dark', -20, 20, y, y + 3.2, 21, 30, 0) for y in (-21, -14, -7, 0, 7, 14)]); P.append(top)
    P += [prism('anod', [(-28, 17), (-23, 17), (-24.4, 27), (-26.6, 27)], -4, 4, 'x', .5), prism('anod', [(28, 20), (35, 22), (32.6, 29.5), (30.8, 29.5)], -1.4, 1.4, 'x', .4)]; P[-2] = cut(P[-2], box('dark', -1, 1, -40, 0, 24.6, 40, 0))
    P += [cyl('anod', 12, 18, 23.6, 'x', (0, -3, -2), .9, 48), gear('anod', 11, 23.4, 29, 30, .8, 'x', (0, -3, -2)), cut(cyl('anod', 8, 28.6, 30.4, 'x', (0, -3, -2)), box('dark', 29.6, 32, -9, 3, -2.8, -1.2, 0)), cyl('anod', 9, -24, -18, 'x', (0, -3, -2), .8), prism('anod', [(-6, -5), (2, -5), (22, 0), (23, 3.4), (18, 4.4), (0, 5), (-6, 4)], -27.6, -23.6, 'x', .9)]
    P += [screw(-27.4, -4, -1, 'x', 3.4, 1, -1, True), text('4x30', 4.6, (-20.08, 13.5, 6), 'left'), text('NOVA S4', 2.6, (-20.08, 13.5, 1), 'left')]
    # cradle with its elevation drum
    P += [prism('anod', [(-36, -31), (22, -31), (30, -22), (28, -18), (-24, -18), (-36, -24)], -12, 12, 'x', 1.2, 3), gear('steel', 8.6, -30, -23.5, 30, .7, 'z', (0, -40, 0)), cyl('anod', 5, -31, -18, 'z', (0, -40, 0), .5), box('anod', -7, 7, -46, -30, -31.4, -28.4, .8)]
    P += [screw(s * 11.8, y, -25, 'x', 2.6, 1, s) for s in (-1, 1) for y in (-20, 10)]
    f = clamp(38, 56, 15.5, y=-5, tall=6)
    return dict(body=P, foot=f, neck=neck(21, 52, y=-7), lens=[disc('glass', 21.9, 58, 4), disc('glass', 17.4, -56, 2, sgn=-1)], eye=eyepiece(20.5, 24.8, l), F=38, N=-29)

# ---------- finish: triangles short enough for vertex shading, normals, occlusion ----------
def finish(objs, name, n=80, sub=5.0):
    objs = [o for o in objs if o]
    for o in bpy.data.objects: o.select_set(o in objs)
    C.view_layer.objects.active = objs[0]
    if len(objs) > 1: bpy.ops.object.join()
    o = C.view_layer.objects.active; o.name = o.data.name = name; me = o.data
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.004); bmesh.ops.dissolve_degenerate(bm, dist=.004, edges=bm.edges)
    # normals come from the faces as modelled (area-weighted within 38 degrees), before they are cut for the vertex shading
    L = bm.faces.layers.int.new('src'); bm.faces.ensure_lookup_table(); src = []
    for i, f in enumerate(bm.faces): f.normal_update(); f[L] = i; a = f.calc_area(); src.append((f.normal.copy(), min(a, 150), a / max(f.calc_perimeter(), 1e-6) > 1.2))
    bmesh.ops.triangulate(bm, faces=[f for f in bm.faces if len(f.verts) > 4]) # (faces with holes: before any cut)
    cuts = {}
    for e in bm.edges:
        k = int(e.calc_length() / sub)
        if k and any(f.calc_area() > 2 for f in e.link_faces): cuts.setdefault(min(k, 12), []).append(e)
    for k, E in cuts.items(): bmesh.ops.subdivide_edges(bm, edges=[e for e in E if e.is_valid], cuts=k)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for _ in range(2): # inside of the large flat faces only
        E = [e for e in bm.edges if e.calc_length() > sub * 1.5 and len(e.link_faces) == 2 and e.link_faces[0][L] == e.link_faces[1][L] and src[e.link_faces[0][L]][2]]
        if not E: break
        bmesh.ops.subdivide_edges(bm, edges=E, cuts=1); bmesh.ops.triangulate(bm, faces=bm.faces)
    lim = math.cos(math.radians(38)); N = []; bm.faces.ensure_lookup_table()
    soft = lambda e: len(e.link_faces) == 2 and src[e.link_faces[0][L]][0].dot(src[e.link_faces[1][L]][0]) > lim
    for f in bm.faces:
        f.smooth = True
        for l in f.loops:
            v, seen, todo = l.vert, {f}, [f]
            while todo:
                q = todo.pop()
                for e in q.edges:
                    if v in e.verts and soft(e):
                        for w in e.link_faces:
                            if w not in seen: seen.add(w); todo.append(w)
            n = Vector()
            for i in {q[L] for q in seen}: n += src[i][0] * src[i][1]
            N.append(n.normalized() if n.length > 1e-9 else f.normal.copy())
    bm.to_mesh(me); bm.free(); me.normals_split_custom_set(N); C.view_layer.update(); return o
random.seed(4); DIRS = [Vector((math.cos(i * 2.399963) * math.sqrt(1 - ((i + .5) / 48) ** 1), math.sin(i * 2.399963) * math.sqrt(1 - (i + .5) / 48), math.sqrt((i + .5) / 48))) for i in range(48)] # cosine-weighted
def occlusion(o, others):
    V, F = [], []
    for q in others: k = len(V); V += [v.co.copy() for v in q.data.vertices]; F += [[k + i for i in p.vertices] for p in q.data.polygons]
    tree = BVHTree.FromPolygons(V, F); me = o.data; memo = {}; N = [n.vector.copy() for n in me.corner_normals]; W = [l.vertex_index for l in me.loops]; X = [v.co.copy() for v in me.vertices]; A = [] # read first: writing the colours drops the normals
    for nn, vi in zip(N, W):
        key = (vi, round(nn.x, 1), round(nn.y, 1), round(nn.z, 1)); a = memo.get(key)
        if a is None:
            p = X[vi] + nn * .12; q = nn.to_track_quat('Z', 'Y'); hit = 0
            for d in DIRS:
                h = tree.ray_cast(p, q @ d, 26)
                if h[0] is not None: hit += 1 - h[3] / 26 * .6
            a = memo[key] = max(.08, 1 - hit / len(DIRS)) ** 1.15
        A += (a, a, a, 1)
    ca = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER'); me.color_attributes.active_color = ca; ca.data.foreach_set('color', A)
# ---------- the other places of the weapon: one node <id>_body each (bipod: <id>_legs too) ----------
# muzzles: y = 0 at the end of the barrel, the back slides over it. grips: z = 0 under the handguard. sides: x = 0 on the left face,
# growing to -x. micro: z = 0 under the barrel of a pistol. loop: z = 0 under a magazine of 24 x 62. saddle: as sides
def ring(m, r, a, b, r0, bevel=.4, seg=56): return lathe(m, [(r0, a), (r, a), (r, b), (r0, b)], seg, bevel=bevel)
def around(n, f, a0=0): return [turn(f(), 'y', (0, 0, 0), a0 + i * T / n) for i in range(n)]
def silencer():
    b = lathe('anod', [(9, -18), (13, -18), (14.2, -16.5), (14.2, -5), (15.4, -3.5), (17.8, 0), (18.5, 2), (18.5, 160), (17.6, 164.5), (15.5, 167), (13, 168), (6.5, 168), (5, 165), (4.6, 150), (0, 150), (0, -18)], 72, close=False)
    b = cut(b, *[ring('dark', 25, y, y + 1.6, 17.6, 0, 72) for y in (24, 144)], *around(6, lambda: box('dark', -2.2, 2.2, 36, 132, 17.5, 24, 0)))
    P = [b, gear('anod', 15.6, -14.5, -6, 32, .9), ring('steel', 14.9, -5, -3.6, 9)]
    P += [ring('steel', 9.4, 167.2, 168.6, 5.2, .3)] + around(6, lambda: cyl('dark', 1.2, 167, 168.15, 'y', (0, 0, 12.6), 0, 14))
    P += [text('NOVA  S7', 5, (-18.55, 14, 0), 'left')]
    return dict(body=P)
def comp(): # compensator: gas goes up through slots cut on the top
    b = lathe('steel', [(8, -18), (13.4, -18), (14.4, -17), (14.4, 40), (12.6, 44), (6, 44), (4.8, 42), (4.8, -4), (8, -6)], 56, bevel=.4)
    b = cut(b, *[move(prism('dark', rrect(8.2, 2.1, 2), 5, 25, 'z', 0), 0, y) for y in (4, 12, 20, 28)])
    b = cut(b, *[turn(move(prism('dark', rrect(4, 1.7, 1.6), 5, 25, 'z', 0), 0, y), 'y', (0, 0, 0), s * T * .2) for y in (8, 16, 24) for s in (-1, 1)])
    flats = [box('dark', s * 13.1, s * 13.1 + s * 6, -14, -5, -20, 20, 0) if s > 0 else box('dark', -19.1, -13.1, -14, -5, -20, 20, 0) for s in (-1, 1)]
    return dict(body=[cut(b, *flats), ring('dark', 14.7, -2, -.6, 9, .2), ring('dark', 14.7, 34, 35.2, 9, .2)])
def brake(): # muzzle brake: two wide chambers that throw the gas to the sides
    b = loft('anod', [(-18, 12.5, 12.5, 12.4, 0), (-6, 13.2, 13.2, 11, 0), (2, 18.5, 13.4, 6, 0), (10, 19.5, 13.4, 5, 0), (48, 19.5, 13.4, 5, 0), (56, 16.5, 12.4, 6, 0)], n=8); chamfer(b, .5, 2, 40)
    b = cut(b, cyl('dark', 5, -30, 80, bevel=0))
    for y in (6, 21, 36): b = cut(b, *[turn(box('dark', 5.5 if s > 0 else -40, 40 if s > 0 else -5.5, y, y + 9.5, -9, 9, 0), 'z', (s * 6, y + 5, 0), -s * .32) for s in (-1, 1)])
    b = cut(b, *[cyl('dark', 1.6, 8, 20, 'z', (x, y, 0), 0, 16) for y in (17, 32) for x in (-7, 0, 7)])
    return dict(body=[b, ring('steel', 13.9, -9, -6, 9), screw(0, -13, -11.9, 'z', 2.2, .9, -1), cyl('dark', 4.9, 54, 55, bevel=0)])
def hider(): # flash hider: long open prongs
    b = lathe('steel', [(7, -18), (12, -18), (13, -17), (13, -4), (11, 0), (11, 6), (12.4, 12), (12.4, 46), (11.4, 49), (8.4, 49), (7.6, 44), (7, 4), (4.6, 0), (7, -6)], 56, bevel=.35)
    b = cut(b, *around(5, lambda: move(prism('dark', [(-2.6, 11), (-1.6, 8), (1.6, 8), (2.6, 11), (2.9, 60), (-2.9, 60)], 3, 20, 'z', 0)), T / 10))
    return dict(body=[b, gear('steel', 13.3, -15, -7, 26, .7), ring('dark', 12.6, -4, -2.8, 8, .2), cyl('dark', 4.4, 0, 1, bevel=0)])
def barrel(): # longer, fluted barrel
    b = lathe('steel', [(8, -18), (14, -18), (15, -17), (15, 2), (13, 6), (11.4, 10), (11, 84), (11.8, 88), (11.8, 100), (10.6, 102), (5.6, 102), (4.4, 99), (4.4, -4), (8, -6)], 64, bevel=.35)
    b = cut(b, *around(6, lambda: cyl('dark', 2.6, 18, 78, 'y', (0, 0, 12.1), 1.2, 16)))
    P = [b, gear('anod', 15.7, -14, -2, 30, .9), ring('anod', 13.6, 84, 90, 9, .6)] + [ring('dark', 12, y, y + .7, 9, 0) for y in (92.4, 94.6, 96.8)]
    return dict(body=P)
def under(L=54, w=15): # small clamp under the handguard
    return [prism('anod', [(-w, 2), (w, 2), (w, -5), (w - 3, -9), (-w + 3, -9), (-w, -5)], -L / 2, L / 2, 'y', 1), screw(-w, L * .3, -2, 'x', 2.5, 1.2, -1), screw(-w, -L * .3, -2, 'x', 2.5, 1.2, -1), box('steel', -w - .8, w + .8, -L * .16, L * .16, -4.6, 1.6, .5)]
def grip():
    g = loft('polymer', [(4, 13, 17, 9, 0), (14, 13.6, 16.5, 11, 0), (34, 15.2, 17.4, 13, .8), (56, 14.4, 16.2, 12.6, 0), (82, 15.6, 17.6, 13, .6), (100, 16, 18.4, 13, 1), (106, 17.4, 19.8, 14, 1), (111, 16.8, 19, 14, 1)], n=12)
    chamfer(g, .8, 2, 50); move(g, rx=-T / 4) # along -z, its height along y
    g = cut(g, *[box('dark', -30, 30, y, y + 40, z - 1.2, z + 1.2, 0) if y > 0 else box('dark', -30, 30, y - 40, y, z - 1.2, z + 1.2, 0) for z in range(-90, -24, 8) for y in (14.6, -14.6)])
    return dict(body=under() + [g, cyl('polymer', 12.5, -114.5, -110.5, 'z', (0, -1, 0), 1), box('dark', -8, 8, -1.8, -.2, -114.8, -113.8, 0), text('NV', 7, (-15.6, -1, -42), 'left')])
def angled(): # wedge the palm pushes against
    f = [(56, -7), (56, -13), (48, -17), (26, -23), (4, -33), (-14, -45), (-25, -50), (-33, -47), (-37, -38), (-39, -22), (-43, -12), (-46, -7)]
    b = prism('polymer', f, -14.5, 14.5, 'x', 5, 5); b = cut(b, prism('dark', [(-31, -14), (-28, -36), (-20, -39), (2, -25), (22, -16), (22, -13)], -40, 40, 'x', 0)); chamfer(b, .7, 2, 50)
    P = under(70) + [b]
    for y, z in ((44, -18.4), (36, -20.4), (28, -22.4), (19, -26.2), (11, -30.0), (3, -33.9), (-5, -39.2)): P.append(move(prism('rubber', rrect(10, 1.5, 1.4), -1.3, .9, 'z', .4), 0, y, z, rx=.42 if y < 26 else .24))
    return dict(body=P)
def stop(): # hand stop: short hooked fin
    b = prism('anod', [(26, -6), (20, -12), (9, -17), (2, -26), (-3, -37), (-9, -41), (-16, -39), (-18, -32), (-16, -20), (-20, -12), (-26, -6)], -11, 11, 'x', 3, 4)
    b = cut(b, cyl('dark', 4.4, -40, 40, 'x', (0, -7, -26), 0), cyl('dark', 3, -40, 40, 'x', (0, -5, -15.5), 0)); chamfer(b, .6, 2, 50)
    return dict(body=under(50) + [b])
def bipod(): # hinge block; the legs are modelled folded along +y (forward), hinge on the x axis at z = -14
    P = under(44, 16) + [box('anod', -20, 20, -13, 13, -20, -8, 2.2), cyl('steel', 4, -24, 24, 'x', (0, 0, -14), .6), gear('anod', 7, -28, -23, 20, .7, 'x', (0, 0, -14)), gear('anod', 7, 23, 28, 20, .7, 'x', (0, 0, -14))]; L = []
    for s in (-1, 1):
        l = [cyl('anod', 6.6, 0, 92, 'y', (0, 0, 0), 1), gear('steel', 7.6, 84, 96, 22, .7), cyl('steel', 4.6, 90, 152, 'y', (0, 0, 0), .5), cyl('rubber', 8.4, 150, 164, 'y', (0, 0, 0), 2.4), ring('rubber', 8.9, 154, 156, 4, .4), ring('dark', 6.9, 20, 21.4, 4, .1), ring('dark', 6.9, 26, 27.4, 4, .1), box('anod', -5, 5, -7, 12, -7, 7, 2)]
        l += [ring('dark', 4.9, 104 + i * 8, 106 + i * 8, 3, 0) for i in range(5)]
        for o in l: move(o, s * 15, 0, -14, rz=-s * .16)
        L += l
    return dict(body=P, legs=L)
def laser(): # sand box with two emitters
    b = box('tan', -21, -4, -34, 30, -15, 15, 2.6, 3); b = cut(b, box('dark', -30, -19.6, -20, 10, -4, 4, 1), *[box('dark', -30, -20.2, y, y + 1.6, 6.4, 13, 0) for y in range(-26, 20, 6)])
    P = [b, box('anod', -5, 3, -20, 20, -9, 9, 1.2), screw(-21, 22, -9.5, 'x', 2.2, .8, -1), screw(-21, -28, -9.5, 'x', 2.2, .8, -1)]
    for z, m in ((7, 'red'), (-7, 'glass')): P += [cyl('anod', 6.6, 28, 36, 'y', (-12.5, 0, z), .8), move(ring('dark', 5, 35.4, 36.4, 3.2, 0), -12.5, 0, z), cyl(m, 3.4, 34.6, 35.8, 'y', (-12.5, 0, z), 0, 24)]
    P += [move(prism('rubber', rrect(7, 3, 2.8), -1.2, 1, 'x', .5), -20, -6, 0), gear('anod', 5.6, -40, -34, 20, .7, 'y', (-12.5, 0, -6)), cyl('rubber', 2, -46, -33, 'y', (-12.5, 0, 8), .6, 16), text('LASER', 4.2, (-21.05, 0, -9.5), 'left', 'dark')]
    return dict(body=P)
def laser2(): # slim tube in a ring
    P = [cyl('anod', 8.4, -26, 22, 'y', (-13, 0, 0), .8, 48), gear('anod', 9.2, -36, -26, 24, .8, 'y', (-13, 0, 0)), move(lathe('steel', [(4.6, 22), (7.6, 22), (8.8, 24), (8.8, 32), (7.8, 33), (5, 33)], 48, bevel=.3), -13), cyl('red', 5, 29, 30.4, 'y', (-13, 0, 0), 0, 24)]
    P += [move(ring('anod', 11.4, -9, 9, 8, .9), -13), box('anod', -6, 3, -9, 9, -8, 8, 1), screw(-13, 0, 11.2, 'z', 2.4, 1.1), cyl('rubber', 4, -40, -35, 'y', (-13, 0, 0), 1, 24)] + [move(ring('dark', 8.7, y, y + 1, 7, 0), -13) for y in (12, 15, 18)]
    return dict(body=P)
def micro(): # laser under the barrel of a pistol
    b = prism('anod', [(-21, -4), (22, -4), (24, -7), (24, -20), (20, -24), (-10, -24), (-21, -16)], -12.5, 12.5, 'x', 2, 3); b = cut(b, *[box('dark', s * 12.5 - .7, s * 12.5 + .7, y, y + 1.4, -18, -8, 0) for s in (-1, 1) for y in (-14, -10, -6, -2)])
    P = [b, box('anod', -10.5, 10.5, -18, 18, -5, 1.5, .8), move(lathe('steel', [(3.6, 22), (6.6, 22), (7.2, 23), (7.2, 27), (6.4, 28), (4, 28)], 40, bevel=.3), 0, 0, -13.5), cyl('red', 4, 25, 26, 'y', (0, 0, -13.5), 0, 24), screw(-12.5, 8, -10, 'x', 2.4, 1, -1, True)]
    P += [move(prism('rubber', rrect(3.4, 4, 2.4), -1.4, 1.4, 'x', .5), s * 12.5, -17, -11) for s in (-1, 1)]
    return dict(body=P)
def loop(): # boot with a pull loop
    b = prism('rubber', rrect(13.6, 33, 5), -5, 6, 'z', 1.6, 3); l = prism('rubber', [(-25, -3), (25, -3), (21, -20), (13, -30), (-13, -30), (-21, -20)], -6.5, 6.5, 'x', 2.6, 4)
    l = cut(l, prism('dark', [(-16.5, -5.5), (16.5, -5.5), (13.5, -17), (8.5, -23), (-8.5, -23), (-13.5, -17)], -30, 30, 'x', 0)); chamfer(l, .8, 2, 50)
    return dict(body=[b, l] + [box('dark', s * 13.4 - .6, s * 13.4 + .6, -22, 22, z, z + 1.3, 0) for s in (-1, 1) for z in (-2, 1.4)])
def saddle(): # five shells on the side of a shotgun
    P = [box('polymer', -6, 0, -50, 50, -22, 16, 1.4), box('polymer', -23, -4, -50, 50, -7, 7, 1.6)]
    P[1] = cut(P[1], *[cyl('dark', 9.3, -30, 30, 'z', (-15, y, 0), 0, 32) for y in range(-40, 41, 20)])
    for y in range(-40, 41, 20): P += [lathe('red2', [(0, 24), (6, 24), (8.6, 22.4), (9, 21), (9, -20), (0, -20)], 32, 'z', (-15, y, 0), close=False), lathe('brass', [(0, -34), (9.4, -34), (10, -33), (10, -31.6), (9.2, -31), (9.2, -19), (0, -19)], 32, 'z', (-15, y, 0), .2, False), cyl('steel', 2.6, -34.5, -33.5, 'z', (-15, y, 0), .1, 16)]
    return dict(body=P + [screw(-6, y, 11.5, 'x', 2.6, 1, -1) for y in (-42, 42)])
PARTS = dict(silencer=silencer, comp=comp, brake=brake, hider=hider, barrel=barrel, grip=grip, angled=angled, stop=stop, bipod=bipod, laser=laser, laser2=laser2, micro=micro, loop=loop, saddle=saddle)
ALL = dict(reddot=reddot, reflex=reflex, cobra=cobra, holo=holo, holo2=holo2, scope2=scope2, scope3=scope3, scope4=scope4, **PARTS)
for id, f in ALL.items():
    if only and id not in only: continue
    r = f(); K = {k: finish(r[k], f'{id}_{k}') for k in ('body', 'foot', 'neck', 'lens', 'eye', 'legs') if r.get(k)}
    solid = [K[k] for k in ('body', 'foot') if k in K]; [occlusion(o, solid) for o in solid]; 'legs' in K and occlusion(K['legs'], [K['legs']])
    if 'eye' in K: occlusion(K['eye'], [K['eye']])
    for o in K.values(): o.scale = (.001,) * 3
    print('OPTIC', id, {k: len(o.data.polygons) for k, o in K.items()}, flush=True)
for o in list(bpy.data.objects):
    if o.name.split('_')[0] not in ALL: print('stray', o.name); bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_yup=True, export_apply=False, export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_extras=True, export_texcoords=False)
