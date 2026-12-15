# Arsenal HD: imports the CC0 source models (OpenGameArt), normalises them (barrel +Y, up +Z, real length, centred) and
# gives them realistic shading: parkerised / blued steel, polymer, walnut (Poly Haven scan), bevel-shader edges.
# usage: python weapons.py <id|all> [lineup.png]   -> /home/claude/guns/out/<id>.blend
import bpy, sys, os, math, bmesh
from mathutils import Vector, Matrix
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
S = '/home/claude/guns/src/'; TEX = '/home/claude/dl/tex/'
# id: (file, length m, extra rotation (deg x,y,z) applied first, flip barrel, material map {substring: type}, default type)
CFG = {
  'kr7':     ('/home/claude/guns/ak47.blend', 0.88, (0, 0, 0), False, {'Material.001': 'wood', 'Material.002': 'wood', 'Material.003': 'wood'}, 'steel'),
  'rifle':   ('/home/claude/guns/m4.blend', 0.84, (0, 0, 0), False, {}, 'keep'),
  'c2':      (S + 'machine-gun/MachineGun/MachineGun/MachineGun.fbx', 0.80, (0, 0, 0), False, {}, 'polymer'),
  'enclume': ('/home/claude/guns/m4.blend', 0.84, (0, 0, 0), False, {}, 'keep'),  # M4 receiver kit-bashed into a belt-fed LMG below
  'sr3':     (S + 'soviet-special-sniper-rifle-3d/soviet_special_sniper_rifle_3d/Soviet_Special_Sniper_Rifle.blend', 0.9, (0, 0, 0), True, {}, 'steel'),
  'sniper':  (S + 'sniper-rifle-ksr-29/ksr-29.blend', 1.2, (0, 0, 0), False, {}, 'polymer'),
  'frelon':  (S + 'smg-10-3d/smg-10_3d/SMG-10.blend', 0.30, (0, 0, 0), True, {}, 'steel'),
  'vega':    (S + 'micro-uzi-untextured/uzi.blend', 0.47, (0, 0, 0), True, {}, 'steel'),
  'brisant': (S + 'shotgun-1/Shotgun_2/Shotgun.blend', 1.0, (0, 0, 0), False, {'Wood': 'wood'}, 'steel'),
  'p9':      (S + 'high-poly-glock-18-no-textures/Glock_HighPoly.obj', 0.19, (90, 0, 0), True, {}, 'polymer'),
  'g45':     (S + 'pistol-5/pistolfbxgltftexturesblend_1/GLTF/Pistol.gltf', 0.22, (0, 0, 0), False, {}, 'steel'),
  'm50':     (S + 'desert-eagle-0/desert_eagle_0/Export/Desert Eagle Export.blend', 0.27, (0, 0, 0), False, {}, 'keep'),
}
def tex(N, L, f, cs, scale):
    t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(TEX + f, check_existing=True); t.image.colorspace_settings.name = cs; t.projection = 'BOX'; t.projection_blend = 0.3
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,) * 3
    L.new(tc.outputs['Object'], mp.inputs['Vector']); L.new(mp.outputs['Vector'], t.inputs['Vector']); return t
def bevel(N, L, b, nrm=None, r=0.0012):
    bv = N.new('ShaderNodeBevel'); bv.inputs['Radius'].default_value = r; bv.samples = 6
    if nrm is not None: L.new(nrm, bv.inputs['Normal'])
    L.new(bv.outputs[0], b.inputs['Normal'])
def mat(kind):
    if kind in bpy.data.materials: return bpy.data.materials[kind]
    m = bpy.data.materials.new(kind); N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 60; nz.inputs['Detail'].default_value = 8
    tc = N.new('ShaderNodeTexCoord'); L.new(tc.outputs['Object'], nz.inputs['Vector'])
    mr = N.new('ShaderNodeMapRange'); L.new(nz.outputs['Fac'], mr.inputs['Value'])
    if kind in ('steel', 'steel_blue'):   # parkerised / blued steel: dark, satin, wear noise in roughness
        b.inputs['Base Color'].default_value = (0.035, 0.036, 0.04, 1) if kind == 'steel' else (0.025, 0.03, 0.04, 1)
        b.inputs['Metallic'].default_value = 0.55; mr.inputs['To Min'].default_value = 0.32; mr.inputs['To Max'].default_value = 0.55
        L.new(mr.outputs['Result'], b.inputs['Roughness']); bevel(N, L, b)
    elif kind.startswith('polymer'):      # matte polymer with fine stipple
        b.inputs['Base Color'].default_value = (0.04, 0.04, 0.042, 1) if kind == 'polymer' else (0.2, 0.16, 0.105, 1)
        mr.inputs['To Min'].default_value = 0.55; mr.inputs['To Max'].default_value = 0.72; L.new(mr.outputs['Result'], b.inputs['Roughness'])
        bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.08; L.new(nz.outputs['Fac'], bp.inputs['Height'])
        bevel(N, L, b, bp.outputs['Normal'])
    elif kind == 'wood':                  # oiled walnut furniture (Poly Haven scan)
        t = tex(N, L, 'dark_wood_diff.jpg', 'sRGB', 4.0); hs = N.new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value = 0.85
        L.new(t.outputs['Color'], hs.inputs['Color']); L.new(hs.outputs['Color'], b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = 0.38; b.inputs['Coat Weight'].default_value = 0.3
        tn = tex(N, L, 'dark_wood_nor_gl.jpg', 'Non-Color', 4.0); nm = N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 0.5
        L.new(tn.outputs['Color'], nm.inputs['Color']); bevel(N, L, b, nm.outputs['Normal'])
    return m
def load(f):
    before = set(bpy.data.objects)
    if f.endswith('.blend'):
        with bpy.data.libraries.load(f) as (src, dst): dst.objects = list(src.objects)
        for o in dst.objects:
            if o is not None: bpy.context.scene.collection.objects.link(o)
    elif f.endswith('.fbx'): bpy.ops.import_scene.fbx(filepath=f)
    elif f.endswith('.obj'): bpy.ops.wm.obj_import(filepath=f)
    elif f.endswith('.gltf') or f.endswith('.glb'): bpy.ops.import_scene.gltf(filepath=f)
    new = [o for o in bpy.data.objects if o not in before]
    bpy.context.view_layer.update()
    ms = []
    for o in new:
        if o.type != 'MESH' or o.hide_render: continue
        if max(o.dimensions) > 100 or (min(o.dimensions) < 1e-4 and o.name.lower().startswith('plane.002')): continue  # ground planes in the source scenes
        ms.append(o)
    for o in new:
        if o not in ms: bpy.data.objects.remove(o)
    return ms
def part(R, bm, kind):
    me = bpy.data.meshes.new('p'); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    o = bpy.data.objects.new('p', me); bpy.context.scene.collection.objects.link(o); o.data.materials.append(mat(kind))
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); R.select_set(True); bpy.context.view_layer.objects.active = R; bpy.ops.object.join()
def cube(c, s, bev=0.003):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts: v.co = Vector((v.co.x * s[0] + c[0], v.co.y * s[1] + c[1], v.co.z * s[2] + c[2]))
    bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bev, segments=2, affect='EDGES'); return bm
