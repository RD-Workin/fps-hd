# Soldier v3 base: MakeHuman (MPFB2 extension, CC0 assets) male, game-engine rig, skin, eyes, hair, clothes.
import bpy, addon_utils, sys, os, math
addon_utils.enable('bl_ext.user_default.mpfb', default_set=True)
from bl_ext.user_default.mpfb.services.humanservice import HumanService
OUT = sys.argv[-1]
for o in list(bpy.data.objects): bpy.data.objects.remove(o)
info = HumanService._create_default_human_info_dict()
info['phenotype'].update(gender=1.0, age=0.42, muscle=0.78, weight=0.58, proportions=0.75, height=0.62)
info['phenotype']['race'] = {'asian': 0.05, 'caucasian': 0.85, 'african': 0.10}
info.update(name='Soldier', rig='game_engine', proxy='male_generic/male_generic.proxy',
            eyes='low-poly/low-poly.mhclo', eyebrows='eyebrow001/eyebrow001.mhclo', eyelashes='eyelashes01/eyelashes01.mhclo',
            hair='short02/short02.mhclo', teeth='teeth_base/teeth_base.mhclo',
            clothes=['male_worksuit01/male_worksuit01.mhclo', 'shoes06/shoes06.mhclo'],
            skin_mhmat='young_caucasian_male/young_caucasian_male.mhmat', skin_material_type='ENHANCED_SSS')
S = HumanService.get_default_deserialization_settings(); S['subdiv_levels'] = 0
S['override_skin_model'] = 'ENHANCED_SSS'
body = HumanService.deserialize_from_dict(info, S)
for o in bpy.data.objects: print('OBJ', o.name, o.type, len(o.data.vertices) if o.type == 'MESH' else '', [m.name for m in o.data.materials] if o.type == 'MESH' else '')
bpy.ops.wm.save_as_mainfile(filepath=OUT)
