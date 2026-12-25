# Soldiers v4: two artist-made avatars of the Microsoft Rocketbox library (MIT), one per team, turned into game models.
#   ATK = Military_Male_04 (recoloured desert), DEF = Police_Male_02 (recoloured navy, lettering removed).
# Per team: one 4096x2048 atlas (body | helmet, head, equipment, pistol), facial bones folded into the head, bones renamed
# DEF-* (names used by src/soldiers), team band painted on both upper arms, a subdivided 'Arms' mesh for the first-person
# view, and the animation clips (Rocketbox mocap for walk / jog / sprint; the CC0 UAL clips retargeted for the rest).
# usage: python3 -I build.py <rocketbox checkout> <UAL glb (former soldier.glb, git 0c8684d, decoded)> <outdir>
# then : node finish.mjs <outdir>/ATK.glb <repo>/public/assets/soldiers/soldier_atk.glb   (same for DEF)
import bpy, bmesh, sys, os, math
import numpy as np, cv2
from PIL import Image
from mathutils import Matrix, Vector, Quaternion
RB, UAL, OUT = sys.argv[1:4]  # also imported by ../zombie/build.py (same first arguments)
PRO = RB + '/Assets/Avatars/Professions/'; ANI = RB + '/Assets/Animations/'
TEAMS = {
    'ATK': dict(src='Military_Male_04', pre='sm005', suf='_acu', parts=['body', 'helmet', 'head', 'equipment'], band=(0.52, 0.09, 0.06)),
    'DEF': dict(src='Police_Male_02', pre='m158', suf='', parts=['body', 'helmet', 'head', 'equipment', 'pistol'], band=(0.12, 0.28, 0.58)),
}
SLOT = {'body': (0, 0, 2048, 2048), 'helmet': (2048, 0, 1024, 1024), 'head': (3072, 0, 1024, 1024), 'equipment': (2048, 1024, 1024, 1024), 'pistol': (3072, 1024, 1024, 1024)}
AW, AH = 4096, 2048
FING = {'0': 'thumb', '1': 'f_index', '2': 'f_middle', '3': 'f_ring', '4': 'f_pinky'}
NAME = {'Pelvis': 'hips', 'Spine': 'spine.001', 'Spine1': 'spine.002', 'Spine2': 'spine.003', 'Neck': 'neck', 'Head': 'head'}
for s in 'LR':
    NAME.update({f'{s} Clavicle': f'shoulder.{s}', f'{s} UpperArm': f'upper_arm.{s}', f'{s} Forearm': f'forearm.{s}', f'{s} Hand': f'hand.{s}',
                 f'{s} Thigh': f'thigh.{s}', f'{s} Calf': f'shin.{s}', f'{s} Foot': f'foot.{s}', f'{s} Toe0': f'toe.{s}'})
    for k, f in FING.items():
        for i, x in enumerate(('', '1', '2')): NAME[f'{s} Finger{k}{x}'] = f'{f}.0{i + 1}.{s}'
D = lambda n: 'DEF-' + n

# ---------------------------------------------------------------- textures
def tga(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32) / 255
def ramp(l, stops):
    xs = [s[0] for s in stops]; return np.stack([np.interp(l, xs, [s[1][c] for s in stops]) for c in range(3)], -1).astype(np.float32)
SAND = [(0, (.03, .03, .024)), (.18, (.14, .13, .09)), (.36, (.315, .285, .2)), (.55, (.53, .455, .33)), (.75, (.71, .625, .48)), (1, (.92, .86, .74))]
def recolour(team, part, c):
    if part == 'head' and team == 'ATK': return c
    l = c @ np.array([.3, .59, .11], np.float32)
    if team == 'ATK': return ramp(l, SAND)
    skin = np.clip((c[..., 0] - c[..., 2] * 1.35 - .04) * 9, 0, 1) * np.clip((c[..., 0] - .22) * 6, 0, 1)
    if part == 'body': skin = np.maximum(skin, np.clip((c[..., 0] - c[..., 2] - .05) * 14, 0, 1) * np.clip((c[..., 0] - .45) * 8, 0, 1))  # fingertips, nails
    skin = cv2.GaussianBlur(skin, (0, 0), 1.5)[..., None]
    v = np.clip(l * 1.75 + .018, 0, 1); v = np.where(v > .6, .6 + (v - .6) * .35, v)[..., None]
    return c * skin + v * np.array([.84, .95, 1.12], np.float32) * (1 - skin)
