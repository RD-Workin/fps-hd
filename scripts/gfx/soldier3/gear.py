# Soldier v3: dresses the MakeHuman body (human.blend) as a modern infantryman with real geometry:
# combat shirt + trousers (the CC0 worksuit re-cut and re-textured: plain coyote torso, camo elsewhere), long camo
# sleeves, gloves, boots and knee pads from offset copies of the body, plate carrier with plates, cummerbund, MOLLE
# webbing, magazine / radio / admin pouches, belt, helmet with rails, NVG mount, cover and headset.
# Everything is skinned to the game-engine rig (weights copied from the body), then posed.
# usage: python gear.py human.blend out.blend
import bpy, bmesh, sys, math, os
from mathutils import Vector, Matrix, Euler
SRC, OUT = sys.argv[-2], sys.argv[-1]
TEX = '/home/claude/dl/tex'
bpy.ops.wm.open_mainfile(filepath=SRC)
ARM = bpy.data.objects['Soldier']; BODY = bpy.data.objects['Soldier.Soldier.male_generic']
SUIT = bpy.data.objects['Soldier.male_worksuit01']; SHOES = bpy.data.objects['Soldier.shoes06']
bpy.data.objects['Soldier.body'].hide_render = True
GI = {g.name: g.index for g in BODY.vertex_groups}
for _m in BODY.modifiers:
    if _m.type == 'MASK': _m.show_viewport = False  # weight transfer must see the whole body (masks hide covered skin)

# ------------------------------------------------------------ materials
_im = {}
def img(f, cs):
    if f not in _im: _im[f] = bpy.data.images.load(f'{TEX}/{f}'); _im[f].colorspace_settings.name = cs
    return _im[f]
def tex_box(N, L, f, cs, scale):
    """Image sampled by box projection of the rest-pose position attribute (stable under posing)."""
    at = N.new('ShaderNodeAttribute'); at.attribute_name = 'rest'; at.attribute_type = 'GEOMETRY'
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale,) * 3; L.new(at.outputs['Vector'], mp.inputs['Vector'])
    t = N.new('ShaderNodeTexImage'); t.image = img(f, cs); t.projection = 'BOX'; t.projection_blend = 0.3; L.new(mp.outputs['Vector'], t.inputs['Vector']); return t
def camo_color(N, L):
    """Multi-colour woodland/transitional camo from layered noise on the rest position."""
    at = N.new('ShaderNodeAttribute'); at.attribute_name = 'rest'; at.attribute_type = 'GEOMETRY'
    cols = [(0.40, 0.35, 0.25), (0.27, 0.29, 0.18), (0.25, 0.18, 0.11), (0.11, 0.13, 0.08), (0.52, 0.49, 0.39)]
    cur = None
    for k, (sc, th, c) in enumerate(((9.0, 0.48, cols[1]), (12.0, 0.55, cols[2]), (15.0, 0.58, cols[3]), (30.0, 0.64, cols[4]))):
        mp = N.new('ShaderNodeMapping'); mp.inputs['Location'].default_value = (k * 3.1, k * 1.7, k * 2.3); mp.inputs['Scale'].default_value = (1, 1, 0.7)
        L.new(at.outputs['Vector'], mp.inputs['Vector'])
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = sc; nz.inputs['Detail'].default_value = 3; nz.inputs['Roughness'].default_value = 0.55
        L.new(mp.outputs['Vector'], nz.inputs['Vector'])
        mr = N.new('ShaderNodeMapRange'); L.new(nz.outputs['Fac'], mr.inputs['Value']); mr.inputs['From Min'].default_value = th; mr.inputs['From Max'].default_value = th + 0.02
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(mr.outputs['Result'], mx.inputs['Factor'])
        if cur is None: mx.inputs['A'].default_value = (*cols[0], 1)
        else: L.new(cur, mx.inputs['A'])
        mx.inputs['B'].default_value = (*c, 1); cur = mx.outputs['Result']
    return cur
