# Arsenal HD v3: thirteen weapons modelled here from scratch (no source files) -> <out>/<id>.glb, then pack.mjs -> arsenal2.glb
# usage: python models.py <out dir> <id> ...      ids: faucon mistral guepard rafale orage colosse tonnerre rempart vipere trident murene guepe lynx
# (Blender as a python module: pip install bpy pillow numpy). PREVIEW=1 also renders <out>/<id>.png.
# Same frame as prepare.py: barrel +Y, up +Z, right +X, metres, bore on x = 0 / z = 0. One mesh per moving part (body, mag, slide,
# charger, bolt, bolt_handle, scope), one texture set per weapon, non-overlapping UVs. Points used by the game: hdskin.js NAMED.
import bpy, bmesh, sys, math, os
import numpy as np
from mathutils import Matrix, Vector
SIZE = int(os.environ.get('BAKE', 1280))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import prepare as P
from prepare import mesh, tube, cube, join, bake, finish, smooth, tris, reset

# ---------------------------------------------------------------- finishes: base colour, metallic, roughness, wear, wear colour
P.FIN.update({
    'graphite': ((0.050, 0.053, 0.058), 0.0, 0.56, 0.45, (0.22, 0.22, 0.22)),
    'od':       ((0.082, 0.088, 0.052), 0.0, 0.62, 0.55, (0.22, 0.22, 0.17)),
    'tan':      ((0.270, 0.205, 0.130), 0.0, 0.60, 0.55, (0.11, 0.095, 0.075)),
    'rubber':   ((0.016, 0.016, 0.017), 0.0, 0.86, 0.12, (0.06, 0.06, 0.06)),
    'smoke':    ((0.060, 0.042, 0.026), 0.0, 0.24, 0.25, (0.16, 0.13, 0.10)),
    'glass':    ((0.010, 0.018, 0.034), 0.25, 0.07, 0.0, (0, 0, 0)),
    'white':    ((0.62, 0.62, 0.60), 0.0, 0.6, 0.0, (0, 0, 0)),
    'red':      ((0.55, 0.03, 0.02), 0.0, 0.5, 0.0, (0, 0, 0)),
    'alu':      ((0.120, 0.124, 0.130), 0.65, 0.44, 0.8, (0.48, 0.47, 0.46)),
    'bronze':   ((0.175, 0.122, 0.074), 0.35, 0.50, 0.7, (0.42, 0.38, 0.32)),
    'fde':      ((0.250, 0.190, 0.118), 0.30, 0.50, 0.7, (0.40, 0.37, 0.32)),
    'ice':      ((0.335, 0.352, 0.365), 0.0, 0.54, 0.45, (0.16, 0.165, 0.17)),
    'petrol':   ((0.026, 0.074, 0.090), 0.0, 0.50, 0.55, (0.17, 0.20, 0.21)),
    'amber':    ((0.700, 0.230, 0.020), 0.0, 0.45, 0.10, (0.3, 0.12, 0.03)),
    'brass':    ((0.52, 0.34, 0.12), 0.95, 0.30, 0.2, (0.7, 0.55, 0.3)),
})
P.PLASTIC |= {'graphite', 'od', 'tan', 'rubber', 'smoke', 'glass', 'white', 'red', 'ice', 'petrol', 'amber'}

# ---------------------------------------------------------------- shapes
def rounded(pts, seg=6):
    """polygon with rounded corners: points (y, z) or (y, z, radius)"""
    out, n = [], len(pts)
    for i, p in enumerate(pts):
        r = p[2] if len(p) > 2 else 0; c = Vector(p[:2])
        if not r: out.append(c); continue
        a, b = Vector(pts[i - 1][:2]) - c, Vector(pts[(i + 1) % n][:2]) - c; la, lb = a.length, b.length; a.normalize(); b.normalize()
        t = min(r / max(1e-6, math.tan(a.angle(b) / 2)), la * 0.49, lb * 0.49)
        for k in range(seg + 1):
            u = k / seg; out.append((c + a * t) * (1 - u) ** 2 + c * 2 * u * (1 - u) + (c + b * t) * u * u)
    return out
