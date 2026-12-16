# Photoreal prop library for the game (Poly Haven models, CC0, via the zuujis-cc0 GitHub mirrors).
# Each model is imported, its meshes joined per material, decimated to a triangle budget, re-centred (base centre at the
# origin, +Y up in the game) and parented under one empty 'prop_<name>' whose extras hold its size. One GLB out.
# Usage: python build.py <models dir (name/1k/*.gltf)> out.glb
# Then compress its textures for the GPU (KTX2 / UASTC, ~4x less video memory; docs/PERF.md "Passe mémoire vidéo"):
#   DENSITY=1 node /tmp/tools/compress.mjs out.glb public/assets/world/props/props.glb   (see scripts/gfx/ktx2/compress.mjs)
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
  # v2 (city detail pass): jars / pots, street furniture, small clutter, rubble, lights, cables, port pieces
  'planter_pot_clay': 500, 'ceramic_vase_01': 500, 'ceramic_vase_02': 500, 'ceramic_vase_03': 500, 'ceramic_vase_04': 500,
  'antique_ceramic_vase_01': 600, 'brass_vase_01': 400, 'painted_wooden_bench': 800, 'outdoor_table_chair_set_01': 1500,
  'wooden_stool_01': 300, 'folding_wooden_stool': 300, 'worn_metal_rack': 800,
  'ammo_box': 200, 'can_rusted': 150, 'wooden_crate_01': 300, 'wooden_crate_02': 300, 'plastic_bottle_gallon': 200,
  'oil_tin': 150, 'plastic_jerrycan': 250, 'wicker_basket_01': 500, 'wooden_bucket_01': 300, 'small_lpg_tank': 300,
  'plastic_crate_02': 350, 'dry_branches_medium_01': 800,
  'WetFloorSign_01': 200, 'overhead_crane': 6000,
  'security_light': 300, 'industrial_wall_lamp': 300, 'hanging_industrial_lamp': 300,
  'rollershutter_door': 600,
}
# models that ship as two copies side by side along x: keep the -x one
SPLIT = {'exterior_aircon_unit', 'fire_hydrant', 'metal_trash_can', 'old_military_crate'}
bpy.ops.wm.read_factory_settings(use_empty=True)
roots = []
# CC-BY models from Sketchfab, downloaded by Romain (credits: public/assets/world/LICENSES.md). file in ROM; obj: keep
# only the n-th mesh (sets of several models), drop: drop meshes matching, keep_x: keep meshes whose centre x is below
# this fraction of the file's extent; size: (axis 'h' height | 'l' longest horizontal, metres)
ROM = os.environ.get('ROM', '/home/claude/dl/rom')
EXTRA = {
  'date_palm': dict(f='date_palm.glb', size=('h', 8.5), budget=6000),
  'arabic_palmtree': dict(f='arabic_palmtree.glb', size=('h', 7.0), budget=1800),
  'old_pot_a': dict(f='assorted_old_pots.glb', obj=0, unit=0.01, budget=1200),
  'old_pot_c': dict(f='assorted_old_pots.glb', obj=2, unit=0.01, budget=1200), 'old_pot_d': dict(f='assorted_old_pots.glb', obj=3, unit=0.01, budget=1200),
  'old_pot_f': dict(f='assorted_old_pots.glb', obj=5, unit=0.01, budget=1200),
  'burned_car_a': dict(f='burned-out_cars.glb', obj=0, size=('l', 4.3), budget=1800), 'burned_car_b': dict(f='burned-out_cars.glb', obj=1, size=('l', 4.3), budget=1800),
  'container_a': dict(f='classic_shipping_container_freegameready.glb', size=('l', 6.06), budget=3000),
  'container_b': dict(f='shipping_container.glb', size=('l', 6.06), budget=3000),
  'arcade': dict(f='columns_with_arches_tileable.glb', keep_x=0.8, size=('h', 4.6), budget=3000),
  'palace_arch': dict(f='palace_arch_with_decorative_columns.glb', size=('h', 4.4), budget=3300),
  'gantry_crane': dict(f='gantry_crane.glb', size=('h', 16.0), budget=9000),
  'hmmwv': dict(f='hmmwv_m998a1_soft_top.glb', size=('l', 4.57), budget=9000),
  'hmmwv_iraq': dict(f='u.s._army_hmmwv_iraq.glb', size=('l', 4.9), budget=4300),
  'zellige_fountain': dict(f='moroccan_fountain_with_zellige_tiles.glb', size=('h', 3.2), budget=7000),
  'rubble_pile': dict(f='rubble_pile_-_photoscan_optimized.glb', size=('l', 3.1), budget=3500),
  'sandbag_wall': dict(f='sandbag_wall_02.glb', unit=0.01, size=('h', 0.8), budget=1200),
  'technical_truck': dict(f='toyota_do_afeganistao_low_poly.glb', drop_flat=True, size=('l', 5.3), budget=9000),
}
JOBS = [(n, b, None) for n, b in MODELS.items()] + [(n, e['budget'], e) for n, e in EXTRA.items()]
for name, budget, ex in JOBS:
    if ex: f = [os.path.join(ROM, ex['f'])]
    else: f = glob.glob(os.path.join(SRC, name, '1k', '*.gltf'))
    if not f or not os.path.exists(f[0]): print('MISSING', name); continue
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=f[0])
    new = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in new if o.type == 'MESH']
    bpy.context.view_layer.update()
    if ex:
        wb = lambda o: [o.matrix_world @ Vector(c) for c in o.bound_box]
        if 'obj' in ex: # n-th mesh by x position (stable order)
            meshes.sort(key=lambda o: sum(p.x for p in wb(o)) / 8); keep = [meshes[ex['obj']]]
            for o in meshes:
                if o not in keep: o.select_set(False)
            meshes = keep
        if ex.get('keep_x'):
            xs = [p.x for o in meshes for p in wb(o)]; lim = min(xs) + (max(xs) - min(xs)) * ex['keep_x']
            meshes = [o for o in meshes if sum(p.x for p in wb(o)) / 8 < lim]
        if ex.get('drop_flat'): # ground disc under the model
            def flat(o): P = wb(o); return (max(p.z for p in P) - min(p.z for p in P)) < 0.02 * (max(p.x for p in P) - min(p.x for p in P))
            meshes = [o for o in meshes if not flat(o)]
    # apply transforms into the mesh data, then join everything into one object (materials kept as slots)
    for o in new: o.select_set(False)
    bpy.context.view_layer.update()
    for o in meshes:
        o.data = o.data.copy(); o.data.transform(o.matrix_world); o.parent = None; o.matrix_world.identity()
    keepset = set(meshes)
    for o in new:
        if o not in keepset: bpy.data.objects.remove(o)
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
    if ex: # real-world scale
        k = ex.get('unit', 1.0)
        if k != 1.0: ob.data.transform(__import__('mathutils').Matrix.Scale(k, 4))
        if 'size' in ex:
            co = [v.co for v in ob.data.vertices]; ax, m = ex['size']
            d = (max(c.z for c in co) - min(c.z for c in co)) if ax == 'h' else max(max(c.x for c in co) - min(c.x for c in co), max(c.y for c in co) - min(c.y for c in co))
            ob.data.transform(__import__('mathutils').Matrix.Scale(m / d, 4))
    tris = sum(len(p.vertices) - 2 for p in ob.data.polygons)
    for _ in range(4):  # some scans (boulder) only shrink in steps
        t = sum(len(p.vertices) - 2 for p in ob.data.polygons)
        if t <= budget * 1.1: break
        d = ob.modifiers.new('dec', 'DECIMATE'); d.ratio = max(0.02, budget / t); d.use_collapse_triangulate = True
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
