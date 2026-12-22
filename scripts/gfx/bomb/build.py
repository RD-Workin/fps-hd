# The S&D charge (prop): modelled from scratch and baked to one 1024² atlas (colour, normal, AO/roughness/metal).
# usage: python3 build.py <work dir>   (pip install bpy==5.1.0 pillow)  -> <work dir>/bomb_raw.glb, then finish.mjs
# Blender: x = width, y = depth (front = -y), z = up, metres. three.js: same width, front = +z.
# Nodes: 'bomb' (baked mesh), 'lcd' (screen plane, UV 0..1), 'led' (lens): the game drives the last two (game/bombModel.js).
import bpy, sys, os, math, random
from mathutils import Vector
from PIL import Image, ImageDraw, ImageFont
W = sys.argv[-1]; os.makedirs(W, exist_ok=True); SIZE = 1024; random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
if sc.world is None: sc.world = bpy.data.worlds.new('w')

# ------------------------------------------------------------------ labels (drawn here, original)
FB = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; FM = '/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf'
def font(f, s):
    try: return ImageFont.truetype(f, s)
    except OSError: return ImageFont.load_default(s)
def label(name, size, bg, draw):
    im = Image.new('RGB', size, bg); draw(ImageDraw.Draw(im), *size); p = f'{W}/{name}.png'; im.save(p); return p
def block_label(d, w, h):
    d.rectangle([0, 0, w, 46], fill=(196, 152, 30)); d.text((14, 6), 'CHARGE NV-7', font=font(FB, 30), fill=(20, 18, 12))
    for i, t in enumerate(['LOT 0417-B   1,1 KG', 'MANIPULER AVEC SOIN', 'NE PAS PERCER']): d.text((14, 58 + i * 26), t, font=font(FM, 19), fill=(38, 36, 28))
    for i in range(34):
        x = w - 130 + i * 3.4; d.rectangle([x, 62, x + random.choice([1, 1, 2]), 118], fill=(30, 28, 22))
def panel_label(d, w, h):
    d.rectangle([3, 3, w - 4, h - 4], outline=(190, 190, 180), width=3)
    d.text((14, 12), 'NOVA  MK.II', font=font(FB, 30), fill=(205, 205, 195)); d.text((14, 50), 'UNITE DE MISE A FEU', font=font(FM, 17), fill=(175, 175, 165))
def warn_label(d, w, h):
    for x in range(-h, w + h, 40): d.polygon([(x, h), (x + 20, h), (x + 20 + h, 0), (x + h, 0)], fill=(214, 164, 22))
