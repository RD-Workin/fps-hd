# Normalises a Poly Haven model (CC0) into a game prop GLB: joins meshes, optional decimation, resizes it to the
# game's footprint (W wide on X/Z, H tall, base at y=0 or centred), optional desaturation of the albedo (so the
# per-instance tint of the game recolours it), WebP textures.
# usage: python prop.py in.gltf out.glb W H [--tris N] [--grey L] [--centre]
#   --grey L : albedo -> luminance, mean rescaled to L (0..1); --centre : centre on Y too (props.js crates)
import bpy, sys, os, argparse
import numpy as np
a = argparse.ArgumentParser(); a.add_argument('src'); a.add_argument('out'); a.add_argument('W', type=float); a.add_argument('H', type=float)
a.add_argument('--tris', type=int, default=0); a.add_argument('--grey', type=float, default=0); a.add_argument('--centre', action='store_true')
A = a.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:])
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.ops.import_scene.gltf(filepath=A.src)
ms = [o for o in bpy.context.scene.objects if o.type == 'MESH']
bpy.ops.object.select_all(action='DESELECT')
for o in ms: o.select_set(True)
bpy.context.view_layer.objects.active = ms[0]
if len(ms) > 1: bpy.ops.object.join()
o = bpy.context.view_layer.objects.active
bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
tris = sum(len(p.vertices) - 2 for p in o.data.polygons)
if A.tris and tris > A.tris:
    d = o.modifiers.new('d', 'DECIMATE'); d.ratio = A.tris / tris; d.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier='d')
co = np.array([v.co[:] for v in o.data.vertices]); mn, mx = co.min(0), co.max(0)  # Blender: Z up
sx = A.W / max(mx[0] - mn[0], mx[1] - mn[1]); sz = A.H / (mx[2] - mn[2])
c = (mn + mx) / 2
co[:, 0] = (co[:, 0] - c[0]) * sx; co[:, 1] = (co[:, 1] - c[1]) * sx
co[:, 2] = (co[:, 2] - (c[2] if A.centre else mn[2])) * sz
o.data.vertices.foreach_set('co', co.ravel()); o.data.update()
if A.grey:
    for m in o.data.materials:
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image and n.image.colorspace_settings.name == 'sRGB':
                im = n.image; px = np.array(im.pixels[:], dtype=np.float32).reshape(-1, 4)
                l = px[:, :3] @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
                l *= A.grey / max(np.median(l), 1e-3); px[:, :3] = np.clip(l, 0, 1)[:, None]
                im.pixels = px.ravel(); im.pack()
print('PROP', os.path.basename(A.out), sum(len(p.vertices) - 2 for p in o.data.polygons), 'tris')
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True)
bpy.ops.export_scene.gltf(filepath=A.out, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=88, export_tangents=False)
