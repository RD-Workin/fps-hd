# v2 bake: normal + AO from the high-poly detail pass (hp.py) onto the game mesh, one albedo per team (shaders.PAL).
import sys; sys.path.insert(0, '.')
import bpy, shaders
RES = int(sys.argv[-1]) if sys.argv[-1].isdigit() else 2048
bpy.ops.wm.open_mainfile(filepath='./stage2.blend')
O = bpy.data.objects
sold, rifle, mag = O['Soldier'], O['Rifle'], O['Mag']
HP = [O['HP_Uniform'], O['HP_Gear']]
objs = [sold, rifle, mag]
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'
sc.render.bake.margin = 3; sc.render.bake.margin_type = 'EXTEND'; sc.render.bake.use_clear = False
M = {m.name: m for m in bpy.data.materials}
def img(name, color, fill=(0, 0, 0, 1)):
    im = bpy.data.images.new(name, RES, RES, alpha=False, float_buffer=False)
    im.colorspace_settings.name = 'sRGB' if color else 'Non-Color'; im.generated_color = fill; return im
def target(im, mats):
    for m in mats:
        nt = m.node_tree; n = nt.nodes.get('BAKE') or nt.nodes.new('ShaderNodeTexImage'); n.name = 'BAKE'
        n.image = im; nt.nodes.active = n
def select(active, others=()):
    bpy.ops.object.select_all(action='DESELECT')
    for o in (active, *others): o.select_set(True)
    bpy.context.view_layer.objects.active = active
def save(im): im.filepath_raw = f'./tex_{im.name}.png'; im.file_format = 'PNG'; im.save(); print('saved', im.name)
lowmats = {m for o in objs for m in o.data.materials}
def bake_low(kind, im, samples=1, **kw):
    """bake each low object from its own shaders (albedo, roughness, metal)"""
    sc.cycles.samples = samples; target(im, lowmats)
    select(sold, [rifle, mag]); bpy.ops.object.bake(type=kind, **kw)
for team in ('ATK', 'DEF'):
    shaders.build(M, team)
    im = img('albedo_' + team, True); bake_low('DIFFUSE', im, 1, pass_filter={'COLOR'}); save(im)
im = img('rough', False); bake_low('ROUGHNESS', im); save(im)
for m in lowmats:
    b = m.node_tree.nodes['Principled BSDF']; v = m.get('metal', 0.0)
    b.inputs['Emission Color'].default_value = (v, v, v, 1); b.inputs['Emission Strength'].default_value = 1.0
im = img('metal', False); bake_low('EMIT', im); save(im)
for m in lowmats: m.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value = 0.0
# split the game mesh into its uniform and gear faces (same UVs) so each bakes from its own high-poly source
UNI = {'camo', 'glove', 'boot', 'balaclava'}
def part(keep_uniform):
    o = sold.copy(); o.data = sold.data.copy(); o.name = 'SoldU' if keep_uniform else 'SoldG'; bpy.context.scene.collection.objects.link(o)
    import bmesh
    bm = bmesh.new(); bm.from_mesh(o.data)
    names = [m.name if m else '' for m in o.data.materials]
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if (names[f.material_index] in UNI) != keep_uniform], context='FACES')
    bm.to_mesh(o.data); bm.free(); return o
SU, SG = part(True), part(False)
sold.hide_render = True
HU, HG = HP
def rays(o, on):
    for a in ('visible_diffuse', 'visible_glossy', 'visible_shadow', 'visible_transmission', 'visible_volume_scatter'): setattr(o, a, on)
nrm = img('normal', False, (0.5, 0.5, 1, 1)); target(nrm, lowmats); sc.cycles.samples = 1
select(SU, [HU]); bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT', use_selected_to_active=True, cage_extrusion=0.009, max_ray_distance=0.02)
for o in (SG, rifle, mag): select(o); bpy.ops.object.bake(type='NORMAL', normal_space='TANGENT')
save(nrm)
# AO on the game mesh itself (contact between gear and body); the folds' shading comes from the normal map
sc.world = sc.world or bpy.data.worlds.new('w'); sc.world.light_settings.distance = 0.25
for o in (O['Mannequin'], HU, HG, SU, SG): o.hide_render = True
sold.hide_render = False
ao = img('ao', False, (1, 1, 1, 1)); target(ao, lowmats); sc.cycles.samples = 64
for o in (rifle, mag): o.location.x += 5
select(sold, [rifle, mag]); bpy.ops.object.bake(type='AO')
for o in (rifle, mag): o.location.x -= 5
save(ao)
sold.hide_render = False
for o in (SU, SG): bpy.data.objects.remove(o)
for h in HP: bpy.data.objects.remove(h)
bpy.ops.wm.save_as_mainfile(filepath='./stage3.blend')
