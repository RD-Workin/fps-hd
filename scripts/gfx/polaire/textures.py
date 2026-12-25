# Surfaces of « Station polaire »: packed snow, crevasse ice, painted corrugated sheet, painted plate, deck grating.
# Original, generated, tileable. Near-white colours: the vertices give the tint (src/world/maps/polarlook.js).
#   python3 scripts/gfx/polaire/textures.py   -> public/assets/world/polaire/{snow,ice,tole,panel,grate}_{col,nor,arm}.webp (numpy, pillow)
import numpy as np, os
from PIL import Image
N = 1024; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/world/polaire'); rng = np.random.default_rng(11)
def noise(f, oct=5, ax=1.0):  # periodic value noise, 0..1; ax: more cells along y than along x
    out = np.zeros((N, N)); w = 1; t = 0
    for o in range(oct):
        a, b = max(2, int(f * 2 ** o)), max(2, int(f * ax * 2 ** o))
        if max(a, b) > N // 2: break
        g = rng.random((b, a)); y = np.arange(N) / N * b; x = np.arange(N) / N * a; yi, xi = y.astype(int), x.astype(int); fy, fx = y - yi, x - xi
        fy = (fy * fy * (3 - 2 * fy))[:, None]; fx = (fx * fx * (3 - 2 * fx))[None]
        G = lambda j, i: g[np.ix_(j % b, i % a)]
        out += w * ((G(yi, xi) * (1 - fx) + G(yi, xi + 1) * fx) * (1 - fy) + (G(yi + 1, xi) * (1 - fx) + G(yi + 1, xi + 1) * fx) * fy); t += w; w *= .5
    out /= t; return (out - out.min()) / (out.max() - out.min())
def save(name, col, h, rough, ao, strength, metal=0):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.dstack([-gx, gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True); one = np.ones((N, N))
    for k, a, q in (('col', col, 84), ('nor', n * .5 + .5, 84), ('arm', np.dstack([ao * one, rough * one, metal * one]), 78)):
        Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(f'{OUT}/{name}_{k}.webp', quality=q, method=6)
rgb = lambda c, k: np.array(c) * k[..., None]
mix = lambda a, b, t: a * (1 - t)[..., None] + b * t[..., None]
Y, X = np.mgrid[0:N, 0:N] / N
fine, mid, big = noise(120, 3), noise(14, 6), noise(3, 6)
# ---- snow, 4 m: wind crust in long low waves, grains
wave = noise(5, 5, 3.0); crust = np.clip((noise(4, 6, 2.0) - .48) * 5, 0, 1); grain = rng.random((N, N))
h = 1.5 * wave + .5 * mid + .5 * crust + .05 * fine
save('snow', rgb([.93, .955, .985], .86 + .09 * wave + .05 * crust + .035 * grain), h, .82 - .12 * crust + .06 * fine, .85 + .15 * wave, 3.0)
# ---- ice, 4 m: stacked layers bent by pressure, bubbles, white cracks
warp = (noise(3, 4) - .5) * .16; k = (Y + warp) % 1; lay = .5 + .5 * np.sin(k * 2 * np.pi * 9 + 3 * noise(6, 4)); lay2 = noise(3, 6, 6.0)
c1, c2 = noise(4, 5), noise(7, 5); crack = np.clip(1 - np.abs(c1 - .5) / .006, 0, 1) * np.clip((big - .4) * 4, 0, 1) + .6 * np.clip(1 - np.abs(c2 - .5) / .005, 0, 1) * np.clip((mid - .5) * 5, 0, 1)
crack = np.clip(crack, 0, 1); bub = np.clip((noise(60, 3) - .72) * 5, 0, 1)
v = .74 + .13 * lay * .6 + .20 * lay2 + .05 * mid; col = mix(rgb([.88, .965, 1.0], v), rgb([1, 1, 1], np.ones((N, N))), np.clip(.55 * crack + .3 * bub, 0, 1))
h = 1.1 * lay2 + .55 * lay + 1.1 * noise(4, 6) - .5 * crack
save('ice', col, h, .20 + .32 * lay2 + .3 * crack, .8 + .2 * lay2, 3.6)
# ---- tole, 2 m: 16 trapezoidal ribs, chipped paint, streaks under the ribs, frost at the foot of nothing (the look adds it)
u = (X * 16) % 1; rib = np.clip(np.minimum((u - .08) / .14, (.62 - u) / .14), 0, 1); streak = noise(40, 3, .06)
chip = np.clip((noise(26, 5) - .86) * 16, 0, 1); dirt = np.clip((streak - .55) * 2.2, 0, 1) * (.4 + .6 * big)
col = rgb([1, .995, .985], .80 + .10 * rib + .06 * mid + .03 * fine); col = mix(col, rgb([.62, .52, .44], .9 + .2 * mid), .42 * dirt); col = mix(col, rgb([.34, .27, .23], .7 + .6 * fine), .85 * chip)
save('tole', col, 7 * rib + .35 * mid - .25 * chip, .46 + .14 * mid + .3 * chip, .72 + .28 * rib, 2.2)
# ---- panel, 2 m: flat painted plate, joints every metre, bolts, scratches
j = np.minimum(np.minimum((X * 2) % 1, 1 - (X * 2) % 1), np.minimum((Y * 2) % 1, 1 - (Y * 2) % 1)); joint = np.clip(1 - j / .007, 0, 1)
bx, by = np.abs(((X * 2) % 1) - .5), np.abs(((Y * 2) % 1) - .5); bolt = np.clip(1 - np.hypot(bx - .45, by - .45) / .013, 0, 1) ** .4
scr = np.clip((noise(5, 6, 14.0) - .74) * 9, 0, 1); chip = np.clip((noise(24, 6) - .87) * 15 + np.clip(.04 - j, 0, 1) * 5 * mid, 0, 1)
col = rgb([1, .995, .985], .86 + .10 * mid + .03 * fine - .06 * big); col = mix(col, rgb([.36, .29, .25], .7 + .6 * fine), .8 * chip); col = mix(col, rgb([.3, .3, .32], .8 + .2 * mid), .8 * joint); col = mix(col, rgb([.72, .72, .72], np.ones((N, N))), .25 * scr)
save('panel', col, .3 * mid - 3 * joint + 2.2 * bolt - .3 * chip, .42 + .2 * mid + .3 * chip, 1 - .5 * joint, 2.4)
# ---- grate, 2 m: 14 steel planks along x with raised studs, dark gaps, a little frost (the snow lying on it is drawn, see polarlook.js)
v = (Y * 14) % 1; e = np.minimum(v, 1 - v); gap = np.clip((.07 - e) / .02, 0, 1); a = (X * 28 + np.floor(Y * 14) * .5) % 1; stud = np.clip(1 - np.hypot((a - .5) / 1.0, (v - .5) / 1.0) / .2, 0, 1) ** .5
frost = .35 * np.clip((noise(12, 5) - .5) * 3, 0, 1) * (1 - .8 * stud) * (.6 + .4 * noise(50, 3)); wear = noise(9, 5, .5)
col = rgb([.50, .53, .56], .62 + .45 * wear + .18 * stud); col = mix(col, rgb([.09, .10, .11], np.ones((N, N))), gap * (1 - .35 * frost)); col = mix(col, rgb([.90, .93, .96], .92 + .08 * fine), .8 * frost)
save('grate', col, 1.6 * stud - 4 * gap + .5 * frost, .38 + .2 * wear + .35 * frost, 1 - .75 * gap, 2.4)
