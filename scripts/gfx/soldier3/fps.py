# First-person viewmodel: the soldier's arms (sleeves + gloves, game-engine rig with IK) holding the CC0 M4A1, with
# a camera at the eyes. Saves fps.blend (camera 'eye', armature 'Soldier', rifle 'Rifle'); docks.py can import it.
# usage: python fps.py soldier.blend m4.blend out.blend [preview.png]
import bpy, sys, math, os
from mathutils import Vector, Matrix, Euler
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
SOL, GUN, OUT = a[0], a[1], a[2]; PREV = a[3] if len(a) > 3 else None
bpy.ops.wm.open_mainfile(filepath=SOL)
ARM = bpy.data.objects['Soldier']
KEEP = ('sleeves', 'gloves', 'gloves_cuff', 'Soldier')
FULL = os.environ.get('FULL')  # third-person: keep the whole soldier (body, uniform, gear) posed holding the rifle
for o in list(bpy.data.objects):
    if not FULL and o.name not in KEEP: bpy.data.objects.remove(o)
# rifle
with bpy.data.libraries.load(GUN) as (src, dst): dst.objects = [n for n in src.objects]
parts = [o for o in dst.objects if o is not None]
for o in parts: bpy.context.scene.collection.objects.link(o)
for o in parts:
    if o.type != 'MESH':
        pass
bpy.context.view_layer.update()
meshes = [o for o in parts if o.type == 'MESH']
for o in meshes:
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
for o in parts:
    if o.type != 'MESH': bpy.data.objects.remove(o)
