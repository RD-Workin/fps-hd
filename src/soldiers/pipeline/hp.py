# High-poly detail pass (v2): a dense copy of the uniform with sculpted-like cloth folds, seams and stitching, and a
# copy of the gear with its own bevel detail, used as the source of the normal + AO bake (bake.py, selected to active).
import sys; sys.path.insert(0, '.')
import bpy, bmesh, math
import numpy as np
from mathutils import Vector
from geo import apply_mods
bpy.ops.wm.open_mainfile(filepath='./stage1.blend')
O = bpy.data.objects
rig, uni, gear = O['Rig'], O['Uniform'], O['Gear']
mw = rig.matrix_world
B = {b.name[4:]: (np.array(mw @ b.head_local), np.array(mw @ b.tail_local)) for b in rig.data.bones if b.name.startswith('DEF-')}

hp = uni.copy(); hp.data = uni.data.copy(); hp.name = 'HP_Uniform'; bpy.context.scene.collection.objects.link(hp)
rm = hp.modifiers.new('r', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = 0.0032; rm.adaptivity = 0; rm.use_smooth_shade = True
apply_mods(hp)
me = hp.data; n = len(me.vertices)
P = np.empty(n * 3); me.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
me.calc_normals() if hasattr(me, 'calc_normals') else None
N = np.empty(n * 3); me.vertices.foreach_get('normal', N); N = N.reshape(-1, 3)
print('HP verts', n)

# ---- value noise (3D, smooth), fBm and ridged variants
rs = np.random.RandomState(7); PERM = rs.permutation(256); PERM = np.concatenate([PERM, PERM])
GR = rs.uniform(-1, 1, 256)
def vnoise(p):
    i = np.floor(p).astype(np.int64); f = p - i; u = f * f * (3 - 2 * f)
    def h(dx, dy, dz): return GR[PERM[(PERM[(PERM[(i[:, 0] + dx) & 255] + i[:, 1] + dy) & 255] + i[:, 2] + dz) & 255]]
    x00 = h(0, 0, 0) * (1 - u[:, 0]) + h(1, 0, 0) * u[:, 0]; x10 = h(0, 1, 0) * (1 - u[:, 0]) + h(1, 1, 0) * u[:, 0]
    x01 = h(0, 0, 1) * (1 - u[:, 0]) + h(1, 0, 1) * u[:, 0]; x11 = h(0, 1, 1) * (1 - u[:, 0]) + h(1, 1, 1) * u[:, 0]
    y0 = x00 * (1 - u[:, 1]) + x10 * u[:, 1]; y1 = x01 * (1 - u[:, 1]) + x11 * u[:, 1]
    return y0 * (1 - u[:, 2]) + y1 * u[:, 2]
def fbm(p, oct=4):
    s, a, t = 1.0, 1.0, 0.0
    for k in range(oct): t += a * vnoise(p * s + k * 17.3); s *= 2.03; a *= 0.5
    return t
def ridged(p, oct=3):
    s, a, t = 1.0, 1.0, 0.0
    for k in range(oct): t += a * (1 - np.abs(vnoise(p * s + k * 5.1))) ** 2; s *= 2.1; a *= 0.45
    return t

# ---- regions (same rules as build1: hands, boots, head)
ax = np.abs(P[:, 0]); z = P[:, 2]
glove = ax > 0.705
boot = (z < 0.235) & (ax < 0.3)
head = ((z > 1.585) & (ax < 0.13)) | ((z > 1.50) & (ax < 0.085))
cloth = ~(glove | boot | head)

# ---- limb frame: nearest limb segment -> (t along bone, theta around it, joint proximity)
LIMBS = [('upper_arm', 'forearm'), ('thigh', 'shin')]
def seg(p, a, b):
    ab = b - a; L = np.linalg.norm(ab); d = ab / L
    t = np.clip((p - a) @ d, 0, L); q = a + t[:, None] * d
    return np.linalg.norm(p - q, axis=1), t, d, q
disp = np.zeros(n)
best = np.full(n, 9.0); tt = np.zeros(n); th = np.zeros(n); joint = np.zeros(n); kind = np.zeros(n, int)
for side in 'LR':
    for k, (up, lo) in enumerate(LIMBS):
        for which, name in ((0, up), (1, lo)):
            a, b = B[f'{name}.{side}']
            d, t, dv, q = seg(P, a, b)
            m = d < best
            if not m.any(): continue
            L = np.linalg.norm(b - a)
            # theta: angle around the bone using a stable reference (world Z for arms, world -Y for legs)
            ref = np.array([0, 0, 1.0]) if k == 0 else np.array([0, -1.0, 0])
            ref = ref - dv * (ref @ dv); ref /= np.linalg.norm(ref); ref2 = np.cross(dv, ref)
            r = P - q; ang = np.arctan2(r @ ref2, r @ ref)
            jt = (L - t) if which == 0 else t  # distance to elbow / knee
            best[m] = d[m]; tt[m] = (t + which * 0.6)[m]; th[m] = ang[m]; joint[m] = jt[m]; kind[m] = 1 + k * 2 + which
limb = (best < 0.11) & cloth
# torso: frame around the spine
torso = cloth & ~limb
# ---- folds
wob = fbm(P * 9.0)
# limb rings near elbows / knees (compression folds), diagonal twist, decay away from the joint
lam = np.where(kind <= 2, 0.034, 0.042)
ring = np.sin(2 * np.pi * (tt / lam) + 2.2 * np.sin(th * 1.0 + 1.3 * wob) + 3.0 * wob)
prox = np.exp(-(joint / np.where(kind <= 2, 0.09, 0.11)) ** 2)
# back of the knee / inside of the elbow fold more than the front
inner = np.where(kind <= 2, 0.6 + 0.4 * np.cos(th - np.pi / 2), 0.6 + 0.4 * np.cos(th))
fold = ring * prox * inner * 0.0042
# pants bunching above the boots (bottom of the shin) and sleeve bunching at the wrist
bot = np.where(kind == 4, np.exp(-((P[:, 2] - 0.27) / 0.06) ** 2), 0) + np.where(kind == 2, np.exp(-((ax - 0.68) / 0.04) ** 2), 0)
fold += bot * np.sin(2 * np.pi * tt / 0.022 + 3 * wob) * 0.0032
disp[limb] += fold[limb]
# long gravity folds along the limbs (pants hang, sleeves droop)
long = ridged(np.stack([P[:, 0] * 22, P[:, 1] * 22, P[:, 2] * 4.0], 1))
disp[limb] += ((long - 0.9) * 0.0028)[limb]
# torso: crumple + horizontal folds at the waist (jacket bunched under the belt) and shoulders
crumple = ridged(P * np.array([14, 14, 8.0]))
disp[torso] += ((crumple - 0.9) * 0.0026)[torso]
waist = np.exp(-((z - 1.0) / 0.07) ** 2) * np.sin(2 * np.pi * z / 0.028 + 4 * wob)
disp[torso] += (waist * 0.0025)[torso]
# crotch / seat folds radiating from the crotch
cr = cloth & (z > 0.75) & (z < 0.95) & (ax < 0.16)
ang = np.arctan2(P[:, 2] - 0.93, P[:, 0])
disp[cr] += (np.sin(ang * 14 + 3 * wob) * 0.0022 * np.exp(-((0.93 - z) / 0.12) ** 2))[cr]
# seams: outer leg seam, inner leg seam, sleeve seams (thin grooves) + parallel stitch rows
def groove(dist, w=0.0016, depth=0.0011): return -depth * np.exp(-(dist / w) ** 2)
rad = np.where(limb, best, 0)
for target in (np.pi / 2, -np.pi / 2):
    dth = np.angle(np.exp(1j * (th - target)))
    disp[limb] += groove(np.abs(dth) * rad)[limb]
    st = np.abs(np.abs(dth) * rad - 0.004)
    stitch = (np.sin(2 * np.pi * tt / 0.004) > 0.3)
    disp[limb] += (groove(st, 0.0006, 0.00045) * stitch)[limb]
# boots: lace rows + sole welt crease ; gloves: knuckle creases
bootz = boot & (z > 0.06)
disp[bootz] += (np.sin(2 * np.pi * z / 0.012) * 0.0005 * (P[:, 1] < -0.02))[bootz]
disp[bootz] += groove(np.abs(z - 0.06), 0.002, 0.0015)[bootz]
gk = glove & (np.abs(ax - 0.80) < 0.06)
disp[gk] += (np.sin(2 * np.pi * ax / 0.016) * 0.0007)[gk]
# face under the balaclava (the mannequin head is featureless): brow, eye sockets, nose, cheekbones, mouth, chin
fx = P[:, 0]; fz = P[:, 2]; front = head & (P[:, 1] < -0.02)
yf = P[front, 1].min() if front.any() else -0.1
def g2(x0, z0, sx, sz): return np.exp(-(((fx - x0) / sx) ** 2 + ((fz - z0) / sz) ** 2))
face = (0.010 * g2(0, 1.668, 0.011, 0.026) + 0.004 * g2(0, 1.645, 0.016, 0.010)          # nose ridge + tip
        + 0.004 * g2(-0.033, 1.708, 0.026, 0.009) + 0.004 * g2(0.033, 1.708, 0.026, 0.009)  # brow
        - 0.006 * g2(-0.033, 1.688, 0.017, 0.011) - 0.006 * g2(0.033, 1.688, 0.017, 0.011)  # eye sockets
        + 0.003 * g2(-0.05, 1.655, 0.02, 0.015) + 0.003 * g2(0.05, 1.655, 0.02, 0.015)      # cheekbones
        - 0.0025 * g2(0, 1.618, 0.022, 0.004) + 0.003 * g2(0, 1.595, 0.02, 0.012))          # mouth line + chin
fw = np.clip((yf + 0.05 - P[:, 1]) / 0.05, 0, 1)
disp[head] += (face * fw)[head]
# balaclava knit ribs
disp[head] += (np.sin(2 * np.pi * z / 0.004) * 0.00025)[head]
P2 = P + N * disp[:, None]
me.vertices.foreach_set('co', P2.ravel()); me.update()
print('disp range', disp.min(), disp.max())

# material slots by region on the dense copy (0 camo, 1 glove, 2 boot, 3 balaclava, as build1)
for p in me.polygons:
    c = p.center; p.use_smooth = True
    p.material_index = 1 if abs(c.x) > 0.705 else 2 if (c.z < 0.235 and abs(c.x) < 0.3) else 3 if ((c.z > 1.585 and abs(c.x) < 0.13) or (c.z > 1.50 and abs(c.x) < 0.085)) else 0
# ---- gear copy: subdivide once for smoother bevels (detail comes from its bump shaders)
hg = gear.copy(); hg.data = gear.data.copy(); hg.name = 'HP_Gear'; bpy.context.scene.collection.objects.link(hg)
hp.hide_render = False
bpy.ops.wm.save_as_mainfile(filepath='./stage1.blend')
