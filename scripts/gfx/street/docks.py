# Concept render of the port (ATK side) of the new Port-Cassis map in the gritty industrial style: overcast rain,
# wet asphalt with puddles, corrugated-iron warehouse on a concrete base, shipping containers, cable reels, quay with
# bollards, gantry crane and a moored ship. Kit pieces are real geometry with scanned materials (Poly Haven, CC0).
# usage: python docks.py out.png [samples] [res%]
import bpy, sys, os, math, random
from mathutils import Vector, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit
from kit import scan, plain, MATS
OUT = sys.argv[1] if len(sys.argv) > 1 else '/tmp/docks.png'
SAMPLES = int(sys.argv[2]) if len(sys.argv) > 2 else 96
PCT = int(sys.argv[3]) if len(sys.argv) > 3 else 100
GET = '/home/claude/dl/pm/get'
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
kit.library()
rr = random.Random(5)

# ---------------- extra materials
def wet(name, tex, tile, hue=None, wetness=0.6, puddles=0.45):
    """Scan + rain: darker albedo, low roughness, and noise-masked puddles (mirror-like, flat normal)."""
    m = scan(name, tex, tile, grime=0.0, hue=hue); N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
    geo = N.new('ShaderNodeNewGeometry'); nz = N.new('ShaderNodeTexNoise'); L.new(geo.outputs['Position'], nz.inputs['Vector'])
    nz.inputs['Scale'].default_value = 0.22; nz.inputs['Detail'].default_value = 8; nz.inputs['Roughness'].default_value = 0.6
    pm = N.new('ShaderNodeMapRange'); L.new(nz.outputs['Fac'], pm.inputs['Value']); pm.inputs['From Min'].default_value = 1 - puddles - 0.03; pm.inputs['From Max'].default_value = 1 - puddles + 0.03
    # albedo darkening (wet) + more in puddles
    src = b.inputs['Base Color'].links[0].from_socket
    dk = N.new('ShaderNodeMix'); dk.data_type = 'RGBA'; dk.blend_type = 'MULTIPLY'; dk.inputs['Factor'].default_value = 1
    L.new(src, dk.inputs['A']); dk.inputs['B'].default_value = (1 - 0.45 * wetness,) * 3 + (1,)
    dk2 = N.new('ShaderNodeMix'); dk2.data_type = 'RGBA'; L.new(pm.outputs['Result'], dk2.inputs['Factor']); L.new(dk.outputs['Result'], dk2.inputs['A'])
    mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs['Factor'].default_value = 1; L.new(dk.outputs['Result'], mul.inputs['A']); mul.inputs['B'].default_value = (0.55, 0.55, 0.58, 1)
    L.new(mul.outputs['Result'], dk2.inputs['B']); L.new(dk2.outputs['Result'], b.inputs['Base Color'])
    rsrc = b.inputs['Roughness'].links[0].from_socket
    rw = N.new('ShaderNodeMath'); rw.operation = 'MULTIPLY'; L.new(rsrc, rw.inputs[0]); rw.inputs[1].default_value = 1 - 0.55 * wetness
    rmix = N.new('ShaderNodeMix'); L.new(pm.outputs['Result'], rmix.inputs['Factor']); L.new(rw.outputs[0], rmix.inputs['A']); rmix.inputs['B'].default_value = 0.02
    L.new(rmix.outputs['Result'], b.inputs['Roughness'])
    nsrc = b.inputs['Normal'].links[0].from_socket
    st = N.new('ShaderNodeMath'); st.operation = 'SUBTRACT'; st.inputs[0].default_value = 1; L.new(pm.outputs['Result'], st.inputs[1])
    nmn = [n for n in N if n.type == 'NORMAL_MAP'][0]; L.new(st.outputs[0], nmn.inputs['Strength'])
    return m