def fabric(name, color=None, camo=False, weave='Fabric018', wscale=14.0, rough=0.85, nstr=0.6, dirt=0.25):
    m = bpy.data.materials.new(name); N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    col = camo_color(N, L) if camo else None
    tc = tex_box(N, L, f'{weave}_Color.jpg', 'sRGB', wscale)
    if col is None:
        rgb = N.new('ShaderNodeRGB'); rgb.outputs[0].default_value = (*color, 1); col = rgb.outputs[0]
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'OVERLAY'; mx.inputs['Factor'].default_value = 0.35
    L.new(col, mx.inputs['A']); bw = N.new('ShaderNodeRGBToBW'); L.new(tc.outputs['Color'], bw.inputs[0])
    L.new(bw.outputs[0], mx.inputs['B']); col = mx.outputs['Result']
    if dirt:  # dust / wear: darker low-frequency blotches
        at = N.new('ShaderNodeAttribute'); at.attribute_name = 'rest'; at.attribute_type = 'GEOMETRY'
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3; L.new(at.outputs['Vector'], nz.inputs['Vector'])
        d = N.new('ShaderNodeMix'); d.data_type = 'RGBA'; d.blend_type = 'MULTIPLY'; L.new(nz.outputs['Fac'], d.inputs['Factor'])
        L.new(col, d.inputs['A']); d.inputs['B'].default_value = (1 - dirt, 1 - dirt * 0.95, 1 - dirt * 0.9, 1); col = d.outputs['Result']
    L.new(col, b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough; b.inputs['Sheen Weight'].default_value = 0.25
    tn = tex_box(N, L, f'{weave}_NormalGL.jpg', 'Non-Color', wscale)
    nm = N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = nstr; L.new(tn.outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m
def leather(name, color, scale=10.0, rough=0.55):
    m = bpy.data.materials.new(name); N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    tc = tex_box(N, L, 'Leather011_Color.jpg', 'sRGB', scale); bw = N.new('ShaderNodeRGBToBW'); L.new(tc.outputs['Color'], bw.inputs[0])
    mr = N.new('ShaderNodeMapRange'); L.new(bw.outputs[0], mr.inputs['Value']); mr.inputs['To Min'].default_value = 0.75; mr.inputs['To Max'].default_value = 1.25
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1; L.new(mr.outputs['Result'], mx.inputs['A']); mx.inputs['B'].default_value = (*color, 1)
    L.new(mx.outputs['Result'], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
    tn = tex_box(N, L, 'Leather011_NormalGL.jpg', 'Non-Color', scale); nm = N.new('ShaderNodeNormalMap'); L.new(tn.outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], b.inputs['Normal'])
    return m
def solid(name, color, rough=0.5, metal=0.0):
    m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; return m
COYOTE = (0.42, 0.34, 0.24); RANGER = (0.24, 0.25, 0.18)
M = dict(camo=fabric('camo', camo=True), coyote=fabric('coyote', COYOTE, weave='Fabric063', wscale=18), cordura=fabric('cordura', RANGER, weave='Fabric021', wscale=22, rough=0.75, nstr=0.9, dirt=0.3),
         cordura_c=fabric('cordura_c', COYOTE, weave='Fabric021', wscale=22, rough=0.75, nstr=0.9, dirt=0.3),
         glove=leather('glove', (0.24, 0.19, 0.13), 70, 0.7), boot=leather('boot', (0.36, 0.28, 0.19), 35, 0.65),
         sole=solid('sole', (0.03, 0.03, 0.03), 0.8), polymer=solid('polymer', (0.04, 0.04, 0.045), 0.45), steel=solid('steel', (0.2, 0.2, 0.21), 0.35, 1.0),
         helmet=fabric('helmet', (0.33, 0.31, 0.22), weave='Fabric028', wscale=12, rough=0.7, dirt=0.2), velcro=fabric('velcro', (0.27, 0.27, 0.2), weave='Fabric021', wscale=40, rough=0.9, nstr=1.2),
         webbing=fabric('webbing', (0.3, 0.29, 0.21), weave='Fabric021', wscale=60, rough=0.8, nstr=1.0, dirt=0.1), elastic=solid('elastic', (0.05, 0.05, 0.05), 0.7))

# ------------------------------------------------------------ helpers
def rest_attr(me):
    a = me.attributes.get('rest') or me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT')
    a.data.foreach_set('vector', [c for v in me.vertices for c in v.co])
def skin(o, src=BODY, groups=True):
    """Skin o to the rig with the body's weights (nearest face interpolated)."""
    o.parent = ARM
    if groups:
        for g in src.vertex_groups:
            if g.name not in o.vertex_groups: o.vertex_groups.new(name=g.name)
        dt = o.modifiers.new('dt', 'DATA_TRANSFER'); dt.object = src; dt.use_vert_data = True; dt.data_types_verts = {'VGROUP_WEIGHTS'}
        dt.vert_mapping = 'POLYINTERP_NEAREST'; dt.layers_vgroup_select_src = 'ALL'; dt.layers_vgroup_select_dst = 'NAME'
        bpy.context.view_layer.objects.active = o; bpy.ops.object.modifier_apply(modifier='dt')
    am = o.modifiers.new('arm', 'ARMATURE'); am.object = ARM
def obj(name, me, mat):
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    if isinstance(mat, list):
        for x in mat: me.materials.append(x)
    else: me.materials.append(mat)
    return o
def wsum(v, names):
    return sum(g.weight for g in v.groups if g.group in [GI[n] for n in names if n in GI])
def region(name, groups, offset, mat, keep=lambda co: True, thr=0.5, smooth=True, folds=0.0):
    """Copy of the body faces whose vertices are mostly weighted to `groups`, pushed out along the normals."""
    me0 = BODY.data; bm = bmesh.new(); bm.from_mesh(me0)
    sel = set(v.index for v in me0.vertices if wsum(v, groups) >= thr and keep(v.co))
    for f in [f for f in bm.faces if not all(v.index in sel for v in f.verts)]: bm.faces.remove(f)
    for v in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(v)
    bm.normal_update()
    for v in bm.verts:
        o = offset(v.co) if callable(offset) else offset
        if folds:  # cloth folds: ring wrinkles along the limb (sine of the height + noise)
            import mathutils.noise as mn
            o += folds * (0.5 + 0.5 * math.sin(v.co.z * 140 + 3 * mn.noise(v.co * 18))) * (0.6 + 0.4 * mn.noise(v.co * 7))
        v.co += v.normal * o
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth = smooth
    o = obj(name, me, mat); rest_attr(me)
    s = o.modifiers.new('sol', 'SOLIDIFY'); s.thickness = 0.004; s.offset = -1
    skin(o); return o

# ------------------------------------------------------------ uniform (re-textured worksuit) + sleeves
img_suit = None
for m in SUIT.data.materials:
    N = m.node_tree.nodes; L = m.node_tree.links
    texs = [n for n in N if n.type == 'TEX_IMAGE']
    dif = next((n for n in texs if 'diffuse' in n.image.name.lower()), None)
    bsdf = next((n for n in N if n.type == 'BSDF_PRINCIPLED'), None)
    if dif and bsdf:
        # mask: the white tee (low saturation, bright) -> plain coyote combat shirt; the rest -> camo trousers
        sep = N.new('ShaderNodeSeparateColor'); sep.mode = 'HSV'; L.new(dif.outputs['Color'], sep.inputs[0])
        mk = N.new('ShaderNodeMapRange'); L.new(sep.outputs['Green'], mk.inputs['Value']); mk.inputs['From Min'].default_value = 0.12; mk.inputs['From Max'].default_value = 0.2
        camo = camo_color(N, L); shirt = N.new('ShaderNodeRGB'); shirt.outputs[0].default_value = (*COYOTE, 1)
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(mk.outputs['Result'], mx.inputs['Factor']); L.new(shirt.outputs[0], mx.inputs['A']); L.new(camo, mx.inputs['B'])
        # keep the garment's shading detail (seams, pockets) from the original albedo value
        bw = N.new('ShaderNodeMapRange'); L.new(sep.outputs['Blue'], bw.inputs['Value']); bw.inputs['From Min'].default_value = 0.2; bw.inputs['From Max'].default_value = 0.9; bw.inputs['To Min'].default_value = 0.65; bw.inputs['To Max'].default_value = 1.1
        sh = N.new('ShaderNodeMix'); sh.data_type = 'RGBA'; sh.blend_type = 'MULTIPLY'; sh.inputs['Factor'].default_value = 1; L.new(mx.outputs['Result'], sh.inputs['A']); L.new(bw.outputs['Result'], sh.inputs['B'])
        L.new(sh.outputs['Result'], bsdf.inputs['Base Color']); bsdf.inputs['Roughness'].default_value = 0.85
        if bsdf.inputs['Roughness'].links: L.remove(bsdf.inputs['Roughness'].links[0])
rest_attr(SUIT.data)
SHOES.hide_render = True
arm_groups = ['upperarm_l', 'lowerarm_l', 'upperarm_r', 'lowerarm_r']
region('sleeves', arm_groups, 0.012, M['camo'], keep=lambda c: True, thr=0.35, folds=0.006)
hand_groups = [g for g in GI if g.startswith(('hand_', 'index', 'middle', 'ring', 'pinky', 'thumb'))]
region('gloves', hand_groups, 0.0035, M['glove'], thr=0.4)
# glove cuffs (gauntlet) over the sleeve ends: the last 6 cm of the forearm, wider than the sleeve, hides its ragged edge
def near_wrist(c):
    for sd in 'lr':
        b = ARM.data.bones[f'lowerarm_{sd}']; d = (b.tail_local - b.head_local); t = (c - b.head_local).dot(d.normalized()) - d.length
        if -0.05 < t < 0.005 and ((c - b.head_local) - d.normalized() * (c - b.head_local).dot(d.normalized())).length < 0.08: return True
    return False
region('gloves_cuff', arm_groups + hand_groups, 0.0165, M['glove'], keep=near_wrist, thr=0.3)


# ------------------------------------------------------------ rigid gear built in rest pose, parented to bones
def bone_head(n): return ARM.data.bones[n].head_local.copy()
G = {}
def gbm(key): G.setdefault(key, bmesh.new()); return G[key]
def box(key, c, s, rot=(0, 0, 0), bevel=0.004):
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts: v.co = Vector((v.co.x * s[0], v.co.y * s[1], v.co.z * s[2]))
    if bevel: bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES')
    T = Matrix.Translation(Vector(c)) @ Euler(rot).to_matrix().to_4x4()
    for v in bm.verts: v.co = T @ v.co
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); gbm(key).from_mesh(me); bpy.data.meshes.remove(me)
def cyl(key, a, b, r, seg=16):
    a, b = Vector(a), Vector(b); bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r, depth=(b - a).length)
    q = (b - a).to_track_quat('Z', 'Y'); T = Matrix.Translation((a + b) / 2) @ q.to_matrix().to_4x4()
    for v in bm.verts: v.co = T @ v.co
    me = bpy.data.meshes.new('t'); bm.to_mesh(me); bm.free(); gbm(key).from_mesh(me); bpy.data.meshes.remove(me)