def clean(team, part, c, n):  # lettering of the police vest and of the helmet band (colour and relief)
    R = []
    if (team, part) == ('DEF', 'body'): R = [(885, 525, 1155, 640), (790, 840, 1000, 960)]
    for x0, y0, x1, y1 in R:
        m = np.zeros(c.shape[:2], np.uint8); w = c[y0:y1, x0:x1]
        yel = ((w[..., 0] - w[..., 2]) > .03).astype(np.uint8); m[y0:y1, x0:x1] = cv2.dilate(cv2.morphologyEx(yel, cv2.MORPH_CLOSE, np.ones((25, 25), np.uint8)), np.ones((9, 9), np.uint8))
        for a in (c, n):
            q = cv2.inpaint((a * 255).astype(np.uint8), m, 7, cv2.INPAINT_TELEA).astype(np.float32) / 255
            g = np.random.default_rng(3).normal(0, .012, c.shape[:2]).astype(np.float32)[..., None] if a is c else 0
            k = cv2.GaussianBlur(m.astype(np.float32), (0, 0), 2)[..., None]; a[:] = a * (1 - k) + (q + g) * k
    return c, n

def paint_band(ob, arm, col, nor, rgb):
    # texels whose 3D point lies on the upper arm between two heights: a coloured cloth band (keeps the folds of the sleeve)
    me = ob.data; me.calc_loop_triangles(); uv = me.uv_layers[0].data; gi = {g.index: g.name for g in ob.vertex_groups}
    P = np.zeros((AH, AW), np.float32)
    for s in 'LR':
        a, b = arm.data.bones[D(f'upper_arm.{s}')].head_local, arm.data.bones[D(f'forearm.{s}')].head_local; ax = b - a; L = ax.length; ax = ax / L
        up = {D(f'upper_arm.{s}'), D(f'shoulder.{s}'), D(f'forearm.{s}')}
        w = [sum(g.weight for g in v.groups if gi[g.group] in up) for v in me.vertices]
        for t in me.loop_triangles:
            if min(w[i] for i in t.vertices) < .45: continue
            h = np.array([(me.vertices[i].co - a).dot(ax) for i in t.vertices])
            if h.max() < .02 or h.min() > .2: continue
            q = np.array([(uv[l].uv[0] * AW, (1 - uv[l].uv[1]) * AH) for l in t.loops])
            x0, y0 = np.floor(q.min(0)).astype(int) - 2; x1, y1 = np.ceil(q.max(0)).astype(int) + 3
            X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
            (ax0, ay0), (bx, by), (cx, cy) = q; d = (by - cy) * (ax0 - cx) + (cx - bx) * (ay0 - cy)
            if abs(d) < 1e-6: continue
            u = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d; v = ((cy - ay0) * (X - cx) + (ax0 - cx) * (Y - cy)) / d; z = 1 - u - v
            ok = (u > -.03) & (v > -.03) & (z > -.03); H = u * h[0] + v * h[1] + z * h[2]
            e = np.minimum(H - .05, .138 - H) # band edges, metres from the shoulder joint
            K = np.where(ok, e, -1); sl = P[max(y0, 0):y1, max(x0, 0):x1]; np.maximum(sl, np.clip(K[max(0, -y0):, max(0, -x0):][:sl.shape[0], :sl.shape[1]] + .003, 0, 1), out=sl)
    k = np.clip((P - .002) / .0012, 0, 1)[..., None]; hem = np.exp(-((P - .0095) / .0011) ** 2)[..., None] * k
    l = (col @ np.array([.3, .59, .11], np.float32)); ls = cv2.GaussianBlur(l, (0, 0), 9); sh = (.62 + .9 * ls / max(1e-3, float(ls[P > .002].mean())) * .42)[..., None]
    yy, xx = np.mgrid[0:AH, 0:AW]; weave = (.95 + .05 * (((xx + yy) % 4) < 2))[..., None].astype(np.float32)
    col[:] = col * (1 - k) + np.array(rgb, np.float32) * sh * weave * (1 - .35 * hem) * k
    edge = np.exp(-((P - .0025) / .0014) ** 2)[..., None]; col *= 1 - .45 * edge

