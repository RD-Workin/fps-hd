# Soldier v3 (MakeHuman/MPFB2 body + cagoule + gear, scripts/gfx/soldier3) -> the game's soldier asset layout (stage3):
# the MPFB rig is posed onto the game skeleton's rest pose (UAL T-pose, joint positions and limb lengths), every visible
# part is baked in that pose and joined into one 'Soldier' mesh, a team armband ring is added, then a UV atlas is
# packed and albedo (ATK / DEF), roughness, metal, normal and AO are baked from the v3 materials.
# Output: ./stage3v3.blend (Mannequin, Rig, Soldier, Rifle, Mag) + ./tex_*_v3.png, consumed by build4.py (V3=1).
import sys; sys.path.insert(0, '.')
import bpy, bmesh, math
from mathutils import Vector, Matrix
from geo import apply_mods
RES = int(sys.argv[-1]) if sys.argv[-1].isdigit() else 2048
SRC = '/home/claude/soldier3/soldier.blend'
bpy.ops.wm.open_mainfile(filepath=SRC)
# game skeleton + mannequin + rifle from the v2 stage
with bpy.data.libraries.load('./stage3.blend') as (src, dst):
    dst.objects = [n for n in src.objects if n in ('Rig', 'Mannequin', 'Rifle', 'Mag')]
for o in dst.objects: bpy.context.scene.collection.objects.link(o)
O = bpy.data.objects; ARM, RIG = O['Soldier'], O['Rig']
MAP = {'pelvis': 'DEF-hips', 'spine_01': 'DEF-spine.001', 'spine_02': 'DEF-spine.002', 'spine_03': 'DEF-spine.003', 'neck_01': 'DEF-neck', 'head': 'DEF-head'}
for s, S in (('l', 'L'), ('r', 'R')):
    MAP.update({f'clavicle_{s}': f'DEF-shoulder.{S}', f'upperarm_{s}': f'DEF-upper_arm.{S}', f'lowerarm_{s}': f'DEF-forearm.{S}', f'hand_{s}': f'DEF-hand.{S}',
                f'thigh_{s}': f'DEF-thigh.{S}', f'calf_{s}': f'DEF-shin.{S}', f'foot_{s}': f'DEF-foot.{S}', f'ball_{s}': f'DEF-toe.{S}'})
    for f, F in (('index', 'f_index'), ('middle', 'f_middle'), ('ring', 'f_ring'), ('pinky', 'f_pinky'), ('thumb', 'thumb')):
        for k in (1, 2, 3): MAP[f'{f}_0{k}_{s}'] = f'DEF-{F}.0{k}.{S}'
STRETCH = {'pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r'}
# ---------------- pose the MPFB rig onto the game rest pose
for b in ARM.data.bones: b.inherit_scale = 'NONE'
bpy.context.view_layer.objects.active = ARM; bpy.ops.object.mode_set(mode='POSE')
for pb in ARM.pose.bones: pb.matrix_basis = Matrix()
bpy.context.view_layer.update()
AW, RW = ARM.matrix_world, RIG.matrix_world
def depth(b): return 0 if b.parent is None else 1 + depth(b.parent)
for pb in sorted(ARM.pose.bones, key=lambda p: depth(p.bone)):
    t = MAP.get(pb.name)
    if not t: continue
    tb = RIG.data.bones[t]
    th, tt = AW.inverted() @ (RW @ tb.head_local), AW.inverted() @ (RW @ tb.tail_local)
    B0 = pb.bone.matrix_local; ry = B0.to_3x3() @ Vector((0, 1, 0))
    q = ry.rotation_difference((tt - th).normalized())
    s = (tt - th).length / pb.bone.length if pb.name in STRETCH else 1.0
    M = Matrix.Translation(th) @ q.to_matrix().to_4x4() @ B0.to_3x3().to_4x4() @ Matrix.Diagonal((1, s, 1, 1))
    pb.matrix = M; bpy.context.view_layer.update()
bpy.ops.object.mode_set(mode='OBJECT')
# ---------------- bake every visible part in that pose, join
parts = [o for o in O if o.type == 'MESH' and not o.hide_render and o.parent == ARM]
for o in parts:
    for m in o.modifiers:
        if m.type == 'MASK': m.show_viewport = m.show_render
    # 'rest' attribute (materials sample their textures on it) must survive the join: keep it, apply the rest
    apply_mods(o)