bpy.ops.object.select_all(action='DESELECT')
for o in meshes: o.select_set(True)
bpy.context.view_layer.objects.active = meshes[0]; bpy.ops.object.join(); R = bpy.context.view_layer.objects.active; R.name = 'Rifle'
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
CUT = os.environ.get('CUT')  # viewmodel only: drop the stock behind this (original model y), it sits behind the camera
if CUT:
    import bmesh
    bm = bmesh.new(); bm.from_mesh(R.data); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.y < float(CUT)], context='VERTS')
    seen = set()  # small loose bits left behind the receiver (stock latch, sling loop)
    drop = []
    for v0 in list(bm.verts):
        if v0 in seen: continue
        comp, st = [], [v0]; seen.add(v0)
        while st:
            v = st.pop(); comp.append(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w not in seen: seen.add(w); st.append(w)
        cy = sum(v.co.y for v in comp) / len(comp)
        if cy < -0.12 and len(comp) < 200: drop += comp
    bmesh.ops.delete(bm, geom=drop, context='VERTS')
    bm.to_mesh(R.data); bm.free()
# rifle frame: barrel to -Y (character front); grip / handguard points in rifle space (before placement)
GRIP_L = Vector((0, 0.085, -0.085)); HG_L = Vector((0, float(os.environ.get('HGY', -0.2)), 0.022))
G = Vector(tuple(float(x) for x in os.environ.get('GPOS', '-0.15,-0.33,1.45').split(',')))  # pistol grip in world (character right is -x)
yaw, pitch, roll = math.radians(float(__import__('os').environ.get('YAW', 6))), math.radians(float(__import__('os').environ.get('PITCH', 4))), math.radians(-8)
RM = Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(pitch, 4, 'X') @ Matrix.Rotation(roll, 4, 'Y') @ Matrix.Rotation(math.pi, 4, 'Z')
R.matrix_world = Matrix.Translation(G) @ RM @ Matrix.Translation(-(Matrix.Rotation(math.pi, 4, 'Z') @ GRIP_L))
GRIP_W = R.matrix_world @ (Matrix.Rotation(math.pi, 4, 'Z') @ GRIP_L); HG_W = R.matrix_world @ (Matrix.Rotation(math.pi, 4, 'Z') @ HG_L)
# IK
def empty(n, p):
    e = bpy.data.objects.new(n, None); e.location = p; bpy.context.scene.collection.objects.link(e); return e
# hand frames (bone Y = fingers, bone Z = palm normal) in the viewer frame, then the wrist = grip point - fingers*0.07 - palm*0.03
RV = (Matrix.Rotation(yaw, 4, 'Z') @ Matrix.Rotation(pitch, 4, 'X') @ Matrix.Rotation(roll, 4, 'Y')).to_3x3()
def frame(y, z):
    y = (RV @ Vector(y)).normalized(); z = (RV @ Vector(z)); z = (z - y * z.dot(y)).normalized(); x = y.cross(z)
    return Matrix((x, y, z)).transposed()
def ev(k, d): return tuple(float(v) for v in os.environ.get(k, d).split(','))
FL = frame(ev('LY', '-0.8,-0.45,0.35'), ev('LZ', '0.1,0,1')); FR = frame(ev('RY', '0.1,-0.86,-0.51'), ev('RZ', '1,0,0'))
HGB = HG_W + RV @ Vector(ev('HGO', '0,0,-0.035')); GRB = GRIP_W + RV @ Vector(ev('GRO', '0,0,0'))
WLp = HGB - FL.col[1] * 0.075 - FL.col[2] * 0.03; WRp = GRB - FR.col[1] * 0.07 - FR.col[2] * 0.03
tr, tl = empty('ik_r', WRp), empty('ik_l', WLp)
pr, pl = empty('pole_r', Vector(tuple(float(x) for x in os.environ.get('PR', '-0.55,0.1,1.0').split(',')))), empty('pole_l', Vector(tuple(float(x) for x in os.environ.get('PL', '0.45,-0.1,0.95').split(','))))
bpy.context.view_layer.objects.active = ARM; bpy.ops.object.mode_set(mode='POSE')
for pb in ARM.pose.bones: pb.matrix_basis = Matrix()
bpy.context.view_layer.update()
CLAV = float(os.environ.get('CLAV', 22))  # shoulders forward (protraction) so the hands reach the rifle
for side, sg in (('l', -1), ('r', 1)):
    pb = ARM.pose.bones[f'clavicle_{side}']; h = pb.head.copy()
    pb.matrix = Matrix.Translation(h) @ Matrix.Rotation(math.radians(sg * CLAV), 4, 'Z') @ Matrix.Translation(-h) @ pb.matrix
    bpy.context.view_layer.update()
for side, t, p in (('r', tr, pr), ('l', tl, pl)):
    c = ARM.pose.bones[f'lowerarm_{side}'].constraints.new('IK'); c.target = t; c.pole_target = p; c.chain_count = 2
    c.pole_angle = math.radians(-90 if side == 'r' else -90)
    # hand: copy a rotation that turns the palm toward the rifle (tuned by env HR / HL, degrees about the forearm)
bpy.context.view_layer.update()
import os
def rot_local(bone, axis, deg):
    pb = ARM.pose.bones[bone]; pb.rotation_mode = 'XYZ'; e = list(pb.rotation_euler); e['XYZ'.index(axis)] += math.radians(deg); pb.rotation_euler = e
# blend the wanted hand frame with the forearm's natural one (avoids candy-wrapper wrists); the wrist target follows the
# blended frame so the palm stays on the grip / handguard -> iterate
TGT = dict(r=(tr, GRB, FR), l=(tl, HGB, FL))
for it in range(4):
    for side, (t, P, F) in TGT.items():
        pb = ARM.pose.bones[f'hand_{side}']; pb.matrix_basis = Matrix(); bpy.context.view_layer.update()
        nat = pb.matrix.to_quaternion(); k = float(os.environ.get('HB' + side.upper(), 0.55 if side == 'r' else 0.8))
        B = nat.slerp(F.to_quaternion(), k).to_matrix()
        t.location = P - B.col[1] * 0.075 - B.col[2] * 0.03; bpy.context.view_layer.update()
        pb.matrix = Matrix.Translation(pb.head) @ B.to_4x4(); bpy.context.view_layer.update()
CURL = float(os.environ.get('CURL', 55))
for side in ('r', 'l'):
    for f in ('index', 'middle', 'ring', 'pinky'):
        for k in (1, 2, 3):
            amt = CURL * (0.8 if k == 1 else 1.0)
            if side == 'r' and f == 'index': amt *= 0.35  # trigger finger along the receiver
            rot_local(f'{f}_0{k}_{side}', os.environ.get('CAX', 'X'), amt)
    rot_local(f'thumb_02_{side}', 'X', 25); rot_local(f'thumb_03_{side}', 'X', 25)
bpy.ops.object.mode_set(mode='OBJECT')
# rifle finish: anodised / parkerised black is not a mirror metal -> damp the metallic map, bevel-shader edges that catch
# light (the low-poly model has hard 90 degree edges), slight wetness
rm = R.data.materials[0]; RN = rm.node_tree.nodes; RL = rm.node_tree.links; rb = next(n for n in RN if n.type == 'BSDF_PRINCIPLED')
met = rb.inputs['Metallic'].links[0].from_socket; mm_ = RN.new('ShaderNodeMath'); mm_.operation = 'MULTIPLY'; mm_.inputs[1].default_value = 0.35
RL.new(met, mm_.inputs[0]); RL.new(mm_.outputs[0], rb.inputs['Metallic'])
rough = rb.inputs['Roughness'].links[0].from_socket; rr_ = RN.new('ShaderNodeMath'); rr_.operation = 'MULTIPLY'; rr_.inputs[1].default_value = 0.8
RL.new(rough, rr_.inputs[0]); RL.new(rr_.outputs[0], rb.inputs['Roughness'])
bc = rb.inputs['Base Color'].links[0].from_socket; br_ = RN.new('ShaderNodeBrightContrast'); br_.inputs['Bright'].default_value = 0.03
RL.new(bc, br_.inputs['Color']); RL.new(br_.outputs[0], rb.inputs['Base Color'])
nmap = rb.inputs['Normal'].links[0].from_node; bev = RN.new('ShaderNodeBevel'); bev.inputs['Radius'].default_value = 0.0015; bev.samples = 6
RL.new(nmap.outputs[0], bev.inputs['Normal']); RL.new(bev.outputs[0], rb.inputs['Normal'])
# glove: dark synthetic leather, softer bump
gm = bpy.data.materials['glove']; gb = gm.node_tree.nodes['Principled BSDF']
gb.inputs['Roughness'].default_value = 0.72; gb.inputs['Specular IOR Level'].default_value = 0.35
for n in gm.node_tree.nodes:
    if n.type == 'NORMAL_MAP': n.inputs['Strength'].default_value = 0.35
    pass
# camera at the eyes
eye = bpy.data.cameras.new('eye'); eye.lens = float(os.environ.get('LENS', 24)); eye.clip_start = 0.01
eo = bpy.data.objects.new('eye', eye); bpy.context.scene.collection.objects.link(eo)
eo.location = tuple(float(x) for x in os.environ.get('EYE', '0,-0.11,1.675').split(',')); eo.rotation_euler = (math.radians(88), 0, 0)  # looking -Y... set below
eo.rotation_euler = (Vector(tuple(float(x) for x in os.environ.get('LOOK', '0,-1,-0.03').split(',')))).to_track_quat('-Z', 'Y').to_euler()
bpy.context.scene.camera = eo
bpy.ops.wm.save_as_mainfile(filepath=OUT)
if PREV:
    sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.55, 0.6, 1)
    l = bpy.data.lights.new('k', 'SUN'); l.energy = 3; lo = bpy.data.objects.new('k', l); lo.rotation_euler = (0.8, 0.2, -0.6); sc.collection.objects.link(lo)
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 16; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 960, 540; sc.render.resolution_percentage = int(os.environ.get('PCT', 100))
    sc.render.filepath = PREV; bpy.ops.render.render(write_still=True)
print('SAVED', OUT)