def key_label(d, w, h):
    for i, t in enumerate(['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'E']):
        cw, ch = w / 3, h / 4; x, y = (i % 3 + .5) * cw, (i // 3 + .5) * ch
        d.text((x, y), t, font=font(FB, 60), fill=(225, 224, 214) if t not in 'CE' else ((240, 120, 100) if t == 'C' else (130, 220, 130)), anchor='mm')
IMG = {'block': label('block', (420, 150), (214, 204, 172), block_label), 'panel': label('panel', (300, 84), (26, 27, 28), panel_label),
       'warn': label('warn', (400, 44), (24, 24, 24), warn_label), 'keys': label('keys', (300, 400), (30, 31, 33), key_label)}

# ------------------------------------------------------------------ materials: base colour / roughness / metal / bump
MATS = {}
def mat(name, col, rough, metal=0.0, wear=None, dirt=0.35, bump=None, image=None, var=0.12):
    """wear: (colour, metal, amount) on the edges; bump: (kind, scale, strength, distance)"""
    if name in MATS: return MATS[name]
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; N.clear()
    def node(t, **k):
        n = N.new(t)
        for a, v in k.items(): setattr(n, a, v)
        return n
    def mix(f, a, b):
        n = node('ShaderNodeMix', data_type='RGBA'); s = n.inputs
        for i, v in ((0, f), (6, a), (7, b)):
            if hasattr(v, 'links'): L.new(v, s[i])
            else: s[i].default_value = v if i == 0 else (*v[:3], 1)
        return n.outputs[2]
    def mrange(v, a, b, c, d):
        n = node('ShaderNodeMapRange'); L.new(v, n.inputs[0])
        for i, q in enumerate((a, b, c, d)): n.inputs[i + 1].default_value = q
        return n.outputs[0]
    def noise(scale, detail=6, rough_=0.6):
        n = node('ShaderNodeTexNoise'); n.inputs['Scale'].default_value = scale; n.inputs['Detail'].default_value = detail; n.inputs['Roughness'].default_value = rough_
        L.new(tc.outputs['Object'], n.inputs['Vector']); return n.outputs['Fac']
    def math_(op, a, b):
        n = node('ShaderNodeMath', operation=op)
        for i, v in enumerate((a, b)):
            if hasattr(v, 'links'): L.new(v, n.inputs[i])
            else: n.inputs[i].default_value = v
        return n.outputs[0]
    tc = node('ShaderNodeTexCoord'); big = noise(14); fine = noise(160, 4)
    c = col
    if image:
        t = node('ShaderNodeTexImage'); t.image = bpy.data.images.load(IMG[image], check_existing=True); uv = node('ShaderNodeUVMap', uv_map='label'); L.new(uv.outputs[0], t.inputs[0]); c = t.outputs[0]
    dark = mix(1.0, c, (0, 0, 0)) if image else tuple(v * (1 - var * 2.2) for v in col)
    if image: c = mix(mrange(big, 0.35, 0.7, 0.0, 0.25), c, (0.12, 0.1, 0.07))
    else: c = mix(mrange(big, 0.3, 0.7, 0, 1), dark, tuple(min(1, v * (1 + var)) for v in col))
    r = mrange(fine, 0.3, 0.7, max(0.05, rough - 0.08), min(1, rough + 0.1)); me = metal
    ao = node('ShaderNodeAmbientOcclusion', samples=8); ao.inputs['Distance'].default_value = 0.03
    dm = math_('MULTIPLY', mrange(ao.outputs['AO'], 0.75, 0.3, 0, 1), mrange(big, 0.3, 0.6, 0.4, 1)); dm = math_('MULTIPLY', dm, dirt * 1.6)
    c = mix(dm, c, (0.085, 0.07, 0.05)); r = mix(dm, (rough,) * 3 if not hasattr(r, 'links') else r, (0.92,) * 3)
    if wear:
        g = node('ShaderNodeNewGeometry'); bv = node('ShaderNodeBevel', samples=8); bv.inputs['Radius'].default_value = 0.0022
        dt = node('ShaderNodeVectorMath', operation='DOT_PRODUCT'); L.new(bv.outputs[0], dt.inputs[0]); L.new(g.outputs['Normal'], dt.inputs[1])
        e = mrange(dt.outputs['Value'], 0.995, 0.93, 0, 1); e = math_('MULTIPLY', e, mrange(noise(55, 8, 0.75), 0.42, 0.62, 0, 1)); e = math_('MULTIPLY', e, wear[2])
        scr = math_('MULTIPLY', mrange(noise(28, 10, 0.85), 0.66, 0.72, 0, 1), wear[2] * 0.6); e = math_('MAXIMUM', e, scr)
        c = mix(e, c, wear[0]); me = mix(e, (metal,) * 3, (wear[1],) * 3); r = mix(e, r, (0.38,) * 3)
    b = node('ShaderNodeBsdfPrincipled'); o = node('ShaderNodeOutputMaterial'); em = node('ShaderNodeEmission')
    for s, v in (('Base Color', c), ('Roughness', r), ('Metallic', me)):
        if hasattr(v, 'links'): L.new(v, b.inputs[s])
        else: b.inputs[s].default_value = (*v[:3], 1) if s == 'Base Color' else v
    if bump:
        kind, scale, strength, dist = bump
        if kind == 'weave':
            h = None
            for d_ in ('X', 'Y'):
                w = node('ShaderNodeTexWave', bands_direction=d_); w.inputs['Scale'].default_value = scale; L.new(tc.outputs['Object'], w.inputs['Vector']); h = w.outputs['Fac'] if h is None else math_('MULTIPLY', h, w.outputs['Fac'])
        elif kind == 'wrap':  # creased film: ridges of a distorted voronoi + noise
            v = node('ShaderNodeTexVoronoi', feature='DISTANCE_TO_EDGE'); v.inputs['Scale'].default_value = scale
            wv = node('ShaderNodeVectorMath', operation='ADD'); nn = node('ShaderNodeTexNoise'); nn.inputs['Scale'].default_value = 18; L.new(tc.outputs['Object'], nn.inputs['Vector'])
            sc_ = node('ShaderNodeVectorMath', operation='SCALE'); sc_.inputs['Scale'].default_value = 0.09; L.new(nn.outputs['Color'], sc_.inputs[0]); L.new(tc.outputs['Object'], wv.inputs[0]); L.new(sc_.outputs[0], wv.inputs[1]); L.new(wv.outputs[0], v.inputs['Vector'])
            h = math_('ADD', mrange(v.outputs['Distance'], 0, 0.14, 1, 0), math_('MULTIPLY', noise(26, 4), 1.4))
        else: h = noise(scale, 6)
        bp = node('ShaderNodeBump'); bp.inputs['Strength'].default_value = strength; bp.inputs['Distance'].default_value = dist; L.new(h, bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal'])
    L.new(b.outputs[0], o.inputs[0]); MATS[name] = m
    m['_'] = 1; HANDLE[name] = (c, r, me, b, em, o); return m
HANDLE = {}
STEEL = ((0.55, 0.54, 0.52), 1.0)
M_TRAY = lambda: mat('tray', (0.105, 0.115, 0.07), 0.62, 0.0, (*STEEL, 0.9), 0.6, ('n', 220, 0.12, 0.0006))
M_WRAP = lambda: mat('wrap', (0.2, 0.185, 0.095), 0.4, 0.0, None, 0.7, ('wrap', 15, 0.42, 0.0022))
M_WEB = lambda: mat('web', (0.035, 0.034, 0.03), 0.88, 0.0, None, 0.35, ('weave', 95, 0.55, 0.0008))
M_BOX = lambda: mat('box', (0.03, 0.031, 0.033), 0.5, 0.15, (*STEEL, 0.75), 0.4, ('n', 420, 0.1, 0.0004))
M_BLACK = lambda: mat('black', (0.018, 0.018, 0.019), 0.55, 0.0, None, 0.3, ('n', 300, 0.08, 0.0004))
M_KEY = lambda: mat('key', (0.05, 0.052, 0.056), 0.7, 0.0, None, 0.4)
M_STEEL = lambda: mat('steel', (0.42, 0.42, 0.41), 0.36, 1.0, None, 0.6)
M_BRASS = lambda: mat('brass', (0.6, 0.42, 0.16), 0.34, 1.0, None, 0.5)
M_BAT = lambda: mat('bat', (0.05, 0.075, 0.12), 0.35, 0.0, (*STEEL, 0.4), 0.4)
M_TAPE = lambda: mat('tape', (0.022, 0.022, 0.024), 0.32, 0.0, None, 0.3, ('n', 60, 0.25, 0.001))
WIRE = lambda n, c: mat('wire_' + n, c, 0.42, 0.0, None, 0.4)
LAB = lambda n: mat('lab_' + n, (1, 1, 1), 0.62, 0.0, None, 0.35, None, n)

# ------------------------------------------------------------------ modelling helpers
OBJ = []
def done(o, m, smooth=35):
    o.data.materials.clear(); o.data.materials.append(m)
    bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    for md in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=md.name)
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(smooth)); OBJ.append(o); return o
def bevel(o, w, seg=2): b = o.modifiers.new('b', 'BEVEL'); b.width = w; b.segments = seg; b.limit_method = 'ANGLE'; b.harden_normals = True
def box(c, s, m, bv=0.002, seg=2, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=c, rotation=rot); o = bpy.context.object; o.scale = s; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bv: bevel(o, bv, seg)
    return done(o, m)
def cyl(c, r, h, m, n=20, bv=0.0008, rot=(0, 0, 0), r2=None):
    bpy.ops.mesh.primitive_cone_add(vertices=n, radius1=r, radius2=r if r2 is None else r2, depth=h, location=c, rotation=rot); o = bpy.context.object
    if bv: bevel(o, bv, 2)
    return done(o, m)
def tube(pts, r, m, res=5, sides=2):
    cu = bpy.data.curves.new('c', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = sides; cu.resolution_u = res; cu.use_fill_caps = True
    s = cu.splines.new('BEZIER'); s.bezier_points.add(len(pts) - 1)
    for p, q in zip(s.bezier_points, pts): p.co = q; p.handle_left_type = p.handle_right_type = 'AUTO'
    o = bpy.data.objects.new('t', cu); sc.collection.objects.link(o); bpy.context.view_layer.objects.active = o; bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
    bpy.ops.object.convert(target='MESH'); return done(bpy.context.object, m, 80)
def plane(c, w, h, m, rot=(0, 0, 0), uv='label'):
    bpy.ops.mesh.primitive_plane_add(size=1, location=c, rotation=rot); o = bpy.context.object; o.scale = (w, h, 1); bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    o.data.uv_layers[0].name = uv
    return done(o, m) if m else o
def screw(x, y, z, r=0.0042):
    cyl((x, y, z), r, 0.0024, M_STEEL(), 14, 0.0006); a = random.random() * 3
    for k in (0, math.pi / 2): box((x, y, z + 0.0012), (r * 1.3, 0.0011, 0.0006), M_BLACK(), 0, rot=(0, 0, a + k))

# ------------------------------------------------------------------ the tray: folded steel plate with raised lips and carrying handles
TX, TY = 0.44, 0.30
box((0, 0, 0.011), (TX, TY, 0.010), M_TRAY(), 0.004, 3)
for s in (-1, 1):
    box((s * (TX / 2 - 0.004), 0, 0.026), (0.008, TY - 0.01, 0.034), M_TRAY(), 0.0028, 2)
    box((0, s * (TY / 2 - 0.004), 0.021), (TX - 0.01, 0.008, 0.024), M_TRAY(), 0.0028, 2)
    hx = s * (TX / 2 + 0.002)  # folding handle: two lugs and a bent rod with a rubber grip
    for y in (-0.055, 0.055): box((hx + s * 0.004, y, 0.030), (0.010, 0.016, 0.018), M_STEEL(), 0.002)
    tube([(hx + s * 0.006, -0.055, 0.032), (hx + s * 0.024, -0.050, 0.018), (hx + s * 0.026, 0, 0.0135), (hx + s * 0.024, 0.050, 0.018), (hx + s * 0.006, 0.055, 0.032)], 0.0032, M_STEEL(), 6, 3)
    tube([(hx + s * 0.0255, -0.034, 0.0145), (hx + s * 0.026, 0, 0.0135), (hx + s * 0.0255, 0.034, 0.0145)], 0.0068, M_BLACK(), 4, 4)
    for y in (-0.115, 0.115): cyl((s * (TX / 2 - 0.03), y, 0.004), 0.013, 0.008, M_BLACK(), 18, 0.0015)

# ------------------------------------------------------------------ eight wrapped blocks (2 layers of 4), slightly out of line
bw, bd, bh = 0.094, 0.262, 0.044
for lay in range(2):
    for i in range(4):
        x = -0.1485 + i * 0.099 + random.uniform(-0.0012, 0.0012); z = 0.016 + bh / 2 + lay * (bh + 0.0015)
        o_rot = (0, random.uniform(-0.008, 0.008), random.uniform(-0.012, 0.012))
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, random.uniform(-0.003, 0.003), z), rotation=o_rot); o = bpy.context.object; o.scale = (bw, bd, bh); bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        bevel(o, 0.008, 4); s_ = o.modifiers.new('s', 'SUBSURF'); s_.subdivision_type = 'SIMPLE'; s_.levels = s_.render_levels = 1
        t = bpy.data.textures.new('d', 'CLOUDS'); t.noise_scale = 0.05; d = o.modifiers.new('d', 'DISPLACE'); d.texture = t; d.strength = 0.003; d.texture_coords = 'GLOBAL'
        done(o, M_WRAP(), 60)
        for s in (-1, 1): box((x, s * (bd / 2 + 0.0012), z), (bw * 0.42, 0.0052, bh * 0.62), M_TAPE(), 0.0012, 2, (0, 0, o_rot[2]))  # folded, taped ends
TOP = 0.016 + 2 * bh + 0.0015
for x, y, a in ((-0.1485, -0.084, 0.03), (0.1475, 0.086, math.pi / 2 * 0 - 0.05)):
    plane((x, y, TOP + 0.0021), 0.080, 0.0285, LAB('block'), (0, 0, a))
plane((-0.0495, -bd / 2 - 0.0052, 0.016 + bh * 1.5), 0.082, 0.029, LAB('block'), (math.pi / 2, 0, 0.0))

# ------------------------------------------------------------------ webbing straps with cam buckles
for sx in (-0.099, 0.099):
    w = 0.030
    box((sx, 0, TOP + 0.0032), (w, bd + 0.022, 0.0026), M_WEB(), 0.0009, 1)
    for s in (-1, 1):
        box((sx, s * (bd / 2 + 0.0095), TOP / 2 + 0.012), (w, 0.0026, TOP - 0.018), M_WEB(), 0.0009, 1)
        tube([(sx, s * (bd / 2 + 0.002), TOP + 0.003), (sx, s * (bd / 2 + 0.0085), TOP - 0.002)], 0.0016, M_WEB(), 3)
    by = -0.096
    box((sx, by, TOP + 0.0072), (0.042, 0.034, 0.0065), M_BLACK(), 0.0022); box((sx, by - 0.004, TOP + 0.0112), (0.026, 0.020, 0.004), M_STEEL(), 0.0016)
    for s in (-1, 1): box((sx + s * 0.0185, by, TOP + 0.0072), (0.0045, 0.040, 0.0095), M_STEEL(), 0.0015)
    box((sx + 0.002, by - 0.034, TOP + 0.0062), (w * 0.94, 0.036, 0.0022), M_WEB(), 0.0008, 1, (0.05, 0, 0.09))  # loose tail

# ------------------------------------------------------------------ firing unit
CX, CY, CZ = 0.0, 0.012, TOP + 0.003  # its base
cw, cd, ch = 0.168, 0.150, 0.040
box((CX, CY, CZ + 0.003), (cw + 0.02, cd + 0.02, 0.006), M_STEEL(), 0.0016)
box((CX, CY, CZ + 0.006 + ch / 2), (cw, cd, ch), M_BOX(), 0.006, 4)
T = CZ + 0.006 + ch
box((CX, CY, T + 0.0010), (cw - 0.014, cd - 0.014, 0.0026), M_BOX(), 0.0012)
P = T + 0.0023
for sx in (-1, 1):
    for sy in (-1, 1): screw(CX + sx * (cw / 2 - 0.0125), CY + sy * (cd / 2 - 0.0125), P + 0.0011)
    for k in range(5): box((CX + sx * cw / 2, CY - 0.036 + k * 0.018, CZ + 0.006 + ch * 0.5), (0.0045, 0.009, ch * 0.62), M_BOX(), 0.0015)  # cooling ribs
# screen: raised bezel with a sunken glass
sxc, syc, sw, sh = CX - 0.030, CY + 0.036, 0.078, 0.032
for s in (-1, 1):
    box((sxc, syc + s * (sh / 2 + 0.004), P + 0.003), (sw + 0.016, 0.008, 0.007), M_BLACK(), 0.0018)
    box((sxc + s * (sw / 2 + 0.004), syc, P + 0.003), (0.008, sh + 0.014, 0.007), M_BLACK(), 0.0018)
lcd = plane((sxc, syc, P + 0.0022), sw + 0.001, sh + 0.001, None, uv='UVMap'); lcd.name = 'lcd'
# keypad: 3 x 4 rubber keys with their legends
kx, ky = CX - 0.044, CY - 0.024
box((kx, ky, P + 0.0008), (0.062, 0.070, 0.0018), M_BLACK(), 0.0007)
for r in range(4):
    for c in range(3): box((kx + (c - 1) * 0.0185, ky + (1.5 - r) * 0.0162, P + 0.0038), (0.0150, 0.0128, 0.0056), M_KEY(), 0.0018, 3)
for r in range(4):
    for c in range(3):
        o = plane((kx + (c - 1) * 0.0185, ky + (1.5 - r) * 0.0162, P + 0.00672), 0.0106, 0.0090, None); uv = o.data.uv_layers['label'].data
        for l in uv: l.uv = ((c + 0.14 + l.uv[0] * 0.72) / 3, (3 - r + 0.14 + l.uv[1] * 0.72) / 4)
        done(o, LAB('keys'))
# arming switch under its red guard, key lock, LED socket, plate
gx, gy = CX + 0.024, CY - 0.030
RED = mat('red', (0.33, 0.018, 0.014), 0.4, 0.0, (*STEEL, 0.35), 0.35)
box((gx, gy, P + 0.0014), (0.024, 0.040, 0.003), M_STEEL(), 0.0008); cyl((gx, gy + 0.004, P + 0.005), 0.0058, 0.006, M_STEEL(), 6, 0.0007); cyl((gx, gy + 0.0065, P + 0.014), 0.0026, 0.016, M_STEEL(), 12, 0.001, (-0.35, 0, 0), 0.0034)
for s in (-1, 1): box((gx + s * 0.0098, gy + 0.006, P + 0.0115), (0.0022, 0.030, 0.0175), RED, 0.0009)
box((gx, gy + 0.0195, P + 0.0115), (0.0215, 0.0022, 0.0175), RED, 0.0009); box((gx, gy + 0.010, P + 0.0205), (0.0215, 0.021, 0.0022), RED, 0.0009)
lx, ly = CX + 0.058, CY - 0.018
cyl((lx, ly, P + 0.0025), 0.0105, 0.005, M_STEEL(), 24, 0.0012); cyl((lx, ly, P + 0.0052), 0.0070, 0.0016, M_BRASS(), 20, 0.0005); box((lx, ly, P + 0.0061), (0.0016, 0.0085, 0.0006), M_BLACK(), 0, rot=(0, 0, 0.6))
ex, ey = CX + 0.052, CY + 0.036
cyl((ex, ey, P + 0.0022), 0.0115, 0.0044, M_STEEL(), 28, 0.0012); cyl((ex, ey, P + 0.0046), 0.0088, 0.0012, M_BLACK(), 24, 0.0004)
bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=10, radius=0.0074, location=(ex, ey, P + 0.0050)); led = bpy.context.object; led.name = 'led'; bpy.ops.object.shade_smooth()
plane((CX + 0.041, CY - 0.0585, P + 0.0004), 0.050, 0.0138, LAB('panel'))
plane((CX, CY - cd / 2 - 0.0004, CZ + 0.006 + ch * 0.5), 0.120, 0.0130, LAB('warn'), (math.pi / 2, 0, 0))

