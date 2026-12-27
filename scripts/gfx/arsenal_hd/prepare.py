# Arsenal HD v2, step 1 of 2 (Blender as a python module: pip install bpy pillow numpy): CC0 sources -> <out>/<id>.glb
# usage: python prepare.py <sources dir> <out dir> <id> ...      ids: p9 kr7 enclume brisant sr3 vega frelon c2
# Each GLB: barrel -Z, up +Y, metres, bore on x = 0 / y = 0 at the magazine well (y) ; one mesh per moving part, named
# body / mag / slide / charger / pump / bolt_handle / scope / gear. Sources without textures (vega, frelon, drum + bipod of
# the enclume) get theirs baked here with Cycles: worn edges, scratches, grime in the corners, fine grain.
# Step 2: pack.mjs (texture sizes, third-person versions, compression).
import bpy, bmesh, sys, math, os, random
import numpy as np
from mathutils import Matrix, Vector
SRC, OUT, IDS = (sys.argv[1], sys.argv[2], sys.argv[3:]) if __name__ == '__main__' else ('', '', []) # imported by models.py for its helpers
SIZE = int(os.environ.get('BAKE', 1024))
sc = lambda: bpy.context.scene

# ---------------------------------------------------------------- geometry helpers
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def load(f):
    if f.endswith('.blend'): bpy.ops.wm.open_mainfile(filepath=f, use_scripts=False, load_ui=False)
    else: reset(); bpy.ops.import_scene.gltf(filepath=f)
def lighter(o, bevel=1, subsurf=1):
    for m in o.modifiers:
        if m.type == 'BEVEL': m.segments = min(m.segments, bevel)
        if m.type == 'SUBSURF': m.levels = min(m.levels, subsurf)
def freeze(o, M=Matrix()):
    """evaluated copy of an object (modifiers applied), in world space x M"""
    dg = bpy.context.evaluated_depsgraph_get(); me = bpy.data.meshes.new_from_object(o.evaluated_get(dg), depsgraph=dg)
    me.transform(M @ o.matrix_world); n = bpy.data.objects.new(o.name + '_f', me); sc().collection.objects.link(n)
    if (M @ o.matrix_world).determinant() < 0: me.flip_normals()
    return n
def only(keep):
    for o in list(bpy.data.objects):
        if o not in keep: bpy.data.objects.remove(o)
def select(objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.hide_set(False); o.hide_select = False; o.hide_viewport = False; o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
def join(objs, name):
    select(objs)
    if len(objs) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = o.data.name = name; return o
def bounds(objs):
    P = np.concatenate([np.array([v.co for v in o.data.vertices]) for o in objs]); return P.min(0), P.max(0)
def scale_to(objs, length):
    lo, hi = bounds(objs); s = length / (hi[1] - lo[1]); M = Matrix.Scale(s, 4) @ Matrix.Translation(-Vector((lo + hi) / 2))
    for o in objs: o.data.transform(M)
def move(objs, d):
    for o in objs: o.data.transform(Matrix.Translation(d))
def loose(o):
    """loose parts of a mesh (welded by position): list of (vertex ids, lo, hi)"""
    V = np.array([v.co for v in o.data.vertices]); par = list(range(len(V))); key = {}
    def f(x):
        while par[x] != x: par[x] = par[par[x]]; x = par[x]
        return x
    for i, v in enumerate(V):
        k = tuple(np.round(v, 5)); j = key.setdefault(k, i); par[i] = j
    for p in o.data.polygons:
        a = f(p.vertices[0])
        for q in p.vertices[1:]: par[f(q)] = a
    C = {}
    for i in range(len(V)): C.setdefault(f(i), []).append(i)
    return [(set(c), V[c].min(0), V[c].max(0)) for c in C.values()]
def split(o, name, test, faces=None):
    """moves the loose parts for which test(lo, hi) holds (or the faces for which faces(centre) holds) to a new object"""
    ids = set()
    for c, lo, hi in loose(o) if test else []:
        if test(lo, hi): ids |= c
    n = o.copy(); n.data = o.data.copy(); sc().collection.objects.link(n); n.name = n.data.name = name
    for ob, keep in ((o, False), (n, True)):
        bm = bmesh.new(); bm.from_mesh(ob.data); bm.verts.ensure_lookup_table()
        inside = lambda f: (all(v.index in ids for v in f.verts) if test else faces(f.calc_center_median()))
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if inside(f) != keep], context='FACES'); bm.to_mesh(ob.data); bm.free()
    assert len(n.data.polygons), f'{name}: nothing selected'
    return n
