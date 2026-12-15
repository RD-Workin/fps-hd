# Photoreal Mediterranean town kit (Blender, bpy): scanned-material library + parametric builders for façades
# (recessed windows with frames, glass, louvred shutters, stone sills, balconies with wrought-iron railings, doors,
# shopfronts with roller shutters and awnings), stone plinths, quoins, string courses, cornices, tiled roofs, gutters
# and downpipes, stairs, rampart walls, cables and laundry. All geometry is real (no textured boxes standing in for
# detail) and UV-mapped by world-space box projection, so the same pieces export to glTF for the game.
# Textures: Poly Haven (CC0), see public/assets/world/LICENSES.md.
import bpy, bmesh, math, random, os
from mathutils import Vector, Matrix

TEX = os.environ.get('KIT_TEX', '/home/claude/dl/tex')
R = random.Random(7)
GAME = bool(os.environ.get('GAME'))  # lighter geometry for the browser export

# ---------------------------------------------------------------- materials
_imgs = {}
def _img(path, cs):
    if path not in _imgs:
        im = bpy.data.images.load(path); im.colorspace_settings.name = cs; _imgs[path] = im
    return _imgs[path]

MATS = {}  # name -> (material, tile size in m)
def scan(name, tex, tile, tint=None, grime=0.35, streaks=0.25, rough=None, metal=0.0, nscale=1.0, hue=None, under=None, damage=0.0):
    """Material from a scanned set (diff / nor_gl / arm), box-projected UVs (tile = metres per texture repeat).
    grime: darkening near the ground and in vertical rain streaks (world z)."""
    m = bpy.data.materials.new(name); nt = m.node_tree; N = nt.nodes; L = nt.links; b = N['Principled BSDF']
    def t(k, cs):
        n = N.new('ShaderNodeTexImage'); n.image = _img(f'{TEX}/{tex}_{k}.jpg', cs); return n
    d, nn, a = t('diff', 'sRGB'), t('nor_gl', 'Non-Color'), t('arm', 'Non-Color')
    col = d.outputs['Color']; nor_out = nn.outputs['Color']; arm_out = a.outputs['Color']
    if under:  # fallen plaster: patches of the masonry underneath (noise mask, sharper edge, more at the bottom)
        utex, utile = under
        uvn = N.new('ShaderNodeUVMap'); mp = N.new('ShaderNodeMapping'); L.new(uvn.outputs['UV'], mp.inputs['Vector']); mp.inputs['Scale'].default_value = (tile / utile,) * 3
        def ut(k, cs):
            n = N.new('ShaderNodeTexImage'); n.image = _img(f'{TEX}/{utex}_{k}.jpg', cs); L.new(mp.outputs['Vector'], n.inputs['Vector']); return n
        ud, un, ua = ut('diff', 'sRGB'), ut('nor_gl', 'Non-Color'), ut('arm', 'Non-Color')
        geo = N.new('ShaderNodeNewGeometry'); nz = N.new('ShaderNodeTexNoise'); L.new(geo.outputs['Position'], nz.inputs['Vector'])
        nz.inputs['Scale'].default_value = 0.45; nz.inputs['Detail'].default_value = 10; nz.inputs['Roughness'].default_value = 0.65
        sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sep.inputs[0])
        lo = N.new('ShaderNodeMapRange'); L.new(sep.outputs['Z'], lo.inputs['Value']); lo.inputs['From Max'].default_value = 3.0; lo.inputs['To Min'].default_value = 0.08; lo.inputs['To Max'].default_value = 0.0
        ad = N.new('ShaderNodeMath'); ad.operation = 'ADD'; L.new(nz.outputs['Fac'], ad.inputs[0]); L.new(lo.outputs['Result'], ad.inputs[1])
        th = N.new('ShaderNodeMapRange'); L.new(ad.outputs[0], th.inputs['Value']); th.inputs['From Min'].default_value = 0.66 - damage; th.inputs['From Max'].default_value = 0.68 - damage
        def mix(a_, b_):
            mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(th.outputs['Result'], mx.inputs['Factor']); L.new(a_, mx.inputs['A']); L.new(b_, mx.inputs['B']); return mx.outputs['Result']
        col = mix(col, ud.outputs['Color']); nor_out = mix(nor_out, un.outputs['Color']); arm_out = mix(arm_out, ua.outputs['Color'])
    if hue is not None or tint is not None:
        h = N.new('ShaderNodeHueSaturation'); L.new(col, h.inputs['Color'])
        if hue is not None: h.inputs['Hue'].default_value, h.inputs['Saturation'].default_value, h.inputs['Value'].default_value = hue
        col = h.outputs['Color']
        if tint is not None:
            mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
            L.new(col, mx.inputs['A']); mx.inputs['B'].default_value = (*tint, 1); col = mx.outputs['Result']
    if grime > 0:
        geo = N.new('ShaderNodeNewGeometry'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sep.inputs[0])
        # ground grime: 1 at z=0 fading out by ~1.3 m (local floor = nearest multiple of 3 is not known: world z)
        mr = N.new('ShaderNodeMapRange'); L.new(sep.outputs['Z'], mr.inputs['Value']); mr.inputs['From Min'].default_value = 0.0; mr.inputs['From Max'].default_value = 1.4
        mr.inputs['To Min'].default_value = 1.0; mr.inputs['To Max'].default_value = 0.0
        # rain streaks: noise stretched along z
        sc = N.new('ShaderNodeMapping'); L.new(geo.outputs['Position'], sc.inputs['Vector']); sc.inputs['Scale'].default_value = (9, 9, 0.35)
        nz = N.new('ShaderNodeTexNoise'); L.new(sc.outputs['Vector'], nz.inputs['Vector']); nz.inputs['Scale'].default_value = 1.6; nz.inputs['Detail'].default_value = 6
        st = N.new('ShaderNodeMapRange'); L.new(nz.outputs['Fac'], st.inputs['Value']); st.inputs['From Min'].default_value = 0.52; st.inputs['From Max'].default_value = 0.75
        st.inputs['To Max'].default_value = streaks
        big = N.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = 0.35; big.inputs['Detail'].default_value = 3; L.new(geo.outputs['Position'], big.inputs['Vector'])
        add = N.new('ShaderNodeMath'); add.operation = 'ADD'; L.new(st.outputs['Result'], add.inputs[0])
        g2 = N.new('ShaderNodeMath'); g2.operation = 'MULTIPLY'; L.new(mr.outputs['Result'], g2.inputs[0]); g2.inputs[1].default_value = grime
        L.new(g2.outputs[0], add.inputs[1])
        b3 = N.new('ShaderNodeMath'); b3.operation = 'MULTIPLY_ADD'; L.new(big.outputs['Fac'], b3.inputs[0]); b3.inputs[1].default_value = 0.25; L.new(add.outputs[0], b3.inputs[2])
        cl = N.new('ShaderNodeClamp'); L.new(b3.outputs[0], cl.inputs['Value']); cl.inputs['Max'].default_value = 0.7
        mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; L.new(cl.outputs[0], mx.inputs['Factor'])
        L.new(col, mx.inputs['A']); mx.inputs['B'].default_value = (0.36, 0.33, 0.29, 1); col = mx.outputs['Result']
    L.new(col, b.inputs['Base Color'])
    sp = N.new('ShaderNodeSeparateColor'); L.new(arm_out, sp.inputs[0])
    if rough is None: L.new(sp.outputs['Green'], b.inputs['Roughness'])
    else:
        mr = N.new('ShaderNodeMapRange'); L.new(sp.outputs['Green'], mr.inputs['Value']); mr.inputs['To Min'].default_value, mr.inputs['To Max'].default_value = rough
        L.new(mr.outputs['Result'], b.inputs['Roughness'])
    if metal: b.inputs['Metallic'].default_value = metal
    nm = N.new('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = nscale; L.new(nor_out, nm.inputs['Color']); L.new(nm.outputs['Normal'], b.inputs['Normal'])
    MATS[name] = (m, tile); return m

def plain(name, color, rough=0.5, metal=0.0, tile=1.0, emit=None, alpha=None, transmission=0.0):
    m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal
    if transmission: b.inputs['Transmission Weight'].default_value = transmission
    if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
    MATS[name] = (m, tile); return m

def stripes(name, c1, c2, width=0.25, tile=1.0):
    """Awning canvas: two-colour stripes along u, fabric roughness, faded noise."""
    m = bpy.data.materials.new(name); nt = m.node_tree; N = nt.nodes; L = nt.links; b = N['Principled BSDF']
    uv = N.new('ShaderNodeUVMap'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(uv.outputs['UV'], sep.inputs[0])
    w = N.new('ShaderNodeMath'); w.operation = 'MULTIPLY'; L.new(sep.outputs['X'], w.inputs[0]); w.inputs[1].default_value = tile / width / 2
    f = N.new('ShaderNodeMath'); f.operation = 'FRACT'; L.new(w.outputs[0], f.inputs[0])
    s = N.new('ShaderNodeMath'); s.operation = 'GREATER_THAN'; L.new(f.outputs[0], s.inputs[0]); s.inputs[1].default_value = 0.5
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(s.outputs[0], mx.inputs['Factor']); mx.inputs['A'].default_value = (*c1, 1); mx.inputs['B'].default_value = (*c2, 1)
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3
    m2 = N.new('ShaderNodeMix'); m2.data_type = 'RGBA'; m2.blend_type = 'MULTIPLY'; m2.inputs['Factor'].default_value = 0.35
    L.new(mx.outputs['Result'], m2.inputs['A']); L.new(nz.outputs['Color'], m2.inputs['B']); L.new(m2.outputs['Result'], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.9; b.inputs['Sheen Weight'].default_value = 0.3
    MATS[name] = (m, tile); return m

def library():
    scan('plaster_yellow', 'yellow_plaster', 3.0, hue=(0.5, 1.15, 1.05), under=('sandstone_blocks_08', 1.6), damage=0.04)
    scan('plaster_red', 'red_plaster_weathered', 3.0, under=('sandstone_blocks_08', 1.6), damage=0.06)
    scan('plaster_peel', 'peeling_painted_wall', 2.5, hue=(0.52, 0.8, 1.15))
    scan('plaster_beige', 'beige_wall_001', 3.0, hue=(0.5, 1.3, 1.0), under=('sandstone_blocks_08', 1.6), damage=0.08)
    scan('plaster_white', 'white_stucco', 3.0, tint=(0.93, 0.9, 0.84), grime=0.5, streaks=0.35, under=('sandstone_blocks_08', 1.6), damage=0.03)
    scan('plaster_worn', 'worn_plaster_wall', 3.0, hue=(0.5, 1.0, 1.25))
    scan('stone', 'sandstone_blocks_08', 1.6, grime=0.3)
    scan('stone_trim', 'seaworn_stone_tiles', 2.0, hue=(0.5, 0.7, 1.2), grime=0.15, streaks=0.15)
    scan('rampart', 'castle_wall_varriation', 3.0, hue=(0.52, 0.55, 1.15), grime=0.2, nscale=1.4)
    scan('rampart_rough', 'defense_wall', 4.0, hue=(0.5, 0.6, 1.2), grime=0.1)
    scan('cobble', 'cobblestone_floor_08', 2.2, grime=0.0, nscale=1.3)
    scan('pavers', 'herringbone_pavement_03', 1.8, grime=0.0, hue=(0.5, 0.8, 1.35))
    scan('roof', 'clay_roof_tiles_02', 2.0, grime=0.0, nscale=1.6)
    scan('shutter_blue', 'wood_peeling_paint_weathered', 1.0, grime=0.0, hue=(0.5, 1.2, 1.25))
    scan('shutter_green', 'wood_peeling_paint_weathered', 1.0, grime=0.0, hue=(0.38, 1.1, 1.2))
    scan('shutter_wood', 'wood_shutter', 1.2, grime=0.0)
    scan('door', 'rough_pine_door', 2.2, grime=0.2)
    scan('rollshutter', 'rusty_metal_shutter', 1.5, grime=0.25, metal=0.6)
    scan('rollshutter2', 'painted_metal_shutter', 1.5, grime=0.25, metal=0.4)
    scan('iron', 'rusty_metal_02', 0.6, grime=0.0, metal=0.85, hue=(0.5, 0.35, 0.35), rough=(0.45, 0.8))
    plain('glass', (0.05, 0.06, 0.065), rough=0.04, metal=0.0)
    plain('frame', (0.78, 0.76, 0.7), rough=0.55)
    plain('frame_dark', (0.12, 0.1, 0.08), rough=0.5)
    plain('zinc', (0.55, 0.56, 0.56), rough=0.35, metal=0.9)
    plain('cable', (0.02, 0.02, 0.02), rough=0.6)
    plain('lamp_glow', (1.0, 0.85, 0.6), emit=((1.0, 0.78, 0.5), 6.0))
    stripes('awning_red', (0.55, 0.08, 0.06), (0.85, 0.8, 0.7))
    stripes('awning_green', (0.08, 0.3, 0.18), (0.85, 0.82, 0.72))
    stripes('awning_blue', (0.07, 0.17, 0.4), (0.86, 0.84, 0.78))
    for k, c in {'cloth_a': (0.75, 0.72, 0.65), 'cloth_b': (0.25, 0.35, 0.6), 'cloth_c': (0.7, 0.2, 0.15), 'cloth_d': (0.85, 0.75, 0.35)}.items():
        plain(k, c, rough=0.95)
    plain('leaf', (0.09, 0.18, 0.05), rough=0.6)
    plain('soil', (0.12, 0.08, 0.05), rough=1.0)

# ---------------------------------------------------------------- geometry builder
class Builder:
    """Accumulates geometry per material into bmeshes; build() makes one object per material.
    UVs: world box projection per face (dominant normal axis), scaled by the material tile."""
    def __init__(self, name):
        self.name = name; self.bms = {}; self.keep = {}
    def bm(self, mat):
        if mat not in self.bms: self.bms[mat] = bmesh.new()
        return self.bms[mat]
    def poly(self, mat, pts):
        bm = self.bm(mat); vs = [bm.verts.new(p) for p in pts]
        try: f = bm.faces.new(vs); f.normal_update(); self.keep.setdefault(mat, []).append((f, f.normal.copy()))
        except ValueError: pass
    def box(self, mat, c, s, rot=None, M=None, bevel=0.0):
        """Box centred at c with size s (x, y, z), optional rotation (Euler tuple) and parent matrix M."""
        bm = self.bm(mat); T = Matrix.Translation(Vector(c))
        if rot: T = T @ Matrix.LocRotScale(None, __import__('mathutils').Euler(rot), None)
        if M is not None: T = M @ T
        hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
        P = [T @ Vector((x, y, z)) for x in (-hx, hx) for y in (-hy, hy) for z in (-hz, hz)]
        vs = [bm.verts.new(p) for p in P]
        for f in ((0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)):
            try: bm.faces.new([vs[i] for i in f])
            except ValueError: pass
    def cyl(self, mat, a, b, r, seg=10, caps=True):
        bm = self.bm(mat); a, b = Vector(a), Vector(b); d = (b - a).normalized()
        q = d.to_track_quat('Z', 'Y'); ring = lambda c: [bm.verts.new(c + q @ Vector((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), 0))) for i in range(seg)]
        A, B = ring(a), ring(b)
        for i in range(seg):
            j = (i + 1) % seg; bm.faces.new((A[i], A[j], B[j], B[i]))
        if caps: bm.faces.new(list(reversed(A))); bm.faces.new(B)
    def build(self, smooth=()):
        objs = []
        for mat, bm in self.bms.items():
            m, tile = MATS[mat]
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            # lone quads (façade panels, reveals, plates) have no neighbours to agree with: recalc flips some of them
            # into the wall at random (seen in game as black / see-through panels). Their authored winding is right.
            for f, n in self.keep.get(mat, []):
                if f.is_valid and f.normal.dot(n) < 0: f.normal_flip()
            uv = bm.loops.layers.uv.verify()
            for f in bm.faces:
                n = f.normal; ax = max(range(3), key=lambda i: abs(n[i]))
                for lp in f.loops:
                    p = lp.vert.co
                    u, v = ((p.y, p.z) if ax == 0 else (p.x, p.z) if ax == 1 else (p.x, p.y))
                    if ax == 0 and n.x < 0: u = -u
                    if ax == 1 and n.y > 0: u = -u
                    lp[uv].uv = (u / tile, v / tile)
            me = bpy.data.meshes.new(f'{self.name}_{mat}'); bm.to_mesh(me); bm.free()
            for p in me.polygons: p.use_smooth = mat in smooth
            o = bpy.data.objects.new(f'{self.name}_{mat}', me); o.data.materials.append(m)
            bpy.context.scene.collection.objects.link(o); objs.append(o)
        self.bms = {}; self.keep = {}; return objs

# ---------------------------------------------------------------- façade pieces (façade frame: origin at the façade's
# bottom-left, u along the façade, v up, w out of the wall; F maps (u, v, w) to world)
def frame_of(origin, udir):
    u = Vector(udir).normalized(); w = Vector((u.y, -u.x, 0))  # outward normal = u rotated -90° about z
    return Matrix(((u.x, 0, w.x, origin[0]), (u.y, 0, w.y, origin[1]), (0, 1, 0, origin[2]), (0, 0, 0, 1)))

def facade(B, F, length, height, wall, openings, depth=0.32, back=True):
    """Wall plane with recessed openings. openings: dicts u, v, w, h. Builds the front quads around the openings,
    the reveals (jambs, head, sill face) and a back plate so nothing is see-through."""
    us = sorted({0, length, *[o['u'] for o in openings], *[o['u'] + o['w'] for o in openings]})
    vs = sorted({0, height, *[o['v'] for o in openings], *[o['v'] + o['h'] for o in openings]})
    inside = lambda uc, vc: any(o['u'] < uc < o['u'] + o['w'] and o['v'] < vc < o['v'] + o['h'] for o in openings)
    P = lambda u, v, w: F @ Vector((u, v, w))
    for i in range(len(us) - 1):
        for j in range(len(vs) - 1):
            u0, u1, v0, v1 = us[i], us[i + 1], vs[j], vs[j + 1]
            if inside((u0 + u1) / 2, (v0 + v1) / 2): continue
            B.poly(wall, [P(u0, v0, 0), P(u1, v0, 0), P(u1, v1, 0), P(u0, v1, 0)])
    for o in openings:
        u0, u1, v0, v1, d = o['u'], o['u'] + o['w'], o['v'], o['v'] + o['h'], -depth
        B.poly(wall, [P(u0, v0, 0), P(u0, v1, 0), P(u0, v1, d), P(u0, v0, d)])
        B.poly(wall, [P(u1, v0, d), P(u1, v1, d), P(u1, v1, 0), P(u1, v0, 0)])
        B.poly(wall, [P(u0, v1, 0), P(u1, v1, 0), P(u1, v1, d), P(u0, v1, d)])
        B.poly(wall, [P(u0, v0, d), P(u1, v0, d), P(u1, v0, 0), P(u0, v0, 0)])
        if back: B.poly('frame_dark', [P(u0, v0, d - 0.01), P(u0, v1, d - 0.01), P(u1, v1, d - 0.01), P(u1, v0, d - 0.01)])

def window(B, F, o, shutter='shutter_green', state='open', sill=True, depth=0.32, frame='frame'):
    u0, v0, w, h = o['u'], o['v'], o['w'], o['h']; fd = -0.1  # frame plane inside the reveal
    t = 0.07; bx = lambda mat, cu, cv, cw, su, sv, sw, rot=None: B.box(mat, (cu, cv, cw), (su, sv, sw), rot, F)
    # casement frame + central mullion + transom
    bx(frame, u0 + t / 2, v0 + h / 2, fd, t, h, 0.06); bx(frame, u0 + w - t / 2, v0 + h / 2, fd, t, h, 0.06)
    bx(frame, u0 + w / 2, v0 + h - t / 2, fd, w, t, 0.06); bx(frame, u0 + w / 2, v0 + t / 2, fd, w, t, 0.06)
    bx(frame, u0 + w / 2, v0 + h / 2, fd, 0.05, h, 0.05)
    tv = v0 + h * 0.78; bx(frame, u0 + w / 2, tv, fd, w, 0.045, 0.05)
    for k in range(0 if GAME else 2):  # glazing bars (browser export: none)
        for g in (0.27, 0.52):
            bx(frame, u0 + w / 2, v0 + h * g, fd - 0.005, w, 0.025, 0.03)
    B.poly('glass', [F @ Vector((u0 + t, v0 + t, fd - 0.01)), F @ Vector((u0 + w - t, v0 + t, fd - 0.01)), F @ Vector((u0 + w - t, v0 + h - t, fd - 0.01)), F @ Vector((u0 + t, v0 + h - t, fd - 0.01))])
    if sill:
        bx('stone_trim', u0 + w / 2, v0 - 0.05, 0.04, w + 0.24, 0.1, 0.12)
        bx('stone_trim', u0 + w / 2, v0 + h + 0.1, 0.015, w + 0.3, 0.2, 0.05)  # lintel
    if shutter:
        louvred(B, F, u0, v0, w, h, shutter, state)

def louvred(B, F, u0, v0, w, h, mat, state):
    """Two louvred wooden shutter leaves. open: folded back flat on the wall beside the opening (slightly ajar);
    closed: inside the reveal; half: one leaf open, one closed."""
    lw = w / 2; th = 0.035
    def leaf(M):
        bx = lambda cu, cv, su, sv, sw, rot=None: B.box(mat, (cu, cv, 0), (su, sv, sw), rot, M)
        bx(0.04, h / 2, 0.08, h, th); bx(lw - 0.04, h / 2, 0.08, h, th)
        bx(lw / 2, 0.05, lw, 0.1, th); bx(lw / 2, h - 0.05, lw, 0.1, th); bx(lw / 2, h * 0.5, lw, 0.08, th)
        n = int((h - 0.3) / (0.11 if GAME else 0.075))
        for k in range(n):
            vv = 0.12 + k * (h - 0.25) / n
            if abs(vv - h * 0.5) < 0.06: continue
            if GAME:  # browser export: one double-sided quad per slat instead of a 6-face box
                q = Matrix.Rotation(math.radians(-35), 4, 'X'); hu, hv = (lw - 0.12) / 2, 0.0325
                B.poly(mat, [M @ (Vector((lw / 2, vv, 0)) + q.to_3x3() @ Vector(p)) for p in ((-hu, -hv, 0), (hu, -hv, 0), (hu, hv, 0), (-hu, hv, 0))])
            else: bx(lw / 2, vv, lw - 0.12, 0.065, 0.008, (math.radians(-35), 0, 0))
    for side in (0, 1):
        st = state if state != 'half' else ('open' if side == 0 else 'closed')
        hinge_u = u0 if side == 0 else u0 + w
        if st == 'open':
            ang = math.radians(R.uniform(160, 176))
            rot = Matrix.Rotation(-ang if side == 0 else ang, 4, 'Y')
            M = F @ Matrix.Translation((hinge_u, v0, 0.03)) @ rot
            if side == 1: M = M @ Matrix.Scale(-1, 4, (1, 0, 0))
        else:
            M = F @ Matrix.Translation((hinge_u if side == 0 else hinge_u - lw, v0, -0.03))
        leaf(M)

def balcony(B, F, u0, w, v, out=0.85, iron='iron'):
    """Stone slab with moulded edge, two brackets, wrought-iron railing (rails + square balusters + scroll band)."""
    bx = lambda mat, cu, cv, cw, su, sv, sw, rot=None: B.box(mat, (cu, cv, cw), (su, sv, sw), rot, F)
    W = w + 0.7; uc = u0 + w / 2
    bx('stone_trim', uc, v - 0.07, out / 2, W, 0.14, out)
    bx('stone_trim', uc, v - 0.17, out / 2 - 0.03, W - 0.08, 0.06, out - 0.08)
    for s in (-1, 1):  # console brackets (stepped)
        for k in range(1 if GAME else 3):
            bx('stone_trim', uc + s * (W / 2 - 0.25), v - 0.26 - k * 0.12, (out - 0.15 - k * 0.2) / 2, 0.16, 0.12, out - 0.15 - k * 0.2)
    rh = 1.0; y0 = v; y1 = v + rh
    for (a, b) in (((uc - W / 2 + 0.05, out - 0.06), (uc + W / 2 - 0.05, out - 0.06)),):
        pass
    # rails along the three sides
    def rail(p0, p1, vy, size):
        p0, p1 = Vector(p0), Vector(p1); c = (p0 + p1) / 2; L = (p1 - p0).length
        along_u = abs(p1.x - p0.x) > 1e-6
        bx(iron, c.x, vy, c.y, L + size if along_u else size, size, size if along_u else L + size)
    fu0, fu1, fw = uc - W / 2 + 0.05, uc + W / 2 - 0.05, out - 0.05
    for vy, sz in ((y1, 0.045), (y0 + 0.08, 0.03), (y1 - 0.18, 0.02)):
        rail((fu0, fw), (fu1, fw), vy, sz); rail((fu0, 0.02), (fu0, fw), vy, sz); rail((fu1, 0.02), (fu1, fw), vy, sz)
    sp = 0.2 if GAME else 0.12
    def bal(cu, cw):  # baluster: browser export = 4 side faces, no caps
        if not GAME: bx(iron, cu, (y0 + y1) / 2, cw, 0.016, rh, 0.016); return
        h_ = 0.012; P = lambda a, b, y: F @ Vector((cu + a, y, cw + b))
        for (a0, b0), (a1, b1) in (((-h_, -h_), (h_, -h_)), ((h_, -h_), (h_, h_)), ((h_, h_), (-h_, h_)), ((-h_, h_), (-h_, -h_))):
            B.poly(iron, [P(a0, b0, y0), P(a1, b1, y0), P(a1, b1, y1), P(a0, b0, y1)])
    n = int((fu1 - fu0) / sp)
    for k in range(n + 1):
        uu = fu0 + k * (fu1 - fu0) / n; bal(uu, fw)
    for side in (fu0, fu1):
        m = int(fw / sp)
        for k in range(1, m):
            bal(side, k * fw / m)
    # scroll band: small rings between the top rails (approximated by short rotated bars)
    for k in range(0 if GAME else n):
        uu = fu0 + (k + 0.5) * (fu1 - fu0) / n
        bx(iron, uu, y1 - 0.09, fw, 0.012, 0.11, 0.012, (0, 0, math.radians(35 if k % 2 else -35)))

def door(B, F, o, mat='door', arch=False):
    u0, v0, w, h = o['u'], o['v'], o['w'], o['h']; d = -0.22
    bx = lambda m, cu, cv, cw, su, sv, sw: B.box(m, (cu, cv, cw), (su, sv, sw), None, F)
    bx(mat, u0 + w / 2, v0 + h / 2, d, w, h, 0.06)
    for k in range(3):  # panel mouldings
        vv = v0 + 0.25 + k * (h - 0.5) / 2.6
        for s in (0.25, 0.75): bx(mat, u0 + w * s, vv + 0.35, d + 0.04, w * 0.36, 0.6, 0.02)
    bx('iron', u0 + w * 0.82, v0 + 1.05, d + 0.06, 0.03, 0.18, 0.04)
    # stone surround
    bx('stone_trim', u0 - 0.1, v0 + h / 2, 0.03, 0.22, h + 0.1, 0.08); bx('stone_trim', u0 + w + 0.1, v0 + h / 2, 0.03, 0.22, h + 0.1, 0.08)
    bx('stone_trim', u0 + w / 2, v0 + h + 0.14, 0.04, w + 0.5, 0.28, 0.1)
    bx('stone_trim', u0 + w / 2, v0 + 0.08, 0.15, w + 0.2, 0.16, 0.5)  # step

def shopfront(B, F, o, roll='rollshutter', awning='awning_red', open_frac=0.45):
    """Roller shutter half raised over a dark interior with a counter, shutter box, stone frame, canvas awning."""
    u0, v0, w, h = o['u'], o['v'], o['w'], o['h']
    bx = lambda m, cu, cv, cw, su, sv, sw, rot=None: B.box(m, (cu, cv, cw), (su, sv, sw), rot, F)
    hh = h * (1 - open_frac)
    bx(roll, u0 + w / 2, v0 + h - hh / 2, -0.12, w, hh, 0.03)
    bx(roll, u0 + w / 2, v0 + h + 0.18, 0.02, w + 0.1, 0.36, 0.3)
    bx('frame_dark', u0 + w / 2, v0 + 0.5, -0.9, w - 0.4, 1.0, 0.5)  # counter inside
    bx('glass', u0 + w / 2, v0 + h / 2, -1.6, w, h, 0.02)
    for s in (0, 1): bx('stone_trim', u0 + s * w + (0.12 if s else -0.12), v0 + h / 2, 0.04, 0.24, h, 0.1)
    if awning:
        L = 1.6; drop = 0.55; ang = math.atan2(drop, L)
        bx(awning, u0 + w / 2, v0 + h + 0.55 - drop / 2, L / 2 * math.cos(ang) + 0.05, w + 0.3, 0.015, L, (ang, 0, 0))
        bx(awning, u0 + w / 2, v0 + h + 0.55 - drop - 0.12, L * math.cos(ang) + 0.06, w + 0.3, 0.25, 0.01)  # valance
        for s in (0, 1): bx('iron', u0 - 0.1 + s * (w + 0.2), v0 + h + 0.3 - drop / 2, L / 2, 0.02, 0.02, L, (ang, 0, 0))

def downpipe(B, a, b, r=0.05):
    B.cyl('zinc', a, b, r, seg=10)
    for t in (0.2, 0.5, 0.8):  # brackets
        p = Vector(a).lerp(Vector(b), t); B.cyl('zinc', p + Vector((0, 0, -0.03)), p + Vector((0, 0, 0.03)), r + 0.012, seg=10)

def sag(B, mat, a, b, sagd, r=0.008, n=16):
    a, b = Vector(a), Vector(b); pts = []
    for i in range(n + 1):
        t = i / n; p = a.lerp(b, t); p.z -= sagd * 4 * t * (1 - t); pts.append(p)
    for p, q in zip(pts, pts[1:]): B.cyl(mat, p, q, r, seg=5, caps=False)
    return pts

def laundry(B, a, b, n=6):
    pts = sag(B, 'cable', a, b, 0.25, r=0.005, n=12)
    for i in range(n):
        t = (i + 0.7) / (n + 0.4); p = pts[int(t * (len(pts) - 1))]; d = (Vector(b) - Vector(a)).normalized()
        w = R.uniform(0.35, 0.9); h = R.uniform(0.6, 1.3); mat = R.choice(['cloth_a', 'cloth_b', 'cloth_c', 'cloth_d'])
        c = p + Vector((0, 0, -h / 2)); n2 = Vector((-d.y, d.x, 0)) * R.uniform(-0.04, 0.04)
        B.poly(mat, [c - d * w / 2 + Vector((0, 0, h / 2)) + n2, c + d * w / 2 + Vector((0, 0, h / 2)) - n2, c + d * w / 2 + Vector((0, 0, -h / 2)) + n2 * 2, c - d * w / 2 + Vector((0, 0, -h / 2))])

# ---------------------------------------------------------------- whole building
def building(B, origin, udir, length, depth, floors, wall, style=None, ground='shop', roof='pitched', seed=0):
    """A town house on a façade line: ground floor (shop / doors), upper floors with windows, some with balconies,
    stone plinth and quoins, string courses, moulded cornice, pitched tiled roof (ridge parallel to the street) or a
    terrace with parapet, gutter + downpipe. Side and back walls are plain (rarely seen)."""
    rr = random.Random(seed); style = style or {}
    F = frame_of(origin, udir); P = lambda u, v, w: F @ Vector((u, v, w))
    gh, fh = 4.0, 3.2; H = gh + fh * (floors - 1)
    bays = max(1, int(length / 2.9)); bw = length / bays
    ops = []; shut = style.get('shutter', rr.choice(['shutter_green', 'shutter_blue', 'shutter_wood']))
    # ground floor
    for k in range(bays):
        uc = (k + 0.5) * bw
        kind = ground if ground != 'mix' else rr.choice(['shop', 'door', 'win'])
        if kind == 'shop' and k % 2 == 0: o = dict(u=uc - 1.25, v=0, w=2.5, h=2.9, k='shop')
        elif kind in ('shop', 'door') and k % 2 == 1: o = dict(u=uc - 0.6, v=0.16, w=1.2, h=2.5, k='door')
        else: o = dict(u=uc - 0.55, v=1.0, w=1.1, h=1.6, k='win')
        ops.append(o)
    bal = style.get('balcony', 0.4)
    for f in range(1, floors):
        v = gh + (f - 1) * fh
        for k in range(bays):
            uc = (k + 0.5) * bw
            if rr.random() < bal and f <= 2: ops.append(dict(u=uc - 0.6, v=v + 0.15, w=1.2, h=2.3, k='bal'))
            else: ops.append(dict(u=uc - 0.55, v=v + 0.85, w=1.1, h=1.6, k='win'))
    facade(B, F, length, H, wall, ops)
    for o in ops:
        if o['k'] == 'shop': shopfront(B, F, o, roll=rr.choice(['rollshutter', 'rollshutter2']), awning=style.get('awning', rr.choice(['awning_red', 'awning_green', 'awning_blue', None])), open_frac=rr.uniform(0.3, 0.95))
        elif o['k'] == 'door': door(B, F, o)
        elif o['k'] == 'bal':
            window(B, F, o, shutter=shut, state=rr.choice(['open', 'open', 'half']), sill=False); balcony(B, F, o['u'], o['w'], o['v'] - 0.0)
            B.box('stone_trim', (o['u'] + o['w'] / 2, o['v'] + o['h'] + 0.1, 0.015), (o['w'] + 0.3, 0.2, 0.05), None, F)
        else: window(B, F, o, shutter=shut if o['v'] > 2 or rr.random() < 0.5 else None, state=rr.choice(['open', 'open', 'closed', 'half']))
    bx = lambda m, cu, cv, cw, su, sv, sw: B.box(m, (cu, cv, cw), (su, sv, sw), None, F)
    # plinth between ground openings
    gops = sorted([o for o in ops if o['v'] < 1.5 and o['k'] != 'win'], key=lambda o: o['u']); cur = 0.0
    for o in gops + [dict(u=length, w=0)]:
        if o['u'] - cur > 0.05: bx('stone', (cur + o['u']) / 2, 0.45, 0.04, o['u'] - cur, 0.9, 0.08)
        cur = o['u'] + o['w']
    # quoins (alternating long / short stones) at both ends
    if style.get('quoins', True):
        for end in (0, length):
            n = int(H / 0.34)
            for k in range(n):
                L = 0.55 if k % 2 == 0 else 0.32; uc = end + (L / 2 if end == 0 else -L / 2)
                bx('stone_trim', uc, 0.9 + k * 0.34 + 0.16, 0.012, L, 0.3, 0.025)
    # string courses
    for f in range(1, floors): bx('stone_trim', length / 2, gh + (f - 1) * fh - 0.06, 0.05, length, 0.14, 0.1)
    # cornice (3 steps) + roof
    for k, (hh, out) in enumerate(((0.1, 0.12), (0.12, 0.24), (0.08, 0.38))):
        bx('stone_trim', length / 2, H + 0.05 + k * 0.1, out / 2, length + 2 * out * 0.4, hh, out)
    top = H + 0.32
    if roof == 'pitched':
        ov = 0.45; rise = depth * 0.28
        a0, a1 = P(-0.2, top, ov), P(length + 0.2, top, ov); r0, r1 = P(-0.2, top + rise, -depth / 2), P(length + 0.2, top + rise, -depth / 2)
        B.poly('roof', [a0, a1, r1, r0])
        B.poly('roof', [r0, r1, P(length + 0.2, top, -depth - ov), P(-0.2, top, -depth - ov)])
        B.cyl('roof', r0 + Vector((0, 0, 0.05)), r1 + Vector((0, 0, 0.05)), 0.12, seg=8)  # ridge tiles
        # roof edge: thickness strip + gutter
        B.poly('roof', [a0, a1, a1 + Vector((0, 0, -0.06)), a0 + Vector((0, 0, -0.06))])
        B.cyl('zinc', a0 + Vector((0, 0, -0.08)) + F.to_3x3() @ Vector((0, 0, 0.05)), a1 + Vector((0, 0, -0.08)) + F.to_3x3() @ Vector((0, 0, 0.05)), 0.065, seg=8)
        # gable ends (plaster)
        for u in (0, length):
            B.poly(wall, [P(u, H, 0), P(u, top + rise * 0.95, -depth / 2), P(u, H, -depth)])
        dp_u = length - 0.25 if rr.random() < 0.5 else 0.25
        downpipe(B, P(dp_u, 0.05, 0.12), P(dp_u, top - 0.1, 0.12))
    else:
        bx(wall, length / 2, top + 0.45, -0.15, length, 0.9, 0.3)  # parapet
        bx('stone_trim', length / 2, top + 0.93, -0.15, length + 0.04, 0.06, 0.36)
        for k in range(int(length / 3)):  # parapet drains
            B.cyl('stone_trim', P(1.5 + k * 3, top + 0.05, 0), P(1.5 + k * 3, top + 0.05, 0.35), 0.05, seg=6)
    # side walls + back (plain), floor slab under roof
    for u in (0, length):
        B.poly(wall, [P(u, 0, 0), P(u, H, 0), P(u, H, -depth), P(u, 0, -depth)])
    B.poly(wall, [P(0, 0, -depth), P(0, H, -depth), P(length, H, -depth), P(length, 0, -depth)])
    B.poly(wall, [P(0, top, 0), P(length, top, 0), P(length, top, -depth), P(0, top, -depth)])
    return dict(F=F, H=H, top=top, ops=ops)

def stairs(B, x0, x1, y0, y1, z0, z1, mat='stone_trim', axis='y', cheeks='stone'):
    """Straight flight with real treads/risers, nosing, and side cheek walls."""
    n = max(2, int(round((z1 - z0) / 0.17))); rise = (z1 - z0) / n
    for k in range(n):
        if axis == 'y':
            ya, yb = y0 + (y1 - y0) * k / n, y0 + (y1 - y0) * (k + 1) / n
            B.box(mat, ((x0 + x1) / 2, (ya + yb) / 2, z0 + rise * (k + 1) / 2), (x1 - x0, abs(yb - ya) + 0.03, rise * (k + 1)), None)
            B.box(mat, ((x0 + x1) / 2, ya + 0.0, z0 + rise * (k + 1) - 0.02), (x1 - x0, 0.06, 0.05), None)  # nosing
    if cheeks:
        for x in (x0 - 0.2, x1 + 0.2):
            B.box(cheeks, (x, (y0 + y1) / 2, (z0 + z1) / 2 + 0.3), (0.4, abs(y1 - y0), z1 - z0 + 0.6))

def rampart(B, x0, x1, y, z0, height, thick=2.5, batter=0.12, crenels=True, mat='rampart'):
    """Battered stone wall (sloping face), plinth roll, walkway and crenellations."""
    P = Vector
    B.poly(mat, [P((x0, y, z0)), P((x1, y, z0)), P((x1, y + height * batter, z0 + height)), P((x0, y + height * batter, z0 + height))])
    B.box('stone', ((x0 + x1) / 2, y + height * batter * 0.35 - 0.1, z0 + height * 0.35), (x1 - x0, 0.4, 0.35))  # cordon
    yt = y + height * batter
    if crenels:
        n = int((x1 - x0) / 1.6)
        for k in range(n):
            xa = x0 + k * (x1 - x0) / n
            B.box(mat, (xa + 0.5, yt + 0.4, z0 + height + 0.75), (1.0, 0.8, 1.5))
    B.box(mat, ((x0 + x1) / 2, yt + thick / 2, z0 + height / 2), (x1 - x0, thick, height))

def tower(B, x, y, z0, r, h, mat='rampart'):
    seg = 24
    B.cyl(mat, (x, y, z0), (x, y, z0 + h), r, seg=seg)
    B.cyl('stone', (x, y, z0 + h * 0.4), (x, y, z0 + h * 0.4 + 0.35), r + 0.18, seg=seg)
    for k in range(12):
        a = 2 * math.pi * k / 12
        B.box(mat, (x + (r - 0.3) * math.cos(a), y + (r - 0.3) * math.sin(a), z0 + h + 0.7), (0.9, 0.6, 1.4), (0, 0, a + math.pi / 2))