wet('asphalt', 'asphalt_02', 4.0, hue=(0.5, 0.6, 0.85))
wet('concrete_floor', 'concrete_floor_worn_001', 3.0)
scan('concrete_wall', 'concrete_wall_006', 3.0, grime=0.5, streaks=0.5)
scan('concrete_quay', 'concrete_wall_008', 3.0, grime=0.3, hue=(0.5, 0.5, 0.8))
scan('corr', 'worn_corrugated_iron', 2.2, grime=0.25, streaks=0.4, metal=0.5)
scan('corr_clean', 'corrugated_iron', 2.2, grime=0.2, streaks=0.5, metal=0.6, hue=(0.5, 0.6, 0.85))
scan('cont_red', 'rusty_painted_metal', 2.6, grime=0.1, metal=0.3)
scan('cont_green', 'green_metal_rust', 2.6, grime=0.1, metal=0.3)
scan('cont_blue', 'green_metal_rust', 2.6, grime=0.1, metal=0.3, hue=(0.72, 0.9, 0.8))
scan('cont_grey', 'rusty_metal_sheet', 2.6, grime=0.1, metal=0.4, hue=(0.5, 0.35, 0.95))
scan('cont_orange', 'rusty_painted_metal', 2.6, grime=0.1, metal=0.3, hue=(0.56, 1.1, 1.25))
scan('crane_paint', 'rusty_metal_sheet', 3.0, grime=0.0, metal=0.3, hue=(0.5, 0.25, 1.35))
scan('reel_wood', 'brown_planks_05', 1.2, grime=0.0, hue=(0.48, 1.4, 0.62))
scan('steel_plate', 'metal_plate', 1.2, grime=0.0, metal=0.8)
plain('cable_black', (0.015, 0.015, 0.017), rough=0.35)
plain('paint_yellow', (0.65, 0.45, 0.04), rough=0.45)
plain('hazard_black', (0.02, 0.02, 0.02), rough=0.5)
plain('interior', (0.02, 0.02, 0.02), rough=0.9)
plain('light_panel', (1, 1, 1), emit=((1.0, 0.92, 0.8), 12.0))
plain('water', (0.01, 0.018, 0.02), rough=0.06)

B = kit.Builder('docks')
P = Vector

# ---------------- ground: asphalt yard, concrete strip along the warehouse, yellow lines, quay edge
B.poly('asphalt', [P((-6, -20, 0)), P((60, -20, 0)), P((60, 110, 0)), P((-6, 110, 0))])
B.box('concrete_floor', (-7.5, 45, 0.03), (3.0, 130, 0.06))
for x in (3.0, 3.2):
    for k in range(26): B.box('paint_yellow', (x, -10 + k * 5, 0.004), (0.12, 3.6, 0.01))
for k in range(14): B.box('paint_yellow', (10 + k * 3.0, 70, 0.004), (1.8, 0.14, 0.01))
# quay on the right: concrete edge, bollards, water
qx = 34
B.box('concrete_quay', (qx + 0.5, 45, -0.4), (1.0, 130, 0.8 + 0.02))
for k in range(9):
    y = -6 + k * 14
    B.cyl('cont_grey', (qx + 0.4, y, 0), (qx + 0.4, y, 0.7), 0.22, seg=16); B.cyl('cont_grey', (qx + 0.4, y, 0.7), (qx + 0.4, y, 0.8), 0.32, seg=16)
B.poly('water', [P((qx + 1, -40, -1.6)), P((300, -40, -1.6)), P((300, 300, -1.6)), P((qx + 1, 300, -1.6))])

# ---------------- warehouse (left): concrete base, corrugated cladding (real corrugation), big doorway, hazard jambs
WX = -9.0; Y0w, Y1w, H = -20.0, 60.0, 11.0
def corrugated(x, y0, y1, z0, z1, mat, pitch=0.076, amp=0.022):
    n = int((y1 - y0) / pitch * 2)
    for k in range(n):
        ya, yb = y0 + k * pitch / 2, y0 + (k + 1) * pitch / 2
        xa, xb = x + (amp if k % 2 else 0), x + (0 if k % 2 else amp)
        B.poly(mat, [P((xa, ya, z0)), P((xb, yb, z0)), P((xb, yb, z1)), P((xa, ya, z1))])
door0, door1 = 8.0, 15.0
B.poly('concrete_wall', [P((WX, Y0w, 0)), P((WX, door0, 0)), P((WX, door0, 2.6)), P((WX, Y0w, 2.6))])
B.poly('concrete_wall', [P((WX, door1, 0)), P((WX, Y1w, 0)), P((WX, Y1w, 2.6)), P((WX, door1, 2.6))])
for k in range(int((Y1w - Y0w) / 3)):  # concrete panel joints
    y = Y0w + k * 3
    if not (door0 - 0.1 < y < door1 + 0.1): B.box('hazard_black', (WX + 0.005, y, 1.3), (0.012, 0.02, 2.6))