def textures(team, T):
    n0 = PRO + T['src'] + '/Textures/' + T['pre'] + '_'
    col = np.zeros((AH, AW, 3), np.float32) + .2; nor = np.zeros((AH, AW, 3), np.float32) + np.array([.5, .5, 1], np.float32); spc = np.zeros((AH, AW, 3), np.float32) + .1
    for p in T['parts']:
        x, y, w, h = SLOT[p]; s = '' if p in ('head',) else T['suf']
        c = tga(f'{n0}{p}_color{s}.tga'); n = tga(f'{n0}{p}_normal.tga'); sp = tga(f'{n0}{p}_specular.tga')
        c, n = clean(team, p, c, n); c = recolour(team, p, c)
        f = lambda a: cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA) if a.shape[:2] != (h, w) else a
        col[y:y + h, x:x + w] = f(c); nor[y:y + h, x:x + w] = f(n); spc[y:y + h, x:x + w] = f(sp)
    return col, nor, spc
def orm(col, spc):
    s = spc @ np.array([.33, .34, .33], np.float32); r = np.clip(.93 - s * 1.35, .28, .95)
    o = np.zeros_like(col); o[..., 0] = 1; o[..., 1] = r; o[..., 2] = np.clip((s - .5) * 1.6, 0, .8)
    return cv2.resize(o, (1024, 512), interpolation=cv2.INTER_AREA)
def save(p, a): cv2.imwrite(p, cv2.cvtColor((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8), cv2.COLOR_RGB2BGR)); return bpy.data.images.load(p)