def finish(key, mat, bone=None, name=None):
    me = bpy.data.meshes.new(name or key); G[key].to_mesh(me); G[key].free(); del G[key]
    for p in me.polygons: p.use_smooth = True
    o = obj(name or key, me, mat); rest_attr(me)
    o.modifiers.new('ws', 'WEIGHTED_NORMAL') if False else None
    if bone:  # rigid: one vertex group fully weighted to the bone
        g = o.vertex_groups.new(name=bone); g.add(list(range(len(me.vertices))), 1.0, 'REPLACE'); skin(o, groups=False)
    else: skin(o)
    return o

bo = region('boots', ['foot_l', 'foot_r', 'ball_l', 'ball_r', 'calf_l', 'calf_r'], lambda c: 0.014 + max(0, 0.06 - c.z) * 0.15, M['boot'], keep=lambda c: c.z < 0.3, thr=0.3)
for _m in list(bo.modifiers):
    if _m.type == 'ARMATURE': bo.modifiers.remove(_m)
bo.modifiers['sol'].thickness = 0.01
rm = bo.modifiers.new('rm', 'REMESH'); rm.mode = 'VOXEL'; rm.voxel_size = 0.006
sm = bo.modifiers.new('sm', 'SMOOTH'); sm.iterations = 12; sm.factor = 0.8
bpy.context.view_layer.objects.active = bo
for _n in ('sol', 'rm', 'sm'): bpy.ops.object.modifier_apply(modifier=_n)
for p in bo.data.polygons: p.use_smooth = True
rest_attr(bo.data); skin(bo)
for sx, fb in ((1, 'foot_l'), (-1, 'foot_r')):
    fv = [v.co for v in bo.data.vertices if (v.co.x > 0) == (sx > 0) and v.co.z < 0.05]
    if fv:
        x0, x1 = min(p.x for p in fv), max(p.x for p in fv); y0, y1 = min(p.y for p in fv), max(p.y for p in fv)
        x0, x1 = x0 + 0.012, x1 - 0.012; y0, y1 = y0 + 0.006, y1 - 0.004
        box('sole', ((x0 + x1) / 2, (y0 + y1) / 2, 0.012), (x1 - x0 + 0.008, y1 - y0 + 0.008, 0.024), bevel=0.008)
        for r in range(7): box('sole', ((x0 + x1) / 2, y0 + 0.02 + r * (y1 - y0 - 0.04) / 6, 0.001), (x1 - x0 - 0.01, 0.012, 0.006), bevel=0.002)
        finish('sole', M['sole'], bone=fb, name='sole_' + fb)