corrugated(WX, Y0w, door0, 2.6, H, 'corr'); corrugated(WX, door1, Y1w, 2.6, H, 'corr')
corrugated(WX, door0, door1, 6.6, H, 'corr')
B.box('cont_grey', (WX + 0.12, (door0 + door1) / 2, 6.45), (0.3, door1 - door0 + 0.6, 0.35))  # door header beam
for y in (door0, door1):
    B.box('cont_grey', (WX + 0.12, y, 3.3), (0.3, 0.3, 6.6))
    for k in range(9):  # hazard stripes on the jamb guards
        B.box('paint_yellow' if k % 2 == 0 else 'hazard_black', (WX + 0.28, y + (0.15 if y == door0 else -0.15), 0.12 + k * 0.14), (0.08, 0.3, 0.14), (0.4, 0, 0))
B.box('interior', (WX - 6, (door0 + door1) / 2, 3.3), (12, door1 - door0, 6.6))
for k in range(3): B.box('light_panel', (WX - 3 - k * 3, (door0 + door1) / 2, 6.4), (0.4, 2.4, 0.05))
B.box('interior', (WX - 12.1, 30, 5), (0.2, 100, 10))
# roof edge flashing + gutter + downpipes
B.box('cont_grey', (WX + 0.15, (Y0w + Y1w) / 2, H + 0.1), (0.4, Y1w - Y0w, 0.25))
for y in (-4.0, 22.0, 44.0): kit.downpipe(B, (WX + 0.2, y, 0.1), (WX + 0.2, y, H))
# small windows (ribbon) high on the cladding
for k in range(8):
    y = 20 + k * 4.5
    B.box('frame_dark', (WX + 0.03, y, 8.4), (0.06, 2.2, 1.1)); B.box('glass', (WX + 0.05, y, 8.4), (0.02, 2.0, 0.9))

# ---------------- shipping containers (6.06 x 2.44 x 2.59) with trapezoidal corrugation, posts, rails, doors
def container(c, rotz, mat, doors_to=None):
    M = Matrix.Translation(P(c)) @ Matrix.Rotation(rotz, 4, 'Z')
    L_, W_, H_ = 6.06, 2.44, 2.59
    bx = lambda m, cc, s: B.box(m, cc, s, None, M)
    for sx in (-1, 1):
        for sy in (-1, 1): bx(mat, (sx * (L_ / 2 - 0.08), sy * (W_ / 2 - 0.08), H_ / 2), (0.16, 0.16, H_))
    for z in (0.08, H_ - 0.08):
        for sy in (-1, 1): bx(mat, (0, sy * (W_ / 2 - 0.08), z), (L_, 0.16, 0.16))
        for sx in (-1, 1): bx(mat, (sx * (L_ / 2 - 0.08), 0, z), (0.16, W_, 0.16))
    # side walls: trapezoidal corrugation (sinusoidal stand-in), 0.27 m pitch, 0.036 deep
    for sy in (-1, 1):
        n = int((L_ - 0.3) / 0.135)
        for k in range(n):
            xa, xb = -L_ / 2 + 0.15 + k * 0.135, -L_ / 2 + 0.15 + (k + 1) * 0.135
            da, db = (0.036 if k % 2 else 0.0), (0.0 if k % 2 else 0.036)
            ya, yb = sy * (W_ / 2 - 0.05 + da), sy * (W_ / 2 - 0.05 + db)
            pts = [M @ P((xa, ya, 0.16)), M @ P((xb, yb, 0.16)), M @ P((xb, yb, H_ - 0.16)), M @ P((xa, ya, H_ - 0.16))]
            B.poly(mat, pts)
    bx(mat, (0, 0, H_ - 0.06), (L_ - 0.2, W_ - 0.2, 0.04))  # roof
    for sx in (-1, 1):  # end walls; one end has doors with 4 locking bars
        bx(mat, (sx * (L_ / 2 - 0.06), 0, H_ / 2), (0.04, W_ - 0.2, H_ - 0.3))
        if sx == 1:
            for k in range(4):
                yb = -0.85 + k * 0.57
                bx('steel_plate', (L_ / 2 - 0.02, yb, H_ / 2), (0.05, 0.035, H_ - 0.35))
                for z in (0.55, H_ - 0.55): bx('steel_plate', (L_ / 2, yb + 0.05, z), (0.06, 0.12, 0.1))
            bx('hazard_black', (L_ / 2 - 0.035, 0, H_ / 2), (0.01, 0.02, H_ - 0.3))
