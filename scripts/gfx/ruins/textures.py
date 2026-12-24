# Two surfaces of « Ville en ruine » that no scan of the project covers: bare brick (behind the fallen plaster, broken
# crests, rubble) and the earth-filled fabric / wire-mesh bastions. Original, generated, tileable.
#   python3 scripts/gfx/ruins/textures.py   -> public/assets/world/ruins/{brick,hesco}_{col,nor,arm}.webp (numpy, pillow)
import numpy as np, os
from PIL import Image
N = 1024; OUT = os.path.join(os.path.dirname(__file__), '../../../public/assets/world/ruins'); rng = np.random.default_rng(7)
def noise(f, oct=5, ax=1.0):  # periodic value noise, 0..1
    out = np.zeros((N, N)); w = 1; t = 0
    for o in range(oct):
        a, b = max(2, int(f * 2 ** o)), max(2, int(f * ax * 2 ** o))
        if max(a, b) > N // 2: break
        g = rng.random((b, a)); y = np.arange(N) / N * b; x = np.arange(N) / N * a; yi, xi = y.astype(int), x.astype(int); fy, fx = y - yi, x - xi
        fy = (fy * fy * (3 - 2 * fy))[:, None]; fx = (fx * fx * (3 - 2 * fx))[None]
        G = lambda j, i: g[np.ix_(j % b, i % a)]
        out += w * ((G(yi, xi) * (1 - fx) + G(yi, xi + 1) * fx) * (1 - fy) + (G(yi + 1, xi) * (1 - fx) + G(yi + 1, xi + 1) * fx) * fy); t += w; w *= .5
    out /= t; return (out - out.min()) / (out.max() - out.min())
def save(name, col, h, rough, ao, strength):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.dstack([-gx, gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    for k, a, q in (('col', col, 86), ('nor', n * .5 + .5, 88), ('arm', np.dstack([ao, rough, np.zeros_like(ao)]), 80)):
        Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(f'{OUT}/{name}_{k}.webp', quality=q, method=6)
Y, X = np.mgrid[0:N, 0:N] / N
wob = lambda k: (noise(24, 3) - .5) * k
# ---- brick: 2 m tile, 8 bricks of 25 cm x 26 courses of 7.7 cm, running bond
R, C = 26, 8
v = (Y + wob(.004)) * R; r = np.floor(v).astype(int); u = (X + wob(.003)) * C + (r % 2) * .5; c = np.floor(u).astype(int) % C; r %= R
fu, fv = u - np.floor(u), v - np.floor(v); d = np.minimum(np.minimum(fu, 1 - fu) * .25, np.minimum(fv, 1 - fv) * .077)  # metres to the joint
fine, mid, big = noise(90, 3), noise(18, 5), noise(3, 5)
edge = np.clip((d - .005 - .005 * mid) / .004, 0, 1)
T = rng.random((R, C)); K = rng.random((R, C)); chip = (rng.random((R, C)) < .13)[r, c] * np.clip((mid - .42) * 6, 0, 1)
pal = np.array([[.40, .175, .115], [.47, .22, .14], [.34, .145, .10], [.50, .28, .185], [.27, .135, .11]]); base = pal[(K * 5).astype(int)][r, c] * (.8 + .4 * T[r, c])[..., None]
base = base * (.72 + .5 * mid + .16 * fine)[..., None]; base = base * (1 - .45 * chip)[..., None] + np.array([.50, .34, .25]) * (.35 * chip)[..., None]
mort = np.array([.46, .42, .36]) * (.62 + .5 * mid + .25 * fine)[..., None]
col = mort * (1 - edge)[..., None] + base * edge[..., None]
dust = np.clip((big - .45) * 2.4, 0, 1) * .5 * (.6 + .6 * mid); col = col * (1 - dust)[..., None] + np.array([.55, .49, .41]) * dust[..., None]
h = edge * (.9 + .25 * T[r, c]) - .55 * chip * edge + .16 * mid + .06 * fine
save('brick', col, h, .82 + .16 * mid, .55 + .45 * edge, 2.6)
# ---- hesco: 1.2 m tile, sand geotextile pushed out between 16 x 16 wires
n = 16; fu, fv = (X * n) % 1, (Y * n) % 1; du, dv = np.minimum(fu, 1 - fu) / n * 1.2, np.minimum(fv, 1 - fv) / n * 1.2; wire = np.clip((.0034 - np.minimum(du, dv)) / .0012, 0, 1)
puff = (np.sin(fu * np.pi) * np.sin(fv * np.pi)) ** .5; crease = noise(6, 6, .5); weave = .5 + .25 * np.sin(X * 2 * np.pi * 256) + .25 * np.sin(Y * 2 * np.pi * 256)
f = np.array([.55, .465, .335]) * (.62 + .46 * crease + .07 * weave + .12 * puff)[..., None]
stain = np.clip((noise(3, 5, .4) - .5) * 2.2, 0, 1); f = f * (1 - .18 * stain)[..., None]
col = f * (1 - wire)[..., None] + np.array([.33, .29, .25]) * (.7 + .5 * mid)[..., None] * wire[..., None]
save('hesco', col, .55 * puff + .9 * crease + .03 * weave + wire * .8, .9 - .35 * wire, .7 + .3 * puff, 3.2)
# ---- burlap: 0.6 m tile, the sand bags' cloth
weave = .5 + .25 * np.sin(X * 2 * np.pi * 150) + .25 * np.sin(Y * 2 * np.pi * 150); crease = noise(5, 6); st = noise(3, 5)
f = np.array([.60, .52, .39]) * (.60 + .48 * crease + .16 * weave + .08 * fine)[..., None]; f = f * (1 - .22 * np.clip((st - .5) * 2.4, 0, 1))[..., None]
save('burlap', f, .9 * crease + .12 * weave, .9 + 0 * fine, .75 + .25 * crease, 3.0)