# torso measurements from the body: chest front/back at several heights
co = [BODY.matrix_world @ v.co for v in BODY.data.vertices if wsum(v, ['spine_02', 'spine_03', 'spine_01']) > 0.5]
def slab(z, side):
    pts = [p for p in co if abs(p.z - z) < 0.015 and abs(p.x) < 0.12]
    return (min(p.y for p in pts) if side < 0 else max(p.y for p in pts)) if pts else 0.0
zc = 1.27  # plate centre height
fy, by = slab(zc, -1), slab(zc, 1)
# plates (curved: built from a subdivided box bent around z) + carrier fabric shell
for side, y in ((-1, fy - 0.03), (1, by + 0.03)):
    k = 'carrier'
    box(k, (0, y, zc), (0.29, 0.045, 0.34), bevel=0.012)
    # MOLLE rows (webbing strips with bar-tack gaps)
    for r in range(5):
        z = zc - 0.13 + r * 0.032
        for c in range(6):
            box('webbing', (-0.115 + c * 0.046, y + side * 0.024, z), (0.04, 0.004, 0.024), bevel=0.001)
    # shoulder straps over the clavicles
for sx in (-1, 1):
    x = sx * 0.1; zt = slab(1.44, -1)
    for t in range(9):
        a0, a1 = math.pi * t / 9, math.pi * (t + 1) / 9
        r_y = (by - fy) / 2 + 0.04; ycen = (by + fy) / 2; zz = 1.43
        p0 = Vector((x, ycen - r_y * math.cos(a0), zz + 0.07 * math.sin(a0))); p1 = Vector((x, ycen - r_y * math.cos(a1), zz + 0.07 * math.sin(a1)))
        d = p1 - p0; box('carrier', (p0 + p1) / 2, (0.06, d.length + 0.01, 0.012), (math.atan2(d.z, d.y), 0, 0), bevel=0.003)
