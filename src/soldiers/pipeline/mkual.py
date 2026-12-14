import bpy
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='./ual/AnimationLibrary_Godot_Standard.gltf')
print([ (o.name,o.type) for o in bpy.data.objects])
print(len(bpy.data.actions))
bpy.ops.wm.save_as_mainfile(filepath='./ual.blend')
