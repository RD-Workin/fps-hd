# Offline: Poly Haven (CC0) photoscanned PBR sets -> game textures in public/assets/world/scans/ (WebP).
# Sources: 2K JPGs (diff, nor_gl, arm) from the zuujis-cc0 GitHub mirrors of polyhaven.com, in <raw dir>.
# The albedo is normalised (mean luminance, partly desaturated) because the world tints every surface with vertex
# colours (build.js / index.js): the scan brings the detail, the map keeps its palette.
# usage: python scans.py <raw dir> <out dir>
import sys, numpy as np
from PIL import Image
RAW, OUT = sys.argv[1], sys.argv[2]
SETS = {  # game key: (poly haven id, size, target mean luminance, chroma kept, contrast)
    'plaster': ('damaged_plaster', 2048, 0.80, 0.55, 1.0),
    'stone': ('sandstone_blocks_08', 2048, 0.56, 1.1, 1.5),
    'concrete': ('concrete_wall_008', 1024, 0.60, 0.4, 1.4),
    'pavers': ('cobblestone_floor_08', 2048, 0.66, 0.5, 1.15),
    'sand': ('dry_ground_01', 1024, 0.68, 0.6, 1.1),
    'corrugated': ('corrugated_iron_02', 1024, 0.75, 0.2, 1.0),
    'roof': ('clay_roof_tiles_02', 1024, 0.62, 1.0, 1.0),
    'metal': ('green_metal_rust', 1024, 0.70, 0.15, 1.2),
}
for key, (pid, size, target, chroma, contrast) in SETS.items():
    d = np.asarray(Image.open(f'{RAW}/{pid}_diff.jpg').convert('RGB').resize((size, size), Image.LANCZOS), dtype=np.float32) / 255
    lin = d ** 2.2; lum = (lin @ np.array([0.2126, 0.7152, 0.0722]))[..., None]
    lin = lum + (lin - lum) * chroma
    m = float(np.mean(lum)); lin = np.clip(m + (lin - m) * contrast, 0, None)
    lin *= (target ** 2.2) / max(1e-4, float(np.mean(lin @ np.array([0.2126, 0.7152, 0.0722]))))
    out = np.clip(lin, 0, 1) ** (1 / 2.2)
    Image.fromarray((out * 255 + .5).astype(np.uint8)).save(f'{OUT}/{key}_col.webp', quality=88, method=6)
    Image.open(f'{RAW}/{pid}_nor_gl.jpg').convert('RGB').resize((size, size), Image.LANCZOS).save(f'{OUT}/{key}_nor.webp', quality=90, method=6)
    Image.open(f'{RAW}/{pid}_arm.jpg').convert('RGB').resize((size // 2, size // 2), Image.LANCZOS).save(f'{OUT}/{key}_arm.webp', quality=85, method=6)
    print(key, pid)