# antenna: knurled base, spring, whip lying back
ax, ay = CX + cw / 2 - 0.018, CY + cd / 2 + 0.004
box((ax, ay + 0.001, CZ + 0.030), (0.020, 0.012, 0.020), M_STEEL(), 0.002)
cyl((ax, ay + 0.007, CZ + 0.044), 0.0064, 0.016, M_BLACK(), 16, 0.001); 
for k in range(5): cyl((ax, ay + 0.007, CZ + 0.054 + k * 0.003), 0.0048 - k * 0.0003, 0.0021, M_STEEL(), 14, 0.0007)
tube([(ax, ay + 0.007, CZ + 0.066), (ax + 0.004, ay + 0.009, CZ + 0.11), (ax + 0.013, ay + 0.012, CZ + 0.170)], 0.0019, M_BLACK(), 4); cyl((ax + 0.0135, ay + 0.012, CZ + 0.172), 0.0036, 0.008, M_BLACK(), 12, 0.0012)

# battery pack beside the unit: two cells in a cradle, taped
qx, qy, qz = 0.151, 0.002, TOP + 0.003
box((qx, qy, qz + 0.002), (0.052, 0.098, 0.004), M_BLACK(), 0.001)
for s in (-1, 1):
    cyl((qx + s * 0.0125, qy, qz + 0.0155), 0.0118, 0.086, M_BAT(), 24, 0.0014, (math.pi / 2, 0, 0)); cyl((qx + s * 0.0125, qy - 0.0445, qz + 0.0155), 0.0045, 0.004, M_BRASS(), 14, 0.0005, (math.pi / 2, 0, 0))
    box((qx, qy + s * 0.0475, qz + 0.0125), (0.052, 0.003, 0.024), M_BLACK(), 0.001)
