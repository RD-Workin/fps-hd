# Photographed grain for the surfaces of « Centre-ville »: runs after textures.py, which gives the layout (slabs, joints) and the tints.
#   python3 scripts/gfx/ville/scans.py <folder of ambientCG 2K-JPG maps (CC0)>   -> dalle, sol, beton, panel, bitume _{col,nor,arm}.webp
import numpy as np, os, sys
from PIL import Image
SRC = sys.argv[1]; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/world/ville'); N = 2048
def rd(p, n=N): return np.asarray(Image.open(p).convert('RGB').resize((n, n), Image.LANCZOS)).astype('float32') / 255
def scan(a, k): p = f'{SRC}/{a}_2K-JPG_{k}.jpg'; return rd(p) if os.path.exists(p) else None
def old(n, k): return rd(f'{OUT}/{n}_{k}.webp')
def tile(a, k): return np.concatenate([np.concatenate([a] * k, 1)] * k, 0)[::k, ::k] if k > 1 else a   # k repeats in the same picture
def out(n, col, nor, ro, ao, size=N):
    nor = nor / np.maximum(np.linalg.norm(nor, axis=2, keepdims=True), 1e-4) * .5 + .5
    for k, a, q, z in (('col', col, 84, size), ('nor', nor, 82, size), ('arm', np.dstack([ao, ro, ao * 0]), 78, size // 2)):
        Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).resize((z, z), Image.LANCZOS).save(f'{OUT}/{n}_{k}.webp', quality=q, method=6)
def vec(a): return a * 2 - 1
def add(a, b, k): r = a.copy(); r[..., :2] += b[..., :2] * k; return r          # detail normals over the relief of the layout
def grain(c, k): g = c.mean(2); return 1 + (g / g.mean() - 1) * k
def joints(w, h, e, off=False):   # 1 on the slabs, 0 in the joints; w x h slabs in the picture
    y, x = np.mgrid[0:N, 0:N] / N; r = np.floor(y * h); u = x * w + (r % 2) * .5 * off; fx = np.abs((u + .5) % 1 - .5) / w; fy = np.abs((y * h + .5) % 1 - .5) / h
    return np.clip(np.minimum(fx, fy) / e, 0, 1), np.floor(u) % w + r * w
def relief(h, k): gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k; return np.dstack([-gx, gy, np.ones_like(h)])
rng = np.random.default_rng(3)
# paving: the slabs of textures.py in real granite
g = scan('Granite002A', 'Color'); g = tile(g, 2); c = old('dalle', 'col'); w = scan('Concrete034', 'Color'); arm = old('dalle', 'arm')
out('dalle', c * (grain(g, .3) * grain(w, .55))[..., None], add(vec(old('dalle', 'nor')), vec(tile(scan('Granite005B', 'NormalGL'), 2)), .35), np.clip(arm[..., 1] * grain(w, -.7), .2, 1), arm[..., 0])
# floor of the galleries: polished marble, 3 x 3 slabs in the picture
j, i = joints(3, 3, .0022); t = rng.uniform(.93, 1.05, 9)[i.astype(int)]; m = scan('Marble018', 'Color'); m = np.where((i % 2)[..., None] > 0, np.rot90(m), m); mean = old('dalle', 'col').mean((0, 1))
out('sol', m / m.mean((0, 1)) * mean * (t * (.55 + .45 * j))[..., None], relief(j, 2.), .22 + .5 * (1 - j) + .25 * (1 - grain(m, 1)), .7 + .3 * j, 1024)
# cast concrete: planks and holes of textures.py, stains and pores of a real wall
c = old('beton', 'col'); r = scan('Concrete042A', 'Color'); arm = old('beton', 'arm')
out('beton', c * grain(r, .8)[..., None], add(vec(old('beton', 'nor')), vec(scan('Concrete042A', 'NormalGL')), .8), np.clip(arm[..., 1] * grain(scan('Concrete042A', 'Roughness'), 1), 0, 1), arm[..., 0] * scan('Concrete042A', 'AmbientOcclusion')[..., 0])
# stone cladding, 2 m: plates of 1 x 1 m, thin open joints, no screws
j, i = joints(2, 2, .003); t = np.array([1.0, .96, .975, 1.02])[i.astype(int) % 4]; r = scan('Concrete034', 'Color'); c = old('panel', 'col').mean((0, 1))
out('panel', c * (grain(r, .7) * t * (.5 + .5 * j))[..., None], add(relief(j, 2.5), vec(scan('Concrete034', 'NormalGL')), .7), np.clip(.62 * grain(scan('Concrete034', 'Roughness'), 1), .3, 1), .6 + .4 * j, 1024)
# asphalt
c = scan('Road012B', 'Color'); k = old('bitume', 'col').mean((0, 1)); k = k * .4 + k.mean() * .6 * np.array([1.03, 1, .96])
out('bitume', c / c.mean((0, 1)) * k, vec(scan('Road012B', 'NormalGL')), scan('Road012B', 'Roughness')[..., 0], scan('Road012B', 'AmbientOcclusion')[..., 0])
