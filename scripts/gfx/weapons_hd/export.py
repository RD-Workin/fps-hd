# Game export of the HD arsenal (weapons.py -> /home/claude/guns/out/<id>.blend): one GLB with, per weapon id,
# 'w_<id>' (first-person, up to ~25k tris) and 'w3_<id>' (third person, ~2.5k tris). Blender's procedural shaders
# (bevel, noise roughness) become plain glTF PBR; walnut gets UVs + the Poly Haven texture. Barrel +Y / up +Z in
# Blender -> barrel -Z / up +Y in three.js.
import bpy, bmesh, sys, os, math, glob
OUT = sys.argv[-1]
IDS = ['p9', 'g45', 'm50', 'frelon', 'vega', 'brisant', 'enclume', 'kr7', 'c2', 'sr3', 'rifle', 'sniper']
TEX = '/home/claude/dl/tex/'
bpy.ops.wm.read_factory_settings(use_empty=True)
def pbr(name, color, metal, rough, img=None):
    if name in bpy.data.materials: return bpy.data.materials[name]
    m = bpy.data.materials.new(name); b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if img:
        t = m.node_tree.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(TEX + img, check_existing=True)
        m.node_tree.links.new(t.outputs['Color'], b.inputs['Base Color'])
    return m
MAT = {'steel': lambda: pbr('hd_steel', (0.045, 0.046, 0.05), 0.6, 0.42), 'steel_blue': lambda: pbr('hd_steel', (0.045, 0.046, 0.05), 0.6, 0.42),
       'polymer': lambda: pbr('hd_polymer', (0.045, 0.045, 0.048), 0.0, 0.62), 'polymer_tan': lambda: pbr('hd_polymer_tan', (0.22, 0.175, 0.115), 0.0, 0.66),
       'wood': lambda: pbr('hd_wood', (1, 1, 1), 0.0, 0.42, 'dark_wood_diff.jpg')}
for i, wid in enumerate(IDS):
    with bpy.data.libraries.load(f'/home/claude/guns/out/{wid}.blend') as (src, dst): dst.objects = list(src.objects)
    ms = [o for o in dst.objects if o is not None and o.type == 'MESH']
    for o in ms: bpy.context.scene.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in ms: o.select_set(True)
    bpy.context.view_layer.objects.active = ms[0]
    for o in ms:
        bpy.context.view_layer.objects.active = o
        for md in list(o.modifiers):
            try: bpy.ops.object.modifier_apply(modifier=md.name)
            except RuntimeError: o.modifiers.remove(md)   # disabled / broken modifier in the source file
    if len(ms) > 1: bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active; o.name = 'w_' + wid
    if wid == 'm50':  # the Desert Eagle source faces backwards (muzzle -Y): turn it around
        o.rotation_euler.z += math.pi
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    me = o.data
    # stray parts lying beside the gun in the source file (g45: a second part 16 cm to the side): drop the loose
    # pieces whose centre is more than 4 cm off the median width position
    bm = bmesh.new(); bm.from_mesh(me); bm.verts.ensure_lookup_table()
    mx = sorted(v.co.x for v in bm.verts)[len(bm.verts) // 2]; seen = set(); drop = []
    for v0 in bm.verts:
        if v0.index in seen: continue
        comp, st = [], [v0]; seen.add(v0.index)
        while st:
            v = st.pop(); comp.append(v)
            for e in v.link_edges:
                w = e.other_vert(v)
                if w.index not in seen: seen.add(w.index); st.append(w)
        if wid == 'g45' and abs(sum(v.co.x for v in comp) / len(comp) - mx) > 0.04: drop += comp
    if drop: print('DROP', wid, len(drop)); bmesh.ops.delete(bm, geom=drop, context='VERTS'); bm.to_mesh(me)
    bm.free()
    base = lambda m: m.name.split('.')[0] if m else ''
    has_wood = any(base(m) == 'wood' for m in me.materials)
    for k, m in enumerate(me.materials):
        if base(m) in MAT: me.materials[k] = MAT[base(m)]()
    t = sum(len(p.vertices) - 2 for p in me.polygons)
    if t > 25000:
        d = o.modifiers.new('d', 'DECIMATE'); d.ratio = 22000 / t; bpy.ops.object.modifier_apply(modifier='d')
    if has_wood:
        while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
        me.uv_layers.new(name='UVMap'); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0.01); bpy.ops.object.mode_set(mode='OBJECT')
        uv = me.uv_layers[0].data
        for l in uv: l.uv *= 3.0
    bpy.ops.object.shade_smooth_by_angle(angle=math.radians(35))
    o.location.x = i * 1.5
    # third-person LOD
    o3 = o.copy(); o3.data = me.copy(); o3.name = 'w3_' + wid; bpy.context.scene.collection.objects.link(o3); o3.location.z = 1.0
    t = sum(len(p.vertices) - 2 for p in o3.data.polygons)
    if t > 2500:
        d = o3.modifiers.new('d', 'DECIMATE'); d.ratio = 2500 / t; bpy.context.view_layer.objects.active = o3; bpy.ops.object.modifier_apply(modifier='d')
    print('WEAPON', wid, sum(len(p.vertices) - 2 for p in me.polygons), sum(len(p.vertices) - 2 for p in o3.data.polygons), [m.name for m in me.materials if m])
# objects at x = i * 1.5 for a readable file; the game re-centres each one from its bounding box
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_yup=True, export_apply=True, export_image_format='JPEG')
print('OUT', OUT, os.path.getsize(OUT))