cols = ['cont_red', 'cont_green', 'cont_blue', 'cont_grey', 'cont_orange']
for i, (x, y, z, r) in enumerate([(14, 26, 0, 0.02), (14, 26, 2.59, -0.01), (14, 33, 0, 0.0), (20, 30, 0, 0.03), (20, 30, 2.59, 0.0),
                                   (20, 37, 0, 0.0), (26, 14, 0, math.pi / 2), (29, 14, 0, math.pi / 2), (29, 14, 2.59, math.pi / 2 + 0.02),
                                   (10, 52, 0, 0.0), (10, 52, 2.59, 0.0), (16, 52, 0, 0.01), (22, 58, 0, 0.0), (22, 58, 2.59, 0.0), (22, 58, 5.18, 0.0)]):
    container((x, y, z), r + math.pi / 2, cols[(i * 3) % len(cols)])

# ---------------- cable reels (wooden drums with black cable) and loose corrugated sheets, pallets
def reel(c, r, w, rotz, cable=True):
    M = Matrix.Translation(P(c)) @ Matrix.Rotation(rotz, 4, 'Z')
    ax = lambda t: M @ P((t, 0, r))
    B.cyl('reel_wood', ax(-w / 2), ax(-w / 2 + 0.07), r, seg=40); B.cyl('reel_wood', ax(w / 2 - 0.07), ax(w / 2), r, seg=40)
    B.cyl('cable_black' if cable else 'reel_wood', ax(-w / 2 + 0.07), ax(w / 2 - 0.07), r * 0.78, seg=40)
    B.cyl('steel_plate', ax(-w / 2 - 0.02), ax(w / 2 + 0.02), r * 0.14, seg=16)
    for k in range(8):  # bolts on the flanges
        a = 2 * math.pi * k / 8
        for s in (-1, 1):
            p = M @ P((s * (w / 2 + 0.01), r * 0.45 * math.cos(a), r + r * 0.45 * math.sin(a)))
            B.cyl('steel_plate', p - (M.to_3x3() @ P((0.015, 0, 0))), p + (M.to_3x3() @ P((0.015, 0, 0))), 0.035, seg=6)
    for k in range(10):  # plank joints on the flanges
        a = math.pi * k / 10
        for s in (-1, 1):
            p0 = M @ P((s * (w / 2 + 0.002), -r * 0.98 * math.cos(a), r - r * 0.98 * math.sin(a)))
reel((4.6, 12, 0), 1.15, 1.25, 0.25); reel((6.4, 13.8, 0), 0.95, 1.0, -0.4); reel((5.0, 16.5, 0), 1.15, 1.25, 1.2, cable=False)
for k in range(6):  # stack of corrugated sheets on the ground
    y0 = 9.5; B.box('corr_clean', (1.5, y0, 0.03 + k * 0.025), (1.2, 3.0, 0.02), (0, 0, 0.12 + k * 0.03))
for (x, y) in ((-6.2, 30), (-6.2, 31.4), (-6.0, 40)):  # pallets
    for k in range(5): B.box('reel_wood', (x, y + (k - 2) * 0.26, 0.13), (1.2, 0.12, 0.022))
    for k in range(3): B.box('reel_wood', (x + (k - 1) * 0.55, y, 0.06), (0.1, 1.0, 0.1))

# ---------------- ship-to-shore crane (grey, rusted), far right on the quay
def beam(a, b, s, mat='crane_paint'):
    a, b = P(a), P(b); c = (a + b) / 2; d = b - a; L = d.length
    q = d.to_track_quat('Z', 'Y'); M = Matrix.Translation(c) @ q.to_matrix().to_4x4()
    B.box(mat, (0, 0, 0), (s, s, L), None, M)
cx, cy = 31, 78
for dx in (0, 16):
    for dy in (0, 18):
        beam((cx + dx, cy + dy, 0), (cx + dx, cy + dy, 34), 1.2)
    beam((cx + dx, cy, 30), (cx + dx, cy + 18, 30), 1.0)
    beam((cx + dx, cy, 12), (cx + dx, cy + 18, 12), 0.8)
    beam((cx + dx, cy, 0.5), (cx + dx, cy + 18, 30), 0.5); beam((cx + dx, cy + 18, 0.5), (cx + dx, cy, 30), 0.5)
