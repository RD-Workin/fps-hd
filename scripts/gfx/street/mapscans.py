# Offline: textures of the photoreal Citadelle (map.py / citadelle.glb) -> public/assets/world/map/<mat>_{col,nor,arm}.webp
# Same Poly Haven (CC0) scans and colour adjustments as kit.library(), baked into the albedo so the game only binds maps.
# usage: python mapscans.py <tex dir (2k jpg)> <out dir> [only,these,materials]
import sys, numpy as np
from PIL import Image
RAW, OUT = sys.argv[1], sys.argv[2]
SETS = {  # material: (poly haven id, hue shift, saturation x, value x, tint)
  'plaster_yellow': ('yellow_plaster', 0, 1.15, 1.05, None), 'plaster_red': ('red_plaster_weathered', 0, 1, 1, None),
  'plaster_peel': ('peeling_painted_wall', 0.02, 0.8, 1.15, None), 'plaster_beige': ('plastered_stone_wall', 0, 1, 1, None),
  'plaster_white': ('white_stucco', 0, 1, 1, (0.93, 0.9, 0.84)), 'plaster_worn': ('worn_plaster_wall', 0, 1.0, 1.25, None),
  'stone': ('sandstone_blocks_08', 0, 1, 1, None), 'stone_trim': ('seaworn_stone_tiles', 0, 0.7, 1.2, None),
  'rampart': ('castle_wall_varriation', 0.02, 0.55, 1.15, None), 'cobble': ('cobblestone_floor_08', 0, 1, 1, None),
  'roof': ('clay_roof_tiles_02', 0, 1, 1, None), 'shutter_blue': ('wood_peeling_paint_weathered', 0, 1.2, 1.25, None),
  'shutter_green': ('wood_peeling_paint_weathered', -0.12, 1.1, 1.2, None), 'shutter_wood': ('wood_shutter', 0, 1, 1, None),
  'door': ('rough_pine_door', 0, 1, 1, None), 'rollshutter': ('rusty_metal_shutter', 0, 1, 1, None), 'rollshutter2': ('painted_metal_shutter', 0, 1, 1, None),
  'iron': ('rusty_metal_02', 0, 0.35, 0.35, None), 'asphalt': ('asphalt_02', 0, 1, 1, None), 'concrete': ('concrete_floor_damaged_01', 0, 0.45, 1.22, None),
  'concrete2': ('cracked_concrete', 0, 0.45, 1.05, None),  # second layer blended over 'concrete' in world space (hdmap.js)
  'corr': ('worn_corrugated_iron', 0, 1, 1, None), 'quay': ('concrete_wall_008', 0, 1, 1, None),
}
TARGET = {'plaster_beige': (201, 178, 146)}  # dark scan -> rescaled to this mean colour (keeps its relief / stains)
CONTRAST = {'stone': 1.8, 'concrete': 1.12}  # clean ashlar / dull slab scans: stronger joints and weathering
NORSIZE = {'concrete': 1024, 'concrete2': 1024}  # ground the player looks at all game long: sharper relief
ONLY = sys.argv[3].split(',') if len(sys.argv) > 3 else None
for key, (pid, dh, sx, vx, tint) in SETS.items():
    if ONLY and key not in ONLY: continue
    im = Image.open(f'{RAW}/{pid}_diff.jpg').convert('RGB').resize((1024, 1024), Image.LANCZOS)
    h, s, v = [np.asarray(c, dtype=np.float32) / 255 for c in im.convert('HSV').split()]
    h = (h + dh) % 1.0; s = np.clip(s * sx, 0, 1); v = np.clip(v * vx, 0, 1)
    out = Image.merge('HSV', [Image.fromarray((c * 255 + .5).astype(np.uint8)) for c in (h, s, v)]).convert('RGB')
    if tint: out = Image.fromarray(np.clip(np.asarray(out, dtype=np.float32) * np.array(tint), 0, 255).astype(np.uint8))
    if key in CONTRAST:
        a = np.asarray(out, dtype=np.float32); m = a.reshape(-1, 3).mean(0); out = Image.fromarray(np.clip((a - m) * CONTRAST[key] + m * 0.96, 0, 255).astype(np.uint8))
    if key in TARGET:
        a = np.asarray(out, dtype=np.float32); m = a.reshape(-1, 3).mean(0)
        a = (a - m) * 1.4 + m; out = Image.fromarray(np.clip(a / m * np.array(TARGET[key]), 0, 255).astype(np.uint8))
    out.save(f'{OUT}/{key}_col.webp', quality=82, method=6)
    Image.open(f'{RAW}/{pid}_nor_gl.jpg').convert('RGB').resize((NORSIZE.get(key, 512),) * 2, Image.LANCZOS).save(f'{OUT}/{key}_nor.webp', quality=85, method=6)
    Image.open(f'{RAW}/{pid}_arm.jpg').convert('RGB').resize((256, 256), Image.LANCZOS).save(f'{OUT}/{key}_arm.webp', quality=80, method=6)
    print(key, pid)