for y in (-0.021, 0.024): box((qx, qy + y, qz + 0.0152), (0.0515, 0.013, 0.0258), M_TAPE(), 0.0098, 4)

# detonators pushed in the outer blocks, with their leads to the terminal block of the unit
bx, by_ = CX - cw / 2 - 0.0045, CY + 0.012
box((bx, by_, CZ + 0.026), (0.013, 0.062, 0.018), M_BLACK(), 0.0015)
R, B, Y, G, K = WIRE('r', (0.42, 0.02, 0.016)), WIRE('b', (0.02, 0.07, 0.30)), WIRE('y', (0.55, 0.36, 0.03)), WIRE('g', (0.03, 0.18, 0.06)), M_BLACK()
for i, (px, py, ca, cb) in enumerate(((-0.150, 0.020, R, K), (-0.150, 0.060, B, K), (-0.150, 0.100, Y, K))):
    cyl((px, py, TOP + 0.008), 0.0048, 0.020, M_STEEL(), 16, 0.001); cyl((px, py, TOP + 0.0195), 0.0036, 0.005, M_BRASS(), 12, 0.0006)
    ty = by_ - 0.021 + i * 0.021; screw(bx - 0.001, ty, CZ + 0.0362, 0.0032)
    for j, c in enumerate((ca, cb)):
        o = (j - 0.5) * 0.0042; h = 0.030 + 0.008 * i + 0.004 * j
        tube([(px + o, py, TOP + 0.020), (px + 0.004 + o, py - 0.003, TOP + h), (px + 0.032, (py + ty) / 2 + o * 2, TOP + h + 0.004), (bx - 0.010, ty + o, CZ + 0.030), (bx - 0.003, ty + o, CZ + 0.027)], 0.00165, c, 5, 2)