for dy in (0, 18): beam((cx - 30, cy + dy, 34), (cx + 60, cy + dy, 34), 1.5)
beam((cx, cy, 34), (cx + 16, cy, 34), 1.2); beam((cx, cy + 18, 46), (cx, cy, 46), 1.0)
for dx in (0, 16): beam((cx + dx, cy, 34), (cx + dx, cy + 9, 46), 0.7); beam((cx + dx, cy + 18, 34), (cx + dx, cy + 9, 46), 0.7)
B.box('crane_paint', (cx + 5, cy + 9, 32), (6, 20, 3))
for k in range(12): beam((cx - 28 + k * 7.5, cy, 34.8), (cx - 28 + k * 7.5, cy + 18, 34.8), 0.4)

# ---------------- moored container ship: hull with flare, deck stacks, accommodation block with windows
hx0, hy0, hy1 = qx + 5, 20, 130
B.poly('cont_grey', [P((hx0, hy0 + 10, -1.6)), P((hx0, hy1, -1.6)), P((hx0 - 0.6, hy1, 9)), P((hx0 - 0.6, hy0 + 4, 9))])
B.box('cont_red', (hx0 + 0.2, (hy0 + hy1) / 2 + 3, 0.2), (0.1, hy1 - hy0 - 6, 3.6))  # boot-top (red antifouling band)
B.poly('cont_grey', [P((hx0, hy0 + 10, -1.6)), P((hx0 + 16, hy0 - 2, -1.6)), P((hx0 + 16, hy0 - 6, 9)), P((hx0 - 0.6, hy0 + 4, 9))])
for i in range(9):
    for j in range(3):
        for h in range(rr.randint(2, 4)):
            container((hx0 + 3.5 + j * 2.5, hy0 + 18 + i * 6.3, 9 + h * 2.59), math.pi / 2, cols[(i + j + h) % len(cols)])
ax0 = hy0 + 80
B.box('concrete_quay', (hx0 + 8, ax0 + 6, 17), (14, 10, 16))
for f in range(5):
    B.box('glass', (hx0 + 0.95, ax0 + 6, 11 + f * 3), (0.04, 9.0, 1.0))
B.box('cont_grey', (hx0 + 8, ax0 + 6, 25.3), (16, 12, 0.6))
B.cyl('cont_red', (hx0 + 8, ax0 + 10, 25), (hx0 + 8, ax0 + 10, 31), 1.4, seg=16)
objs = B.build()

# ---------------- imported CC0 models
def load(path):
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
    o.location = (0, 0, -1000); return o
def place(src, loc, rotz=0.0, s=1.0):
    o = src.copy(); bpy.context.scene.collection.objects.link(o); o.location = loc; o.rotation_euler = (0, 0, rotz); o.scale = (s,) * 3; return o
gl = lambda n: f'{GET}/{n}/1k/{n}_1k.gltf'
barrier = load(gl('concrete_road_barrier'))
for k in range(5): place(barrier, (9.0, 4 + k * 2.1, 0), math.pi / 2 + rr.uniform(-0.05, 0.05))
tyre = load(gl('old_tyre'))
for k in range(4): place(tyre, (-6.3, 22 + k * 0.05, 0.08 + k * 0.17), 0, 1.4).rotation_euler = (math.pi / 2, 0, rr.uniform(0, 1))
gen = load(gl('portable_generator')); place(gen, (12, 20, 0), 0.3)
fl = load(gl('flood_lights')); place(fl, (WX + 0.6, 4, 9), math.pi / 2, 0.6)
lb = load(gl('lifebuoy')); place(lb, (qx + 0.2, 20, 1.2), math.pi / 2).rotation_euler = (math.pi / 2, 0, math.pi / 2)
jc = load(gl('metal_jerrycan'))
for k in range(3): place(jc, (3.4 + k * 0.4, 10.6, 0), rr.uniform(0, 6))