# ---------------------------------------------------------------- model
def act(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def load_avatar(team, T):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.fbx(filepath=f"{PRO}{T['src']}/Export/{T['src']}.fbx", use_anim=False)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ob = next(o for o in bpy.data.objects if o.type == 'MESH')
    mw = ob.matrix_world.copy(); ob.parent = None; ob.matrix_world = mw
    for o in [o for o in bpy.data.objects if o not in (arm, ob)]: bpy.data.objects.remove(o)
    arm.animation_data_clear(); arm.parent = None
    for o in (arm, ob): act(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # facial bones -> head
    keep = {'Bip01 ' + k for k in NAME}; gone = [b.name for b in arm.data.bones if b.name not in keep]
    hg = ob.vertex_groups['Bip01 Head']; gn = {g.index: g.name for g in ob.vertex_groups}
    for v in ob.data.vertices:
        w = sum(g.weight for g in v.groups if gn[g.group] in gone)
        if w: hg.add([v.index], w, 'ADD')
    for n in gone:
        if n in ob.vertex_groups: ob.vertex_groups.remove(ob.vertex_groups[n])
    act(arm); bpy.ops.object.mode_set(mode='EDIT'); eb = arm.data.edit_bones
    for n in gone: eb.remove(eb[n])
    for s in 'LR': eb[f'Bip01 {s} Thigh'].parent = eb['Bip01 Pelvis']; eb[f'Bip01 {s} Clavicle'].parent = eb['Bip01 Spine2']
    for b in eb: b.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')
    for k, n in NAME.items(): arm.data.bones['Bip01 ' + k].name = D(n)  # vertex groups follow
    for k, n in NAME.items():
        if 'Bip01 ' + k in ob.vertex_groups: ob.vertex_groups['Bip01 ' + k].name = D(n)
    # one atlas
    me = ob.data; uv = me.uv_layers[0]; mats = [m.name.split('_', 1)[1] for m in me.materials]
    bm = bmesh.new(); bm.from_mesh(me); drop = [f for f in bm.faces if mats[f.material_index] not in T['parts']]; bmesh.ops.delete(bm, geom=drop, context='FACES'); bm.to_mesh(me); bm.free(); uv = me.uv_layers[0]
    for p in me.polygons:
        x, y, w, h = SLOT[mats[p.material_index]]
        for l in p.loop_indices:
            u, v = uv.data[l].uv; uv.data[l].uv = ((x + u * w) / AW, 1 - (y + (1 - v) * h) / AH)
    for p in me.polygons: p.material_index = 0
    while len(me.uv_layers) > 1: me.uv_layers.remove(me.uv_layers[-1])
    col, nor, spc = textures(team, T); paint_band(ob, arm, col, nor, T['band'])
    me.materials.clear(); m = bpy.data.materials.new('Soldier'); m.use_nodes = True; me.materials.append(m); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    def tex(img, cs):
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; img.colorspace_settings.name = cs; return t
    c = tex(save(f'{OUT}/{team}_col.png', col), 'sRGB'); nt.links.new(c.outputs[0], b.inputs['Base Color'])
    n = tex(save(f'{OUT}/{team}_nor.png', nor), 'Non-Color'); k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs[0], k.inputs[1]); nt.links.new(k.outputs[0], b.inputs['Normal'])
    o = tex(save(f'{OUT}/{team}_orm.png', orm(col, spc)), 'Non-Color'); sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(o.outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], b.inputs['Roughness']); nt.links.new(sp.outputs[2], b.inputs['Metallic'])
    ob.name = 'Soldier_LOD0'; arm.name = 'Rig'
    for md in list(ob.modifiers): ob.modifiers.remove(md)
    # first-person arms: sleeves + gloves, smoothed (one Catmull-Clark level)
    ar = ob.copy(); ar.data = me.copy(); ar.name = 'Arms'; bpy.context.scene.collection.objects.link(ar)
    gi = {g.index: g.name for g in ar.vertex_groups}; isarm = lambda n: any(k in n for k in ('arm', 'hand', 'f_', 'thumb'))
    bm = bmesh.new(); bm.from_mesh(ar.data); dl = bm.verts.layers.deform.verify()
    bad = [v for v in bm.verts if sum(w for g, w in v[dl].items() if isarm(gi[g])) < .5]
    bmesh.ops.delete(bm, geom=bad, context='VERTS'); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    # equipment that hangs next to the arms goes: keep the two big islands
    seen, isl = set(), []
    for v0 in bm.verts:
        if v0 in seen: continue
        st, c_ = [v0], []; seen.add(v0)
        while st:
            v = st.pop(); c_.append(v)
            for e in v.link_edges:
                q = e.other_vert(v)
                if q not in seen: seen.add(q); st.append(q)
        isl.append(c_)
    print('arm islands', sorted((len(i) for i in isl), reverse=True)[:12])
    bmesh.ops.delete(bm, geom=[v for i in isl if len(i) < 20 for v in i], context='VERTS')
    bm.to_mesh(ar.data); bm.free(); act(ar)
    md = ar.modifiers.new('s', 'SUBSURF'); md.levels = 1; md.uv_smooth = 'PRESERVE_BOUNDARIES'; bpy.ops.object.modifier_apply(modifier='s')
    if ar.data.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.shade_smooth()
    act(ar); bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4); bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False)
    for o in (ob, ar): o.parent = arm; md = o.modifiers.new('a', 'ARMATURE'); md.object = arm
    ob.data.calc_loop_triangles(); ar.data.calc_loop_triangles(); print(team, 'tris', len(ob.data.loop_triangles), 'arms', len(ar.data.loop_triangles))
    return arm

# ---------------------------------------------------------------- clips
R3 = lambda m: np.array(m.to_3x3().normalized())
def slerp3(a, b, k): return np.array(Matrix(a).to_quaternion().slerp(Matrix(b).to_quaternion(), k).to_matrix())
class Target:
    def __init__(s, arm):
        s.arm = arm; s.order = []
        def walk(b): s.order.append(b.name); [walk(c) for c in b.children]
        for b in arm.data.bones:
            if not b.parent: walk(b)
        s.rest = {b.name: b.matrix_local.copy() for b in arm.data.bones}; s.par = {b.name: b.parent.name if b.parent else None for b in arm.data.bones}
        s.head = {n: np.array(m.translation) for n, m in s.rest.items()}
        for p in arm.pose.bones: p.rotation_mode = 'QUATERNION'
    def fk(s, rot, hips):
        pos = {}
        for n in s.order:
            p = s.par[n]; pos[n] = hips if p is None else pos[p] + rot[p] @ R3(s.rest[p]).T @ (s.head[n] - s.head[p])
        return pos
    def write(s, name, frames, fps=30):
        a = bpy.data.actions.new(name); a.use_fake_user = True; s.arm.animation_data_create().action = a; prev = {}
        for i, (rot, hips) in enumerate(frames):
            for n in s.order:
                pb = s.arm.pose.bones[n]; r = R3(s.rest[n]); p = s.par[n]
                base = rot[p] @ R3(s.rest[p]).T @ r if p else r
                q = Matrix(base.T @ rot[n]).to_quaternion()
                if n in prev and prev[n].dot(q) < 0: q.negate()
                prev[n] = q; pb.rotation_quaternion = q; pb.keyframe_insert('rotation_quaternion', frame=i)
                if not p: pb.location = r.T @ (hips - s.head[n]); pb.keyframe_insert('location', frame=i)
        print('clip', name, len(frames))