for o in parts:
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
def unwrap(o, ang=66):
    if 'atlas' not in o.data.uv_layers: o.data.uv_layers.new(name='atlas')
    src_uv = [l for l in o.data.uv_layers if l.name != 'atlas']
    if src_uv: src_uv[0].active_render = True
    o.data.uv_layers.active = o.data.uv_layers['atlas']
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.smart_project(angle_limit=math.radians(ang), island_margin=0.002, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')
for o in parts: unwrap(o)   # on the dense parts, before decimation (clean islands; collapse keeps the seams)
BUDGET = {'boots': 5000, 'Soldier.Soldier.male_generic': 7000, 'Soldier.male_worksuit01': 6000, 'balaclava': 4500, 'gloves': 3500, 'webbing': 2500}
for o in parts:
    t = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if o.name in BUDGET and t > BUDGET[o.name]:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = BUDGET[o.name] / t; apply_mods(o)
    print('part', o.name, t, '->', sum(len(p.vertices) - 2 for p in o.data.polygons))
# skin / base suit faces hidden under the uniform and gear: dropped (wasted triangles and atlas space)
from mathutils.bvhtree import BVHTree
def bvh_of(objs_):
    bm = bmesh.new()
    for o in objs_:
        t = bmesh.new(); t.from_mesh(o.data); t.transform(o.matrix_world); me_ = bpy.data.meshes.new('tmp'); t.to_mesh(me_); t.free(); bm.from_mesh(me_); bpy.data.meshes.remove(me_)
    tree = BVHTree.FromBMesh(bm); bm.free(); return tree
for name in ('Soldier.Soldier.male_generic', 'Soldier.male_worksuit01'):
    o = O.get(name)
    if not o: continue
    tree = bvh_of([p for p in parts if p is not o])
    bm = bmesh.new(); bm.from_mesh(o.data); mw = o.matrix_world; dead = []
    for f in bm.faces:
        c = mw @ f.calc_center_median(); n = (mw.to_3x3() @ f.normal).normalized()
        hit = tree.ray_cast(c + n * 0.0005, n, 0.05)
        if hit[0] is not None: dead.append(f)
    bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(o.data); bm.free()
    print('hidden faces dropped', name, len(dead))
# armband: a ring around the left upper arm (team colour at runtime)
ua = RIG.data.bones['DEF-upper_arm.L']; a, b = RW @ ua.head_local, RW @ ua.tail_local
sl = O['sleeves']; c = a.lerp(b, 0.42); ax = (b - a).normalized()
rad = max(((v.co - c) - ax * (v.co - c).dot(ax)).length for v in sl.data.vertices if abs((v.co - c).dot(ax)) < 0.03 and (v.co - c).length < 0.12) + 0.004
bm = bmesh.new(); q = ax.to_track_quat('Z', 'Y'); n = 20
rings = [[bm.verts.new(c + ax * h + q @ Vector((rad * math.cos(2 * math.pi * i / n), rad * math.sin(2 * math.pi * i / n), 0))) for i in range(n)] for h in (-0.03, 0.03)]
for i in range(n): bm.faces.new((rings[0][i], rings[0][(i + 1) % n], rings[1][(i + 1) % n], rings[1][i]))
me = bpy.data.meshes.new('armband'); bm.to_mesh(me); bm.free()
band = bpy.data.objects.new('armband', me); bpy.context.scene.collection.objects.link(band)
mb = bpy.data.materials.new('armband'); mb.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.8, 0.8, 0.8, 1); mb.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.8
me.materials.append(mb); ra = me.attributes.new('rest', 'FLOAT_VECTOR', 'POINT'); ra.data.foreach_set('vector', [x for v in me.vertices for x in v.co])
unwrap(band); parts.append(band)
for o in O:
    if o.type == 'MESH' and o not in parts and o.name not in ('Mannequin', 'Rifle', 'Mag'): bpy.data.objects.remove(o)
bpy.data.objects.remove(ARM)
bpy.ops.object.select_all(action='DESELECT')
for o in parts: o.select_set(True)
bpy.context.view_layer.objects.active = parts[0]; bpy.ops.object.join()
sold = bpy.context.view_layer.objects.active; sold.name = 'Soldier'; sold.data.name = 'Soldier'
t = sold.modifiers.new('t', 'TRIANGULATE'); apply_mods(sold)
print('Soldier tris', len(sold.data.polygons), 'mats', [m.name for m in sold.data.materials])
# ---------------- atlas UV (soldier + rifle + mag), material UVs kept for the bake sources
rifle, mag = O['Rifle'], O['Mag']
objs = [sold, rifle, mag]
for o in (rifle, mag): unwrap(o, 60)
sold.data.uv_layers.active = sold.data.uv_layers['atlas']
bpy.ops.object.select_all(action='DESELECT')
for o in objs: o.select_set(True)
bpy.context.view_layer.objects.active = sold
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
UVS = {'mask': 1.7, 'balaclava': 1.7, 'glove': 1.4, 'helmet': 1.3, 'lens': 0.6, 'polymer': 0.8, 'sole': 0.5, 'armband': 1.2, 'Soldier.body': 0.5}
for o in objs:
    uv = o.data.uv_layers['atlas'].data
    for p in o.data.polygons:
        m = o.data.materials[p.material_index]; k = UVS.get(m.name if m else '', 1.0)
        if o.name in ('Rifle', 'Mag'): k = 0.6
        for li in p.loop_indices: uv[li].uv *= k
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.pack_islands(margin=0.003, rotate=True, shape_method='CONCAVE')
bpy.ops.object.mode_set(mode='OBJECT')
for o in objs:
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.shade_smooth()
# ---------------- bake
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
sc.render.bake.margin = 3; sc.render.bake.margin_type = 'EXTEND'; sc.render.bake.use_clear = False
mats = {m for o in objs for m in o.data.materials if m}
for m in mats:
    if not m.use_nodes: m.use_nodes = True