def prism(poly, f, a, b, bev, seg):
    """polygon extruded from a to b; f(p, h) -> 3D point; the two rims are bevelled"""
    bm = bmesh.new(); A, B = [bm.verts.new(f(p, a)) for p in poly], [bm.verts.new(f(p, b)) for p in poly]; n = len(poly)
    bm.faces.new(A); bm.faces.new(B[::-1])
    for i in range(n): bm.faces.new((A[i], B[i], B[(i + 1) % n], A[(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if bev:
        sa, sb = set(A), set(B); rim = [e for e in bm.edges if all(v in sa for v in e.verts) or all(v in sb for v in e.verts)]
        bmesh.ops.bevel(bm, geom=rim, offset=bev, segments=seg, affect='EDGES', clamp_overlap=True)
    return mesh('p', bm)
def sil(pts, w, bev=0.0015, seg=2, x=0): return prism(rounded(pts), lambda p, h: (h, p.x, p.y), x - w / 2, x + w / 2, bev, seg) # side view (y, z), thickness w
def bar(pts, y0, y1, bev=0.0012, seg=2, rs=6): return prism(rounded(pts, rs), lambda p, h: (p.x, h, p.y), y0, y1, bev, seg)        # front view (x, z), along the barrel
def slab(pts, z0, z1, bev=0.001, seg=2): return prism(rounded(pts), lambda p, h: (p.x, p.y, h), z0, z1, bev, seg)                 # top view (x, y)
def sym(pts): return pts + [(-p[0], *p[1:]) for p in reversed(pts) if abs(p[0]) > 1e-6]
def octo(w, h, c, z=0): return sym([(w / 2 - c, z + h / 2, 0.003), (w / 2, z + h / 2 - c, 0.003), (w / 2, z - h / 2 + c, 0.003), (w / 2 - c, z - h / 2, 0.003)])
def lathe(pts, x=0, z=0, seg=40, axis='y'):
    """profile (y, radius) turned around the barrel axis (or 'x' / 'z': profile (offset, radius) from the point (0, 0, 0))"""
    bm = bmesh.new(); R = []
    for y, r in pts: R.append([bm.verts.new((x + r * math.cos(a), y, z + r * math.sin(a))) for a in (k * math.tau / seg for k in range(seg))] if r > 1e-5 else [bm.verts.new((x, y, z))])
    for A, B in zip(R, R[1:]):
        for k in range(seg):
            q = [A[k % len(A)], A[(k + 1) % len(A)], B[(k + 1) % len(B)], B[k % len(B)]]; q = list(dict.fromkeys(q))
            if len(q) > 2: bm.faces.new(q)
    for A in (R[0], R[-1]):
        if len(A) > 1 and pts[0] != pts[-1]: bm.faces.new(A)
    if pts[0] == pts[-1]: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); o = mesh('l', bm)
    if axis != 'y': o.data.transform(Matrix.Rotation(math.pi / 2, 4, 'Z' if axis == 'x' else 'X'))
    return o
def ring(y, z, r, t, w, x=0, seg=36): return lathe([(y - w / 2, r - t), (y - w / 2, r), (y + w / 2, r), (y + w / 2, r - t), (y - w / 2, r - t)], x, z, seg)
def knob(at, r, h, axis='x', grip=0, seg=28):
    """turret, screw head, button: chamfered cylinder leaving `at` along +axis (h < 0: the other way), with `grip` flutes"""
    o = lathe([(0, r), (abs(h) - r * 0.12, r), (abs(h), r * 0.86), (abs(h), 0)], seg=seg)
    if grip:
        for v in o.data.vertices:
            if v.co.xz.length > r * 0.95: a = math.atan2(v.co.z, v.co.x); k = 1 - 0.07 * (math.cos(a * grip) > 0.2); v.co.x *= k; v.co.z *= k
    d = Vector({'x': (1, 0, 0), 'y': (0, 1, 0), 'z': (0, 0, 1)}[axis]) * (1 if h > 0 else -1)
    o.data.transform(Matrix.Translation(at) @ Vector((0, 1, 0)).rotation_difference(d).to_matrix().to_4x4()); return o
def loft(secs, n=32, sub=4, cap=True):
    """organic shape through sections (y, z, half width, half depth, tilt deg, squareness): the depth axis is +y turned by the tilt"""
    S = np.array(secs, float); m = len(S); Q = []
    for i in range(m - 1): # Catmull-Rom between the sections
        p0, p1, p2, p3 = S[max(0, i - 1)], S[i], S[i + 1], S[min(m - 1, i + 2)]
        for k in range(sub if i < m - 2 else sub + 1):
            t = k / sub; Q.append(0.5 * (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (3 * p1 - p0 - 3 * p2 + p3) * t ** 3))
    bm = bmesh.new(); R = []
    for y, z, hw, hd, ang, e in Q:
        a = math.radians(ang); d = (math.cos(a), math.sin(a)); r = []
        for k in range(n):
            t = (k + 0.5) / n * math.tau; c, s = math.cos(t), math.sin(t); u = hw * math.copysign(abs(c) ** (2 / e), c); v = hd * math.copysign(abs(s) ** (2 / e), s); r.append(bm.verts.new((u, y + d[0] * v, z + d[1] * v)))
        R.append(r)
    for A, B in zip(R, R[1:]):
        for k in range(n): bm.faces.new((A[k], A[(k + 1) % n], B[(k + 1) % n], B[k]))
    if cap: bm.faces.new(R[0]); bm.faces.new(R[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces); return mesh('o', bm)
def ribbon(path, w, t, e=5, sub=5, x=0):
    """flat strip (trigger guard, lever, wire) along a path (y, z)"""
    p = [Vector(q) for q in path]; S = []
    for i, q in enumerate(p):
        d = (p[min(i + 1, len(p) - 1)] - p[max(i - 1, 0)]).normalized(); S.append((q.x, q.y, w / 2, t / 2, math.degrees(math.atan2(d.x, -d.y)), e))
    for i in range(1, len(S)): # no flip of the section between two points
        a = S[i][4]
        while a - S[i - 1][4] > 90: a -= 180
        while a - S[i - 1][4] < -90: a += 180
        S[i] = (*S[i][:4], a, e)
    o = loft(S, 16, sub); o.data.transform(Matrix.Translation((x, 0, 0))); return o
def cut(o, *cutters, op='DIFFERENCE'):
    c = join([k for q in cutters for k in (q if isinstance(q, (list, tuple)) else [q])], 'cutter')
    m = o.modifiers.new('b', 'BOOLEAN'); m.operation = op; m.object = c; m.solver = 'EXACT'; m.use_self = True
    P.select([o]); bpy.ops.object.modifier_apply(modifier='b'); bpy.data.objects.remove(c); return o
def slot(y, z, l, h, w=0.2, x=0): return sil([(y - l / 2, z - h / 2, h / 2), (y + l / 2, z - h / 2, h / 2), (y + l / 2, z + h / 2, h / 2), (y - l / 2, z + h / 2, h / 2)], w, 0, x=x)
def row(y0, y1, n): return [y0 + (y1 - y0) * k / max(1, n - 1) for k in range(n)]
def sides(f): return [f(-1), f(1)]
def turn(o, deg, y=0, z=0): o.data.transform(Matrix.Translation((0, y, z)) @ Matrix.Rotation(math.radians(deg), 4, 'X') @ Matrix.Translation((0, -y, -z))); return o
def roll(o, deg, z=0): o.data.transform(Matrix.Translation((0, 0, z)) @ Matrix.Rotation(math.radians(deg), 4, 'Y') @ Matrix.Translation((0, 0, -z))); return o

# ---------------------------------------------------------------- the weapon being built: parts -> meshes with their finish
class Gun:
    def __init__(s): reset(); s.parts = {}
    def add(s, fin, *objs, part='body'):
        for o in objs:
            for q in (o if isinstance(o, (list, tuple)) else [o]):
                q.data.materials.clear(); q.data.materials.append(finish(fin))
                for f in q.data.polygons: f.material_index = 0
                s.parts.setdefault(part, []).append(q)
    def done(s, wid):
        out = [join(l, k) for k, l in s.parts.items()]; [o.data.validate() for o in out]; smooth(out, 38); bake(out, wid, SIZE, 3); return out

# ---------------------------------------------------------------- shared fittings
def rail(g, y0, y1, z, fin='alu', w=0.0212):
    """accessory rail, underside at z, top at z + 0.0085"""
    g.add(fin, bar(sym([(0.0078, z), (0.0078, z + 0.003), (w / 2, z + 0.0048), (w / 2, z + 0.0058)]), y0, y1, 0.0004, 1))
    n = int((y1 - y0) / 0.010); p = (y1 - y0) / n
    g.add(fin, *[bar(sym([(w / 2, z + 0.0055), (w / 2, z + 0.0066), (w / 2 - 0.002, z + 0.0085)]), y0 + p * k + p * 0.24, y0 + p * (k + 1) - p * 0.24, 0.0004, 1) for k in range(n)])
def pins(g, pts, w, r=0.0032, fin='steel'):
    """pins and screws through the receiver, seen on both sides"""
    for y, z in pts:
        for s in (-1, 1): o = lathe([(0, r), (0.0009, r), (0.0013, r * 0.8), (0.0013, r * 0.45), (0.0004, r * 0.42), (0.0004, 0)], seg=20); o.data.transform(Matrix.Translation((s * (w / 2 - 0.0002), y, z)) @ Matrix.Rotation(-s * math.pi / 2, 4, 'Z')); g.add(fin, o)
def pistol_grip(g, y, z, fin='polymer', k=1.0, lean=17):
    """y, z = where the web of the hand sits (hdskin.js grip)"""
    f = lambda dy, dz, hw, hd, e=2.9: (y + dy * k, z + dz * k, hw, hd * k, -lean, e)
    o = loft([f(0.024, 0.016, 0.0125, 0.021, 4), f(0.021, -0.006, 0.0140, 0.0205), f(0.016, -0.026, 0.0150, 0.0205), f(0.009, -0.052, 0.0152, 0.0208), f(0.001, -0.078, 0.0150, 0.0216), f(-0.006, -0.099, 0.0152, 0.0232), f(-0.0065, -0.1005, 0.0140, 0.0220)], 36)
    for v in o.data.vertices: # stippled side panels, a little lower than the frame of the grip
        a = (v.co.z - z) / k; c = v.co.y - (y + 0.0165 * k + (a + 0.02) * 0.27 * k)
        if -0.086 < a < -0.014 and abs(c) < 0.0125 * k: v.co.x *= 0.94
    g.add(fin, o); g.add('rubber', *[loft([(y + (0.0305 - 0.0036 * i) * k, z + (-0.040 - 0.0125 * i) * k, 0.0098, 0.0038, -lean, 2.4), (y + (0.0289 - 0.0036 * i) * k, z + (-0.0455 - 0.0125 * i) * k, 0.0098, 0.0038, -lean, 2.4)], 16, 2) for i in range(4)])
def trigger(g, y, z, fin='polymer', l=0.062, d=0.032, tr='steel'):
    """guard from (y, z) forward; the trigger hangs in its rear third"""
    g.add(fin, ribbon([(y - 0.004, z + 0.004), (y + 0.002, z - d * 0.55), (y + 0.012, z - d * 0.94), (y + l * 0.45, z - d), (y + l * 0.82, z - d * 0.92), (y + l * 0.97, z - d * 0.5), (y + l, z + 0.004)], 0.0115, 0.0030))
    g.add(tr, ribbon([(y + l * 0.40, z + 0.004), (y + l * 0.37, z - d * 0.28), (y + l * 0.38, z - d * 0.52), (y + l * 0.47, z - d * 0.78)], 0.0072, 0.0042, 3))
def selector(g, y, z, w, deg=20, l=0.022):
    for s in (-1, 1): g.add('steel', knob((s * w / 2, y, z), 0.0058, s * 0.0035)); g.add('steel', turn(sil([(y - 0.003, z - 0.003, 0.003), (y + l, z - 0.002, 0.002), (y + l, z + 0.002, 0.002), (y - 0.003, z + 0.003, 0.003)], 0.003, 0.0008, x=s * (w / 2 + 0.0038)), deg, y, z))
    g.add('white', cube((-w / 2 - 0.0002, y + 0.004, z + 0.012), (0.0004, 0.0012, 0.005), 0)); g.add('red', cube((-w / 2 - 0.0002, y + 0.013, z + 0.010), (0.0004, 0.0012, 0.005), 0))
def rear_sight(g, y, z, h, fin='steel'):
    """folding diopter on a rail whose top is z; h = line of sight"""
    g.add(fin, sil([(y - 0.013, z - 0.004), (y + 0.013, z - 0.004), (y + 0.013, z + 0.003, 0.002), (y + 0.006, z + 0.007, 0.002), (y - 0.013, z + 0.006, 0.002)], 0.024, 0.0012))
    g.add(fin, sil([(y - 0.0025, z + 0.003), (y + 0.0025, z + 0.003), (y + 0.0020, h - 0.0062), (y - 0.0020, h - 0.0062)], 0.0085, 0.0008), ring(y, h, 0.0082, 0.0026, 0.0045)) # thin ring on a stem: it must not hide the view
    g.add('steel', knob((0.012, y, z + 0.0015), 0.005, 0.006, grip=10))
def front_sight(g, y, z, h, fin='steel'):
    g.add(fin, sil([(y - 0.012, z - 0.004), (y + 0.012, z - 0.004), (y + 0.012, z + 0.004, 0.002), (y - 0.012, z + 0.007, 0.002)], 0.024, 0.0012))
    g.add('steel', tube((0, y, z + 0.004), (0, y, h - 0.004), 0.0022, 12), tube((0, y, h - 0.004), (0, y, h), 0.0010, 10))
    g.add(fin, *sides(lambda s: sil([(y - 0.006, z + 0.004), (y + 0.006, z + 0.004), (y + 0.004, h + 0.005, 0.003), (y - 0.004, h + 0.005, 0.003)], 0.0024, 0.0006, x=s * 0.0088)))
def flash_hider(g, y, l=0.045, r=0.0112, fin='steel', n=5):
    o = lathe([(y, r * 0.86), (y + 0.004, r), (y + l - 0.002, r), (y + l, r * 0.9), (y + l, r * 0.55), (y + 0.012, r * 0.5)], seg=40)
    g.add(fin, cut(o, *[roll(slot(y + l * 0.62, 0, l * 0.5, 0.0036, 0.05, x=0.029), 360 / n * k + 90) for k in range(n)]))
def brake(g, y, l, w, h, fin='steel', n=3, bore=0.0085):
    """muzzle brake with side ports swept to the rear"""
    o = bar(octo(w, h, min(w, h) * 0.26), y, y + l, 0.0015); p = l / (n + 0.6)
    g.add(fin, cut(o, lathe([(y + 0.01, bore), (y + l + 0.01, bore)], seg=24), *[sil([(y + p * (k + 0.45), -h * 0.27, 0.002), (y + p * (k + 1.0), -h * 0.27, 0.002), (y + p * (k + 0.85), h * 0.27, 0.002), (y + p * (k + 0.30), h * 0.27, 0.002)], w * 2, 0) for k in range(n)]))
    g.add(fin, lathe([(y - 0.012, w * 0.36), (y + 0.001, w * 0.42)]))
def box_mag(g, y, z, l, hd, hw, tilt=0, curve=0, fin='polymer', ribs=5, part='mag', base=None):
    """magazine leaving the well at (y, z): length l, half depth hd, half width hw, tilt of the top and total curve in degrees"""
    S, n = [], 14; a = tilt; p = [y, z + 0.035]; st = (l + 0.035) / n; rib = lambda k: 1 if k < 4 or k > n - 2 else (0.93 if (k - 4) % 2 else 1.0)
    for k in range(n + 1):
        S.append((p[0], p[1], hw * (rib(k) if ribs else 1), hd * (0.985 if k % 2 and ribs else 1), a, 7)); a += curve / n
        r = math.radians(a); p = [p[0] + math.sin(r) * st, p[1] - math.cos(r) * st]
    g.add(fin, loft(S, 40, 3), part=part); q = S[-1]; r = math.radians(q[4]); d = (math.sin(r), -math.cos(r))
    e = lambda t, w, h: (q[0] + d[0] * t, q[1] + d[1] * t, hw * w, hd * h, q[4], 6)
    g.add(base or fin, loft([e(-0.006, 1.02, 1.03), e(-0.005, 1.12, 1.09), e(0.006, 1.12, 1.10), e(0.009, 1.0, 1.02)], 40, 2), part=part)
    # spine and front seams
    g.add(fin, loft([(s[0] + math.cos(math.radians(s[4])) * hd * 0.93, s[1] + math.sin(math.radians(s[4])) * hd * 0.93, hw * 0.55, 0.0024, s[4], 4) for s in S[4:]], 12, 2), part=part)
    return q
def scope(g, y, z, l=0.30, tube_r=0.0150, obj=0.0275, eye=0.0215, mount=None, fin='polymer', part='scope'):
    """telescopic sight, middle at y, axis at z; mount: height of the rail top it sits on"""
    a, b = y - l / 2, y + l / 2
    g.add(fin, lathe([(a + 0.004, eye * 0.80), (a, eye * 0.86), (a, eye * 0.97), (a + 0.003, eye), (a + 0.026, eye), (a + 0.028, eye * 0.93), (a + 0.044, eye * 0.93), (a + 0.046, eye * 0.985), (a + 0.060, eye * 0.985), (a + 0.078, tube_r),
        (b - 0.110, tube_r), (b - 0.064, obj * 0.96), (b - 0.040, obj), (b - 0.002, obj), (b, obj * 0.97), (b, obj * 0.88), (b - 0.016, obj * 0.86)], seg=56), part=part)
    g.add('glass', lathe([(b - 0.0155, obj * 0.875), (b - 0.013, obj * 0.5), (b - 0.0122, 0)], seg=40), lathe([(a + 0.0035, eye * 0.82), (a + 0.0025, eye * 0.4), (a + 0.002, 0)], seg=40), part=part)
    g.add('steel', *[ring(yy, 0, r, 0.0006, 0.0014, seg=48) for yy, r in ((b - 0.008, obj * 1.012), (a + 0.0465, eye * 1.0))], part=part)
    g.add(fin, lathe([(a + 0.047, eye * 1.03), (a + 0.059, eye * 1.03)], seg=48), part=part) # magnification ring
    c = y - 0.008; g.add(fin, bar(sym([(0.0135, 0.0165, 0.005), (0.0185, 0.006, 0.004), (0.0185, -0.008, 0.005), (0.012, -0.0175, 0.004)]), c - 0.018, c + 0.018, 0.003, 3), part=part)
    for at, ax, h in (((0, c, 0.015), 'z', 0.026), ((0.017, c, 0), 'x', 0.021), ((-0.017, c, 0), 'x', -0.016)):
        k = 1 if h > 0 else -1; q = [*at]; g.add(fin, knob(q, 0.0105, h * 0.42, ax), part=part); q[2 if ax == 'z' else 0] += h * 0.40; g.add(fin, knob(q, 0.0125, h * 0.6, ax, grip=18, seg=72), part=part)
        q[2 if ax == 'z' else 0] += h * 0.6; g.add('steel', knob(q, 0.0035, 0.0012 * k, ax), part=part)
    for o in g.parts[part]:
        if not o.get('up'): o.data.transform(Matrix.Translation((0, 0, z))); o['up'] = 1
    if mount is not None:
        for yy in (y - l * 0.17, y + l * 0.13):
            m = bar(sym([(0.0125, mount - 0.004, 0.001), (0.0125, mount + 0.006, 0.002), (0.0085, mount + 0.011, 0.003), (tube_r + 0.0045, z - 0.004, 0.004), (tube_r + 0.0045, z + 0.006, 0.005), (0.009, z + tube_r + 0.0038, 0.005)]), yy - 0.010, yy + 0.010, 0.0012)
            g.add('alu', m, part=part)
            for s in (-1, 1): g.add('steel', *[knob((s * (tube_r + 0.0015), yy + d, z + 0.006), 0.0022, 0.0062, 'z', seg=14) for d in (-0.0055, 0.0055)], part=part)
            g.add('steel', knob((0.012, yy, mount), 0.0048, 0.006, seg=6), part=part)
def bipod(g, y, z, l=0.20, fin='steel', spread=0.017):
    """folded forward along the barrel"""
    g.add(fin, bar(octo(0.034, 0.018, 0.005, z), y - 0.014, y + 0.014, 0.0015), knob((-0.024, y, z), 0.006, 0.048))
    for s in (-1, 1):
        a, b = Vector((s * spread, y, z - 0.004)), Vector((s * (spread + 0.004), y + l, z - 0.014)); m = a.lerp(b, 0.55)
        g.add(fin, tube(a, m, 0.0058, 18), tube(a.lerp(b, 0.5), b, 0.0044, 18)); g.add('alu', tube(a.lerp(b, 0.50), a.lerp(b, 0.57), 0.0074, 18)); g.add('rubber', tube(a.lerp(b, 0.97), a.lerp(b, 1.07), 0.0072, 18))
def handguard(g, y0, y1, w, h, z=0, fin='alu', c=0.010, slots=4, bore=None, rows=(0,), low=True, sl=0.030):
    """free-floating tube with lightening slots; the barrel shows through"""
    o = bar(octo(w, h, c, z), y0, y1, 0.0016); b = min(w, h) / 2 - 0.0036 if bore is None else bore; L = row(y0 + 0.028, y1 - 0.028, slots); K = [lathe([(y0 - 0.01, b), (y1 + 0.01, b)], z=z, seg=36)]
    for q in rows: K += [slot(y, z + q, sl, 0.0072) for y in L]
    if low: K += [roll(slot(y, z, sl, 0.0072, 0.05, x=-0.030), -90, z) for y in L]
    for s in (-1, 1): K += [roll(slot(y + sl * 0.62, z, sl * 0.55, 0.005, 0.05, x=0.034), s * 45 + (180 if s < 0 else 0), z) for y in L[:-1]]
    g.add(fin, cut(o, K))
def port(o, y, z, l, h, w):
    """ejection port cut in the right side"""
    return cut(o, sil([(y - l / 2, z - h / 2, 0.002), (y + l / 2, z - h / 2, 0.002), (y + l / 2, z + h / 2, 0.002), (y - l / 2, z + h / 2, 0.002)], 0.020, 0, x=w / 2 + 0.002))

# ---------------------------------------------------------------- assault rifles
def faucon():
    """F-9 Faucon: 5.56 bullpup, magazine behind the grip, olive shell on a dark lower"""
    g = Gun()
    shell = sil([(-0.332, 0.036, 0.016), (-0.342, -0.020, 0.02), (-0.336, -0.082, 0.012), (-0.300, -0.090, 0.018), (-0.225, -0.056, 0.03), (-0.135, -0.040, 0.02), (0.110, -0.030, 0.02), (0.165, -0.022, 0.02), (0.175, 0.026, 0.008), (0.05, 0.034, 0.02), (-0.16, 0.036, 0.03)], 0.050, 0.010, 4)
    port(shell, -0.085, 0.012, 0.062, 0.020, 0.050); shell = cut(shell, *sides(lambda s: sil([(-0.300, 0.018, 0.006), (-0.190, 0.018, 0.006), (-0.205, -0.024, 0.008), (-0.290, -0.048, 0.010)], 0.006, 0, x=s * 0.0262)), *sides(lambda s: sil([(-0.030, -0.004, 0.005), (0.130, -0.002, 0.005), (0.142, -0.013, 0.004), (-0.022, -0.017, 0.005)], 0.004, 0, x=s * 0.0258)))
    g.add('od', shell); g.add('steel', sil([(-0.114, 0.003), (-0.056, 0.003), (-0.056, 0.021), (-0.114, 0.021)], 0.004, 0.0006, x=0.0175))
    g.add('polymer', sil([(-0.128, -0.030, 0.006), (-0.022, -0.026, 0.006), (0.150, -0.022, 0.008), (0.140, -0.046, 0.012), (0.050, -0.054, 0.010), (-0.020, -0.066, 0.008), (-0.030, -0.078, 0.004), (-0.122, -0.084, 0.004), (-0.134, -0.060, 0.01)], 0.044, 0.006, 3))
    g.add('rubber', loft([(-0.345, 0.030, 0.0195, 0.0075, 0, 4), (-0.350, -0.020, 0.0225, 0.0085, 3, 4), (-0.345, -0.084, 0.0195, 0.0075, 6, 4)], 28)); g.add('polymer', sil([(-0.310, 0.032, 0.004), (-0.170, 0.032, 0.004), (-0.180, 0.046, 0.008), (-0.300, 0.046, 0.008)], 0.034, 0.006, 3))
    pistol_grip(g, 0.075, -0.052); trigger(g, 0.116, -0.046, l=0.066, d=0.034)
    hg = bar(octo(0.050, 0.058, 0.014, -0.004), 0.166, 0.345, 0.003, 3); L = row(0.198, 0.312, 4)
    g.add('od', cut(hg, lathe([(0.15, 0.0185), (0.36, 0.0185)], seg=32), *[turn(slot(y, 0.004, 0.030, 0.0085), 60, y, 0.004) for y in L], *[turn(slot(y + 0.004, -0.017, 0.022, 0.0070), 60, y + 0.004, -0.017) for y in L]))
    g.add('polymer', bar(octo(0.044, 0.014, 0.004, -0.034), 0.186, 0.325, 0.003, 3)); rail(g, -0.100, 0.340, 0.030)
    g.add('steel', lathe([(0.10, 0.0100), (0.352, 0.0100), (0.354, 0.0088), (0.420, 0.0088)]), ring(0.352, 0, 0.0150, 0.007, 0.010)); g.add('park', knob((0, 0.360, 0.0135), 0.0056, 0.004, 'y')); flash_hider(g, 0.418, 0.046)
    g.add('steel', tube((0, 0.20, 0.0135), (0, 0.362, 0.0135), 0.0046, 16))
    rear_sight(g, 0.020, 0.0385, 0.062); front_sight(g, 0.322, 0.0385, 0.062); selector(g, 0.030, -0.030, 0.045, -8, 0.018); pins(g, [(-0.150, -0.034), (0.128, -0.034), (-0.255, -0.052)], 0.0465)
    g.add('steel', bar(octo(0.012, 0.010, 0.003, 0.020), 0.205, 0.235, 0.001), part='charger'); c = knob((-0.004, 0.221, 0.020), 0.0055, -0.034, grip=12); g.add('polymer', c, part='charger')
    box_mag(g, -0.077, -0.074, 0.112, 0.031, 0.0118, tilt=4, curve=15, fin='graphite'); return g.done('faucon')
def mistral():
    """MK-6 Mistral: 7.62 battle rifle, one-piece sand receiver, straight 20-round magazine, folding stock"""
    g = Gun()
    up = bar(sym([(0.0110, 0.033, 0.003), (0.0215, 0.022, 0.005), (0.0225, -0.012, 0.003), (0.0190, -0.021, 0.004)]), -0.165, 0.330, 0.0016); L = row(0.105, 0.300, 5)
    port(up, -0.018, 0.004, 0.066, 0.018, 0.045); cut(up, lathe([(0.075, 0.0165), (0.34, 0.0165)], seg=32), *[slot(y, 0.000, 0.034, 0.0085) for y in L], *[slot(y + 0.0, 0.0185, 0.026, 0.0045) for y in L], sil([(-0.150, 0.010, 0.002), (-0.060, 0.010, 0.002), (-0.060, 0.014, 0.002), (-0.150, 0.014, 0.002)], 0.003, 0, x=-0.0222), slot(0.045, 0.012, 0.075, 0.006, 0.01, x=-0.022))
    g.add('fde', up); g.add('steel', sil([(-0.049, -0.004), (0.013, -0.004), (0.013, 0.012), (-0.049, 0.012)], 0.004, 0.0006, x=0.0170)); rail(g, -0.160, 0.328, 0.0315, 'fde')
    g.add('fde', bar(sym([(0.0185, -0.018, 0.002), (0.0175, -0.031, 0.005)]), 0.080, 0.300, 0.002));
    low = sil([(-0.172, -0.016, 0.004), (0.078, -0.016, 0.003), (0.076, -0.058, 0.006), (0.066, -0.076, 0.004), (-0.026, -0.080, 0.004), (-0.036, -0.056, 0.010), (-0.060, -0.048, 0.010), (-0.118, -0.046, 0.012), (-0.168, -0.040, 0.012)], 0.040, 0.005, 3)
    g.add('tan', cut(low, *sides(lambda s: sil([(-0.020, -0.028, 0.004), (0.064, -0.028, 0.004), (0.060, -0.064, 0.006), (-0.014, -0.068, 0.006)], 0.005, 0, x=s * 0.0212))))
    pistol_grip(g, -0.158, -0.054, 'polymer'); trigger(g, -0.116, -0.046, 'tan', 0.082, 0.034); selector(g, -0.118, -0.030, 0.041, 24); pins(g, [(-0.150, -0.026), (0.070, -0.022), (-0.052, -0.034)], 0.0410)
    # stock: hinge, body with a cheek piece that slides on two rods
    g.add('polymer', bar(octo(0.036, 0.052, 0.008, -0.004), -0.188, -0.164, 0.002)); g.add('steel', knob((0.0165, -0.182, -0.020), 0.006, 0.006, 'z'), tube((-0.019, -0.177, -0.026), (-0.019, -0.177, 0.018), 0.0052, 16))
    st = sil([(-0.186, 0.020, 0.006), (-0.186, -0.030, 0.006), (-0.235, -0.036, 0.02), (-0.330, -0.082, 0.014), (-0.372, -0.090, 0.008), (-0.380, 0.012, 0.010), (-0.300, 0.018, 0.02)], 0.034, 0.007, 4)
    g.add('tan', cut(st, sil([(-0.232, -0.012, 0.007), (-0.345, -0.018, 0.010), (-0.345, -0.064, 0.012), (-0.262, -0.030, 0.012)], 0.08, 0), sil([(-0.205, 0.004, 0.003), (-0.350, 0.002, 0.003), (-0.350, -0.003, 0.002), (-0.205, -0.002, 0.002)], 0.08, 0)))
    g.add('polymer', loft([(-0.222, 0.018, 0.0155, 0.0085, 90, 3), (-0.232, 0.021, 0.0165, 0.0125, 90, 3), (-0.330, 0.021, 0.0165, 0.0125, 90, 3), (-0.340, 0.018, 0.0155, 0.0085, 90, 3)], 28)); g.add('rubber', loft([(-0.384, 0.014, 0.0165, 0.0085, 0, 4), (-0.390, -0.036, 0.0185, 0.0095, -2, 4), (-0.382, -0.092, 0.0165, 0.0085, -4, 4)], 28))
    g.add('steel', lathe([(0.07, 0.0118), (0.335, 0.0118), (0.337, 0.0098), (0.470, 0.0095)]), tube((0, 0.10, 0.0195), (0, 0.362, 0.0195), 0.0050, 18)); g.add('park', bar(octo(0.024, 0.046, 0.007, 0.008), 0.338, 0.372, 0.002)); brake(g, 0.466, 0.066, 0.027, 0.027, n=3)
    rear_sight(g, -0.135, 0.040, 0.064); front_sight(g, 0.305, 0.040, 0.064)
    g.add('steel', bar(octo(0.010, 0.010, 0.002, 0.012), 0.040, 0.060, 0.001), part='charger'); [q.data.transform(Matrix.Translation((-0.018, 0, 0))) for q in g.parts['charger']]; g.add('polymer', knob((-0.020, 0.050, 0.012), 0.0062, -0.026, grip=12), part='charger')
    box_mag(g, 0.022, -0.074, 0.098, 0.040, 0.0135, tilt=3, curve=5, fin='graphite', ribs=5); return g.done('mistral')

# ---------------------------------------------------------------- submachine guns
def guepard():
    """Guépard: 9 mm, round receiver, slim handguard, curved magazine, drum sight"""
    g = Gun()
    rc = lathe([(-0.182, 0.0185), (-0.180, 0.0195), (0.118, 0.0195), (0.120, 0.0185)], z=0.004, seg=48); port(rc, 0.010, 0.010, 0.050, 0.017, 0.038); g.add('park', rc)
    g.add('steel', lathe([(-0.02, 0.0150), (0.04, 0.0150)], z=0.004, seg=28)); g.add('park', bar(sym([(0.0135, 0.016, 0.002), (0.0145, -0.018, 0.002)]), -0.180, 0.112, 0.0012), lathe([(0.085, 0.0098), (0.264, 0.0098), (0.268, 0.0080)], z=0.0285, seg=32))
    [g.add('park', sil([(y - 0.030, z - 0.0016, 0.0015), (y + 0.030, z - 0.0016, 0.0015), (y + 0.030, z + 0.0016, 0.0015), (y - 0.030, z + 0.0016, 0.0015)], 0.0405, 0.0006)) for y, z in ((-0.125, 0.002), (-0.125, 0.010), (0.080, 0.002))]
    g.add('polymer', sil([(-0.176, -0.014, 0.004), (0.036, -0.014, 0.003), (0.034, -0.032, 0.006), (-0.040, -0.040, 0.010), (-0.112, -0.040, 0.012), (-0.172, -0.034, 0.010)], 0.034, 0.005, 3)); g.add('park', sil([(0.030, -0.012), (0.098, -0.012), (0.094, -0.052, 0.003), (0.034, -0.055, 0.003)], 0.0300, 0.003, 3))
    pistol_grip(g, -0.152, -0.050); trigger(g, -0.108, -0.040, l=0.076, d=0.034); selector(g, -0.112, -0.024, 0.0345, 26); g.add('steel', ribbon([(0.034, -0.040), (0.035, -0.056), (0.040, -0.067)], 0.014, 0.004))
    hg = loft([(0.112, -0.004, 0.0190, 0.0200, 90, 3.0), (0.122, -0.005, 0.0215, 0.0235, 90, 3.0), (0.170, -0.006, 0.0215, 0.0240, 90, 3.0), (0.232, -0.004, 0.0210, 0.0215, 90, 3.0), (0.244, -0.002, 0.0180, 0.0180, 90, 3.0)], 40)
    g.add('polymer', cut(hg, *[slot(y, z, 0.105, 0.0042, 0.006, x=s * 0.0225) for s in (-1, 1) for y, z in ((0.178, 0.004), (0.178, -0.004), (0.178, -0.012))]))
    g.add('steel', lathe([(0.10, 0.0085), (0.305, 0.0080), (0.307, 0.0095), (0.313, 0.0095), (0.315, 0.0078), (0.340, 0.0078), (0.342, 0.0064), (0.342, 0.0045), (0.33, 0.0043)])); [g.add('steel', ring(y, 0, 0.0092, 0.003, 0.004)) for y in (0.322, 0.332)]
    # front sight in its ring, drum rear sight
    zs = 0.052; g.add('park', sil([(0.246, -0.012, 0.004), (0.272, -0.010, 0.004), (0.268, 0.042, 0.003), (0.254, 0.042, 0.003)], 0.016, 0.003, 3), ring(0.2615, zs, 0.0150, 0.0026, 0.011)); g.add('steel', tube((0, 0.2615, 0.038), (0, 0.2615, zs), 0.0011, 10))
    g.add('park', sil([(-0.150, 0.020), (-0.108, 0.020), (-0.112, 0.032, 0.003), (-0.146, 0.032, 0.003)], 0.018, 0.002)); d = lathe([(-0.0095, 0.0105), (-0.0080, 0.0118), (0.0080, 0.0118), (0.0095, 0.0105)], seg=48); d.data.transform(Matrix.Translation((0, -0.130, 0.0425)) @ Matrix.Rotation(math.radians(90), 4, 'X'))
    g.add('steel', d, ring(-0.130, zs + 0.002, 0.0066, 0.0024, 0.006)); g.add('park', *sides(lambda s: sil([(-0.140, 0.026), (-0.120, 0.026), (-0.122, 0.056, 0.004), (-0.138, 0.056, 0.004)], 0.0026, 0.0006, x=s * 0.0135)))
    # stock on two struts
    g.add('park', bar(octo(0.036, 0.058, 0.007, -0.006), -0.196, -0.178, 0.002)); g.add('steel', *sides(lambda s: loft([(-0.180, 0.006, 0.0028, 0.0060, 90, 5), (-0.330, 0.006, 0.0028, 0.0060, 90, 5)], 16, 2)))
    for s, o in zip((-1, 1), g.parts['body'][-2:]): o.data.transform(Matrix.Translation((s * 0.0185, 0, 0)))
    g.add('polymer', cut(loft([(-0.322, 0.030, 0.0200, 0.0100, 0, 4), (-0.326, 0.010, 0.0225, 0.0120, 0, 4), (-0.328, -0.040, 0.0190, 0.0110, 0, 4), (-0.324, -0.078, 0.0160, 0.0085, 0, 4)], 32), slot(-0.318, -0.035, 0.012, 0.050))); g.add('rubber', loft([(-0.336, 0.030, 0.0195, 0.0055, 0, 4), (-0.341, -0.022, 0.0205, 0.0065, 0, 4), (-0.336, -0.080, 0.0155, 0.0055, 0, 4)], 28))
    pins(g, [(-0.158, -0.022), (-0.060, -0.022), (0.040, -0.020)], 0.0355, 0.0036)
    g.add('steel', sil([(0.206, 0.024, 0.002), (0.222, 0.024, 0.002), (0.222, 0.033, 0.002), (0.206, 0.033, 0.002)], 0.012, 0.001, x=-0.012), knob((-0.014, 0.214, 0.0285), 0.0060, -0.026, grip=10), part='charger')
    box_mag(g, 0.064, -0.048, 0.142, 0.0205, 0.0115, tilt=2, curve=24, fin='steel', ribs=0); return g.done('guepard')
def rafale():
    """Rafale 57: compact, 50-round magazine lying on top of the receiver, thumbhole body"""
    g = Gun()
    b = sil([(-0.238, 0.028, 0.012), (-0.246, -0.030, 0.02), (-0.234, -0.108, 0.014), (-0.190, -0.112, 0.014), (-0.150, -0.080, 0.03), (-0.100, -0.092, 0.014), (-0.060, -0.142, 0.016), (-0.022, -0.146, 0.016), (-0.004, -0.112, 0.016), (0.030, -0.106, 0.012), (0.064, -0.122, 0.014), (0.100, -0.112, 0.018), (0.108, -0.060, 0.022), (0.146, -0.034, 0.018), (0.158, 0.012, 0.012), (0.130, 0.034, 0.010)], 0.050, 0.012, 5)
    hole = lambda pts: sil(pts, 0.2, 0)
    b = cut(b, hole([(-0.128, -0.042, 0.018), (-0.064, -0.036, 0.016), (-0.074, -0.084, 0.012), (-0.112, -0.074, 0.014)]), hole([(-0.014, -0.040, 0.014), (0.066, -0.036, 0.016), (0.070, -0.088, 0.016), (0.018, -0.084, 0.012), (-0.004, -0.094, 0.010)]), *sides(lambda s: sil([(-0.222, 0.014, 0.006), (-0.140, 0.014, 0.006), (-0.150, -0.030, 0.010), (-0.214, -0.076, 0.012)], 0.005, 0, x=s * 0.0262)))
    g.add('graphite', b); g.add('polymer', *sides(lambda s: sil([(-0.098, 0.022, 0.005), (0.120, 0.022, 0.006), (0.128, -0.016, 0.010), (-0.052, -0.022, 0.012)], 0.004, 0.0015, x=s * 0.0252)))
    for i in range(5): g.add('rubber', loft([(-0.012 - i * 0.0045, -0.060 - i * 0.015, 0.0165, 0.0040, -16, 2.5), (-0.014 - i * 0.0045, -0.067 - i * 0.015, 0.0165, 0.0040, -16, 2.5)], 16, 2), loft([(0.0985 + i * 0.0006, -0.066 - i * 0.0085, 0.0165, 0.0036, 0, 2.5), (0.0985 + i * 0.0006, -0.070 - i * 0.0085, 0.0165, 0.0036, 0, 2.5)], 16, 2))
    g.add('steel', ribbon([(0.018, -0.036), (0.014, -0.046), (0.016, -0.056), (0.026, -0.066)], 0.0075, 0.0045, 3)); g.add('rubber', loft([(-0.248, 0.024, 0.0200, 0.0055, 0, 4), (-0.255, -0.036, 0.0225, 0.0065, 2, 4), (-0.244, -0.108, 0.0195, 0.0055, 6, 4)], 28))
    g.add('park', sil([(-0.200, 0.026, 0.003), (0.150, 0.026, 0.004), (0.142, 0.044, 0.006), (0.118, 0.050, 0.004), (0.112, 0.038, 0.002), (-0.186, 0.038, 0.002)], 0.042, 0.003, 3)); g.add('steel', lathe([(0.12, 0.0090), (0.196, 0.0085), (0.198, 0.0072), (0.206, 0.0072)])); flash_hider(g, 0.204, 0.040, 0.0105, n=6)
    # sight tower ahead of the magazine: two uprights, ring sight with a glass, side rails
    zs = 0.090; t = sil([(0.018, 0.034), (0.128, 0.034), (0.112, 0.072, 0.008), (0.096, 0.078, 0.004), (0.034, 0.078, 0.004), (0.026, 0.070, 0.006)], 0.050, 0.003, 3); g.add('park', cut(t, bar([(-0.0195, 0.02), (0.0195, 0.02), (0.0195, 0.066, 0.005), (-0.0195, 0.066, 0.005)], 0, 0.2, 0), *[slot(y, 0.056, 0.020, 0.010) for y in (0.046, 0.074)]))
    o = lathe([(0.030, 0.0150), (0.028, 0.0172), (0.034, 0.0180), (0.094, 0.0180), (0.100, 0.0172), (0.098, 0.0150), (0.030, 0.0150)], z=zs, seg=48); g.add('polymer', o); g.add('park', sil([(0.040, 0.074), (0.090, 0.074), (0.086, 0.082), (0.044, 0.082)], 0.020, 0.001)); g.add('steel', knob((0.0165, 0.064, zs), 0.0068, 0.0075, grip=14, seg=56), knob((0, 0.064, zs + 0.0165), 0.0060, 0.006, 'z', grip=14, seg=56))
    for s in (-1, 1): r0 = len(g.parts['body']); rail(g, 0.040, 0.100, 0); [q.data.transform(Matrix.Translation((s * 0.0235, 0, 0.056)) @ Matrix.Rotation(s * math.pi / 2, 4, 'Y') @ Matrix.Scale(0.8, 4, (1, 0, 0))) for q in g.parts['body'][r0:]]
    pins(g, [(-0.170, 0.006), (0.090, 0.006), (-0.085, 0.004), (-0.215, -0.092)], 0.0505, 0.0036); g.add('steel', *sides(lambda s: knob((s * 0.020, 0.122, 0.034), 0.0062, s * 0.014, grip=10)), part='charger')
    # magazine: smoked body, rounds showing through as a row of brass, round feed end
    m = loft([(-0.184, 0.052, 0.0170, 0.0125, 90, 6), (-0.178, 0.052, 0.0185, 0.0135, 90, 6), (0.004, 0.052, 0.0185, 0.0135, 90, 6), (0.010, 0.052, 0.0175, 0.0128, 90, 6)], 40, 3); g.add('smoke', m, part='mag'); d = lathe([(-0.0165, 0.0165), (-0.0150, 0.0182), (0.0100, 0.0182), (0.0115, 0.0165)], seg=48); d.data.transform(Matrix.Translation((0, -0.008, 0.050)) @ Matrix.Rotation(math.radians(90), 4, 'X')); g.add('smoke', d, part='mag')
    for k in range(17): y = -0.171 + k * 0.0092; g.add('brass', tube((-0.0060, y, 0.0632), (0.0140, y, 0.0632), 0.0037, 12), tube((-0.0060, y, 0.0632), (-0.0135, y, 0.0632), 0.0024, 10, 0.0012), part='mag')
    g.add('smoke', *[bar(octo(0.0385, 0.0285, 0.003, 0.052), y - 0.002, y + 0.002, 0.0008) for y in (-0.176, -0.120, -0.064)], part='mag'); return g.done('rafale')

# ---------------------------------------------------------------- precision rifles
def orage():
    """DM-10 Orage: semi-automatic 7.62 marksman rifle, bronze receiver, long slotted handguard, adjustable stock"""
    g = Gun()
    up = bar(sym([(0.0105, 0.031, 0.003), (0.0185, 0.020, 0.006), (0.0195, -0.014, 0.002)]), -0.140, 0.092, 0.0016); port(up, -0.012, 0.004, 0.064, 0.018, 0.039); g.add('bronze', up); g.add('steel', sil([(-0.043, -0.004), (0.019, -0.004), (0.019, 0.012), (-0.043, 0.012)], 0.004, 0.0006, x=0.0145)); g.add('bronze', sil([(-0.066, 0.002, 0.003), (-0.048, -0.004, 0.003), (-0.048, 0.014, 0.003)], 0.008, 0.001, x=0.0200), knob((0.018, -0.078, 0.004), 0.0062, 0.009))
    low = sil([(-0.142, -0.010, 0.003), (0.090, -0.010, 0.003), (0.086, -0.030, 0.006), (0.072, -0.050, 0.004), (0.070, -0.074, 0.003), (-0.028, -0.080, 0.003), (-0.036, -0.054, 0.008), (-0.060, -0.044, 0.010), (-0.120, -0.044, 0.010), (-0.150, -0.036, 0.008)], 0.036, 0.004, 3); g.add('bronze', cut(low, *sides(lambda s: sil([(-0.018, -0.030, 0.004), (0.058, -0.030, 0.004), (0.056, -0.064, 0.005), (-0.014, -0.069, 0.005)], 0.004, 0, x=s * 0.0190))))
    handguard(g, 0.093, 0.410, 0.044, 0.050, 0.002, 'bronze', 0.011, 6, rows=(0,), sl=0.034); rail(g, -0.136, 0.405, 0.0275, 'alu')
    g.add('steel', lathe([(0.08, 0.0115), (0.300, 0.0115), (0.302, 0.0100), (0.560, 0.0095)])); brake(g, 0.556, 0.060, 0.025, 0.025, n=4)
    pistol_grip(g, -0.128, -0.052, 'polymer'); trigger(g, -0.088, -0.044, 'bronze', 0.058, 0.032); selector(g, -0.092, -0.026, 0.0365, 28); pins(g, [(-0.122, -0.022), (0.078, -0.020), (-0.052, -0.030), (-0.072, -0.030)], 0.0370); g.add('steel', sil([(-0.034, -0.020, 0.002), (-0.026, -0.020, 0.002), (-0.026, -0.044, 0.002), (-0.034, -0.044, 0.002)], 0.004, 0.001, x=-0.0195))
    # buffer tube and precision stock (cheek and butt plate wheels)
    g.add('alu', lathe([(-0.300, 0.0145), (-0.148, 0.0145), (-0.146, 0.0175), (-0.138, 0.0175)], z=-0.006, seg=36)); st = sil([(-0.186, 0.014, 0.008), (-0.186, -0.026, 0.006), (-0.260, -0.034, 0.02), (-0.318, -0.094, 0.012), (-0.370, -0.098, 0.006), (-0.370, 0.012, 0.008)], 0.036, 0.007, 4)
    g.add('polymer', cut(st, sil([(-0.255, -0.030, 0.010), (-0.345, -0.030, 0.008), (-0.345, -0.076, 0.010), (-0.312, -0.074, 0.012)], 0.1, 0), *sides(lambda s: sil([(-0.200, 0.004, 0.004), (-0.352, 0.004, 0.004), (-0.352, -0.016, 0.004), (-0.200, -0.016, 0.004)], 0.004, 0, x=s * 0.0188))))
    g.add('polymer', loft([(-0.206, 0.020, 0.0150, 0.0080, 90, 3), (-0.216, 0.026, 0.0165, 0.0110, 90, 3), (-0.336, 0.026, 0.0165, 0.0110, 90, 3), (-0.346, 0.020, 0.0150, 0.0080, 90, 3)], 28)); g.add('steel', tube((0, -0.24, 0.0), (0, -0.24, 0.022), 0.0040, 12), tube((0, -0.31, 0.0), (0, -0.31, 0.022), 0.0040, 12), knob((0.016, -0.275, -0.006), 0.0105, 0.007, grip=16, seg=64), tube((0, -0.36, -0.018), (0, -0.392, -0.018), 0.0042, 12), tube((0, -0.36, -0.070), (0, -0.392, -0.070), 0.0042, 12)); g.add('alu', knob((0.006, -0.379, -0.018), 0.0095, 0.007, grip=16, seg=64))
    g.add('rubber', loft([(-0.394, 0.018, 0.0170, 0.0085, 0, 4), (-0.399, -0.040, 0.0190, 0.0095, 0, 4), (-0.394, -0.104, 0.0170, 0.0085, 0, 4)], 28)); bipod(g, 0.372, -0.036, 0.165)
    scope(g, -0.020, 0.0735, 0.285, 0.0150, 0.0265, 0.0215, 0.036); g.add('steel', bar([(-0.019, 0.0205, 0.002), (0.019, 0.0205, 0.002), (0.019, 0.0275, 0.002), (-0.019, 0.0275, 0.002)], -0.152, -0.139, 0.001), part='charger')
    box_mag(g, 0.021, -0.072, 0.100, 0.0385, 0.0130, tilt=3, curve=6, fin='graphite'); return g.done('orage')
def colosse():
    """SR-12 Colosse: .50 bolt action, fluted barrel, big brake, skeleton chassis"""
    g = Gun()
    rc = lathe([(-0.205, 0.0185), (-0.202, 0.0200), (0.110, 0.0205), (0.128, 0.0205), (0.130, 0.0190)], z=0, seg=48); port(rc, -0.020, 0.006, 0.105, 0.024, 0.040); g.add('park', rc); g.add('steel', lathe([(-0.19, 0.0135), (0.06, 0.0135)], seg=32), part='bolt'); g.add('steel', lathe([(-0.238, 0.0090), (-0.236, 0.0128), (-0.206, 0.0150), (-0.204, 0.0150)], seg=36), part='bolt')
    bl = lathe([(0.12, 0.0200), (0.170, 0.0195), (0.210, 0.0165), (0.660, 0.0150), (0.664, 0.0140)], seg=64); g.add('steel', cut(bl, *[roll(sil([(0.235, -0.0025, 0.0025), (0.610, -0.0025, 0.0025), (0.610, 0.0025, 0.0025), (0.235, 0.0025, 0.0025)], 0.0075, 0, x=0.0170), 60 * k + 30) for k in range(6)])); brake(g, 0.660, 0.098, 0.046, 0.034, 'park', 3, 0.0095)
    ch = sil([(-0.215, -0.004, 0.004), (0.330, -0.002, 0.006), (0.336, -0.022, 0.008), (0.300, -0.042, 0.012), (0.120, -0.046, 0.010), (0.092, -0.062, 0.006), (-0.052, -0.066, 0.006), (-0.070, -0.046, 0.010), (-0.120, -0.044, 0.012), (-0.215, -0.040, 0.010)], 0.050, 0.008, 4)
    g.add('od', cut(ch, *sides(lambda s: slot(0.215, -0.020, 0.150, 0.014, 0.008, x=s * 0.0255)), *[slot(y, -0.020, 0.030, 0.0085) for y in (0.165, 0.215, 0.265)], *sides(lambda s: sil([(-0.040, -0.026, 0.004), (0.078, -0.026, 0.004), (0.072, -0.052, 0.006), (-0.034, -0.054, 0.006)], 0.004, 0, x=s * 0.0260)))); g.add('alu', bar(sym([(0.0160, -0.040, 0.002), (0.0160, -0.050, 0.002)]), 0.135, 0.300, 0.001))
    pistol_grip(g, -0.198, -0.054, 'polymer', 1.02, 13); trigger(g, -0.152, -0.044, 'park', 0.076, 0.034)
    st = sil([(-0.212, -0.002, 0.004), (-0.212, -0.044, 0.006), (-0.262, -0.044, 0.018), (-0.340, -0.118, 0.014), (-0.430, -0.124, 0.008), (-0.434, 0.012, 0.010), (-0.300, 0.012, 0.02)], 0.042, 0.009, 4); g.add('od', cut(st, sil([(-0.285, -0.028, 0.012), (-0.400, -0.030, 0.010), (-0.400, -0.092, 0.012), (-0.346, -0.090, 0.016)], 0.1, 0)))
    g.add('polymer', loft([(-0.262, 0.012, 0.0165, 0.010, 90, 3), (-0.272, 0.022, 0.0185, 0.0125, 90, 3), (-0.398, 0.022, 0.0185, 0.0125, 90, 3), (-0.408, 0.012, 0.0165, 0.010, 90, 3)], 28)); g.add('rubber', loft([(-0.440, 0.014, 0.0205, 0.0120, 0, 4), (-0.446, -0.050, 0.0230, 0.0135, 0, 4), (-0.440, -0.126, 0.0205, 0.0120, 0, 4)], 32)); g.add('steel', knob((0.019, -0.330, 0.0), 0.0105, 0.007, grip=16, seg=64), tube((0, -0.405, -0.118), (0, -0.405, -0.150), 0.0065, 18)); g.add('rubber', lathe([(0, 0.013), (0.008, 0.013)], seg=28)); g.parts['body'][-1].data.transform(Matrix.Translation((0, -0.405, -0.156)) @ Matrix.Rotation(math.pi / 2, 4, 'X'))
    rail(g, -0.180, 0.125, 0.0185, 'park'); scope(g, -0.045, 0.0690, 0.350, 0.0170, 0.0320, 0.0235, 0.027); bipod(g, 0.312, -0.046, 0.215, spread=0.020); pins(g, [(-0.180, -0.026), (0.100, -0.026), (-0.080, -0.026), (-0.240, -0.022)], 0.0505, 0.0042)
    # bolt handle: root, bent arm, ball
    g.add('steel', lathe([(-0.204, 0.0150), (-0.180, 0.0150)], seg=36), tube((0.010, -0.190, -0.002), (0.040, -0.193, -0.014), 0.0048, 16), tube((0.039, -0.193, -0.0135), (0.050, -0.196, -0.020), 0.0048, 16, 0.006), part='bolt_handle'); b = lathe([(0.0115 * -math.cos(a), max(0, 0.0115 * math.sin(a))) for a in np.linspace(0, math.pi, 13)], seg=28); b.data.transform(Matrix.Translation((0.055, -0.1975, -0.0235))); g.add('polymer', b, part='bolt_handle')
    box_mag(g, 0.020, -0.060, 0.078, 0.052, 0.0170, tilt=0, curve=3, fin='park', ribs=5); return g.done('colosse')

# ---------------------------------------------------------------- heavy
def tonnerre():
    """Tonnerre: semi-automatic 12 gauge, box magazine, vented heat shield"""
    g = Gun()
    up = bar(sym([(0.0120, 0.036, 0.004), (0.0225, 0.024, 0.006), (0.0240, -0.016, 0.003)]), -0.150, 0.115, 0.002); port(up, 0.010, 0.006, 0.080, 0.024, 0.048); g.add('park', up); g.add('steel', sil([(-0.029, -0.005), (0.049, -0.005), (0.049, 0.017), (-0.029, 0.017)], 0.004, 0.0006, x=0.0185))
    low = sil([(-0.152, -0.012, 0.003), (0.112, -0.012, 0.003), (0.108, -0.040, 0.008), (0.082, -0.062, 0.005), (-0.030, -0.070, 0.005), (-0.042, -0.050, 0.010), (-0.120, -0.046, 0.012), (-0.158, -0.036, 0.010)], 0.044, 0.006, 3); g.add('graphite', cut(low, *sides(lambda s: sil([(-0.018, -0.026, 0.005), (0.092, -0.026, 0.005), (0.072, -0.052, 0.006), (-0.014, -0.058, 0.006)], 0.005, 0, x=s * 0.0232))))
    # heat shield with round vents over the barrel, polymer fore-end underneath
    hs = lathe([(0.112, 0.0265), (0.114, 0.0280), (0.352, 0.0280), (0.354, 0.0265)], z=0.004, seg=56); V = [roll(knob((0, y + (0.010 if k % 2 else 0), 0.004), 0.0060, 0.05), -a, 0.004) for k, a in enumerate((-8, 32, 148, 188)) for y in row(0.140, 0.325, 9)]
    g.add('park', cut(hs, lathe([(0.10, 0.0248), (0.36, 0.0248)], z=0.004, seg=48), *V)); g.add('graphite', loft([(0.110, -0.020, 0.0235, 0.018, 90, 3.4), (0.124, -0.024, 0.0265, 0.0215, 90, 3.4), (0.200, -0.026, 0.0255, 0.0215, 90, 3.4), (0.290, -0.024, 0.0260, 0.0205, 90, 3.4), (0.304, -0.018, 0.0225, 0.016, 90, 3.4)], 40)); g.add('rubber', *[loft([(y, -0.034, 0.0245, 0.0150, 90, 3), (y + 0.007, -0.034, 0.0245, 0.0150, 90, 3)], 28, 2) for y in row(0.145, 0.275, 8)])
    g.add('steel', lathe([(0.10, 0.0140), (0.420, 0.0135), (0.422, 0.0135)], z=0.006), tube((0, 0.10, -0.018), (0, 0.372, -0.018), 0.0075, 20)); g.add('park', bar(octo(0.030, 0.056, 0.009, -0.004), 0.352, 0.376, 0.002)); brake(g, 0.416, 0.062, 0.036, 0.036, 'steel', 4, 0.0105); [q.data.transform(Matrix.Translation((0, 0, 0.006))) for q in g.parts['body'][-2:]]
    pistol_grip(g, -0.140, -0.056, 'polymer', 1.02); trigger(g, -0.098, -0.046, 'graphite', 0.064, 0.034); selector(g, -0.106, -0.028, 0.0445, 26); pins(g, [(-0.138, -0.024), (0.098, -0.022), (-0.056, -0.034)], 0.0450, 0.0038)
    g.add('alu', lathe([(-0.290, 0.0150), (-0.156, 0.0150), (-0.154, 0.0185), (-0.148, 0.0185)], z=-0.008, seg=36)); g.add('graphite', cut(sil([(-0.190, 0.012, 0.008), (-0.190, -0.030, 0.006), (-0.262, -0.038, 0.02), (-0.312, -0.098, 0.014), (-0.352, -0.100, 0.008), (-0.358, 0.014, 0.010)], 0.040, 0.008, 4), sil([(-0.268, -0.034, 0.010), (-0.334, -0.030, 0.008), (-0.334, -0.082, 0.010), (-0.312, -0.080, 0.012)], 0.1, 0), *sides(lambda s: slot(-0.262, -0.008, 0.120, 0.010, 0.008, x=s * 0.0205)))); g.add('rubber', loft([(-0.362, 0.014, 0.0190, 0.0110, 0, 4), (-0.368, -0.040, 0.0215, 0.0125, 0, 4), (-0.362, -0.104, 0.0190, 0.0110, 0, 4)], 32))
    rail(g, -0.140, 0.112, 0.0345); rear_sight(g, -0.115, 0.043, 0.064); front_sight(g, 0.335, 0.034, 0.064); g.add('park', bar(octo(0.022, 0.010, 0.003, 0.031), 0.316, 0.354, 0.001))
    g.add('steel', bar(octo(0.012, 0.012, 0.003, 0.014), 0.050, 0.074, 0.001), part='charger'); g.parts['charger'][0].data.transform(Matrix.Translation((0.020, 0, 0))); g.add('polymer', knob((0.024, 0.062, 0.014), 0.0068, 0.026, grip=12), part='charger')
    box_mag(g, 0.025, -0.062, 0.135, 0.0360, 0.0165, tilt=6, curve=10, fin='polymer', ribs=5); return g.done('tonnerre')
def rempart():
    """Rempart: belt-fed machine gun, 75-round box under the receiver, vented jacket, carry handle, bipod"""
    g = Gun()
    rc = sil([(-0.190, 0.022, 0.006), (0.128, 0.022, 0.003), (0.128, -0.040, 0.006), (0.060, -0.050, 0.006), (-0.060, -0.050, 0.010), (-0.190, -0.040, 0.010)], 0.046, 0.004, 3); g.add('park', cut(rc, *sides(lambda s: sil([(-0.170, 0.002, 0.003), (-0.030, 0.002, 0.003), (-0.030, -0.018, 0.003), (-0.170, -0.018, 0.003)], 0.004, 0, x=s * 0.0240)), slot(0.030, -0.024, 0.070, 0.016, 0.02, x=0.026)))
    g.add('park', bar(sym([(0.0150, 0.043, 0.004), (0.0225, 0.034, 0.006), (0.0225, 0.021, 0.001)]), -0.120, 0.118, 0.002), knob((-0.025, -0.114, 0.027), 0.0062, 0.050)); g.add('steel', sil([(-0.128, 0.024, 0.003), (-0.112, 0.024, 0.003), (-0.112, 0.044, 0.004), (-0.128, 0.040, 0.004)], 0.014, 0.0015)); rail(g, -0.095, 0.108, 0.0415)
    # feed tray and belt coming up from the box on the left
    g.add('steel', bar([(-0.044, 0.014, 0.002), (-0.020, 0.014, 0.002), (-0.020, 0.020, 0.002), (-0.044, 0.020, 0.002)], 0.010, 0.080, 0.001))
    for k in range(7):
        a = k / 6; x, z = -0.026 - 0.018 * math.sin(a * math.pi * 0.62), 0.026 - 0.064 * a ** 1.35
        g.add('brass', tube((x, 0.016, z), (x, 0.058, z), 0.0048, 14), tube((x, 0.058, z), (x, 0.064, z), 0.0048, 14, 0.0030)); g.add('steel', tube((x, 0.064, z), (x, 0.076, z), 0.0029, 12, 0.0008), ring(0.030, z, 0.0055, 0.001, 0.010, x=x, seg=16))
    # barrel, vented jacket, gas tube
    g.add('steel', lathe([(0.12, 0.0165), (0.200, 0.0160), (0.202, 0.0125), (0.520, 0.0110)], z=0.004), tube((0, 0.12, -0.022), (0, 0.415, -0.022), 0.0085, 24)); g.add('park', bar(octo(0.030, 0.052, 0.008, -0.008), 0.392, 0.418, 0.002)); hj = bar(sym([(0.0135, 0.034, 0.005), (0.0230, 0.022, 0.006), (0.0230, -0.006, 0.002)]), 0.128, 0.385, 0.0016)
    g.add('park', cut(hj, bar(sym([(0.0115, 0.0315, 0.005), (0.0208, 0.020, 0.006), (0.0208, -0.02)]), 0.12, 0.40, 0), *[turn(slot(y, 0.010, 0.022, 0.0070), 70, y, 0.010) for y in row(0.150, 0.365, 11)], *[slab([(-0.005, y - 0.007, 0.004), (0.005, y - 0.007, 0.004), (0.005, y + 0.007, 0.004), (-0.005, y + 0.007, 0.004)], 0.0, 0.05, 0) for y in row(0.150, 0.365, 11)]))
    g.add('graphite', loft([(0.128, -0.026, 0.0225, 0.016, 90, 3.6), (0.142, -0.030, 0.0255, 0.0200, 90, 3.6), (0.330, -0.030, 0.0250, 0.0190, 90, 3.6), (0.345, -0.024, 0.0215, 0.015, 90, 3.6)], 40)); g.add('rubber', *[loft([(y, -0.040, 0.0238, 0.0125, 90, 3), (y + 0.008, -0.040, 0.0238, 0.0125, 90, 3)], 28, 2) for y in row(0.165, 0.310, 8)])
    flash_hider(g, 0.516, 0.058, 0.0140, n=6); g.parts['body'][-1].data.transform(Matrix.Translation((0, 0, 0.004))); bipod(g, 0.405, -0.034, 0.205, 'park', 0.019)
    # carry handle, folded to the right side of the barrel
    g.add('park', ribbon([(0.150, 0.030), (0.158, 0.050), (0.176, 0.060), (0.190, 0.062)], 0.008, 0.007, x=0.020)); g.add('polymer', loft([(0.182, 0.062, 0.0100, 0.0095, 90, 2.4), (0.192, 0.063, 0.0125, 0.0120, 90, 2.4), (0.280, 0.063, 0.0125, 0.0120, 90, 2.4), (0.290, 0.062, 0.0100, 0.0095, 90, 2.4)], 28)); g.parts['body'][-1].data.transform(Matrix.Translation((0.020, 0, 0)))
    pistol_grip(g, -0.176, -0.058, 'polymer', 1.02); trigger(g, -0.134, -0.050, 'park', 0.070, 0.034); selector(g, -0.140, -0.030, 0.0465, 24); pins(g, [(-0.172, -0.028), (0.112, -0.030), (-0.074, -0.034), (0.112, 0.012)], 0.0470, 0.0040)
    st = sil([(-0.188, 0.020, 0.006), (-0.188, -0.036, 0.006), (-0.250, -0.040, 0.02), (-0.318, -0.106, 0.014), (-0.392, -0.112, 0.008), (-0.398, 0.020, 0.012), (-0.300, 0.026, 0.02)], 0.040, 0.008, 4); g.add('graphite', cut(st, sil([(-0.262, -0.022, 0.012), (-0.368, -0.018, 0.010), (-0.368, -0.082, 0.012), (-0.320, -0.080, 0.014)], 0.1, 0))); g.add('rubber', loft([(-0.402, 0.018, 0.0195, 0.0100, 0, 4), (-0.408, -0.044, 0.0215, 0.0115, 0, 4), (-0.402, -0.114, 0.0195, 0.0100, 0, 4)], 32))
    rear_sight(g, -0.080, 0.050, 0.072); front_sight(g, 0.372, 0.034, 0.072)
    g.add('steel', bar(octo(0.010, 0.012, 0.002, -0.008), -0.010, 0.014, 0.001), part='charger'); g.parts['charger'][0].data.transform(Matrix.Translation((0.024, 0, 0))); g.add('polymer', knob((0.027, 0.002, -0.008), 0.0068, 0.028, grip=12), part='charger')
    # ammunition box
    bx = bar(sym([(0.0330, -0.050, 0.004), (0.0380, -0.062, 0.006), (0.0380, -0.142, 0.012), (0.0300, -0.150, 0.008)]), -0.030, 0.098, 0.006, 3); g.add('od', cut(bx, *sides(lambda s: slot(0.034, -0.098, 0.090, 0.046, 0.005, x=s * 0.0390))), part='mag')
    g.add('od', *[slot(0.034, z, 0.078, 0.0045, 0.0745) for z in (-0.084, -0.098, -0.112)], part='mag'); g.add('steel', sil([(-0.036, -0.066, 0.002), (-0.028, -0.066, 0.002), (-0.028, -0.096, 0.002), (-0.036, -0.096, 0.002)], 0.018, 0.001), bar(octo(0.050, 0.010, 0.003, -0.046), -0.012, 0.080, 0.001), part='mag'); g.add('rubber', ribbon([(0.096, -0.070), (0.106, -0.080), (0.106, -0.118), (0.096, -0.128)], 0.022, 0.0035), part='mag'); return g.done('rempart')

def vipere():
    """Vipère: personal defence weapon in the manner of the MP7: magazine in the grip, folding foregrip, stock on two rods, bronze fittings"""
    g = Gun(); W = 0.046
    b = sil([(-0.166, 0.030, 0.008), (-0.172, -0.014, 0.012), (-0.152, -0.036, 0.012), (-0.098, -0.044, 0.014), (-0.020, -0.045, 0.008), (0.052, -0.037, 0.012), (0.158, -0.037, 0.010), (0.186, -0.018, 0.010), (0.192, 0.020, 0.008), (0.180, 0.0345, 0.006), (-0.150, 0.0345, 0.006)], W, 0.0085, 5)
    port(b, 0.006, 0.013, 0.058, 0.019, W)
    both = lambda pts, d=0.0045: sides(lambda s: sil(pts, d, 0, x=s * W / 2))
    b = cut(b, both([(-0.146, 0.010, 0.004), (-0.050, 0.010, 0.004), (-0.066, -0.020, 0.006), (-0.140, -0.020, 0.008)]), both([(0.050, 0.004, 0.003), (0.170, 0.004, 0.004), (0.164, -0.004, 0.003), (0.056, -0.004, 0.003)]), # hollow panels, groove of the fore-end
        *[both([(y, -0.013, 0.002), (y + 0.011, -0.013, 0.002), (y + 0.005, -0.027, 0.002), (y - 0.006, -0.027, 0.002)], 0.0055) for y in row(0.066, 0.146, 6)], both([(-0.150, 0.0215, 0.0008), (0.176, 0.0215, 0.0008), (0.176, 0.0230, 0.0008), (-0.150, 0.0230, 0.0008)], 0.0024), lathe([(0.170, 0.0135), (0.22, 0.0135)], seg=36))
    g.add('graphite', b); g.add('bronze', sil([(-0.022, 0.004), (0.034, 0.004), (0.034, 0.0215), (-0.022, 0.0215)], 0.004, 0.0006, x=0.0180)); g.add('steel', *[sil([(y, 0.007), (y + 0.0016, 0.007), (y + 0.0016, 0.019), (y, 0.019)], 0.0012, 0.0002, x=0.0203) for y in row(0.012, 0.030, 5)])
    g.add('polymer', *sides(lambda s: sil([(-0.138, 0.006, 0.003), (-0.060, 0.006, 0.003), (-0.071, -0.016, 0.005), (-0.133, -0.016, 0.006)], 0.0030, 0.0010, x=s * (W / 2 - 0.0016)))); g.add('graphite', *[sides(lambda s: turn(sil([(y, -0.0125), (y + 0.0026, -0.0125), (y + 0.0026, 0.0025), (y, 0.0025)], 0.0022, 0.0006, x=s * (W / 2 - 0.0002)), -20, y, -0.005)) for y in row(-0.126, -0.078, 7)])
    rail(g, -0.156, 0.184, 0.0335); rear_sight(g, -0.128, 0.042, 0.066); front_sight(g, 0.162, 0.042, 0.066)
    # barrel and long flash hider
    g.add('steel', lathe([(0.12, 0.0085), (0.206, 0.0085), (0.208, 0.0072), (0.216, 0.0072)]), ring(0.189, 0, 0.0132, 0.0050, 0.007)); flash_hider(g, 0.212, 0.050, 0.0108, 'bronze', 4); g.add('steel', *[ring(y, 0, 0.0112, 0.0012, 0.0018) for y in (0.217, 0.2215)])
    # grip with its magazine well, flared at the bottom
    pistol_grip(g, -0.080, -0.044, 'graphite', 1.0, 15); g.add('graphite', loft([(-0.0850, -0.1375, 0.0150, 0.0232, -15, 4), (-0.0860, -0.1415, 0.0168, 0.0250, -15, 4), (-0.0875, -0.1475, 0.0168, 0.0250, -15, 4)], 36, 2))
    trigger(g, -0.034, -0.040, 'graphite', 0.066, 0.034, 'bronze'); selector(g, -0.066, -0.032, W - 0.001, 14, 0.018); pins(g, [(-0.150, -0.006), (0.044, -0.026), (-0.006, -0.036), (0.176, -0.012)], W + 0.0004, 0.0034)
    g.add('steel', *sides(lambda s: sil([(-0.026, -0.0345, 0.002), (-0.008, -0.0345, 0.002), (-0.010, -0.0280, 0.002), (-0.024, -0.0280, 0.002)], 0.0030, 0.0008, x=s * W / 2)))
    # foregrip, unfolded: hinge block, waisted body with ribs
    g.add('polymer', bar(octo(0.030, 0.014, 0.004, -0.040), 0.088, 0.136, 0.002)); g.add('bronze', knob((-0.0165, 0.124, -0.041), 0.0042, 0.033, seg=20))
    g.add('graphite', loft([(0.112, -0.042, 0.0135, 0.0185, 3, 3.4), (0.112, -0.050, 0.0150, 0.0185, 3, 3), (0.113, -0.066, 0.0142, 0.0160, 3, 2.7), (0.114, -0.086, 0.0146, 0.0165, 3, 2.7), (0.115, -0.106, 0.0158, 0.0185, 3, 3), (0.115, -0.110, 0.0140, 0.0168, 3, 3)], 36)); g.add('rubber', *[loft([(0.1125 + i * 0.0003, -0.060 - i * 0.0085, 0.0150, 0.0172, 3, 2.7), (0.1127 + i * 0.0003, -0.0645 - i * 0.0085, 0.0150, 0.0172, 3, 2.7)], 28, 2) for i in range(5)])
    # stock: end block, two flat rods, curved butt plate
    g.add('park', bar(octo(0.040, 0.044, 0.008, 0.002), -0.180, -0.162, 0.002)); r = sides(lambda s: loft([(-0.150, 0.004, 0.0028, 0.0062, 90, 5), (-0.288, 0.004, 0.0028, 0.0062, 90, 5)], 16, 2)); [o.data.transform(Matrix.Translation((s * 0.0165, 0, 0))) for s, o in zip((-1, 1), r)]; g.add('steel', *r)
    g.add('graphite', cut(sil([(-0.274, 0.026, 0.006), (-0.268, 0.008, 0.008), (-0.272, -0.030, 0.012), (-0.292, -0.074, 0.006), (-0.306, -0.074, 0.005), (-0.298, -0.020, 0.02), (-0.300, 0.030, 0.006)], 0.042, 0.006, 4), slot(-0.284, -0.022, 0.012, 0.034))); g.add('rubber', loft([(-0.302, 0.030, 0.0195, 0.0050, 0, 4), (-0.301, 0.000, 0.0205, 0.0060, 0, 4), (-0.303, -0.036, 0.0200, 0.0060, 8, 4), (-0.310, -0.076, 0.0180, 0.0050, 10, 4)], 28))
    # cocking handle at the rear, over the rods
    g.add('bronze', slab(sym([(0.0065, -0.150, 0.001), (0.0065, -0.174, 0.002), (0.0190, -0.177, 0.003), (0.0190, -0.187, 0.004)]), 0.0235, 0.0305, 0.0014), part='charger')
    box_mag(g, -0.0705, -0.128, 0.088, 0.0168, 0.0108, tilt=-15, curve=0, fin='park', ribs=0, base='graphite')
    g.add('brass', *[sides(lambda s: knob((s * 0.0104, -0.0900 - i * 0.0048, -0.166 - i * 0.0180), 0.0017, s * 0.0007, seg=12)) for i in range(3)], part='mag'); return g.done('vipere')

# ---------------------------------------------------------------- three-round burst weapons
def trident():
    """TR-3 Trident: 5.56 burst rifle, light grey one-piece shell, sight bridge over the receiver, open skeleton stock, three-pronged muzzle"""
    g = Gun(); W = 0.048; hole = lambda pts: sil(pts, 0.2, 0); both = lambda pts, d=0.0045: sides(lambda s: sil(pts, d, 0, x=s * W / 2))
    b = sil([(-0.172, 0.030, 0.012), (-0.180, -0.016, 0.012), (-0.128, -0.045, 0.016), (-0.034, -0.049, 0.010), (-0.020, -0.066, 0.006), (0.070, -0.070, 0.006), (0.084, -0.044, 0.014), (0.130, -0.034, 0.020), (0.286, -0.030, 0.016), (0.318, -0.004, 0.012), (0.300, 0.029, 0.012), (0.120, 0.035, 0.020), (-0.150, 0.035, 0.012)], W, 0.0095, 5)
    port(b, 0.012, 0.012, 0.060, 0.018, W)
    b = cut(b, lathe([(0.118, 0.0172), (0.33, 0.0172)], seg=36), *[hole([(y, -0.013, 0.004), (y + 0.034, -0.013, 0.004), (y + 0.046, 0.014, 0.004), (y + 0.012, 0.014, 0.004)]) for y in row(0.130, 0.236, 3)], # swept windows on the barrel
        both([(-0.160, 0.016, 0.005), (-0.062, 0.016, 0.005), (-0.040, -0.018, 0.008), (-0.130, -0.030, 0.012), (-0.166, -0.012, 0.008)], 0.0040), both([(-0.012, -0.024, 0.005), (0.064, -0.028, 0.005), (0.060, -0.060, 0.006), (-0.008, -0.058, 0.006)], 0.0040),
        both([(-0.050, 0.0265, 0.0008), (0.285, 0.0225, 0.0008), (0.285, 0.0240, 0.0008), (-0.050, 0.0280, 0.0008)], 0.0024))
    g.add('ice', b); g.add('graphite', *sides(lambda s: sil([(-0.155, 0.012, 0.004), (-0.066, 0.012, 0.004), (-0.048, -0.016, 0.006), (-0.128, -0.026, 0.010), (-0.161, -0.011, 0.006)], 0.0030, 0.0010, x=s * (W / 2 - 0.0014))))
    g.add('steel', sil([(-0.016, 0.003), (0.042, 0.003), (0.042, 0.021), (-0.016, 0.021)], 0.004, 0.0006, x=0.0190))
    g.add('amber', *[both([(y, -0.034, 0.0008), (y + 0.0045, -0.034, 0.0008), (y + 0.0010, -0.053, 0.0008), (y - 0.0035, -0.053, 0.0008)], 0.0024)[k] for y in (0.012, 0.021, 0.030) for k in (0, 1)]); [o.data.transform(Matrix.Translation(((0.0036 if o.data.vertices[0].co.x < 0 else -0.0036), 0, 0))) for o in g.parts['body'][-6:]]
    # bridge: carries the rail over the receiver, open underneath
    br = sil([(-0.132, 0.030), (-0.118, 0.056, 0.010), (0.150, 0.056, 0.008), (0.186, 0.030)], 0.026, 0.0035, 3); g.add('graphite', cut(br, hole([(-0.098, 0.0375, 0.003), (0.020, 0.0375, 0.003), (0.020, 0.0480, 0.003), (-0.092, 0.0480, 0.003)]), hole([(0.036, 0.0375, 0.003), (0.142, 0.0375, 0.003), (0.134, 0.0480, 0.003), (0.036, 0.0480, 0.003)])))
    rail(g, -0.116, 0.148, 0.0550); rear_sight(g, -0.090, 0.0635, 0.0865); front_sight(g, 0.130, 0.0635, 0.0865)
    # barrel, three-pronged muzzle
    g.add('steel', lathe([(0.11, 0.0102), (0.330, 0.0102), (0.332, 0.0088), (0.396, 0.0088)]), ring(0.322, 0, 0.0158, 0.0060, 0.010), *[ring(y, 0, 0.0120, 0.0030, 0.003) for y in (0.392, 0.398)])
    m = lathe([(0.392, 0.0100), (0.396, 0.0122), (0.452, 0.0122), (0.456, 0.0108), (0.456, 0.0062), (0.402, 0.0056)], seg=48); g.add('park', cut(m, *[roll(slot(0.442, 0, 0.056, 0.0066, 0.03, x=0.018), a) for a in (90, 210, 330)]))
    g.add('graphite', bar(octo(0.040, 0.012, 0.004, -0.033), 0.150, 0.280, 0.003, 3)); g.add('rubber', *[sides(lambda s: slot(y, -0.033, 0.006, 0.0085, 0.0030, x=s * 0.0200)) for y in row(0.164, 0.266, 9)])
    pistol_grip(g, -0.142, -0.052, 'graphite'); trigger(g, -0.098, -0.044, 'graphite', 0.070, 0.034, 'amber'); selector(g, -0.104, -0.034, W - 0.003, 18); pins(g, [(-0.150, 0.022), (0.104, -0.026), (-0.030, -0.036), (0.296, -0.014)], W + 0.0004, 0.0036)
    g.add('steel', *sides(lambda s: sil([(-0.040, -0.043, 0.002), (-0.026, -0.043, 0.002), (-0.026, -0.053, 0.002), (-0.040, -0.053, 0.002)], 0.010, 0.0010, x=s * 0.0150)))
    # stock: one sweeping frame with a large opening, cheek piece, pad
    st = sil([(-0.166, 0.026, 0.008), (-0.172, -0.022, 0.012), (-0.236, -0.040, 0.030), (-0.330, -0.094, 0.014), (-0.374, -0.098, 0.008), (-0.386, 0.018, 0.012), (-0.340, 0.030, 0.016), (-0.210, 0.026, 0.030)], 0.036, 0.0085, 5)
    g.add('ice', cut(st, hole([(-0.214, 0.004, 0.012), (-0.352, 0.004, 0.010), (-0.346, -0.074, 0.010), (-0.326, -0.072, 0.012), (-0.240, -0.022, 0.024)]))); g.add('graphite', loft([(-0.232, 0.024, 0.0150, 0.0090, 90, 3), (-0.244, 0.028, 0.0165, 0.0115, 90, 3), (-0.336, 0.030, 0.0165, 0.0115, 90, 3), (-0.348, 0.026, 0.0150, 0.0090, 90, 3)], 28)); g.add('steel', *sides(lambda s: knob((s * 0.0165, -0.362, -0.040), 0.0050, s * 0.0024)))
    g.add('rubber', loft([(-0.389, 0.020, 0.0175, 0.0085, -5, 4), (-0.3865, -0.034, 0.0195, 0.0100, -5, 4), (-0.379, -0.100, 0.0175, 0.0085, -6, 4)], 32), *[loft([(-0.3965 - z * 0.09, z, 0.0170, 0.0030, 0, 3), (-0.3961 - z * 0.09, z - 0.004, 0.0170, 0.0030, 0, 3)], 20, 2) for z in row(-0.004, -0.072, 6)])
    g.add('steel', bar(octo(0.012, 0.009, 0.002, 0.0335), 0.040, 0.062, 0.001), part='charger'); g.parts['charger'][0].data.transform(Matrix.Translation((-0.018, 0, -0.012))); g.add('graphite', knob((-0.021, 0.051, 0.0215), 0.0060, -0.024, grip=12), part='charger')
    box_mag(g, 0.024, -0.064, 0.118, 0.0310, 0.0118, tilt=4, curve=17, fin='graphite', ribs=5); return g.done('trident')
def murene():
    """Murène: 9 mm burst submachine gun, petrol blue angular shell with gills, vented barrel shroud, see-through magazine, wire-thin folding stock"""
    g = Gun(); W = 0.044; hole = lambda pts: sil(pts, 0.2, 0); both = lambda pts, d=0.0045: sides(lambda s: sil(pts, d, 0, x=s * W / 2))
    b = sil([(-0.148, 0.034, 0.008), (-0.162, 0.004, 0.006), (-0.150, -0.026, 0.008), (-0.118, -0.041, 0.010), (-0.026, -0.043, 0.006), (-0.012, -0.060, 0.004), (0.050, -0.066, 0.004), (0.064, -0.038, 0.010), (0.176, -0.028, 0.008), (0.212, -0.012, 0.006), (0.222, 0.012, 0.005), (0.206, 0.034, 0.006)], W, 0.0065, 3)
    port(b, 0.010, 0.012, 0.050, 0.018, W)
    b = cut(b, lathe([(0.086, 0.0158), (0.24, 0.0158)], seg=36), *[hole([(y, -0.014 + 0.0012 * k, 0.0022), (y + 0.0075, -0.014 + 0.0012 * k, 0.0022), (y + 0.0215, 0.017, 0.0022), (y + 0.014, 0.017, 0.0022)]) for k, y in enumerate(row(0.096, 0.172, 6))], # gills
        both([(-0.140, 0.020, 0.003), (-0.030, 0.020, 0.003), (-0.052, -0.004, 0.003), (-0.150, -0.004, 0.003)], 0.0036), both([(-0.140, -0.012, 0.003), (-0.056, -0.012, 0.003), (-0.074, -0.028, 0.004), (-0.126, -0.028, 0.005)], 0.0036), both([(-0.002, -0.030, 0.004), (0.050, -0.032, 0.004), (0.046, -0.056, 0.004), (0.000, -0.052, 0.004)], 0.0036))
    g.add('petrol', b); g.add('polymer', *sides(lambda s: sil([(-0.136, 0.0165, 0.002), (-0.038, 0.0165, 0.002), (-0.054, -0.0005, 0.002), (-0.145, -0.0005, 0.002)], 0.0026, 0.0008, x=s * (W / 2 - 0.0016)))); g.add('petrol', *[sides(lambda s: sil([(y, 0.0010, 0.0005), (y + 0.0028, 0.0010, 0.0005), (y + 0.0118, 0.0150, 0.0005), (y + 0.0090, 0.0150, 0.0005)], 0.0018, 0.0005, x=s * W / 2)) for y in row(-0.134, -0.068, 7)])
    g.add('steel', sil([(-0.014, 0.003), (0.034, 0.003), (0.034, 0.021), (-0.014, 0.021)], 0.004, 0.0006, x=0.0165))
    rail(g, -0.140, 0.202, 0.0330); rear_sight(g, -0.112, 0.0415, 0.0650); front_sight(g, 0.180, 0.0415, 0.0650)
    # barrel in its vented shroud
    sh = lathe([(0.200, 0.0168), (0.292, 0.0168), (0.296, 0.0152), (0.296, 0.0100), (0.290, 0.0140), (0.200, 0.0140)], seg=56); V = [roll(knob((0, y + (0.0065 if k % 2 else 0), 0), 0.0042, 0.04), 60 * k) for k in range(6) for y in row(0.232, 0.271, 4)]
    g.add('park', cut(sh, *V)); g.add('steel', lathe([(0.08, 0.0085), (0.302, 0.0082), (0.304, 0.0070), (0.304, 0.0047), (0.29, 0.0045)]), ring(0.2935, 0, 0.0174, 0.004, 0.004)); g.add('amber', ring(0.2235, 0, 0.0172, 0.0030, 0.0022))
    # hand stop, grip, trigger
    g.add('polymer', sil([(0.090, -0.032, 0.003), (0.182, -0.022, 0.003), (0.196, -0.030, 0.004), (0.186, -0.054, 0.005), (0.176, -0.054, 0.005), (0.158, -0.036, 0.014), (0.096, -0.041, 0.005)], 0.030, 0.0050, 4)); g.add('rubber', *[slab([(-0.0125, y, 0.001), (0.0125, y, 0.001), (0.0125, y + 0.0045, 0.001), (-0.0125, y + 0.0045, 0.001)], -0.0425 + (y - 0.10) * 0.06, -0.034, 0.0006) for y in row(0.102, 0.146, 5)])
    pistol_grip(g, -0.122, -0.048, 'polymer', 0.98); trigger(g, -0.080, -0.039, 'polymer', 0.064, 0.033, 'amber'); selector(g, -0.092, -0.034, W - 0.002, 16, 0.018); pins(g, [(-0.138, 0.027), (-0.022, -0.036), (0.074, -0.026), (0.204, 0.004)], W + 0.0004, 0.0032)
    # stock: hinge, two thin struts drawn together at the pad
    g.add('park', bar(octo(0.036, 0.050, 0.006, 0.004), -0.172, -0.152, 0.002), tube((-0.0195, -0.166, -0.020), (-0.0195, -0.166, 0.028), 0.0046, 16))
    st = sil([(-0.168, 0.026, 0.005), (-0.168, -0.018, 0.005), (-0.200, -0.022, 0.010), (-0.286, -0.072, 0.008), (-0.306, -0.074, 0.005), (-0.312, 0.022, 0.008), (-0.290, 0.026, 0.008)], 0.024, 0.0050, 4)
    g.add('petrol', cut(st, hole([(-0.182, 0.0125, 0.004), (-0.292, 0.0125, 0.006), (-0.290, -0.052, 0.006), (-0.204, -0.008, 0.012), (-0.182, -0.006, 0.004)]))); g.add('rubber', loft([(-0.314, 0.026, 0.0150, 0.0060, -3, 4), (-0.3135, -0.022, 0.0170, 0.0075, -3, 4), (-0.309, -0.078, 0.0150, 0.0060, -4, 4)], 28))
    g.add('steel', bar(octo(0.010, 0.009, 0.002, 0.026), 0.054, 0.074, 0.001), part='charger'); g.parts['charger'][0].data.transform(Matrix.Translation((-0.0190, 0, 0))); g.add('polymer', knob((-0.021, 0.064, 0.026), 0.0055, -0.022, grip=10), part='charger')
    # smoked magazine, the rounds showing on both sides
    q = box_mag(g, 0.020, -0.060, 0.128, 0.0200, 0.0112, tilt=6, curve=5, fin='smoke', ribs=0, base='polymer')
    for k in range(11):
        t = k / 10; z = -0.078 - 0.097 * t; y = 0.0262 + 0.0132 * t
        for s in (-1, 1): g.add('brass', tube((s * 0.0086, y - 0.0125, z), (s * 0.0086, y + 0.0045, z), 0.0040, 14), tube((s * 0.0086, y + 0.0045, z), (s * 0.0086, y + 0.0110, z), 0.0036, 14, 0.0016), part='mag')
    return g.done('murene')

# ---------------------------------------------------------------- pistols (slide z -0.012 .. 0.018, web of the hand at y = -0.058, z = -0.026)
def frame(g, fin, y1, w=0.0255, k=1.0, mag=0.0, mfin='steel', gfin=None, rib=True):
    """frame, grip, guard and magazine; y1 = front of the dust cover, mag = extra length of the magazine under the grip"""
    f = sil([(-0.064, -0.010, 0.003), (y1, -0.010, 0.002), (y1, -0.027, 0.004), (y1 - 0.012, -0.030, 0.004), (0.028, -0.032, 0.006), (-0.020, -0.034, 0.010), (-0.052, -0.030, 0.006), (-0.071, -0.021, 0.004), (-0.069, -0.014, 0.003)], w, 0.0028, 3); n = 3
    g.add(fin, cut(f, *[cube((0, y1 - 0.012 - i * 0.011, -0.029), (0.05, 0.0045, 0.0055), 0) for i in range(n)], *sides(lambda s: slot(y1 - 0.022, -0.0215, 0.050, 0.0026, 0.004, x=s * w / 2))))
    s = lambda dy, z, hw, hd, e=3.2: (-0.0345 + dy, z, hw, hd, -17, e); o = loft([s(0.004, -0.018, w / 2 - 0.0005, 0.0235, 5), s(0.001, -0.034, 0.0142, 0.0232), s(-0.004, -0.052, 0.0150, 0.0236), s(-0.011, -0.078, 0.0150, 0.0240), s(-0.019, -0.104, 0.0148, 0.0250), s(-0.0225, -0.116, 0.0150, 0.0262), s(-0.0230, -0.118, 0.0138, 0.0250)], 40)
    g.add(gfin or fin, o); [g.add('rubber', *sides(lambda q: sil([(-0.0350 + (z + 0.040) * 0.3 - 0.0145, z - 0.0016, 0.0012), (-0.0350 + (z + 0.040) * 0.3 + 0.0145, z - 0.0016, 0.0012), (-0.0350 + (z + 0.040) * 0.3 + 0.0145, z + 0.0016, 0.0012), (-0.0350 + (z + 0.040) * 0.3 - 0.0145, z + 0.0016, 0.0012)], 0.0016, 0.0004, x=q * 0.0150))) for z in row(-0.050, -0.100, 10) if rib]
    trigger(g, -0.012, -0.031, fin, 0.060, 0.031); g.add('steel', sil([(-0.046, -0.014, 0.002), (-0.016, -0.014, 0.002), (-0.016, -0.0185, 0.002), (-0.046, -0.0185, 0.002)], 0.003, 0.0008, x=-w / 2 - 0.0008), knob((-w / 2 + 0.0005, -0.010, -0.040), 0.0040, -0.0035), sil([(0.008, -0.0135, 0.0015), (0.022, -0.0135, 0.0015), (0.022, -0.0175, 0.0015), (0.008, -0.0175, 0.0015)], 0.003, 0.0008, x=-w / 2 - 0.0008)); pins(g, [(-0.050, -0.022), (0.000, -0.024)], w + 0.0004, 0.0020)
    box_mag(g, -0.0275, -0.046, 0.076 + mag, 0.0170, 0.0108, tilt=-15.5, curve=0, fin=mfin, ribs=0, base='polymer')
def slide(g, fin, y0, y1, w=0.0245, cuts=(), top=0.018):
    o = bar(sym([(w * 0.33, top, 0.003), (w / 2, top - 0.008, 0.003), (w / 2, -0.0115, 0.001)]), y0, y1, 0.0016); port(o, 0.022, 0.012, 0.030, 0.018, w * 0.80); K = [*cuts]
    for s in (-1, 1): K += [turn(sil([(y - 0.0011, -0.009), (y + 0.0011, -0.009), (y + 0.0011, 0.010), (y - 0.0011, 0.010)], 0.0024, 0, x=s * w / 2), -14, y, 0) for y in (*row(y0 + 0.010, y0 + 0.036, 7), *row(y1 - 0.034, y1 - 0.014, 5))]
    g.add(fin, cut(o, *K), part='slide')
def guepe():
    """Guêpe: automatic 9 mm pistol, ported slide, compensator, long magazine, folded shoulder strut"""
    g = Gun(); frame(g, 'polymer', 0.105, mag=0.052, mfin='steel'); L = row(0.062, 0.096, 3)
    slide(g, 'alu', -0.066, 0.112, cuts=[slab([(-0.0042, y - 0.0045, 0.003), (0.0042, y - 0.0045, 0.003), (0.0042, y + 0.0045, 0.003), (-0.0042, y + 0.0045, 0.003)], 0.004, 0.05, 0) for y in L] + [slot(y, 0.006, 0.009, 0.0060) for y in L])
    g.add('steel', lathe([(-0.02, 0.0070), (0.128, 0.0070)], z=0.004, seg=28), sil([(0.008, 0.006), (0.036, 0.006), (0.036, 0.0165), (0.008, 0.0165)], 0.016, 0.0006))
    c = bar(sym([(0.0085, 0.0175, 0.003), (0.0125, 0.010, 0.003), (0.0125, -0.022, 0.004), (0.0080, -0.027, 0.003)]), 0.1135, 0.150, 0.0016); g.add('park', cut(c, lathe([(0.10, 0.0056), (0.16, 0.0056)], z=0.004, seg=24), *[slab([(-0.0075, y - 0.0032, 0.002), (0.0075, y - 0.0032, 0.002), (0.0075, y + 0.0032, 0.002), (-0.0075, y + 0.0032, 0.002)], 0.004, 0.05, 0) for y in (0.123, 0.134)], *[slot(y, 0.006, 0.006, 0.010) for y in (0.123, 0.134)]))
    g.add('steel', cut(sil([(-0.062, 0.016), (-0.048, 0.016), (-0.050, 0.0235, 0.002), (-0.061, 0.0235, 0.002)], 0.020, 0.0008), cube((0, -0.055, 0.0235), (0.0034, 0.03, 0.0052), 0)), part='slide'); g.add('white', *sides(lambda s: knob((s * 0.0048, -0.0618, 0.0205), 0.0011, -0.0006, 'y', seg=12)), part='slide'); g.add('steel', sil([(0.140, 0.0165), (0.149, 0.0165), (0.147, 0.0235, 0.001), (0.143, 0.0235, 0.001)], 0.0032, 0.0004))
    g.add('steel', sil([(0.0, -0.006), (0.012, -0.006), (0.012, -0.001), (0.0, -0.001)], 0.003, 0.0006, x=-0.0130), part='slide'); g.add('white', cube((-0.01275, -0.036, -0.0125), (0.0006, 0.006, 0.0012), 0)); g.add('steel', knob((-0.011, -0.052, -0.008), 0.0042, -0.0040, grip=8)); return g.done('guepe')
def lynx():
    """L7 Lynx: long 5.7 pistol, sand frame, smooth slide with a small red-dot sight, threaded barrel"""
    g = Gun(); frame(g, 'tan', 0.122, w=0.0260, mag=0.004, mfin='graphite')
    slide(g, 'park', -0.070, 0.130, w=0.0250, cuts=[*sides(lambda s: sil([(0.044, 0.002, 0.003), (0.100, 0.002, 0.003), (0.092, 0.0125, 0.003), (0.052, 0.0125, 0.003)], 0.0045, 0, x=s * 0.0125))])
    g.add('bronze', lathe([(-0.02, 0.0066), (0.134, 0.0066), (0.135, 0.0058), (0.150, 0.0058)], z=0.004, seg=28), sil([(0.008, 0.006), (0.036, 0.006), (0.036, 0.0165), (0.008, 0.0165)], 0.016, 0.0006)); g.add('steel', *[ring(y, 0.004, 0.0066, 0.002, 0.0011, seg=24) for y in row(0.138, 0.148, 6)]); g.add('steel', ring(0.1515, 0.004, 0.0066, 0.0030, 0.003))
    # red-dot sight on the slide: base, hood, window
    zs = 0.0330; h = sil([(-0.058, 0.0165), (-0.012, 0.0165), (-0.014, 0.0230, 0.003), (-0.020, 0.0440, 0.003), (-0.028, 0.0440, 0.003), (-0.032, 0.0255, 0.004), (-0.056, 0.0235, 0.004)], 0.0270, 0.0022, 3)
    g.add('polymer', cut(h, bar(sym([(0.0095, zs + 0.0082, 0.004), (0.0110, zs, 0.003), (0.0100, zs - 0.0078, 0.003)]), -0.07, 0.0, 0)), part='slide'); g.add('steel', *[knob((x, -0.047, 0.0236), 0.0020, 0.0012, 'z', seg=12) for x in (-0.0075, 0.0075)], knob((0.013, -0.024, 0.027), 0.0036, 0.0022, grip=8), part='slide')
    g.add('steel', sil([(0.118, 0.0165), (0.127, 0.0165), (0.125, 0.0255, 0.001), (0.121, 0.0255, 0.001)], 0.0032, 0.0004), part='slide'); return g.done('lynx')

# ---------------------------------------------------------------- output
def preview(objs, path):
    lo, hi = P.bounds(objs); c = Vector((lo + hi) / 2); L = float(hi[1] - lo[1]); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 24; s.cycles.use_denoising = False
    s.render.resolution_x, s.render.resolution_y = 1200, 560; s.view_settings.view_transform = 'AgX'; w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.58, 0.62, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.8
    for e, r in ((9, (0.7, -0.5, 0.6)), (5, (-0.9, 0.2, -2.2))): l = bpy.data.lights.new('k', 'SUN'); l.energy = e * 0.5; l.angle = 0.1; q = bpy.data.objects.new('k', l); q.rotation_euler = r; s.collection.objects.link(q)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(L * 1.08, (hi[2] - lo[2]) * 2.5); k = bpy.data.objects.new('c', cam); s.collection.objects.link(k); s.camera = k
    for n, d in (('L', (-1, -0.12, 0.10)), ('R', (0.75, 0.55, 0.40))): d = Vector(d).normalized(); k.location = c + d * 3; k.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler(); s.render.filepath = f'{path}_{n}.png'; bpy.ops.render.render(write_still=True)
if __name__ == '__main__':
    P.OUT = sys.argv[1]
    for wid in sys.argv[2:]:
        objs = globals()[wid](); P.export(wid, objs)
        if os.environ.get('PREVIEW'): preview(objs, f'{P.OUT}/{wid}')
