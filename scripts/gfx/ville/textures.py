# Surfaces of « Centre-ville »: granite paving, smooth cast concrete, clipped hedge, spray of leaves.
# Original, generated, tileable. The vertices give the tint (src/world/maps/villelook.js).
#   python3 scripts/gfx/ville/textures.py   -> public/assets/world/ville/{dalle,beton,haie}_{col,nor,arm}.webp, feuilles.webp (numpy, pillow)
import numpy as np, os
from PIL import Image, ImageDraw, ImageFilter
N = 1024; OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/world/ville'); os.makedirs(OUT, exist_ok=True); rng = np.random.default_rng(5)
def noise(f, oct=5):  # periodic value noise, 0..1
    out = np.zeros((N, N)); w = 1; t = 0
    for o in range(oct):
        a = max(2, int(f * 2 ** o))
        if a > N // 2: break
        g = rng.random((a, a)); y = np.arange(N) / N * a; i = y.astype(int); f0 = y - i; f0 = f0 * f0 * (3 - 2 * f0); fy, fx = f0[:, None], f0[None]
        G = lambda p, q: g[np.ix_((i + p) % a, (i + q) % a)]
        out += w * ((G(0, 0) * (1 - fx) + G(0, 1) * fx) * (1 - fy) + (G(1, 0) * (1 - fx) + G(1, 1) * fx) * fy); t += w; w *= .5
    out /= t; return (out - out.min()) / (out.max() - out.min())
def save(name, col, h, rough, ao, strength):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.dstack([-gx, gy, np.ones_like(h)]); n /= np.linalg.norm(n, axis=2, keepdims=True); one = np.ones((N, N))
    for k, a, q in (('col', col, 86), ('nor', n * .5 + .5, 84), ('arm', np.dstack([ao * one, rough * one, 0 * one]), 80)):
        Image.fromarray((np.clip(a, 0, 1) * 255).astype('uint8')).save(f'{OUT}/{name}_{k}.webp', quality=q, method=6)
rgb = lambda c, k: np.array(c) * k[..., None]
Y, X = np.mgrid[0:N, 0:N] / N
fine, mid, big = noise(180, 2), noise(16, 6), noise(3, 6); grain = rng.random((N, N))
# ---- dalle, 3.6 m: granite slabs, 6 rows of 0.6 m, lengths 0.9 / 1.2 / 1.5 m, speckled, tight joints
joint = np.zeros((N, N)); tone = np.zeros((N, N)); warm = np.zeros((N, N)); ox = np.zeros((N, N))
for r in range(6):
    y0, y1 = r * N // 6, (r + 1) * N // 6; cuts = []; s = rng.random() * .4
    for L in rng.permutation([.9, 1.2, 1.5]): cuts.append(s % 1); s += L / 3.6
    cuts = np.sort(cuts); x = np.arange(N) / N; k = np.searchsorted(cuts, x) % 3; t = rng.random(3); w = rng.random(3)
    d = np.min([np.minimum(np.abs(x - c), 1 - np.abs(x - c)) for c in cuts], 0) * 3.6
    yy = np.arange(y0, y1); e = np.minimum(yy - y0, y1 - 1 - yy) / N * 3.6
    joint[y0:y1] = np.minimum(e[:, None], d[None]); tone[y0:y1] = t[k][None]; warm[y0:y1] = w[k][None]
j = np.clip((joint - .002) / .006, 0, 1); bev = np.clip(joint / .016, 0, 1)
speck = (grain > .86) * .12 - (np.roll(grain, 7, 0) > .88) * .16
v = (.72 + .10 * (tone - .5) + .08 * (mid - .5) + .10 * (big - .5) + speck * .6) * (.55 + .45 * j)
c = rgb([1, .985, .96], v); c[..., 2] *= 1 - .05 * warm
save('dalle', c, 1.6 * bev + .10 * fine + .25 * tone, .56 + .12 * mid + .2 * (1 - j) + .06 * tone, .55 + .45 * bev, 1.6)
# ---- beton, 3 m: formwork panels 1.5 x 3 m, shallow joints, tie holes, bubbles, soft water marks
jx = np.minimum(np.abs(X * 2 % 1 - 0), 1 - X * 2 % 1) * 1.5; jy = np.minimum(Y, 1 - Y) * 3
jd = np.minimum(jx, jy); jt = np.clip(jd / .008, 0, 1); holes = np.ones((N, N))
for a in (.375, 1.125, 1.875, 2.625):
    for b in (.5, 1.5, 2.5): d = np.hypot(X * 3 - a, Y * 3 - b); holes = np.minimum(holes, np.clip((d - .016) / .006, 0, 1))
pores = np.clip((noise(90, 2) - .80) * 9, 0, 1) * (mid > .5); drip = noise(24, 3)[:1].repeat(N, 0)
pan = np.where(X < .5, .015, -.015)
v = (.76 + pan + .11 * (big - .5) + .10 * (mid - .5) + .04 * (drip - .5) + .03 * (grain - .5)) * (.62 + .38 * jt) * (.4 + .6 * holes) * (1 - .22 * pores)
save('beton', rgb([1, .99, .97], v), 1.2 * jt + 1.6 * holes - .5 * pores + .18 * mid + .05 * fine, .74 + .1 * mid, .7 + .3 * jt, 1.8)
# ---- haie, 1 m, and feuilles (alpha): drawn leaves, back to front
def leaves(S, n, size, alpha):
    im = Image.new('RGBA', (S, S), (16, 26, 12, 0 if alpha else 255)); D = ImageDraw.Draw(im); hm = Image.new('L', (S, S), 0); H = ImageDraw.Draw(hm)
    for i in range(n):
        t = i / n; a = rng.random() * 6.283; L = size * (.7 + .6 * rng.random())
        if alpha: r = S * .40 * np.sqrt(rng.random()); q = rng.random() * 6.283; x, y = S / 2 + r * np.cos(q), S / 2 + r * np.sin(q)
        else: x, y = rng.random(2) * S
        k = .35 + .65 * t; w = rng.random(); cl = tuple(int(255 * u * k) for u in (.30 + .14 * w, .44 + .08 * w, .16)); ca, sa = np.cos(a), np.sin(a)
        P = [(u * L, s * L * .30 * np.sin(np.pi * min(1, u ** .8))) for s in (1, -1) for u in (np.linspace(0, 1, 7) if s > 0 else np.linspace(1, 0, 7))]
        for dx in ((0,) if alpha else (-S, 0, S)):
            for dy in ((0,) if alpha else (-S, 0, S)):
                if not alpha and not (-L < x + dx < S + L and -L < y + dy < S + L): continue
                Q = [(x + dx + p * ca - q * sa, y + dy + p * sa + q * ca) for p, q in P]; D.polygon(Q, fill=cl + (255,)); D.line([Q[0], Q[6]], fill=tuple(min(255, int(u * 1.3)) for u in cl) + (255,), width=max(1, int(L / 22))); H.polygon(Q, fill=int(60 + 190 * t))
    return im, hm
im, hm = leaves(N, 5200, 34, False); a = np.asarray(im.convert('RGB')) / 255; h = np.asarray(hm.filter(ImageFilter.GaussianBlur(1.2))) / 255
save('haie', a, 3 * h, .62 + .2 * (1 - h), .4 + .6 * h, 2.2)
im, _ = leaves(512, 230, 74, True); im.save(f'{OUT}/feuilles.webp', quality=86, method=6)