def sample(src, f): sc = bpy.context.scene; sc.frame_set(int(math.floor(f)), subframe=f - math.floor(f)); bpy.context.view_layer.update()
UP = ('spine', 'neck', 'head', 'shoulder')
def mocap(T, path, name, N=24):
    before = set(bpy.data.objects); ba = set(bpy.data.actions); bpy.ops.import_scene.fbx(filepath=path); A = next(o for o in bpy.data.objects if o not in before and o.type == 'ARMATURE')
    per = max(a.frame_range[1] - a.frame_range[0] for a in set(bpy.data.actions) - ba); f0 = 1.0
    ix = {k: 'Bip01 ' + k for k in NAME}; H = lambda k: np.array(A.matrix_world @ A.pose.bones[ix[k]].head)
    P = []; n = int(per)
    for i in range(n): sample(A, f0 + i); P.append((H('Pelvis'), H('L Foot'), H('R Foot')))
    sample(A, f0 + per); move = H('Pelvis') - P[0][0]
    rel = np.array([-(p[1][1] - p[2][1]) for p in P]); ph = np.angle(np.sum(rel * np.exp(-2j * np.pi * np.arange(n) / n))); sh = -ph / (2 * np.pi)
    fr = []; r0 = {k: R3(T.rest[D(v)]) for k, v in NAME.items()}
    for i in range(N + 1):
        t = ((i / N + sh) % 1) * per; sample(A, f0 + t); rot = {}
        for k, v in NAME.items():
            m = R3(A.matrix_world @ A.pose.bones[ix[k]].matrix)
            if v.startswith(UP): m = slerp3(r0[k], m, .45)
            rot[D(v)] = m if not ('f_' in v or 'thumb' in v) else None
        fix(T, rot); hp = H('Pelvis') - move * (t / per); hp[1] -= 0
        fr.append((rot, hp))
    c = np.mean([f[1][:2] for f in fr], 0); fr = [(r, np.array([h[0] - c[0], h[1] - c[1] + T.head[D('hips')][1], h[2]])) for r, h in fr]
    ground(T, fr); T.write(name, fr); print('  cycle', name, 'metres', round(float(-move[1]), 3), 'native speed', round(float(-move[1]) / (per / 30), 2))
    for o in set(bpy.data.objects) - before: bpy.data.objects.remove(o)
    for a in set(bpy.data.actions) - ba:
        if a.name != name: bpy.data.actions.remove(a)
def fix(T, rot):  # fingers: rest pose carried by the hand (posed at runtime)
    for n in T.order:
        if rot.get(n) is None: p = T.par[n]; rot[n] = rot[p] @ R3(T.rest[p]).T @ R3(T.rest[n])
def ground(T, fr):
    low = 9
    for r, h in fr: p = T.fk(r, h); low = min(low, *(p[D(f'toe.{s}')][2] - T.head[D(f'toe.{s}')][2] for s in 'LR'), *(p[D(f'foot.{s}')][2] - T.head[D(f'foot.{s}')][2] for s in 'LR'))
    for i, (r, h) in enumerate(fr): fr[i] = (r, h - np.array([0, 0, low]))
    print('  ground shift', round(float(low), 3))
