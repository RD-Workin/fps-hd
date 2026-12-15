# Terracotta jar (1 m tall, base at 0) for debris.js: a smoothed lathe of the game's jar profile, textured with the
# outer-wall strip of Poly Haven's planter_pot_clay scan (CC0; cylindrical UVs: u = angle, v = profile length).
# usage: python jar.py <planter_pot_clay dir (1k gltf)> out.glb
import bpy, bmesh, sys, math, os
from mathutils import Vector
SRC, OUT = sys.argv[-2], sys.argv[-1]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
P = [(0, 0), (0.16, 0), (0.24, 0.12), (0.3, 0.38), (0.28, 0.6), (0.18, 0.78), (0.11, 0.86), (0.13, 0.95), (0.15, 1.0), (0.12, 1.0), (0.09, 0.9), (0, 0.9)]
# Catmull-Rom resample of the outer profile for a rounder belly
def cr(p0, p1, p2, p3, t):
    return tuple(0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t ** 3) for a, b, c, d in zip(p0, p1, p2, p3))
R = [P[0]]
for i in range(1, len(P) - 1):
    p0, p1, p2, p3 = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
    n = 4 if 1 <= i <= 7 else 1
    for k in range(n): R.append(cr(p0, p1, p2, p3, k / n))
R.append(P[-1])
L = [0.0]
for a, b in zip(R, R[1:]): L.append(L[-1] + math.dist(a, b))
pp = lambda x: 1 - abs((x % 2) - 1)  # ping-pong inside the strip
SEG = 28; V0, V1 = 0.02, 0.34  # texture strip (Blender v, bottom-up) = outside wall of the scanned pot
bm = bmesh.new(); uvl = bm.loops.layers.uv.new()
ring = [[bm.verts.new((r * math.cos(2 * math.pi * s / SEG), r * math.sin(2 * math.pi * s / SEG), y)) for s in range(SEG + 1)] for r, y in R]
for j in range(len(R) - 1):
    for s in range(SEG):
        vs = [ring[j][s], ring[j][s + 1], ring[j + 1][s + 1], ring[j + 1][s]]
        try: f = bm.faces.new(vs)
        except ValueError: continue
        for lp, (jj, ss) in zip(f.loops, [(j, s), (j, s + 1), (j + 1, s + 1), (j + 1, s)]):
            lp[uvl].uv = (ss / SEG * 4, V0 + (V1 - V0) * pp(L[jj] / 0.35))
f = None
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
me = bpy.data.meshes.new('Jar'); bm.to_mesh(me); bm.free()
for p in me.polygons: p.use_smooth = True
o = bpy.data.objects.new('Jar', me); bpy.context.scene.collection.objects.link(o)
tx = os.path.join(SRC, 'textures', 'planter_pot_clay_%s_1k.jpg')
m = bpy.data.materials.new('Jar'); N = m.node_tree.nodes; Lk = m.node_tree.links; b = N['Principled BSDF']
def tex(k, cs):
    t = N.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(tx % k); t.image.colorspace_settings.name = cs; return t
d, n, a = tex('diff', 'sRGB'), tex('nor_gl', 'Non-Color'), tex('arm', 'Non-Color')
Lk.new(d.outputs['Color'], b.inputs['Base Color'])
sp = N.new('ShaderNodeSeparateColor'); Lk.new(a.outputs['Color'], sp.inputs[0]); Lk.new(sp.outputs['Green'], b.inputs['Roughness'])
nm = N.new('ShaderNodeNormalMap'); Lk.new(n.outputs['Color'], nm.inputs['Color']); Lk.new(nm.outputs['Normal'], b.inputs['Normal'])
me.materials.append(m)
bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', use_selection=True, export_image_format='WEBP', export_image_quality=88)
print('PROP jar', len(me.polygons), 'faces')