# cummerbund: band around the waist above the hips (offset copy of the body)
region('cummerbund', ['spine_01', 'spine_02', 'pelvis'], 0.035, M['cordura'], keep=lambda c: 1.08 < c.z < 1.2, thr=0.3)
# magazine pouches on the front (3 open-top with mags + bungee), admin pouch above, radio pouch on the left
for i in range(3):
    x = -0.085 + i * 0.085
    box('pouch', (x, fy - 0.075, zc - 0.07), (0.078, 0.05, 0.13), bevel=0.008)
    box('mag', (x, fy - 0.075, zc + 0.0), (0.06, 0.028, 0.08), (0.05, 0, 0), bevel=0.004)
    for r in range(8): box('mag', (x, fy - 0.075 - 0.015, zc - 0.005 + r * 0.008), (0.058, 0.002, 0.004), bevel=0)
    cyl('bungee', (x - 0.03, fy - 0.101, zc - 0.02), (x + 0.03, fy - 0.101, zc - 0.02), 0.004, 8)
box('pouch', (0, fy - 0.06, zc + 0.12), (0.2, 0.03, 0.09), bevel=0.01)
box('velcro', (0.05, fy - 0.077, zc + 0.125), (0.08, 0.004, 0.05), bevel=0.002)
box('pouch', (0.19, (fy + by) / 2 - 0.02, zc - 0.03), (0.05, 0.08, 0.17), bevel=0.01)
cyl('mag', (0.19, (fy + by) / 2 - 0.04, zc + 0.05), (0.19, (fy + by) / 2 - 0.04, zc + 0.25), 0.005, 8)  # radio antenna
finish('carrier', M['cordura_c'], name='plate_carrier'); finish('webbing', M['webbing']); finish('pouch', M['cordura_c']); finish('velcro', M['velcro'])
finish('mag', M['polymer']); finish('bungee', M['elastic'])
# belt with buckle and two pouches
region('belt', ['pelvis', 'spine_01'], 0.03, M['webbing'], keep=lambda c: 0.96 < c.z < 1.02, thr=0.2)
box('belt_hw', (0, slab(0.99, -1) - 0.05 if slab(0.99, -1) else -0.14, 0.99), (0.06, 0.02, 0.04), bevel=0.004)
finish('belt_hw', M['polymer'])
# knee pads: rounded caps in front of the knees
for sx in (-1, 1):
    k = bone_head('calf_l' if sx > 0 else 'calf_r')
    t = bmesh.new(); bmesh.ops.create_uvsphere(t, u_segments=16, v_segments=10, radius=0.042)
    for v in t.verts:
        if v.co.y > 0.008: v.co.y = 0.008
        v.co = Vector((v.co.x * 1.0, v.co.y * 0.6, v.co.z * 1.3)) + k + Vector((0, -0.07, 0.01))
    me = bpy.data.meshes.new('t'); t.to_mesh(me); t.free(); gbm('knee').from_mesh(me); bpy.data.meshes.remove(me)