AIM = {'shoulder': 'upper_arm', 'upper_arm': 'forearm', 'forearm': 'hand', 'thigh': 'shin', 'shin': 'foot', 'foot': 'toe'}
def rot_between(a, b): return np.array(Vector(a).rotation_difference(Vector(b)).to_matrix())
def ual(T, clips):
    before = set(bpy.data.objects); ba = set(bpy.data.actions); bpy.ops.import_scene.gltf(filepath=UAL); new = set(bpy.data.objects) - before
    A = next(o for o in new if o.type == 'ARMATURE'); bones = A.data.bones; acts = {a.name: a for a in set(bpy.data.actions) - ba}
    W = lambda m: A.matrix_world @ m
    sr = {n: R3(W(bones[n].matrix_local)) for n in T.order if n in bones}; sh = {n: np.array(W(bones[n].matrix_local).translation) for n in sr}; al = {}
    for n in T.order:
        q = n[4:].rsplit('.', 1); c = AIM.get(q[0]); al[n] = np.eye(3)
        if c and n in sr: c = D(f'{c}.{q[1]}'); al[n] = rot_between(T.head[c] - T.head[n], sh[c] - sh[n])
    k = T.head[D('hips')][2] / sh[D('hips')][2]; print('ual missing', [n for n in T.order if n not in sr][:4], 'hips scale', round(k, 3))
    for key, name, cyc, N in clips:
        a = next(v for n, v in acts.items() if n.startswith(key)); A.animation_data_create()
        for t in list(A.animation_data.nla_tracks): A.animation_data.nla_tracks.remove(t)
        A.animation_data.action = a
        if hasattr(A.animation_data, 'action_slot') and a.slots: A.animation_data.action_slot = a.slots[0]
        f0, f1 = a.frame_range; per = f1 - f0; hd = lambda n: np.array(A.matrix_world @ A.pose.bones[D(n)].head); sft = 0
        if cyc:
            n = 48; rel = []
            for i in range(n): sample(A, f0 + per * i / n); rel.append(-(hd('foot.L')[1] - hd('foot.R')[1]))
            sft = -np.angle(np.sum(np.array(rel) * np.exp(-2j * np.pi * np.arange(n) / n))) / (2 * np.pi)
            print('  ', name, 'step', round(float(np.ptp(rel)), 2))
        fr = []
        for i in range(N + 1):
            t = ((i / N + sft) % 1) * per if cyc else per * i / N
            sample(A, f0 + t); rot = {}
            for b in T.order:
                rot[b] = None if ('f_' in b or 'thumb' in b or b not in sr) else R3(A.matrix_world @ A.pose.bones[b].matrix) @ sr[b].T @ al[b] @ R3(T.rest[b])
            fix(T, rot); h = hd('hips'); fr.append((rot, np.array([h[0] * k, h[1] * k, h[2] * k])))
        if name != 'death': ground(T, fr)
        T.write(name, fr)
    for o in new: bpy.data.objects.remove(o)

if __name__ == '__main__':
    for team, T in TEAMS.items():
        arm = load_avatar(team, T)
        if team == 'ATK':
            bpy.context.scene.render.fps = 30; tg = Target(arm); X = ANI + 'all_animations_max_motextr_xy/'
            mocap(tg, X + 'm_walk_neutral.max.fbx', 'walk'); mocap(tg, X + 'm_run_neutral.max.fbx', 'jog'); mocap(tg, X + 'm_run_fast_01.max.fbx', 'sprint')
            ual(tg, [('Idle_Loop', 'idle', False, 40), ('Crouch_Idle_Loop', 'cidle', False, 40), ('Crouch_Fwd_Loop', 'cwalk', True, 24), ('Death01', 'death', False, 60)])
            for a in list(bpy.data.actions):
                if a.name not in ('walk', 'jog', 'sprint', 'idle', 'cidle', 'cwalk', 'death'): bpy.data.actions.remove(a)
            arm.animation_data.action = None
            for p in arm.pose.bones: p.rotation_quaternion = (1, 0, 0, 0); p.location = (0, 0, 0)
        for n in ('hips', 'neck', 'upper_arm.L', 'hand.L', 'thigh.L', 'foot.L'): print(' ', team, n, [round(x, 3) for x in arm.data.bones[D(n)].head_local])
        bpy.ops.wm.save_as_mainfile(filepath=f'{OUT}/{team}.blend')
        bpy.ops.export_scene.gltf(filepath=f'{OUT}/{team}.glb', export_format='GLB', export_animations=team == 'ATK', export_animation_mode='ACTIONS', export_tangents=False, export_yup=True, export_image_format='AUTO', export_def_bones=False, export_optimize_animation_size=False)
        print('wrote', team, os.path.getsize(f'{OUT}/{team}.glb'))
