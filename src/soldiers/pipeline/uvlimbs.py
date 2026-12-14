# Clean UV layout for the uniform (v2): seams cut the body into one island per limb segment, torso, head, hands and
# feet (each also cut along a line on its inner / back side), then a conformal unwrap. Replaces smart-project fragments
# of the remeshed body (~2x texel density, no seams across the folds).
import bpy, bmesh, math
import numpy as np
PARTS = [  # part, bone(s) head->tail, seam direction
    ('torso', ('hips', 'neck'), (0, 1, 0)), ('head', ('head',), (0, 1, 0)),
    ('ua.L', ('upper_arm.L',), (0, 0, -1)), ('fa.L', ('forearm.L',), (0, 0, -1)), ('hand.L', ('hand.L',), (0, 0, -1)),
    ('ua.R', ('upper_arm.R',), (0, 0, -1)), ('fa.R', ('forearm.R',), (0, 0, -1)), ('hand.R', ('hand.R',), (0, 0, -1)),
    ('th.L', ('thigh.L',), (-1, 0, 0)), ('sh.L', ('shin.L',), (-1, 0, 0)), ('ft.L', ('foot.L', 'toe.L'), (0, 0, -1)),
    ('th.R', ('thigh.R',), (1, 0, 0)), ('sh.R', ('shin.R',), (1, 0, 0)), ('ft.R', ('foot.R', 'toe.R'), (0, 0, -1)),
]
def unwrap(obj, rig):
    mw = rig.matrix_world
    bones = {b.name[4:]: (np.array(mw @ b.head_local), np.array(mw @ b.tail_local)) for b in rig.data.bones if b.name.startswith('DEF-')}
    segs = []
    for part, names, seam in PARTS:
        a = bones[names[0]][0]; b = bones[names[-1]][1]
        if part == 'head': b = a + np.array([0, 0, 0.25])
        if part.startswith('hand'): b = a + (b - a) / np.linalg.norm(b - a) * 0.2
        ax = (b - a) / np.linalg.norm(b - a); ref = np.array(seam, float); ref = ref - ax * (ref @ ax); ref /= np.linalg.norm(ref)
        segs.append((part, a, b, ax, ref, np.cross(ax, ref)))
    bm = bmesh.new(); bm.from_mesh(obj.data); bm.faces.ensure_lookup_table(); bm.edges.ensure_lookup_table()
    def nearest(p):
        best = (9, 0)
        for i, (part, a, b, ax, ref, ref2) in enumerate(segs):
            L = np.linalg.norm(b - a); t = np.clip((p - a) @ ax, 0, L); d = np.linalg.norm(p - (a + ax * t))
            if part == 'torso': d *= 0.75
            if d < best[0]: best = (d, i)
        return best[1]
    def pid(f):
        c = np.array(f.calc_center_median()); i = nearest(c); part = segs[i][0]
        # closed shapes (head, hands, feet): also cut front / back (top / bottom) so the conformal unwrap does not fold
        if part == 'head': return i * 10 + (c[1] < segs[i][1][1])
        if part.startswith('hand'): return i * 10 + (c[2] < segs[i][1][2])
        if part.startswith('ft'): return i * 10 + (c[2] < 0.06)
        return i * 10
    fp = {f.index: pid(f) for f in bm.faces}
    def theta(v, i):
        _, a, b, ax, ref, ref2 = segs[i]; r = np.array(v.co) - a
        return math.atan2(r @ ref2, r @ ref)
    nseam = 0
    for e in bm.edges:
        lf = e.link_faces; e.seam = False
        if len(lf) != 2: continue
        i, j = fp[lf[0].index], fp[lf[1].index]
        if i != j: e.seam = True
        else:
            t0, t1 = theta(e.verts[0], i // 10), theta(e.verts[1], i // 10)
            # the edge crosses the seam line (theta wraps from +pi to -pi) on the inner side
            if abs(t0 - t1) > math.pi: e.seam = True
        nseam += e.seam
    for f in bm.faces: f.select = True
    bm.to_mesh(obj.data); bm.free()
    bpy.ops.object.select_all(action='DESELECT'); obj.select_set(True); bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.unwrap(method='CONFORMAL', margin=0.002)
    bpy.ops.object.mode_set(mode='OBJECT')
    for p in obj.data.polygons: p.select = False
    return nseam