def smooth(objs, deg=35):
    for o in objs:
        for p in o.data.polygons: p.use_smooth = True
        o.data.set_sharp_from_angle(angle=math.radians(deg))
def tris(o): return sum(len(p.vertices) - 2 for p in o.data.polygons)
def decimate(o, n):
    t = tris(o)
    if t > n: select([o]); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = n / t; bpy.ops.object.modifier_apply(modifier='d')
def mesh(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); sc().collection.objects.link(o); return o
def tube(a, b, r, seg=20, r2=None, name='t'):
    a, b = Vector(a), Vector(b); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r2 or r, depth=(b - a).length)
    bm.transform(Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4()); return mesh(name, bm)
def cube(c, s, bev=0.002, name='c'):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1); bm.transform(Matrix.Translation(c) @ Matrix.Diagonal((*s, 1)))
    if bev: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=2, affect='EDGES')
    return mesh(name, bm)

# ---------------------------------------------------------------- baked textures
FIN = { # base colour, metallic, roughness, wear amount, wear colour
    'steel':   ((0.030, 0.031, 0.034), 0.75, 0.40, 1.0, (0.42, 0.41, 0.39)),
    'park':    ((0.055, 0.056, 0.054), 0.55, 0.52, 0.9, (0.40, 0.39, 0.37)),
    'polymer': ((0.028, 0.028, 0.030), 0.0, 0.58, 0.35, (0.13, 0.13, 0.13)),
    'grey':    ((0.052, 0.055, 0.058), 0.0, 0.55, 0.5, (0.26, 0.26, 0.25)),
    'sand':    ((0.235, 0.180, 0.110), 0.0, 0.60, 0.55, (0.10, 0.09, 0.075)),
    'olive':   ((0.075, 0.080, 0.045), 0.05, 0.62, 0.6, (0.30, 0.29, 0.27)),
}
PLASTIC = {'sand', 'polymer', 'grey'} # worn edges stay plastic, no bare metal
def finish(kind):
    n = 'fin_' + kind
    if n in bpy.data.materials: return bpy.data.materials[n]
    col, met, rou, wear, wcol = FIN[kind]
    m = bpy.data.materials.new(n); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear()
    add = lambda t, **k: (lambda x: ([setattr(x, a, b) for a, b in k.items()], x)[1])(N.new(t))
    def math_(op, a, b=None, clamp=False):
        x = add('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: L.new(v, x.inputs[i])
        return x.outputs[0]
    def noise(scale, detail=4, stretch=(1, 1, 1)):
        tc = add('ShaderNodeTexCoord'); mp = add('ShaderNodeMapping'); mp.inputs['Scale'].default_value = stretch
        x = add('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale; x.inputs['Detail'].default_value = detail
        L.new(tc.outputs['Object'], mp.inputs[0]); L.new(mp.outputs[0], x.inputs['Vector']); return x.outputs['Fac']
    def ramp(v, a, b):
        x = add('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP'); L.new(v, x.inputs['Value']); x.inputs['From Min'].default_value = a; x.inputs['From Max'].default_value = b; return x.outputs['Result']
    def mix(f, a, b):
        x = add('ShaderNodeMix', data_type='RGBA'); L.new(f, x.inputs['Factor'])
        for s, v in (('A', a), ('B', b)):
            k = [i for i in x.inputs if i.name == s and i.type == 'RGBA'][0]
            if isinstance(v, tuple): k.default_value = (*v, 1)
            else: L.new(v, k)
        return [o for o in x.outputs if o.type == 'RGBA'][0]
    geo = add('ShaderNodeNewGeometry'); bev = add('ShaderNodeBevel', samples=6); bev.inputs['Radius'].default_value = 0.0016
    dot = add('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L.new(bev.outputs[0], dot.inputs[0]); L.new(geo.outputs['Normal'], dot.inputs[1])
    big, mid, fine = noise(26), noise(190, 6), noise(900, 3)
    edge = math_('MULTIPLY', ramp(dot.outputs['Value'], 0.995, 0.90), ramp(math_('ADD', math_('MULTIPLY', big, 0.6), math_('MULTIPLY', mid, 0.5)), 0.46, 0.66))
    scr = math_('MULTIPLY', ramp(noise(60, 2, (1, 0.12, 9)), 0.70, 0.76), ramp(big, 0.5, 0.65))
    w = math_('MULTIPLY', math_('MAXIMUM', edge, math_('MULTIPLY', scr, 0.45)), wear, True)
    ao = add('ShaderNodeAmbientOcclusion', samples=8); ao.inputs['Distance'].default_value = 0.022
    occ = ramp(ao.outputs['AO'], 0.15, 0.95)
    dark, light = tuple(c * 0.82 for c in col), tuple(min(1, c * 1.2) for c in col)
    c = mix(ramp(math_('ADD', math_('MULTIPLY', big, 0.6), math_('MULTIPLY', mid, 0.4)), 0.35, 0.65), dark, light)
    dust = math_('MULTIPLY', math_('MULTIPLY', math_('SUBTRACT', 1.0, occ), ramp(mid, 0.42, 0.62)), 0.22)
    c = mix(w, mix(dust, c, (0.20, 0.17, 0.13)), wcol)
    c = mix(math_('ADD', math_('MULTIPLY', occ, 0.62), 0.38, True), (0.004, 0.004, 0.004), c)
    r = math_('ADD', math_('ADD', math_('MULTIPLY', math_('SUBTRACT', big, 0.5), 0.35), math_('MULTIPLY', math_('SUBTRACT', fine, 0.5), 0.22)), rou)
    r = math_('ADD', math_('SUBTRACT', r, math_('MULTIPLY', w, 0.12)), math_('MULTIPLY', math_('SUBTRACT', 1.0, occ), 0.25), True)
    k = math_('MAXIMUM', math_('MULTIPLY', w, 0.0 if kind in PLASTIC else 0.95), met)
    arm = add('ShaderNodeCombineColor'); arm.inputs[0].default_value = 1; L.new(r, arm.inputs[1]); L.new(k, arm.inputs[2])
    bump = add('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.16 if met < 0.3 else 0.08; bump.inputs['Distance'].default_value = 0.0006
    L.new(fine, bump.inputs['Height']); L.new(bev.outputs[0], bump.inputs['Normal'])
    bs = add('ShaderNodeBsdfPrincipled'); L.new(bump.outputs[0], bs.inputs['Normal']); L.new(c, bs.inputs['Base Color'])
    em = add('ShaderNodeEmission'); add('ShaderNodeOutputMaterial', name='out'); add('ShaderNodeTexImage', name='bake')
    m['c'], m['arm'] = c.node.name, arm.name
    return m
def paint(o, rule):
    """rule: a finish name, or f(face centre, face normal, old material name) -> finish name"""
    old = [s.material.name if s.material else '' for s in o.material_slots] or ['']; me = o.data
    kinds = [rule if isinstance(rule, str) else rule(p.center, p.normal, old[min(p.material_index, len(old) - 1)]) for p in me.polygons]
    names = sorted(set(kinds)); me.materials.clear()
    for k in names: me.materials.append(finish(k))
    for p, k in zip(me.polygons, kinds): p.material_index = names.index(k)
def bake(objs, name, size=SIZE, margin=6):
    """one texture set for all the objects: unwrap together, bake colour / ORM / normal, plain textured material"""
    s = sc(); s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = 12; s.cycles.use_denoising = False; s.render.bake.margin = margin; s.render.bake.use_clear = False
    for o in objs:
        while o.data.uv_layers: o.data.uv_layers.remove(o.data.uv_layers[0])
        o.data.uv_layers.new(name='UVMap')
    select(objs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0.0025, area_weight=0.3); bpy.ops.uv.pack_islands(margin=0.0025, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    mats = {sl.material for o in objs for sl in o.material_slots}; img = {}
    for ch in ('col', 'arm', 'nor'):
        im = img[ch] = bpy.data.images.new(f'{name}_{ch}', size, size); im.colorspace_settings.name = 'sRGB' if ch == 'col' else 'Non-Color'
        for m in mats:
            N, L = m.node_tree.nodes, m.node_tree.links; N['bake'].image = im; N.active = N['bake']; out = N['out'].inputs[0]
            em = next(n for n in N if n.type == 'EMISSION'); bs = next(n for n in N if n.type == 'BSDF_PRINCIPLED')
            if ch == 'nor': L.new(bs.outputs[0], out)
            else:
                src = next(o for o in N[m[('c' if ch == 'col' else 'arm')]].outputs if o.type == 'RGBA'); L.new(src, em.inputs[0]); L.new(em.outputs[0], out)
        select(objs); bpy.ops.object.bake(type='NORMAL' if ch == 'nor' else 'EMIT')
    m = textured(name, img['col'], img['nor'], img['arm'])
    for o in objs:
        o.data.materials.clear(); o.data.materials.append(m)
        for p in o.data.polygons: p.material_index = 0
def textured(name, col, nor, arm):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']
    T = {}
    for k, im in (('col', col), ('nor', nor), ('arm', arm)):
        T[k] = N.new('ShaderNodeTexImage'); T[k].image = im
        if not im.packed_file: im.pack()
    L.new(T['col'].outputs[0], b.inputs['Base Color']); nm = N.new('ShaderNodeNormalMap'); L.new(T['nor'].outputs[0], nm.inputs['Color']); L.new(nm.outputs[0], b.inputs['Normal'])
    sp = N.new('ShaderNodeSeparateColor'); L.new(T['arm'].outputs[0], sp.inputs[0]); L.new(sp.outputs[1], b.inputs['Roughness']); L.new(sp.outputs[2], b.inputs['Metallic']); return m
def pix(im): a = np.empty(im.size[0] * im.size[1] * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(im.size[1], im.size[0], 4)
def image(name, a, srgb):
    im = bpy.data.images.new(name, a.shape[1], a.shape[0]); im.colorspace_settings.name = 'sRGB' if srgb else 'Non-Color'
    b = np.ones((*a.shape[:2], 4), np.float32); b[..., :3] = np.clip(a[..., :3], 0, 1); im.pixels.foreach_set(b.ravel()); im.update(); im.pack(); return im
def woodmask(c): # warm, saturated pixels
    mx, mn = c[..., :3].max(-1), c[..., :3].min(-1); return np.clip(((mx - mn) / (mx + 1e-3) - 0.28) / 0.18, 0, 1) * (c[..., 0] >= c[..., 2])
def export(wid, objs):
    only(objs)
    for o in objs: print('PART', wid, o.name, tris(o), *['%.3f..%.3f' % (a, b) for a, b in zip(*bounds([o]))])
    select(objs); bpy.ops.export_scene.gltf(filepath=f'{OUT}/{wid}.glb', export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_animations=False)

# ---------------------------------------------------------------- weapons
Rz = lambda d: Matrix.Rotation(math.radians(d), 4, 'Z')
def p9():
    load(f'{SRC}/service_pistol_2k.gltf'); G = lambda n: bpy.data.objects['service_pistol_' + n]
    parts = {'body': ['pistol_a', 'trigger_a', 'hammer_a'], 'slide': ['slide_a'], 'mag': ['magazine_empty']}; out = []
    for k, ns in parts.items():
        fs = [freeze(G(n), Rz(90) @ (Matrix.Translation((0.1, 0, -0.15)) if n == 'magazine_empty' else Matrix())) for n in ns]; out.append(join(fs, k))
    return out
def akm():
    load(f'{SRC}/akm54.blend'); o = freeze(bpy.data.objects['AKM']); only([o]); scale_to([o], 0.88); move([o], (0.0085, 0, -0.078)); o.name = 'body'
    return o, split(o, 'mag', lambda lo, hi: lo[2] < -0.18 and hi[2] < 0)
AK_BOLT = lambda lo, hi: hi[0] > 0.03 and lo[2] > 0 # bolt carrier and its handle
def akm_mat(name, fn=None):
    src = bpy.data.materials['Material']; I = {i.name.split('_')[1].split('.')[0]: i for i in bpy.data.images if i.name.startswith('Material_')}
    for i in I.values(): i.scale(2048, 2048)
    col, ao, r, m = (pix(I[k]) for k in ('BaseColor', 'AmbientOcclusion', 'Roughness', 'Metallic')); c = col[..., :3] * (0.45 + 0.55 * ao[..., :1])
    if fn: c = fn(c)
    return textured(name, image(name + '_col', c, True), I['Normal'], image('akm_arm', np.stack([np.ones_like(r[..., 0]), r[..., 0], m[..., 0]], -1), False))
def dress(objs, m):
    for o in objs:
        o.data.materials.clear(); o.data.materials.append(m)
        for p in o.data.polygons: p.material_index = 0
def kr7():
    o, mag = akm(); ch = split(o, 'charger', AK_BOLT); dress([o, mag, ch], akm_mat('akm', lambda c: c * (1 - 0.12 * woodmask(c))[..., None])); return [o, mag, ch]
def enclume():
    o, mag = akm(); bpy.data.objects.remove(mag); ch = split(o, 'charger', AK_BOLT)
    for v in o.data.vertices: # long heavy barrel
        if v.co.y > 0.31: v.co.y += 0.13
        if v.co.y > 0.45 and abs(v.co.z) < 0.02: v.co.x *= 1.15
    def black(c): w = woodmask(c)[..., None]; g = c.mean(-1, keepdims=True); return c * (1 - w) + w * g * np.array([0.40, 0.41, 0.42])
    dress([o, ch], akm_mat('rpk', black))
    W = [tube((-0.030, 0.045, -0.128), (0.030, 0.045, -0.128), 0.076, 48), tube((-0.033, 0.045, -0.128), (0.033, 0.045, -0.128), 0.066, 48), tube((-0.036, 0.045, -0.128), (0.037, 0.045, -0.128), 0.021, 24)]
    for k in range(10):
        a = k / 10 * math.tau; W.append(cube((0, 0, 0), (0.0675, 0.005, 0.034), 0.0015)); W[-1].data.transform(Matrix.Translation((0, 0.045, -0.128)) @ Matrix.Rotation(a, 4, 'X') @ Matrix.Translation((0, 0, 0.044)))
    W += [cube((0.040, 0.045, -0.128), (0.008, 0.008, 0.052), 0.002), cube((0, 0.018, -0.045), (0.026, 0.062, 0.075), 0.004), cube((0, 0.018, -0.052), (0.029, 0.066, 0.010), 0.002)]
    drum = join(W, 'mag'); lo = 0.45
    B = [cube((0, lo, -0.012), (0.030, 0.026, 0.030), 0.004)]
    for s in (-1, 1): # folded bipod
        B += [tube((s * 0.012, lo, -0.022), (s * 0.019, lo - 0.225, -0.034), 0.0052, 14), tube((s * 0.0165, lo - 0.12, -0.029), (s * 0.0192, lo - 0.232, -0.0345), 0.0068, 14), cube((s * 0.0195, lo - 0.243, -0.035), (0.013, 0.026, 0.012), 0.003)]
    gear = join(B, 'gear'); smooth([drum, gear]); paint(drum, lambda c, n, m: 'olive' if abs(c.x) > 0.0295 or c.z < -0.09 else 'park'); paint(gear, 'park'); bake([drum, gear], 'rpk_gear', 1024)
    return [o, ch, drum, gear]
def brisant():
    load(f'{SRC}/lightning.glb'); o = freeze(next(x for x in bpy.data.objects if x.type == 'MESH' and x.name.startswith('Lightning')), Rz(180)); only([o]); o.vertex_groups.clear(); scale_to([o], 0.97)
    move([o], (0, 0, -0.077)); o.name = 'body'
    pump = split(o, 'pump', lambda lo, hi: (lo[1] > -0.01 and hi[1] < 0.125 and lo[2] < -0.04) or (lo[1] > -0.155 and hi[1] < -0.06 and lo[2] > -0.012 and hi[2] < 0.008))
    for v in o.data.vertices: # shorter, stouter barrel and tube: a 12-gauge, not a carbine
        y = v.co.y
        if y > 0.14: v.co.y = 0.14 + (y - 0.14) * 0.52
        if y > -0.03 and abs(v.co.x) < 0.011: v.co.x *= 1.35
    return [o, pump]
def sr3():
    load(f'{SRC}/lee.blend'); o = freeze(bpy.data.objects['FP Hunting Rifle'], Rz(90 + 180)); only([o]); scale_to([o], 1.0); o.name = 'body'
    lo, hi = bounds([o]); move([o], (-0.0045 + 0.009, 0, -0.060))
    bpy.data.objects.remove(split(o, 'cartridge', lambda lo, hi: lo[1] > -0.035 and hi[1] < 0.02 and hi[2] < -0.05))
    f = lambda n: bpy.data.images.load(f'{SRC}/lee_{n}.png'); d, n, s = f('diff'), f('nrm'), f('spec'); c, sp = pix(d)[..., :3], pix(s)[..., :3].mean(-1); w = woodmask(c)
    g = c.mean(-1, keepdims=True); grey = g * np.array([0.62, 0.63, 0.66])
    od = (0.55 + 1.6 * g) * np.array([0.205, 0.21, 0.135]) # painted olive stock
    c2 = grey * (1 - w[..., None]) + od * w[..., None]
    arm = np.stack([np.ones_like(w), np.where(w > 0.5, 0.72 - 0.2 * sp, 0.55 - 0.35 * sp), (1 - w) * 0.8], -1); n.colorspace_settings.name = 'Non-Color'
    dress([o], textured('lee', image('lee_col', c2, True), n, image('lee_arm', arm, False)))
    with bpy.data.libraries.load(f'{SRC}/scope.blend') as (a, b): b.objects = ['Scope']
    S0 = b.objects[0]; sc().collection.objects.link(S0); bpy.context.view_layer.update(); S = freeze(S0, Rz(float(os.environ.get('SCOPE_ROT', 180)))); bpy.data.objects.remove(S0); S.name = 'scope'
    lo, hi = bounds([S]); L = max([p for p in loose(S)], key=lambda p: len(p[0])); ax = (L[1] + L[2]) / 2
    S.data.transform(Matrix.Translation(Vector((0, -0.105, 0.0465)) - Vector(ax)))
    B = [split(o, 'bolt_handle', lambda lo, hi: SR3_BOLT(lo, hi)), split(o, 'mag', lambda lo, hi: lo[2] < -0.07 and hi[2] < -0.035 and -0.16 < lo[1] and hi[1] < -0.07)]
    rail = cube((0, -0.103, 0.0165), (0.014, 0.150, 0.011), 0.0015); uv = o.data.uv_layers.active.name; q = B[0].data.uv_layers.active.data[0].uv.copy()
    rail.data.materials.append(o.data.materials[0]); u = rail.data.uv_layers.new(name=uv)
    for d in u.data: d.uv = q
    return [join([o, rail], 'body'), S, *B]
SR3_BOLT = lambda lo, hi: (lo[0] > 0.012 and lo[1] > -0.215 and hi[1] < -0.195 and lo[2] > -0.01) or (lo[1] > -0.211 and hi[1] < -0.067 and lo[2] > -0.008 and hi[2] < 0.011 and hi[1] - lo[1] > 0.10)
def vega():
    load(f'{SRC}/smg.blend'); O = [x for x in bpy.data.objects if x.type in ('MESH', 'FONT') and not x.hide_render and x.type == 'MESH']
    for x in O: lighter(x, 1, 0 if len(x.data.polygons) < 400 and x.name > 'Cylinder.005' else 1) # 180k triangles with the author's modifiers
    F = [(x.name, freeze(x, Rz(180))) for x in O]; objs = [f for _, f in F]; only(objs); scale_to(objs, 0.58); d = bounds([f for n, f in F if n == 'Cylinder.004']); move(objs, -Vector(((d[0][0] + d[1][0]) / 2, 0, (d[0][2] + d[1][2]) / 2)))
    for f in objs: # stock pushed in: half the length behind the magazine
        for v in f.data.vertices:
            if v.co.y < -0.16: v.co.y = -0.16 + (v.co.y + 0.16) * 0.5
        f.data.transform(Matrix.Scale(0.86, 4))
        for v in f.data.vertices: # lower hood: it filled the view when aiming
            if v.co.y < -0.045 and v.co.z > 0.036: v.co.z = 0.036 + (v.co.z - 0.036) * 0.35
    mag = [f for n, f in F if n in ('Plane.063',)]; body = [f for f in objs if f not in mag]
    b, m = join(body, 'body'), join(mag, 'mag'); smooth([b, m], 32)
    paint(b, lambda c, n, k: 'park' if k in ('Material.003', 'Material.005') or c.y > 0.20 else 'grey' if k == 'Material.001' else 'polymer'); paint(m, 'polymer'); bake([b, m], 'vega'); return [b, m]
def frelon():
    load(f'{SRC}/sten.blend'); O = [x for x in bpy.data.objects if x.type == 'MESH']; F = [(x.name, freeze(x, Rz(180))) for x in O]; objs = [f for _, f in F]; only(objs); scale_to(objs, 0.76)
    d = bounds([f for n, f in F if n == 'Cylinder.008']); move(objs, -Vector(((d[0][0] + d[1][0]) / 2, 0, (d[0][2] + d[1][2]) / 2)))
    M = [f for n, f in F if n in ('Cube.002', 'Cylinder.010', 'Cylinder.011')]; move(M, (0.105, 0, 0)); m = join(M, 'mag'); b = join([f for f in objs if f not in M], 'body')
    ch = split(b, 'charger', lambda lo, hi: lo[0] > 0.012 and 0.02 < lo[1] and hi[1] < 0.045) # cocking handle
    decimate(m, 2200); smooth([b, m, ch], 32); paint(b, 'park'); paint(m, 'steel'); paint(ch, 'steel'); bake([b, m, ch], 'frelon'); return [b, m, ch]
def uvmask(objs, size):
    """pixels covered by the UVs of these meshes"""
    from PIL import Image, ImageDraw
    im = Image.new('L', (size, size)); d = ImageDraw.Draw(im)
    for o in objs:
        uv = o.data.uv_layers.active.data
        for p in o.data.polygons: q = [(uv[i].uv[0] % 1.0001 * size, uv[i].uv[1] % 1.0001 * size) for i in p.loop_indices]; d.polygon(q, fill=255); d.line(q + q[:1], fill=255, width=6)
    return np.asarray(im, np.float32)[..., None] / 255
def c2():
    reset(); bpy.ops.import_scene.fbx(filepath=f'{SRC}/m4/M4A1.fbx'); bpy.context.view_layer.update()
    F = {x.name: freeze(x) for x in bpy.data.objects if x.type == 'MESH'}; objs = list(F.values()); only(objs); move(objs, (0.001, 0, -0.027))
    for v in F['Barrel'].data.vertices: # carbine barrel
        if v.co.y > 0.36: v.co.y = 0.36 + (v.co.y - 0.36) * 0.6
    # the NV-4 is the same rifle: the C-2 has no front sight tower, a sand handguard and an open red-dot sight (dot: hdskin.js)
    bpy.data.objects.remove(split(F['Barrel'], 'tower', lambda lo, hi: lo[1] > 0.305 and hi[2] > 0.04)); guard = split(F['Barrel'], 'guard', lambda lo, hi: 0.115 < lo[1] < 0.13 and hi[1] < 0.3 and hi[0] - lo[0] > 0.04)
    q = F['Sight'].data.uv_layers.active.data[0].uv.copy(); uv = F['Sight'].data.uv_layers.active.name
    for n in ('Sight', 'Sight_2', 'Switch1', 'Switch2'): bpy.data.objects.remove(F.pop(n))
    for i, (c, d) in enumerate([((0, 0.020, 0.0275), (0.026, 0.046, 0.009)), ((0, 0.020, 0.035), (0.034, 0.040, 0.007)), ((-0.0155, 0.026, 0.050), (0.0032, 0.022, 0.030)), ((0.0155, 0.026, 0.050), (0.0032, 0.022, 0.030)),
                                ((0, 0.026, 0.0655), (0.0342, 0.026, 0.0032)), ((0.0185, 0.012, 0.034), (0.006, 0.010, 0.008)), ((-0.0165, 0.024, 0.027), (0.006, 0.014, 0.006))]):
        o = F[f'optic{i}'] = cube(c, d, 0.0012)
        for x in o.data.uv_layers.new(name=uv).data: x.uv = q
    F['Stock'].data.transform(Matrix.Translation((0, 0.022, 0))) # stock pushed in two notches
    grip = split(F['Base'], 'grip', lambda lo, hi: lo[2] < -0.14); load_ = lambda n: bpy.data.images.load(f'{SRC}/m4/M4A1_{n}.png')
    c, r, m = pix(load_('Base_Color'))[..., :3], pix(load_('Roughness'))[..., :1], pix(load_('Metallic'))[..., :1]; w = uvmask([F['Stock'], grip, guard], c.shape[0])
    g = c.mean(-1, keepdims=True); tan = np.array([0.33, 0.265, 0.18]) * (0.72 + 1.6 * np.clip(g, 0, 0.25)); c = c * 1.25 * (1 - w) + tan * w # sand polymer
    n = load_('Normal'); n.colorspace_settings.name = 'Non-Color'
    mat = textured('m4', image('m4_col', c, True), n, image('m4_arm', np.concatenate([np.ones_like(r), np.clip(r + 0.08 * (1 - w), 0, 1), m * (1 - w)], -1), False))
    mag = F.pop('Magazine'); mag.name = 'mag'; body = join([*F.values(), grip, guard], 'body'); dress([body, mag], mat); return [body, mag]

for wid in IDS: export(wid, globals()[wid]())
