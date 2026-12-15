import bpy, os
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
bpy.ops.import_scene.fbx(filepath='/home/claude/guns/M4A1.fbx')
ms=[o for o in bpy.data.objects if o.type=='MESH']
print('M4', len(ms), sum(len(o.data.polygons) for o in ms), [ (o.name, [round(d,3) for d in o.dimensions], [m.name for m in o.data.materials]) for o in ms][:10])
D='/home/claude/guns/'
mm=bpy.data.materials.new('M4A1')
for o in ms:
    o.data.materials.clear(); o.data.materials.append(mm)
for o in ms[:1]:
    for m in o.data.materials:
        N=m.node_tree.nodes; L=m.node_tree.links; b=next(n for n in N if n.type=='BSDF_PRINCIPLED')
        for n in [n for n in N if n.type=='TEX_IMAGE']: N.remove(n)
        def t(f,cs):
            n=N.new('ShaderNodeTexImage'); n.image=bpy.data.images.load(D+f); n.image.colorspace_settings.name=cs; return n
        L.new(t('M4A1_Base_Color.png','sRGB').outputs[0], b.inputs['Base Color'])
        L.new(t('M4A1_Metallic.png','Non-Color').outputs[0], b.inputs['Metallic'])
        L.new(t('M4A1_Roughness.png','Non-Color').outputs[0], b.inputs['Roughness'])
        nm=N.new('ShaderNodeNormalMap'); L.new(t('M4A1_Normal.png','Non-Color').outputs[0], nm.inputs['Color']); L.new(nm.outputs[0], b.inputs['Normal'])
bpy.ops.wm.save_as_mainfile(filepath='/home/claude/guns/m4.blend')
