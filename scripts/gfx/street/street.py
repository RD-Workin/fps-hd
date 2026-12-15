# Concept render of one street of the new Port-Cassis map, built only with the photoreal kit (kit.py) and CC0
# Poly Haven models. usage: python street.py out.png [samples] [res%]
import bpy, sys, os, math, random
from mathutils import Vector, Euler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/street.png'
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 96
PCT = int(sys.argv[3]) if len(sys.argv) > 3 else 100
GET = '/home/claude/dl/pm/get'; PROPS = '/home/claude/props/out'
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
kit.library()
rr = random.Random(11)
B = kit.Builder('town')

# ---------------- street: cobbles, stone gutter channel, pavers along the walls
W2 = 4.5; Y0, Y1 = -8, 56
B.poly('cobble', [(-W2, Y0, 0), (W2, Y0, 0), (W2, Y1, 0), (-W2, Y1, 0)])
B.box('stone_trim', (0, (Y0 + Y1) / 2, -0.02), (0.5, Y1 - Y0, 0.06))
for s in (-1, 1): B.box('pavers', (s * (W2 - 0.45), (Y0 + Y1) / 2, 0.03), (0.9, Y1 - Y0, 0.06))

# ---------------- façades
walls = ['plaster_yellow', 'plaster_red', 'plaster_peel', 'plaster_beige', 'plaster_white', 'plaster_worn']
info = []
def row(side, lens):
    y = Y0
    for i, L in enumerate(lens):
        floors = rr.choice([3, 4, 4, 5]); wall = walls[(i * 2 + (side > 0)) % len(walls)]
        off = rr.uniform(-0.25, 0.25)
        if side < 0: origin, u = (-W2 + off, y, 0), (0, 1)
        else: origin, u = (W2 - off, y + L, 0), (0, -1)
        style = dict(balcony=rr.choice([0.25, 0.5, 0.7]))
        g = rr.choice(['shop', 'mix', 'door'])
        info.append(kit.building(B, origin, u, L, 9.0, floors, wall, style, ground=g, roof=rr.choice(['pitched', 'pitched', 'terrace']), seed=i * 7 + (side > 0)))
        info[-1].update(side=side, y0=y, y1=y + L, x=origin[0])
        y += L
row(-1, [9.0, 7.5, 11.0, 8.5, 10.0, 18.0])
row(1, [8.0, 12.0, 9.0, 7.0, 11.5, 16.5])

# ---------------- end of the street: monumental stairs up to the citadel terrace (+6), rampart and tower
kit.stairs(B, -3.2, 3.2, 52, 62, 0, 6.0, cheeks='stone')
B.box('rampart_rough', (-6.5, 58, 3.0), (6.2, 12, 6.0)); B.box('rampart_rough', (6.5, 58, 3.0), (6.2, 12, 6.0))
B.poly('pavers', [(-30, 62, 6), (30, 62, 6), (30, 76, 6), (-30, 76, 6)])
kit.rampart(B, -30, 30, 76, 6.0, 11.0, mat='rampart')
kit.tower(B, 14, 74, 6.0, 4.2, 15.0)
kit.tower(B, -16, 74, 6.0, 3.6, 13.0)
for x in (-3.6, 3.6):  # iron hand rails on the stairs
    B.cyl('iron', (x, 52, 1.0), (x, 62, 7.0), 0.025, seg=8)
    for k in range(6): B.cyl('iron', (x, 52 + k * 2, 0.0 + k * 1.2), (x, 52 + k * 2, 1.0 + k * 1.2), 0.018, seg=6)

# ---------------- overhead: cables and laundry between façades
for k in range(5):
    y = 4 + k * 10 + rr.uniform(-2, 2); z = rr.uniform(7.5, 10)
    kit.sag(B, 'cable', (-W2 + 0.1, y, z), (W2 - 0.1, y + rr.uniform(-3, 3), z + rr.uniform(-1, 1)), rr.uniform(0.3, 0.8), r=0.009)
for k in range(3):
    y = 10 + k * 14 + rr.uniform(-2, 2); z = rr.uniform(6.2, 8.5)
    kit.laundry(B, (-W2 + 0.2, y, z), (W2 - 0.2, y + rr.uniform(-1, 1), z), n=rr.randint(4, 7))
objs = B.build()

# ---------------- imported CC0 models
def load(path, scale=1.0):
    before = set(o.name for o in bpy.data.objects); bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o.name not in before]; ms = [o for o in new if o.type == 'MESH']; others = [o.name for o in new if o.type != 'MESH']
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    for n in others:
        if n in bpy.data.objects: bpy.data.objects.remove(bpy.data.objects[n])
    o.scale = (scale,) * 3; o.location = (0, 0, -1000); return o
def place(src, loc, rotz=0.0, s=None):
    o = src.copy(); bpy.context.scene.collection.objects.link(o); o.location = loc; o.rotation_euler = (0, 0, rotz)
    if s: o.scale = (s,) * 3
    return o
