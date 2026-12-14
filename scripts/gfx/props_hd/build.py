# Photoreal prop library for the game (Poly Haven models, CC0, via the zuujis-cc0 GitHub mirrors).
# Each model is imported, its meshes joined per material, decimated to a triangle budget, re-centred (base centre at the
# origin, +Y up in the game) and parented under one empty 'prop_<name>' whose extras hold its size. One GLB out.
# Usage: python build.py <models dir (name/1k/*.gltf)> out.glb
import bpy, sys, os, glob, math
from mathutils import Vector
SRC, OUT = sys.argv[-2], sys.argv[-1]
# name: triangle budget
MODELS = {
  'wooden_military_crate': 260, 'old_military_crate': 260, 'cardboard_box_01': 120, 'industrial_pastic_container': 200,
  'plastic_crate_01': 350, 'plastic_crate_03': 350,
  'Barrel_01': 500, 'Barrel_02': 500, 'barrel_03': 500, 'propane_tank': 300, 'metal_jerrycan': 250, 'metal_jerrycan_green': 250,
  'old_tyre': 400, 'rusted_wheel_rim_01': 400, 'concrete_road_barrier': 600, 'concrete_road_barrier_02': 600,
  'covered_car': 4000, 'planter_box_01': 2000, 'planter_box_02': 2000, 'street_lamp_01': 800, 'street_lamp_02': 1500,
  'utility_box_01': 300, 'utility_box_02': 300, 'power_box_01': 250, 'exterior_aircon_unit': 400, 'fire_hydrant': 400,
  'metal_trash_can': 400, 'trashbag': 300, 'cement_bag': 200, 'compost_bags': 400, 'portable_generator': 600,
  'lifebuoy': 800, 'ocean_buoy': 2000, 'hand_truck': 400, 'industrial_storage_cart': 500, 'metal_tool_chest': 300,
  'wooden_ladder': 1000, 'security_camera_01': 600, 'plastic_monobloc_chair_01': 400,
}
# models that ship as two copies side by side along x: keep the -x one
SPLIT = {'exterior_aircon_unit', 'fire_hydrant', 'metal_trash_can', 'old_military_crate'}
bpy.ops.wm.read_factory_settings(use_empty=True)
roots = []
for name, budget in MODELS.items():
    f = glob.glob(os.path.join(SRC, name, '1k', '*.gltf'))
    if not f: print('MISSING', name); continue
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f[0])
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    # apply transforms into the mesh data, then join everything into one object (materials kept as slots)
    for o in new: o.select_set(False)
    bpy.context.view_layer.update()
    for o in meshes:
        o.data = o.data.copy(); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world.identity()
    for o in new:
        if o.type != 'MESH': bpy.data.objects.remove(o)
    bpy.context.view_layer.objects.active = meshes[0]
    for o in meshes: o.select_set(True)
    if len(meshes) > 1: bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; ob.select_set(False)
    if ob.data.shape_keys: ob.shape_key_clear()
    if name in SPLIT:
        import bmesh
        bm = bmesh.new(); bm.from_mesh(ob.data)
        xs = [v.co.x for v in bm.verts]; mid = (min(xs) + max(xs)) / 2
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.calc_center_median().x > mid], context='FACES')
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
        bm.to_mesh(ob.data); bm.free()
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    if tris > budget:
        d = ob.modifiers.new('dec', 'DECIMATE'); d.ratio = budget / tris
        bpy.context.view_layer.objects.active = ob; bpy.ops.object.modifier_apply(modifier='dec')
    tris2 = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    co = [v.co for v in ob.data.vertices]
    mn = Vector((min(c.x for c in co), min(c.y for c in co), min(c.z for c in co))); mx = Vector((max(c.x for c in co), max(c.y for c in co), max(c.z for c in co)))
    c = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mn.z))
    ob.data.transform(__import__('mathutils').Matrix.Translation(-c))
    size = mx - mn
    root = bpy.data.objects.new('prop_' + name, None); bpy.context.scene.collection.objects.link(root)
    ob.parent = root; ob.name = 'mesh_' + name
    root['size'] = [round(size.x, 3), round(size.z, 3), round(size.y, 3)]  # game x, y(up), z
    roots.append(root)
    print(f'PROP {name:28s} tris {tris:6d} -> {tris2:6d} size {size.x:.2f} x {size.y:.2f} x {size.z:.2f} mats {len(ob.data.materials)}')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_extras=True, export_yup=True, export_apply=True, export_image_format='JPEG')
print('OUT', OUT, os.path.getsize(OUT))
