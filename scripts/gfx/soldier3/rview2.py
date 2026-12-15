# Quick studio render of a .blend: three-point light + sky, camera framing all visible meshes. usage: rview.py in.blend out.png [az] [samples]
import bpy, sys, math, mathutils
a = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
bpy.ops.wm.open_mainfile(filepath=a[0]); OUT = a[1]; AZ = float(a[2]) if len(a) > 2 else 25; SAM = int(a[3]) if len(a) > 3 else 32
sc = bpy.context.scene
for o in sc.objects:
    if o.type == 'MESH' and o.name.endswith('.body'): o.hide_render = True
ms = [o for o in sc.objects if o.type == 'MESH' and not o.hide_render]
dg = bpy.context.evaluated_depsgraph_get(); mn = mathutils.Vector((1e9,) * 3); mx = -mn
for o in ms:
    for c in o.bound_box:
        w = o.matrix_world @ mathutils.Vector(c); mn = mathutils.Vector(map(min, mn, w)); mx = mathutils.Vector(map(max, mx, w))
ctr = (mn + mx) / 2; h = (mx - mn).length * 0.45
cam = bpy.data.cameras.new('c'); cam.lens = 50; co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co)
az = math.radians(AZ); d = h * 3.2
co.location = ctr + mathutils.Vector((math.sin(az) * d, -math.cos(az) * d, h * 0.5)); co.rotation_euler = (ctr - co.location).to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
w = bpy.data.worlds.new('w'); sc.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (0.55, 0.6, 0.68, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.6
for nm, en, rot, col in (('key', 4.0, (0.9, 0.0, -0.7), (1, 0.95, 0.88)), ('rim', 3.0, (1.1, 0.0, 2.6), (0.8, 0.88, 1.0)), ('fill', 0.8, (1.3, 0, 0.9), (1, 1, 1))):
    l = bpy.data.lights.new(nm, 'SUN'); l.energy = en; l.color = col; l.angle = 0.1; lo = bpy.data.objects.new(nm, l); lo.rotation_euler = rot; sc.collection.objects.link(lo)
sc.render.engine = 'CYCLES'; sc.cycles.samples = SAM; sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 1600, 900
try: sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
sc.render.film_transparent = False; sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