def gl(name): return f'{GET}/{name}/1k/{name}_1k.gltf'
crate = load('/home/claude/props/crate.glb'); barrel = load(f'{PROPS}/barrel.glb'); jar = load(f'{PROPS}/jar.glb'); pot = load(f'{PROPS}/pot.glb')
ac = load(gl('exterior_aircon_unit')); lamp = load(gl('street_lamp_02')); table = load(gl('outdoor_table_chair_set_01'))
ubox = load(gl('utility_box_01')); plant = load(gl('pachira_aquatica_01'))
tree = load(gl('island_tree_01'))
# barrels: the game tints them; here a blue paint
for m in barrel.data.materials:
    n = m.node_tree.nodes.get('Principled BSDF')
    for l in list(m.node_tree.links):
        if l.to_socket == n.inputs['Base Color']:
            mx = m.node_tree.nodes.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1
            m.node_tree.links.new(l.from_socket, mx.inputs['A']); mx.inputs['B'].default_value = (0.35, 0.6, 0.95, 1); m.node_tree.links.new(mx.outputs['Result'], n.inputs['Base Color'])
# crates + barrels as cover in the street
place(crate, (-1.8, 12, 0.6), 0.1, 1.2); place(crate, (-1.8, 12, 1.8), 0.35, 1.2); place(crate, (-0.5, 12.4, 0.6), -0.2, 1.2)
place(barrel, (2.6, 21, 0), 0.4); place(barrel, (3.3, 21.6, 0), 1.1); place(barrel, (2.9, 22.4, 0), 2.0)
place(crate, (1.6, 33, 0.5), 0.6, 1.0); place(crate, (2.7, 33.4, 0.45), 0.2, 0.9)
# jars and pots along the walls
for y in (3, 4.1, 17.5, 29, 30.2, 41.5):
    place(jar, (-W2 + 0.7 + rr.uniform(0, 0.3), y, 0.06), rr.uniform(0, 6), rr.uniform(0.75, 1.05))
for y in (7, 25, 38):
    place(pot, (W2 - 0.8, y, 0.06), rr.uniform(0, 6), 0.55)
# café terrace under an awning
for y in (6.0, 8.2):
    place(table, (2.4, y, 0.06), rr.uniform(0, 6))
# AC units, wall lanterns, utility box
for b in info:
    for o in b['ops']:
        if o['k'] == 'win' and o['v'] > 3 and rr.random() < 0.18:
            F = b['F']; p = F @ Vector((o['u'] + o['w'] / 2, o['v'] - 0.6, 0.2)); a = math.atan2(F[1][2], F[0][2])
            place(ac, (p.x, p.y, p.z - 0.45), a + math.pi / 2, 0.55)
for (x, y, a) in ((-W2 + 0.05, 14, -math.pi / 2), (W2 - 0.05, 27, math.pi / 2), (-W2 + 0.05, 38, -math.pi / 2), (W2 - 0.05, 48, math.pi / 2)):
    place(lamp, (x, y, 3.3), a + math.pi / 2, 1.0)
place(ubox, (W2 - 0.35, 15.5, 0.06), math.pi / 2)
place(plant, (-W2 + 0.9, 45, 0.06), 0.3, 0.9)
# potted plants on balconies (clay pot + a scaled-down pachira)
for b in info:
    for o in b['ops']:
        if o['k'] == 'bal' and rr.random() < 0.6:
            F = b['F']
            for du in (-0.15, o['w'] + 0.15):
                p = F @ Vector((o['u'] + du, o['v'], 0.45))
                place(pot, (p.x, p.y, p.z), rr.uniform(0, 6), 0.3); place(plant, (p.x, p.y, p.z + 0.2), rr.uniform(0, 6), 0.28)
t = place(tree, (5.5, 66, 6.0), 0.5, 1.4)

# ---------------- light: physical sky + sun, AgX
sc = bpy.context.scene
w = bpy.data.worlds.new('sky'); sc.world = w; nt = w.node_tree; N = nt.nodes
sky = N.new('ShaderNodeTexSky')
for t_ in ('MULTIPLE_SCATTERING', 'NISHITA', 'SINGLE_SCATTERING'):
    try: sky.sky_type = t_; break
    except Exception: pass
sun_el, sun_rot = math.radians(float(os.environ.get('SUN_EL', 30))), math.radians(128)
for k, v in (('sun_elevation', sun_el), ('sun_rotation', sun_rot), ('altitude', 50.0), ('air_density', 1.0), ('dust_density', 2.2), ('ozone_density', 1.0), ('sun_disc', False)):
    try: setattr(sky, k, v)
    except Exception: pass
nt.links.new(sky.outputs['Color'], N['Background'].inputs['Color']); N['Background'].inputs['Strength'].default_value = 0.35
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 6.0; sun.angle = math.radians(0.6); sun.color = (1.0, 0.9, 0.78)
so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so)
SUN_AZ = math.radians(float(os.environ.get('SUN_AZ', 25)))  # azimuth from +x toward +y
sd = Vector((math.cos(sun_el) * math.cos(SUN_AZ), math.cos(sun_el) * math.sin(SUN_AZ), math.sin(sun_el)))
so.rotation_euler = sd.to_track_quat('Z', 'Y').to_euler()
cam = bpy.data.cameras.new('cam'); cam.lens = 22; co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co)
co.location = (0.9, -6.5, 1.72); tgt = Vector((-0.4, 40, 5.0)); co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler()
sc.camera = co
sc.render.engine = 'CYCLES'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
try: sc.cycles.denoiser = 'OPENIMAGEDENOISE'
except Exception: pass
sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 3
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1920, 1080, PCT
try:
    sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
sc.view_settings.exposure = 0.0
sc.render.filepath = OUT; sc.render.image_settings.file_format = 'PNG'
bpy.ops.render.render(write_still=True)
print('RENDERED', OUT)
