# Zombies: civilians of the Microsoft Rocketbox library (MIT) turned into game-ready zombies (docs/decisions/zombies.md):
# six infected (mode Infecté) and six drowned (the horde of the Zombies mode, `SEA`).
# Per type: jaw dropped and eyelids opened with the avatar's facial bones, hollow cheeks and sockets, thinner limbs, skin and
# outfit repainted by paint.py (rot, wounds, blood, tears, glowing eyes), one 3072x2048 atlas (body | head, hair or helmet),
# the soldiers' skeleton (DEF-* names), so the same clips, IK and hitboxes work.
# usage: python3 -I build.py <rocketbox checkout> <UAL glb/gltf> <outdir> [type ...]   ('clips' = only the animation file)
# then : NOR=2304x1536 node ../soldier4/finish.mjs <outdir>/<type>.glb <repo>/public/assets/zombies/<type>.glb   (clips.glb too)
import bpy, bmesh, sys, os, math, importlib.util
import numpy as np, cv2
from PIL import Image
from mathutils import Matrix, Vector
HERE = os.path.dirname(os.path.abspath(__file__))
def load(n, p): s = importlib.util.spec_from_file_location(n, p); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
S4 = load('soldier4', HERE + '/../soldier4/build.py'); from_paint = load('paint', HERE + '/paint.py'); smooth = from_paint.smooth
RB, UAL, OUT = sys.argv[1:4]; D, NAME, act = S4.D, S4.NAME, S4.act
AW, AH = 3072, 2048; SLOT = {'body': (0, 0, 2048, 2048), 'head': (2048, 0, 1024, 1024)}; REST = (2048, 1024, 1024, 1024)
arms = lambda x, y, h, g: g['arm'] + g['hand']
hem = lambda z0, w: (lambda x, y, h, g: smooth(z0 + w, z0 - w, h) * 1.1 - .55 - (g['arm'] + g['hand'] + g['head'] + (h < .105)) * 9)      # trousers, from the ankle up
sleeve = lambda r0, w: (lambda x, y, h, g: np.where(g['arm'] > .5, smooth(r0 - w, r0 + w, np.abs(x)) * 1.1 - .55, -1))       # sleeves, from |x| = r0 outwards
shirt = lambda z0, w: (lambda x, y, h, g: np.where((g['arm'] + g['hand'] < .3) & (h > z0 - .06), smooth(z0 + w, z0 - w, h) * 1.1 - .6, -1))
F, B, LS, RS = (0, -1, 0), (0, 1, 0), (1, 0, 0), (-1, 0, 0)
TYPES = {
    'worker': dict(src='Adults/Male_Adult_08', seed=11, skin=arms, jaw=19, arms=True, bite=1, bib=1.1, wounds=[
        dict(at=(.085, -.115, 1.20), r=.115, s=(.9, 1, 1.1), side=F, ribs=1), dict(at=(-.062, -.02, 1.525), r=.034, side=RS, run=.2), dict(at=(-.105, -.06, .63), r=.05, side=F)],
        holes=[((.12, -.05, .50), .10), ((-.2, 0, 1.40), .06)], hems=[hem(.17, .07), sleeve(.40, .06)]),
    'tee': dict(src='Adults/Male_Adult_09', seed=23, skin=arms, jaw=14, bite=.9, drool=.24, dark=.95, wounds=[
        dict(at=(.052, -.095, 1.622), r=.026, s=(1, 1.15, .95), teeth=1, run=.16), dict(at=(-.19, -.02, 1.43), r=.06, side=(-.6, -.5, .4)), dict(at=(.03, -.13, 1.10), r=.05, side=F), dict(at=(.42, .02, 1.22), r=.035)],
        holes=[((-.1, -.06, .52), .12), ((.1, -.08, .72), .06)], hems=[hem(.13, .06), shirt(.99, .05)]),
    'nurse': dict(src='Professions/Medical_Female_01', seed=37, skin=arms, jaw=18, bite=1, bib=1.5, drool=.5, dark=.86, sat=.6, dirt=.8, wounds=[
        dict(at=(-.07, -.12, 1.13), r=.075, side=F), dict(at=(.06, -.03, 1.46), r=.034, side=LS, run=.3), dict(at=(-.38, .0, 1.18), r=.034)],
        holes=[((-.1, -.06, .46), .10), ((.1, 0, .85), .06)], hems=[hem(.2, .1), shirt(.80, .05)]),
    'woman': dict(src='Adults/Female_Adult_08', seed=47, skin=arms, jaw=21, bite=1, dark=.8, wounds=[
        dict(at=(-.045, -.098, 1.548), r=.026, s=(1, 1.1, .95), teeth=1, run=.2), dict(at=(.05, -.12, 1.16), r=.10, s=(.9, 1, 1), side=F, ribs=1), dict(at=(.17, -.03, 1.36), r=.045, side=(.6, -.6, .4))],
        holes=[((.1, -.06, .47), .11), ((-.1, -.06, .66), .07)], hems=[hem(.12, .06), shirt(.95, .05)]),
    'builder': dict(src='Professions/Construction_Male_07', seed=53, skin=arms, jaw=16, bite=1, bib=1.2, dark=.86, sat=.85, gear=lambda x, y, h, g: g['rest'], wounds=[
        dict(at=(-.08, -.14, 1.27), r=.11, s=(.9, 1, 1), side=F, ribs=1), dict(at=(.12, -.06, .62), r=.06, side=F), dict(at=(.40, .02, 1.24), r=.04)],
        holes=[((-.12, -.06, .5), .09), ((-.24, 0, 1.36), .07)], hems=[hem(.15, .06), sleeve(.46, .07)]),
    'shorts': dict(src='Adults/Male_Adult_01', seed=67, skin=lambda x, y, h, g: g['arm'] + g['hand'] + (h < .56), jaw=23, bite=1, drool=.42, dark=.82, wounds=[
        dict(at=(.0, -.13, 1.14), r=.095, s=(1.15, 1, .85), side=F), dict(at=(.10, -.05, .40), r=.05, side=F), dict(at=(-.40, .02, 1.24), r=.036), dict(at=(-.055, -.09, 1.615), r=.024, teeth=1, run=.12)],
        holes=[((-.1, -.08, 1.38), .06), ((-.13, -.05, .68), .07)], hems=[shirt(.97, .05)]),
}
SEA = dict(sea=1, dark=1.15, sat=.6, dirt=.45, bite=.8, splash=.35, hands=.45, bald=1)  # the horde of the Zombies mode: the drowned, out of the harbour
WRIST = lambda x, y, h, g: g['hand']
TYPES.update({
    'captain': dict(SEA, src='Professions/Pilot_Male_01', seed=71, skin=WRIST, jaw=22, sat=.8, dark=2.1, gear=lambda x, y, h, g: g['rest'], wounds=[
        dict(at=(.075, -.13, 1.24), r=.12, s=(.95, 1, 1.15), side=F, ribs=1), dict(at=(.055, -.095, 1.60), r=.028, s=(1, 1.15, .95), teeth=1, run=.1), dict(at=(-.10, -.06, .58), r=.055, side=F)],
        holes=[((-.12, -.05, .48), .12), ((-.24, 0, 1.36), .09), ((-.1, -.1, 1.15), .07)], hems=[hem(.24, .1), sleeve(.44, .1)]),
    'docker': dict(SEA, src='Professions/Delivery_Male_01', seed=79, skin=arms, jaw=24, wounds=[
        dict(at=(-.06, -.13, 1.13), r=.12, s=(1.1, 1, .95), side=F, ribs=1), dict(at=(.19, -.03, 1.40), r=.055, side=(.6, -.6, .4)), dict(at=(.10, -.06, .60), r=.06, side=F)],
        holes=[((.12, -.05, .48), .11), ((-.22, 0, 1.38), .08)], hems=[hem(.26, .08), sleeve(.36, .08)]),
    'fisher': dict(SEA, src='Professions/Gardener_Male_01', seed=83, skin=arms, jaw=20, sat=.75, dark=1.5, gear=lambda x, y, h, g: (h < .30) * 1., wounds=[
        dict(at=(.0, -.13, 1.20), r=.13, s=(1, 1, 1.1), side=F, ribs=1), dict(at=(-.055, -.095, 1.60), r=.028, s=(1, 1.15, .95), teeth=1, run=.14), dict(at=(.40, .0, 1.22), r=.045)],
        holes=[((.12, -.06, .55), .11), ((-.1, -.06, .75), .08), ((.23, 0, 1.36), .08)], hems=[sleeve(.38, .1), shirt(.95, .06)]),
    'dress': dict(SEA, src='Adults/Female_Adult_11', seed=89, skin=lambda x, y, h, g: g['arm'] + g['hand'] + (h < .62), jaw=25, dark=1.9, sat=.8, wounds=[
        dict(at=(.05, -.12, 1.10), r=.10, s=(.95, 1, 1.05), side=F, ribs=1), dict(at=(-.06, -.03, 1.44), r=.036, side=RS, run=.2), dict(at=(-.38, 0, 1.17), r=.04), dict(at=(.10, -.05, .52), r=.05, side=F)],
        holes=[((-.1, -.08, .82), .08), ((.18, 0, 1.36), .07)], hems=[sleeve(.33, .1), shirt(.62, .07)]),
    'girl': dict(SEA, src='Adults/Female_Adult_17', seed=97, blond=1, bald=.45, skin=arms, jaw=21, wounds=[
        dict(at=(.045, -.095, 1.54), r=.027, s=(1, 1.1, .95), teeth=1, run=.18), dict(at=(-.05, -.12, 1.16), r=.09, side=F, ribs=1), dict(at=(-.1, -.06, .56), r=.05, side=F)],
        holes=[((.1, -.06, .47), .12), ((-.1, -.06, .8), .06)], hems=[hem(.22, .1), shirt(.97, .06)]),
    'swimmer': dict(SEA, src='Adults/Male_Adult_16', seed=101, blond=1, bald=.45, skin=arms, jaw=23, wounds=[
        dict(at=(-.08, -.13, 1.28), r=.11, s=(1, 1, 1.05), side=F, ribs=1), dict(at=(.04, -.14, 1.05), r=.07, side=F), dict(at=(.40, .02, 1.24), r=.05)],
        holes=[((-.12, -.06, .5), .12), ((.1, -.08, .72), .07)], hems=[hem(.30, .1), shirt(1.0, .06), sleeve(.24, .05)]),
})
def tga(p): return np.asarray(Image.open(p)).astype(np.float32) / 255