finish('knee', M['cordura'])
# helmet: shell from a sphere fitted to the head, cut at brow / ears, rails, NVG shroud, cover, headset
hv = [BODY.matrix_world @ v.co for v in BODY.data.vertices if wsum(v, ['head']) > 0.8]
hmn = Vector((min(p.x for p in hv), min(p.y for p in hv), min(p.z for p in hv))); hmx = Vector((max(p.x for p in hv), max(p.y for p in hv), max(p.z for p in hv)))
hc = Vector(((hmn.x + hmx.x) / 2, (hmn.y + hmx.y) / 2 + 0.01, hmx.z - 0.13)); rx, ry, rz = (hmx.x - hmn.x) / 2 + 0.03, (hmx.y - hmn.y) / 2 + 0.025, 0.135
bm = gbm('helm'); bmesh.ops.create_uvsphere(bm, u_segments=40, v_segments=24, radius=1.0)
def keep_h(v):
    front = -v.y; side = abs(v.x)
    cut = -0.05 + 0.3 * max(0, front) - 0.15 * max(0, side - 0.6)  # higher cut at the front (brow), lower at the back
    return v.z > cut
for f in [f for f in bm.faces if not all(keep_h(v.co) for v in f.verts)]: bm.faces.remove(f)
for v in [v for v in bm.verts if not v.link_faces]: bm.verts.remove(v)
for v in bm.verts: v.co = hc + Vector((v.co.x * rx, v.co.y * ry, v.co.z * rz))
me = bpy.data.meshes.new('h'); bm.to_mesh(me); bm.free(); del G['helm']
helm = obj('helmet', me, M['helmet']); rest_attr(me)
for p in me.polygons: p.use_smooth = True
s = helm.modifiers.new('sol', 'SOLIDIFY'); s.thickness = 0.012; s.offset = 1
bv = helm.modifiers.new('bv', 'BEVEL'); bv.width = 0.003; bv.segments = 2; bv.limit_method = 'ANGLE'
g = helm.vertex_groups.new(name='head'); g.add(list(range(len(me.vertices))), 1.0, 'REPLACE'); skin(helm, groups=False)
for sx in (-1, 1):  # side rails + headset cups
    box('hw', (hc.x + sx * (rx + 0.004), hc.y + 0.01, hc.z + 0.01), (0.012, 0.11, 0.022), (0.0, 0, 0), bevel=0.002)
    cyl('hw', (hc.x + sx * (rx - 0.035), hc.y + 0.02, hc.z - 0.06), (hc.x + sx * (rx + 0.0), hc.y + 0.02, hc.z - 0.06), 0.036, 24)
    cyl('hw', (hc.x + sx * (rx - 0.005), hc.y + 0.02, hc.z - 0.06), (hc.x + sx * (rx + 0.01), hc.y + 0.02, hc.z - 0.06), 0.027, 24)