def img(name, color, fill=(0, 0, 0, 1)):
    im = bpy.data.images.new(name, RES, RES, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'sRGB' if color else 'Non-Color'; im.generated_color = fill; return im
def target(im):
    for m in mats:
        nt = m.node_tree; n = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'
        n.image = im; nt.nodes.active = n
        u = nt.nodes.get('BAKEUV') or nt.nodes.new('ShaderNodeUVMap'); u.name = 'BAKEUV'; u.uv_map = 'atlas'
        if not n.inputs['Vector'].links: nt.links.new(u.outputs['UV'], n.inputs['Vector'])
def select(objs_):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs_: o.select_set(True)
    bpy.context.view_layer.objects.active = objs_[0]
def save(im): im.filepath_raw = f'./tex_{im.name.split(".")[0]}_v3.png'; im.file_format = 'PNG'; im.save(); print('saved', im.name)
def bsdf(m): return next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
# DEF variant: the uniform / gear fabrics shifted to a grey-blue urban scheme (ATK keeps the v3 woodland / coyote)
TEAMMAT = {'camo', 'cordura_c', 'cordura', 'coyote', 'helmet', 'webbing', 'velcro', 'Soldier.male_worksuit01'}
hs = {}
for m in mats:
    b = bsdf(m)
    if m.name in TEAMMAT and b and b.inputs['Base Color'].links:
        nt = m.node_tree; l = b.inputs['Base Color'].links[0]; src = l.from_socket
        h = nt.nodes.new('ShaderNodeHueSaturation'); nt.links.new(src, h.inputs['Color']); nt.links.new(h.outputs['Color'], b.inputs['Base Color']); hs[m.name] = h
for team in ('ATK', 'DEF'):
    for h in hs.values():
        h.inputs['Hue'].default_value = 0.5 if team == 'ATK' else 0.6
        h.inputs['Saturation'].default_value = 1.0 if team == 'ATK' else 0.6
        h.inputs['Value'].default_value = 1.0 if team == 'ATK' else 0.72
    im = img('albedo_' + team, True); target(im); sc.cycles.samples = 1
    select(objs); bpy.ops.object.bake(type='DIFFUSE', pass_filter={'COLOR'}); save(im)
im = img('rough', False); target(im); select(objs); bpy.ops.object.bake(type='ROUGHNESS'); save(im)
for m in mats:
    b = bsdf(m)
    if not b: continue
    v = b.inputs['Metallic'].default_value if not b.inputs['Metallic'].links else 0.5
    b.inputs['Emission Color'].default_value = (v, v, v, 1); b.inputs['Emission Strength'].default_value = 1.0
    for l in list(b.inputs['Emission Color'].links): m.node_tree.links.remove(l)
im = img('metal', False); target(im); select(objs); bpy.ops.object.bake(type='EMIT'); save(im)
for m in mats:
    b = bsdf(m)
    if b: b.inputs['Emission Strength'].default_value = 0.0
nrm = img('normal', False, (0.5, 0.5, 1, 1)); target(nrm)
for o in objs: select([o]); bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', uv_layer='atlas')
save(nrm)
sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = 0.25
O['Mannequin'].hide_render = True
ao = img('ao', False, (1, 1, 1, 1)); target(ao); sc.cycles.samples = 48
for o in (rifle, mag): o.location.x += 5
select(objs); bpy.ops.object.bake(type='AO')
for o in (rifle, mag): o.location.x -= 5
save(ao)
O['Mannequin'].hide_render = False
# the game pipeline expects the atlas as the only UV map
for o in objs:
    for l in [l for l in o.data.uv_layers if l.name != 'atlas']: o.data.uv_layers.remove(l)
    o.data.uv_layers['atlas'].name = 'UVMap'
# material names expected by build4: everything except the armband -> one body material
bpy.ops.wm.save_as_mainfile(filepath='./stage3v3.blend')
print('DONE')