# battery leads and one long lead tucked under the strap to the far block
tube([(qx - 0.0125, qy - 0.047, qz + 0.0155), (qx - 0.016, qy - 0.066, qz + 0.018), (CX + cw / 2 + 0.020, qy - 0.058, qz + 0.022), (CX + cw / 2 + 0.003, CY - 0.047, CZ + 0.026)], 0.0021, R, 5, 2)
tube([(qx + 0.0125, qy - 0.047, qz + 0.0155), (qx + 0.004, qy - 0.074, qz + 0.012), (CX + cw / 2 + 0.024, qy - 0.066, qz + 0.012), (CX + cw / 2 + 0.003, CY - 0.053, CZ + 0.020)], 0.0021, K, 5, 2)
for y in (-0.047, -0.053): cyl((CX + cw / 2 + 0.002, CY + y, CZ + (0.026 if y > -0.05 else 0.020)), 0.0036, 0.008, M_STEEL(), 12, 0.0006, (0, math.pi / 2, 0))
cyl((0.150, 0.112, TOP + 0.008), 0.0048, 0.020, M_STEEL(), 16, 0.001)
tube([(0.150, 0.112, TOP + 0.018), (0.140, 0.116, TOP + 0.032), (0.112, 0.113, TOP + 0.016), (0.075, 0.110, TOP + 0.010), (0.040, 0.104, TOP + 0.012), (0.030, CY + cd / 2 + 0.002, CZ + 0.024)], 0.0021, G, 5, 2)
tube([(0.150, 0.110, TOP + 0.018), (0.137, 0.110, TOP + 0.027), (0.110, 0.108, TOP + 0.014), (0.075, 0.106, TOP + 0.008), (0.044, 0.102, TOP + 0.010), (0.036, CY + cd / 2 + 0.002, CZ + 0.020)], 0.0021, K, 5, 2)
for x in (0.118, 0.070): box((x, 0.1095, TOP + 0.0135), (0.0035, 0.012, 0.0125), M_TAPE(), 0.0012)  # cable ties