box('hw', (hc.x, hc.y - ry - 0.006, hc.z + 0.035), (0.06, 0.02, 0.045), (-0.3, 0, 0), bevel=0.004)  # NVG shroud
box('hw', (hc.x, hc.y - ry - 0.02, hc.z + 0.02), (0.03, 0.02, 0.03), (-0.2, 0, 0), bevel=0.003)
cyl('hw', (hc.x - rx * 0.9, hc.y + 0.02, hc.z + 0.115), (hc.x + rx * 0.9, hc.y + 0.02, hc.z + 0.115), 0.004, 8)  # headset band
finish('hw', M['polymer'], bone='head')
box('hv', (hc.x, hc.y - 0.02, hc.z + rz + 0.008), (0.07, 0.09, 0.008), (0, 0, 0), bevel=0.002)
box('hv', (hc.x, hc.y + ry - 0.005, hc.z + 0.03), (0.08, 0.01, 0.05), (0.5, 0, 0), bevel=0.002)
finish('hv', M['velcro'], bone='head')
for o in bpy.data.objects:
    if o.name.startswith('Soldier.short02'): o.hide_render = True  # hair under the helmet

# balaclava (no face: special-operations look) + ballistic glasses over the eye opening
EYES = next(o for o in bpy.data.objects if o.name.endswith('low-poly'))
ev_ = [EYES.matrix_world @ v.co for v in EYES.data.vertices]
emn = Vector((min(p.x for p in ev_), min(p.y for p in ev_), min(p.z for p in ev_))); emx = Vector((max(p.x for p in ev_), max(p.y for p in ev_), max(p.z for p in ev_)))
ecx, ecz = (emn.x + emx.x) / 2, (emn.z + emx.z) / 2
def mask_keep(c):
    if c.z < hmn.z - 0.1: return False                        # down under the collar
    return True  # full balaclava: the eyes stay behind the smoked ballistic glasses