# ---------------- rain atmosphere: overcast sky, weak sun, haze volume
sc = bpy.context.scene
w = bpy.data.worlds.new('overcast'); sc.world = w; N = w.node_tree.nodes; L = w.node_tree.links
grad = N.new('ShaderNodeTexGradient'); grad.gradient_type = 'LINEAR'
tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'], sep.inputs[0])
ramp = N.new('ShaderNodeValToRGB'); L.new(sep.outputs['Z'], ramp.inputs['Fac'])
ramp.color_ramp.elements[0].position = 0.45; ramp.color_ramp.elements[0].color = (0.42, 0.45, 0.5, 1)
ramp.color_ramp.elements[1].position = 0.75; ramp.color_ramp.elements[1].color = (0.62, 0.66, 0.72, 1)
L.new(ramp.outputs['Color'], N['Background'].inputs['Color']); N['Background'].inputs['Strength'].default_value = 1.4
sun = bpy.data.lights.new('sun', 'SUN'); sun.energy = 0.9; sun.angle = math.radians(8); sun.color = (0.9, 0.95, 1.0)
so = bpy.data.objects.new('sun', sun); sc.collection.objects.link(so); so.rotation_euler = P((0.6, 0.35, 1.0)).to_track_quat('Z', 'Y').to_euler()
vol = bpy.data.materials.new('haze'); vN = vol.node_tree.nodes; vN.remove(vN['Principled BSDF'])
vs = vN.new('ShaderNodeVolumeScatter'); vs.inputs['Density'].default_value = float(os.environ.get('HAZE', 0.0035)); vs.inputs['Color'].default_value = (0.75, 0.8, 0.86, 1)
vol.node_tree.links.new(vs.outputs[0], vN['Material Output'].inputs['Volume'])
bpy.ops.mesh.primitive_cube_add(size=1); hz = bpy.context.active_object; hz.scale = (400, 400, 80); hz.location = (40, 60, 39); hz.data.materials.append(vol)
cam = bpy.data.cameras.new('cam'); cam.lens = 24; co = bpy.data.objects.new('cam', cam); sc.collection.objects.link(co)
co.location = (-3.0, 1.0, 1.75); tgt = P((7.0, 30, 3.0)); co.rotation_euler = (tgt - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
VM = os.environ.get('VIEWMODEL')  # first-person arms + rifle (fps.blend): glued to the camera, eye -> camera
if VM:
    with bpy.data.libraries.load(VM) as (src, dst): dst.objects = list(src.objects)
    vobs = [o for o in dst.objects if o is not None]
    for o in vobs: sc.collection.objects.link(o)
    bpy.context.view_layer.update()
    eye = next(o for o in vobs if o.type == 'CAMERA'); cam.lens = eye.data.lens; cam.clip_start = 0.01
    bpy.context.view_layer.update(); co_m = Matrix.Translation(co.location) @ co.rotation_euler.to_matrix().to_4x4()
    T = co_m @ eye.matrix_basis.inverted(); print('VM eye', eye.matrix_basis.translation, 'cam', co.location)
    for o in vobs:
        if o.parent is None and o is not eye: o.matrix_world = T @ o.matrix_world
    bpy.data.objects.remove(eye)
SOL = os.environ.get('SOLDIER')  # third-person soldier (fps.py FULL=1 output) standing in the scene: SOL_AT x,y,yaw
if SOL:
    with bpy.data.libraries.load(SOL) as (src, dst): dst.objects = list(src.objects)
    sobs = [o for o in dst.objects if o is not None]
    sx, sy, syaw = (float(v) for v in os.environ.get('SOL_AT', '1.5,6,-20').split(','))
    T = Matrix.Translation((sx, sy, 0)) @ Matrix.Rotation(math.radians(syaw), 4, 'Z')
    for o in sobs:
        if o.type == 'CAMERA' or o.type == 'LIGHT': continue
        sc.collection.objects.link(o)
    bpy.context.view_layer.update()
    for o in sobs:
        if o.parent is None and o.type not in ('CAMERA', 'LIGHT'): o.matrix_world = T @ o.matrix_basis
if os.environ.get('CAMPOS'):
    co.location = Vector(tuple(float(v) for v in os.environ['CAMPOS'].split(',')))
    tg = Vector(tuple(float(v) for v in os.environ['CAMTGT'].split(','))); co.rotation_euler = (tg - co.location).to_track_quat('-Z', 'Y').to_euler()
    cam.lens = float(os.environ.get('CAMLENS', 35))
sc.render.engine = 'CYCLES'; sc.cycles.samples = SAMPLES; sc.cycles.use_denoising = True
sc.cycles.max_bounces = 6; sc.cycles.diffuse_bounces = 3; sc.cycles.volume_bounces = 0
sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage = 1920, 1080, PCT
try: sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
sc.render.filepath = OUT; sc.render.image_settings.file_format = 'PNG'
bpy.ops.render.render(write_still=True)
print('RENDERED', OUT)