def tube(a, b, r, seg=20):
    a, b = Vector(a), Vector(b); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=(b - a).length)
    T = Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4()
    for v in bm.verts: v.co = T @ v.co
    return bm
def lmg(R):
    # Enclume: 100-round soft ammo pouch under the receiver, heavy barrel + jacket, folded bipod, carry handle
    xs = [v.co for v in R.data.vertices]; top = max(v.z for v in xs); bot = min(v.z for v in xs); fr = max(v.y for v in xs)
    bz = top - 0.055                                                                    # bore height (below the rail)
    part(R, cube((0.0, -0.035, bot + 0.05), (0.09, 0.13, 0.13), 0.014), 'polymer_tan')   # 100-round pouch over the magazine
    part(R, cube((0.0, -0.035, bot + 0.118), (0.094, 0.134, 0.01), 0.003), 'steel')     # pouch frame
    part(R, tube((0, fr - 0.12, bz), (0, fr + 0.05, bz), 0.012), 'steel')               # heavy barrel extension
    part(R, tube((0, fr + 0.04, bz), (0, fr + 0.09, bz), 0.016), 'steel')               # flash hider
    for sx in (-1, 1):
        part(R, tube((sx * 0.012, fr - 0.14, bz - 0.04), (sx * 0.016, fr - 0.36, bz - 0.05), 0.0055, 10), 'steel')  # folded bipod legs
    part(R, cube((0, -0.02, top + 0.0), (0.016, 0.12, 0.012), 0.003), 'polymer')       # carry handle
    for y in (-0.07, 0.03): part(R, cube((0, y, top - 0.028), (0.014, 0.012, 0.05), 0.002), 'polymer')
def build(wid):
    f, length, rot, flip, mmap, dflt = CFG[wid]
    for o in list(bpy.data.objects): bpy.data.objects.remove(o)
    ms = load(f)
    for o in ms:
        mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
        if o.data.users > 1: o.data = o.data.copy()
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    for o in ms:  # materials before the join
        for i, s in enumerate(o.material_slots):
            n = s.material.name if s.material else ''
            k = next((v for kk, v in mmap.items() if kk.lower() in n.lower()), dflt)
            if k != 'keep': s.material = mat(k)
        if not o.material_slots: o.data.materials.append(mat(dflt if dflt != 'keep' else 'steel'))
    if len(ms) > 1: bpy.ops.object.join()
    R = bpy.context.view_layer.objects.active; R.name = wid
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = R.data
    me.transform(Matrix.Rotation(math.radians(rot[0]), 4, 'X') @ Matrix.Rotation(math.radians(rot[1]), 4, 'Y') @ Matrix.Rotation(math.radians(rot[2]), 4, 'Z'))
    xs = [v.co for v in me.vertices]; lo = Vector((min(v.x for v in xs), min(v.y for v in xs), min(v.z for v in xs))); hi = Vector((max(v.x for v in xs), max(v.y for v in xs), max(v.z for v in xs)))
    d = hi - lo
    if d.x > d.y: me.transform(Matrix.Rotation(math.pi / 2, 4, 'Z'))  # length along Y
    if flip: me.transform(Matrix.Rotation(math.pi, 4, 'Z'))
    xs = [v.co for v in me.vertices]; lo = Vector((min(v.x for v in xs), min(v.y for v in xs), min(v.z for v in xs))); hi = Vector((max(v.x for v in xs), max(v.y for v in xs), max(v.z for v in xs)))
    s = length / (hi.y - lo.y); me.transform(Matrix.Scale(s, 4) @ Matrix.Translation(-(lo + hi) / 2))
    bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bmesh.ops.recalc_face_normals(bm, faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = True
    try: me.set_sharp_from_angle(angle=math.radians(35))
    except Exception: pass
    R.modifiers.new('wn', 'WEIGHTED_NORMAL').keep_sharp = True
    if wid == 'enclume': lmg(R)
    bpy.ops.wm.save_as_mainfile(filepath=f'/home/claude/guns/out/{wid}.blend')
    return R
ids = list(CFG) if a[0] == 'all' else a[0].split(',')
for wid in ids:
    try: build(wid); print('OK', wid)
    except Exception as e: import traceback; traceback.print_exc(); print('FAIL', wid, e)