M['mask'] = fabric('mask', (0.055, 0.055, 0.05), weave='Fabric021', wscale=34, rough=0.92, nstr=0.8, dirt=0.08)
region('balaclava', ['head', 'neck_01', 'spine_03', 'clavicle_l', 'clavicle_r'], 0.0055, M['mask'], keep=mask_keep, thr=0.3, folds=0.0015)
for o in bpy.data.objects:
    if o.name.startswith(('Soldier.eyebrow', 'Soldier.teeth', 'Soldier.eyelashes', 'Soldier.low-poly')): o.hide_render = True
lens = bpy.data.materials.new('lens'); lb = lens.node_tree.nodes['Principled BSDF']
lb.inputs['Base Color'].default_value = (0.015, 0.017, 0.02, 1); lb.inputs['Roughness'].default_value = 0.04; lb.inputs['Specular IOR Level'].default_value = 0.9
lb.inputs['Coat Weight'].default_value = 1.0; lb.inputs['Metallic'].default_value = 0.7; lb.inputs['Base Color'].default_value = (0.03, 0.035, 0.04, 1)
bm = gbm('lens'); R0 = (emx.x - emn.x) / 2 + 0.03; cy = emn.y + R0 * 0.62 - 0.02   # cylinder centre behind the eyes
rows, cols = 6, 28; vs = []
for j in range(rows):
    z = ecz - 0.022 + 0.046 * j / (rows - 1)
    for i in range(cols):
        a = math.radians(-78 + 156 * i / (cols - 1)); r = R0 * (1 + 0.15 * abs(math.sin(a)))
        vs.append(bm.verts.new((ecx + r * math.sin(a), cy - r * 0.62 * math.cos(a) - 0.0, z - 0.004 * math.cos(a) * (j - 2.5) / 2.5)))
for j in range(rows - 1):
    for i in range(cols - 1): bm.faces.new((vs[j * cols + i], vs[j * cols + i + 1], vs[(j + 1) * cols + i + 1], vs[(j + 1) * cols + i]))
lo = finish('lens', lens, bone='head'); s_ = lo.modifiers.new('sol', 'SOLIDIFY'); s_.thickness = 0.002
for sx in (-1, 1):  # temple arms to the headset
    cyl('frame', (ecx + sx * R0 * 1.12, cy - R0 * 0.2, ecz + 0.012), (ecx + sx * (R0 * 1.12 + 0.004), cy + 0.06, ecz + 0.016), 0.003, 8)
box('frame', (ecx, cy - R0 * 0.62 + 0.001, ecz + 0.024), (R0 * 1.5, 0.006, 0.006), (0, 0, 0), bevel=0.002)
finish('frame', M['polymer'], bone='head')

# ------------------------------------------------------------ pose: arms down, slight bends, weight on one leg
bpy.context.view_layer.objects.active = ARM; bpy.ops.object.mode_set(mode='POSE')
def rot(bone, axis, deg):
    pb = ARM.pose.bones[bone]; h = pb.head.copy()
    R = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, axis) @ Matrix.Translation(-h)
    pb.matrix = R @ pb.matrix; bpy.context.view_layer.update()
rot('upperarm_l', 'Y', 38); rot('upperarm_r', 'Y', -38)
rot('upperarm_l', 'X', 8); rot('upperarm_r', 'X', 8)
rot('lowerarm_l', 'X', 22); rot('lowerarm_r', 'X', 22)
rot('thigh_r', 'Y', -2); rot('thigh_l', 'Y', 3); rot('head', 'Z', -8)
bpy.ops.object.mode_set(mode='OBJECT')
for _m in BODY.modifiers:
    if _m.type == 'MASK': _m.show_viewport = True
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print('SAVED', OUT)
