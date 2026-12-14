# Arsenal presentation: the 12 weapons laid flat on a worn concrete bench, top-down soft light.
import bpy, sys, math, json
from mathutils import Matrix, Vector
OUT = sys.argv[sys.argv.index('--') + 1]; SAM = int(sys.argv[sys.argv.index('--') + 2])
LAY = {  # id: (u, v) screen metres (u right, v up)
  'sniper': (-0.85, 0.6), 'sr3': (-0.85, 0.2), 'brisant': (-0.85, -0.2), 'enclume': (-0.85, -0.6),
  'kr7': (0.32, 0.55), 'rifle': (0.32, 0.05), 'c2': (0.32, -0.45),
  'vega': (1.12, 0.6), 'frelon': (1.12, 0.3), 'p9': (1.12, 0.0), 'g45': (1.12, -0.3), 'm50': (1.12, -0.6),
}
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
for wid, (u, v) in LAY.items():
    with bpy.data.libraries.load(f'/home/claude/guns/out/{wid}.blend') as (src, dst): dst.objects = [n for n in src.objects]
    for o in dst.objects:
        if o is None or o.type != 'MESH': continue
        sc.collection.objects.link(o)
        bpy.context.view_layer.update(); z0 = min((Matrix.Rotation(-math.pi / 2, 4, 'Y') @ Vector(c)).z for c in o.bound_box)
        o.matrix_world = Matrix.Translation((-v, u, -z0 + 0.0)) @ Matrix.Rotation(-math.pi / 2, 4, 'Y')
# bench: worn concrete scan
bpy.ops.mesh.primitive_plane_add(size=6); fl = bpy.context.active_object
m = bpy.data.materials.new('floor'); N = m.node_tree.nodes; L = m.node_tree.links; b = N['Principled BSDF']
def t(f, cs):
    n = N.new('ShaderNodeTexImage'); n.image = bpy.data.images.load('/home/claude/dl/tex/' + f); n.image.colorspace_settings.name = cs
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.2, 1.2, 1.2); L.new(tc.outputs['Object'], mp.inputs['Vector']); L.new(mp.outputs['Vector'], n.inputs['Vector']); return n
d = t('concrete_floor_worn_001_diff.jpg', 'sRGB'); hs = N.new('ShaderNodeHueSaturation'); hs.inputs['Value'].default_value = 0.4; hs.inputs['Saturation'].default_value = 0.6
L.new(d.outputs['Color'], hs.inputs['Color']); L.new(hs.outputs['Color'], b.inputs['Base Color'])
nm = N.new('ShaderNodeNormalMap'); L.new(t('concrete_floor_worn_001_nor_gl.jpg', 'Non-Color').outputs['Color'], nm.inputs['Color']); L.new(nm.outputs['Normal'], b.inputs['Normal'])
b.inputs['Roughness'].default_value = 0.85; fl.data.materials.append(m)
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 3.15; co = bpy.data.objects.new('c', c); sc.collection.objects.link(co)
co.location = (0, 0.0, 3); co.rotation_euler = (0, 0, math.pi / 2); sc.camera = co
w = bpy.data.worlds.new('w'); sc.world = w; w.node_tree.nodes['Background'].inputs[0].default_value = (0.5, 0.53, 0.58, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 0.35
ar = bpy.data.lights.new('soft', 'AREA'); ar.energy = 260; ar.size = 3.5; ao = bpy.data.objects.new('soft', ar); ao.location = (-1.2, -0.6, 3.2); ao.rotation_euler = (0.35, -0.2, 0); sc.collection.objects.link(ao)
k = bpy.data.lights.new('key', 'SUN'); k.energy = 1.0; k.angle = 0.08; ko = bpy.data.objects.new('key', k); ko.rotation_euler = (0.5, 0.25, 0.9); sc.collection.objects.link(ko)
sc.render.engine = 'CYCLES'; sc.cycles.samples = SAM; sc.cycles.use_denoising = True; sc.render.resolution_x, sc.render.resolution_y = 1920, 1080
try: sc.view_settings.view_transform = 'AgX'; sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception: pass
sc.render.filepath = OUT; bpy.ops.render.render(write_still=True)
json.dump({k: v for k, v in LAY.items()}, open('/tmp/lay.json', 'w'))