def build(name, T):
    bpy.ops.wm.read_factory_settings(use_empty=True); base = f"{RB}/Assets/Avatars/{T['src']}"; av = T['src'].split('/')[1]
    bpy.ops.import_scene.fbx(filepath=f'{base}/Export/{av}.fbx', use_anim=False)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ob = next(o for o in bpy.data.objects if o.type == 'MESH')
    mw = ob.matrix_world.copy(); ob.parent = None; ob.matrix_world = mw
    for o in [o for o in bpy.data.objects if o not in (arm, ob)]: bpy.data.objects.remove(o)
    arm.animation_data_clear(); arm.parent = None
    for o in (arm, ob): act(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = ob.data; bones = arm.data.bones; at = lambda n: np.array(bones['Bip01 ' + n].head_local); A = {'eyeL': at('LEye'), 'eyeR': at('REye'), 'mouth': (at('MBottomLip') + at('MUpperLip')) / 2}
    gi = {g.index: g.name[6:] for g in ob.vertex_groups}; eyev = np.array([sum(g.weight for g in v.groups if gi[g.group] in ('LEye', 'REye')) for v in me.vertices]) > .5
    # ---- the face: jaw dropped (a little sideways), upper lip pulled up, eyes wide open
    for m in list(ob.modifiers): ob.modifiers.remove(m)
    md = ob.modifiers.new('a', 'ARMATURE'); md.object = arm
    def turn(n, ax, deg): b = arm.pose.bones['Bip01 ' + n]; h = b.head.copy(); b.matrix = Matrix.Translation(h) @ Matrix.Rotation(math.radians(deg), 4, ax) @ Matrix.Translation(-h) @ b.matrix; bpy.context.view_layer.update()
    def shift(n, d): b = arm.pose.bones['Bip01 ' + n]; b.matrix = Matrix.Translation(Vector(d)) @ b.matrix; bpy.context.view_layer.update()
    shift('MUpperLip', (0, 0, .0055)); turn('MJaw', 'X', T['jaw']); turn('MJaw', 'Y', T.get('skew', 5))
    for s, k in (('L', 1), ('R', -1)):
        shift(f'{s}Caninus', (0, 0, .0075)); shift(f'{s}Upperlip', (0, 0, .0075)); shift(f'{s}MouthCorner', (.004 * k, .003, .002)); shift(f'{s}EyeBlinkTop', (0, 0, -.0012)); shift(f'{s}EyeBlinkBottom', (0, 0, -.0008)); shift(f'{s}InnerEyebrow', (0, -.001, -.0065)); shift(f'{s}OuterEyebrow', (0, 0, .001))
    act(ob); bpy.ops.object.modifier_apply(modifier='a')
    for p in arm.pose.bones: p.matrix_basis.identity()
    A['mouth'] = A['mouth'] + np.array([0, .004, -.0011 * T['jaw'] * .5]); T['gape'] = .012 + .00055 * T['jaw']
    # ---- gaunt: hollow cheeks, temples and sockets, thin neck and arms
    co = np.array([v.co for v in me.vertices]); no = np.array([v.normal for v in me.vertices]); mats = [m.name.split('_', 1)[1] for m in me.materials]
    vm = np.zeros(len(co), int)
    for p in me.polygons:
        for i in p.vertices: vm[i] = p.material_index
    ishead = np.array([mats[i] == 'head' for i in vm]) & ~eyev; ctr = (A['eyeL'] + A['eyeR']) / 2
    uvl = me.uv_layers[0].data; vuv = np.zeros((len(co), 2))
    for l in me.loops: vuv[l.vertex_index] = uvl[l.index].uv
    inmouth = ishead & (vuv[:, 0] < .21) & (vuv[:, 1] < .42); face = ishead & ~inmouth
    def dent(q, r, d): w = np.exp(-(np.linalg.norm(co - q, axis=1) / r) ** 2) * face; co[:] -= no * (w * d)[:, None]
    for sx, e in ((1, A['eyeL']), (-1, A['eyeR'])):
        dent(e + [.016 * sx, .012, -.052], .021, .0085); dent(e + [.028 * sx, .02, .030], .02, .005); dent(e + [.004 * sx, -.012, -.017], .012, .004); dent(e + [.0, -.014, .014], .012, -.002)
    for s in 'LR':  # limbs drawn towards their bone where the skin is bare
        for a, b, k in ((f'{s} Forearm', f'{s} Hand', .86), (f'{s} UpperArm', f'{s} Forearm', .93)):
            p0, p1 = at(a), at(b); ax = p1 - p0; ln = np.linalg.norm(ax); ax /= ln; w = np.array([sum(g.weight for g in v.groups if gi[g.group] == a) for v in me.vertices]); t = np.clip((co - p0) @ ax, 0, ln); c0 = p0 + t[:, None] * ax; w = w * np.sin(np.pi * np.clip(t / ln, 0.02, .98)) ** .5; co += (c0 - co) * ((1 - k) * w)[:, None]
    for i, v in enumerate(me.vertices): v.co = co[i]
    if me.has_custom_normals: act(ob); bpy.ops.mesh.customdata_custom_splitnormals_clear()
    act(ob); bpy.ops.object.shade_smooth()
    # welded normals: the FBX splits vertices at UV seams
    # ---- regions, per vertex
    grp = lambda ks: np.array([sum(g.weight for g in v.groups if any(gi[g.group].startswith(k) or gi[g.group][2:].startswith(k) for k in ks)) for v in me.vertices])
    hand, upper, leg = grp(['Hand', 'Finger']), grp(['UpperArm', 'Forearm']), grp(['Thigh', 'Calf', 'Foot', 'Toe']); tip = grp(['Finger02', 'Finger12', 'Finger22', 'Finger32', 'Finger42'])
    # ---- one atlas
    uv = me.uv_layers[0]; me.calc_loop_triangles(); nl = len(me.loops); U = np.zeros((nl, 2)); hu = np.zeros((nl, 2))
    for p in me.polygons:
        x, y, w, h = SLOT.get(mats[p.material_index], REST)
        for l in p.loop_indices: u, v = uv.data[l].uv; hu[l] = (u, 1 - v); U[l] = (x + u * w, y + (1 - v) * h); uv.data[l].uv = (U[l][0] / AW, 1 - U[l][1] / AH)
    tr = me.loop_triangles; TL = np.array([t.loops for t in tr]); TV = np.array([t.vertices for t in tr]); TM = np.array([t.material_index for t in tr])
    kind = np.array([{'body': 0, 'head': 1, 'opacity': 2}.get(mats[i], 3) for i in TM]); nrm = np.array([v.normal for v in me.vertices])
    f = lambda a: np.repeat((np.asarray(a, np.float32))[:, None], 3, 1); teye = eyev[TV].all(1); tmouth = inmouth[TV].all(1)
    at_ = np.concatenate([co[TV], nrm[TV], np.stack([hand[TV], upper[TV], leg[TV], tip[TV], f((kind == 1) & ~teye & ~tmouth), f(teye), f(tmouth), f(kind == 2), f(kind == 3)], -1), (hu[TL] - [.2628, .9324]) / .0185], -1).astype(np.float32)
    M, tid = from_paint.raster(U[TL], at_, AW, AH); keys = ['hand', 'arm', 'leg', 'tip', 'head', 'eye', 'mouth', 'alpha', 'rest']; G = {k: M[..., 6 + i] for i, k in enumerate(keys)}; G['eu'] = M[..., 15:17]
    # ---- source textures
    tex = f'{base}/Textures/'; pre = next(x for x in os.listdir(tex) if x.endswith('_body_color.tga')).split('_')[0]
    col = np.zeros((AH, AW, 3), np.float32); nor = np.zeros((AH, AW, 3), np.float32) + np.array([.5, .5, 1], np.float32); spc = np.zeros((AH, AW, 3), np.float32); alpha = np.ones((AH, AW), np.float32)
    for p in mats:
        x, y, w, h = SLOT.get(p, REST); fit = lambda a: cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA) if a.shape[:2] != (h, w) else a
        for k, dst in (('color', col), ('normal', nor), ('specular', spc)):
            q = f'{tex}{pre}_{p}_{k}.tga'
            if not os.path.exists(q): continue
            a = tga(q); dst[y:y + h, x:x + w] = fit(a[..., :3].copy())
            if k == 'color' and a.shape[2] == 4: alpha[y:y + h, x:x + w] = fit(a[..., 3].copy())
    C, Nn, O = from_paint.paint(T, A, col, nor, spc, M[..., :3], M[..., 3:6], tid, G)
    alpha = np.where(G['alpha'] > .5, np.clip(alpha * 1.25, 0, 1), np.where(tid >= 0, 1, alpha)); rgba = np.dstack([C, alpha])
    def save(p, a): a = (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8); cv2.imwrite(p, cv2.cvtColor(a, cv2.COLOR_RGBA2BGRA if a.shape[2] == 4 else cv2.COLOR_RGB2BGR), [cv2.IMWRITE_PNG_COMPRESSION, 1]); return bpy.data.images.load(p)
    me.materials.clear(); m = bpy.data.materials.new('Zombie'); m.use_nodes = True; me.materials.append(m); nt = m.node_tree; b = nt.nodes['Principled BSDF']
    for p in me.polygons: p.material_index = 0
    def node(img, cs): t = nt.nodes.new('ShaderNodeTexImage'); t.image = img; img.colorspace_settings.name = cs; return t
    c = node(save(f'{OUT}/{name}_col.png', rgba), 'sRGB'); nt.links.new(c.outputs[0], b.inputs['Base Color']); nt.links.new(c.outputs[1], b.inputs['Alpha'])
    n = node(save(f'{OUT}/{name}_nor.png', Nn), 'Non-Color'); k = nt.nodes.new('ShaderNodeNormalMap'); nt.links.new(n.outputs[0], k.inputs[1]); nt.links.new(k.outputs[0], b.inputs['Normal'])
    o = node(save(f'{OUT}/{name}_orm.png', cv2.resize(O, (AW // 2, AH // 2), interpolation=cv2.INTER_AREA)), 'Non-Color'); sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(o.outputs[0], sp.inputs[0]); nt.links.new(sp.outputs[1], b.inputs['Roughness']); nt.links.new(sp.outputs[2], b.inputs['Metallic'])  # both links: the exporter then keeps the image as it is, eye glow (R) included; B is not a metalness (look.js)
    skeleton(arm, ob); ob.name = 'Soldier_LOD0'; arm.name = 'Rig'; objs = [ob]
    if T.get('arms'): objs.append(fps_arms(ob))
    for q in objs: act(q); bpy.ops.object.vertex_group_limit_total(group_select_mode='ALL', limit=4); bpy.ops.object.vertex_group_normalize_all(group_select_mode='ALL', lock_active=False); q.parent = arm; md = q.modifiers.new('a', 'ARMATURE'); md.object = arm
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/{name}.glb', export_format='GLB', export_animations=False, export_yup=True, export_image_format='AUTO')
    print('wrote', name, len(TV), 'tris', os.path.getsize(f'{OUT}/{name}.glb'))
    return arm, ob

def skeleton(arm, ob):  # facial bones folded into the head, soldier names (see soldier4/build.py)
    keep = {'Bip01 ' + k for k in NAME}; gone = [b.name for b in arm.data.bones if b.name not in keep]; hg = ob.vertex_groups['Bip01 Head']; gn = {g.index: g.name for g in ob.vertex_groups}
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
    for k, n in NAME.items(): arm.data.bones['Bip01 ' + k].name = D(n)
    for k, n in NAME.items():
        if 'Bip01 ' + k in ob.vertex_groups: ob.vertex_groups['Bip01 ' + k].name = D(n)

def fps_arms(ob):  # first-person view of an infected player: forearms and hands, one subdivision level
    ar = ob.copy(); ar.data = ob.data.copy(); ar.name = 'Arms'; bpy.context.scene.collection.objects.link(ar); gi = {g.index: g.name for g in ar.vertex_groups}; isarm = lambda n: any(k in n for k in ('arm', 'hand', 'f_', 'thumb'))
    bm = bmesh.new(); bm.from_mesh(ar.data); dl = bm.verts.layers.deform.verify(); bmesh.ops.delete(bm, geom=[v for v in bm.verts if sum(w for g, w in v[dl].items() if isarm(gi[g])) < .5], context='VERTS')
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5); bm.to_mesh(ar.data); bm.free(); act(ar); md = ar.modifiers.new('s', 'SUBSURF'); md.levels = 1; md.uv_smooth = 'PRESERVE_BOUNDARIES'; bpy.ops.object.modifier_apply(modifier='s'); bpy.ops.object.shade_smooth(); return ar

def clips():  # horde animations on the avatars' skeleton: Rocketbox motion capture (runs, limps) and UAL (idle, death)
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.fbx(filepath=f'{RB}/Assets/Avatars/Adults/Male_Adult_08/Export/Male_Adult_08.fbx', use_anim=False)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE'); ob = next(o for o in bpy.data.objects if o.type == 'MESH'); mw = ob.matrix_world.copy(); ob.parent = None; ob.matrix_world = mw
    for o in [o for o in bpy.data.objects if o not in (arm, ob)]: bpy.data.objects.remove(o)
    arm.animation_data_clear(); arm.parent = None
    for o in (arm, ob): act(o); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    skeleton(arm, ob); arm.name = 'Rig'; bpy.context.scene.render.fps = 30; tg = S4.Target(arm); X = RB + '/Assets/Animations/all_animations_max_motextr_xy/'
    for f, n in (('m_run_fast_01', 'sprint'), ('m_run_injured', 'limprun'), ('f_walk_injured', 'limp'), ('m_walk_drunk', 'stagger')): S4.mocap(tg, f'{X}{f}.max.fbx', n)
    S4.ual(tg, [('Idle_Loop', 'idle', False, 40), ('Death01', 'death', False, 60)])
    names = {'sprint', 'limprun', 'limp', 'stagger', 'idle', 'death'}
    for a in list(bpy.data.actions):
        if a.name not in names: bpy.data.actions.remove(a)
    bpy.data.objects.remove(ob); arm.animation_data.action = None
    for p in arm.pose.bones: p.rotation_quaternion = (1, 0, 0, 0); p.location = (0, 0, 0)
    bpy.ops.export_scene.gltf(filepath=f'{OUT}/clips.glb', export_format='GLB', export_animations=True, export_animation_mode='ACTIONS', export_yup=True, export_optimize_animation_size=False)

if __name__ == '__main__':
    todo = sys.argv[4:] or [*TYPES, 'clips']
    for t in todo:
        if t == 'clips': clips()
        else: build(t, TYPES[t])