# ------------------------------------------------------------------ one mesh, atlas UVs, bakes
for o in OBJ:
    if 'label' not in o.data.uv_layers: o.data.uv_layers.new(name='label')
    for u in [u for u in o.data.uv_layers if u.name != 'label']: o.data.uv_layers.remove(u)
bpy.ops.object.select_all(action='DESELECT')
for o in OBJ: o.select_set(True)
bpy.context.view_layer.objects.active = OBJ[0]; bpy.ops.object.join(); O = bpy.context.object; O.name = 'bomb'
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
at = O.data.uv_layers.new(name='UVMap'); O.data.uv_layers.active = at; at.active_render = True
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(62), island_margin=0.0016, area_weight=0.2, scale_to_bounds=False)
bpy.ops.object.mode_set(mode='OBJECT')
print('TRIS', sum(len(p.vertices) - 2 for p in O.data.polygons))

def bake(name, kind, samples, setup=None, noncolor=True):
    im = bpy.data.images.new(name, SIZE, SIZE, float_buffer=False); im.colorspace_settings.name = 'Non-Color' if noncolor else 'sRGB'
    for m in O.data.materials:
        N = m.node_tree.nodes; L = m.node_tree.links; t = N.get('BAKE') or N.new('ShaderNodeTexImage'); t.name = 'BAKE'; t.image = im; N.active = t; t.select = True
        c, r, me, b, em, out = HANDLE[m.name]
        for l in list(out.inputs[0].links): L.remove(l)
        if setup:
            v = {'col': c, 'rough': r, 'metal': me}[setup]
            for l in list(em.inputs[0].links): L.remove(l)
            if hasattr(v, 'links'): L.new(v, em.inputs[0])
            else: em.inputs[0].default_value = (*v[:3], 1) if isinstance(v, tuple) else (v, v, v, 1)
            L.new(em.outputs[0], out.inputs[0])
        else: L.new(b.outputs[0], out.inputs[0])
    sc.cycles.samples = samples; bpy.ops.object.select_all(action='DESELECT'); O.select_set(True); bpy.context.view_layer.objects.active = O
    bpy.ops.object.bake(type=kind, margin=6); im.filepath_raw = f'{W}/{name}.png'; im.file_format = 'PNG'; im.save(); print('BAKED', name, flush=True)
sc.render.bake.use_clear = True
lcd.hide_render = led.hide_render = True
bake('col', 'EMIT', 12, 'col', False); bake('rough', 'EMIT', 8, 'rough'); bake('metal', 'EMIT', 8, 'metal'); bake('nor', 'NORMAL', 8); bake('ao', 'AO', 48)
g = lambda n: Image.open(f'{W}/{n}.png').convert('L')
Image.merge('RGB', (g('ao'), g('rough'), g('metal'))).save(f'{W}/orm.png')

# ------------------------------------------------------------------ export
O.data.uv_layers.remove(O.data.uv_layers['label'])
def plain(name): m = bpy.data.materials.new(name); m.use_nodes = True; return m
O.data.materials.clear(); O.data.materials.append(plain('bomb'))
for p in O.data.polygons: p.material_index = 0
for o in (lcd, led): o.data.materials.clear(); o.data.materials.append(plain(o.name))
bpy.ops.export_scene.gltf(filepath=f'{W}/bomb_raw.glb', export_format='GLB', export_yup=True, export_apply=True, export_tangents=False)
