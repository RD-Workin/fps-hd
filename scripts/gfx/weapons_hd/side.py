import bpy, sys, math
a = sys.argv[sys.argv.index('--') + 1:]
bpy.ops.wm.open_mainfile(filepath=a[0]); sc = bpy.context.scene; o = [o for o in sc.objects if o.type == 'MESH'][0]
L = max(o.dimensions.y, o.dimensions.z * 2.1)
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = L * 1.12; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co)
co.location = (2, 0, 0); co.rotation_euler = (math.pi / 2, 0, math.pi / 2); sc.camera = co
w = bpy.data.worlds.new('w'); sc.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (0.42, 0.45, 0.5, 1)
for nm, en, rot in (('k', 3.5, (0.7, 0.2, 1.2)), ('r', 2.5, (1.2, 0, -2.2))):
    l = bpy.data.lights.new(nm, 'SUN'); l.energy = en; l.angle = 0.15; lo = bpy.data.objects.new(nm, l); lo.rotation_euler = rot; sc.collection.objects.link(lo)
sc.render.engine = 'CYCLES'; sc.cycles.samples = int(a[2]) if len(a) > 2 else 16; sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 640, 320
try: sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
sc.render.filepath = a[1]; bpy.ops.render.render(write_still=True)
