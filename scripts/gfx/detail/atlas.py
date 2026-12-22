# Decal atlas of the battle damage and street life (src/world/hddetail.js): shell craters showing the brickwork, bullet
# bursts, soot, cracks, torn posters, water streaks, graffiti, oil. 100 % procedural (numpy + Pillow), original.
# usage: python3 atlas.py outdir   -> detail_col.webp (colour + alpha), detail_nor.webp (OpenGL normals)
# Layout (px, 2048 x 1024) is mirrored in RECT of src/world/hddetail.js.
import sys, os, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
OUT = sys.argv[1]; R = np.random.default_rng(7); W, H = 2048, 1024
col = np.zeros((H, W, 3), np.float32); alp = np.zeros((H, W), np.float32); hei = np.zeros((H, W), np.float32)

def noise(n, m, cell, octaves=5):
    out = np.zeros((n, m), np.float32); amp, tot = 1.0, 0.0
    for o in range(octaves):
        c = max(2, int(cell / 2 ** o)); g = R.random((n // c + 3, m // c + 3)).astype(np.float32)
        im = Image.fromarray(g).resize(((m // c + 3) * c, (n // c + 3) * c), Image.BICUBIC)
        oy, ox = R.integers(0, c, 2); out += amp * np.asarray(im)[oy:oy + n, ox:ox + m]; tot += amp; amp *= 0.55
    return out / tot
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, r):                                                    # separable box blur (Pillow has none for floats)
    for ax in (0, 1):
        p = np.pad(a, [(r + 1, r) if i == ax else (0, 0) for i in (0, 1)], mode='edge').cumsum(ax, dtype=np.float64)
        a = ((np.take(p, range(2 * r + 1, p.shape[ax]), ax) - np.take(p, range(0, p.shape[ax] - 2 * r - 1), ax)) / (2 * r + 1)).astype(np.float32)
    return a
def put(x, y, c, a, h=None):
    n, m = a.shape; col[y:y + n, x:x + m] = c; alp[y:y + n, x:x + m] = a
    if h is not None: hei[y:y + n, x:x + m] = h
def grid(n, m): y, x = np.mgrid[0:n, 0:m].astype(np.float32); return (x / m * 2 - 1), (y / n * 2 - 1)

def bricks(n):
    y, x = np.mgrid[0:n, 0:n].astype(np.float32); bh, bw = 34, 100; row = np.floor(y / bh); xx = x + (row % 2) * bw / 2
    c = np.floor(xx / bw); fx, fy = xx % bw, y % bh; w = noise(n, n, 40) * 5
    d = np.minimum(np.minimum(fx, bw - fx), np.minimum(fy, bh - fy)); b = ss(1 + w * 1.3, 5 + w * 1.3, d)
    t = np.sin(row * 12.9 + c * 78.2) * 43758.5; t = t - np.floor(t); nn = noise(n, n, 60)
    n3 = noise(n, n, 14)                       # weathered: broken arrises, lime dust over the faces
    br = np.stack([0.42 + 0.14 * t, 0.27 + 0.11 * t, 0.20 + 0.09 * t], -1) * (0.45 + 0.7 * nn + 0.45 * n3)[..., None]
    lime = (ss(0.5, 0.75, noise(n, n, 48)) * 0.55)[..., None]; br = br * (1 - lime) + np.array([0.60, 0.55, 0.46]) * lime
    mo = np.array([0.56, 0.52, 0.45]) * (0.75 + 0.4 * nn)[..., None]
    return mo * (1 - b[..., None]) + br * b[..., None], b, nn

def crater(ox, oy, r0, seed_cell):
    n = 512; x, y = grid(n, n); a = np.arctan2(y, x); r = np.hypot(x, y)
    e = noise(n, n, seed_cell) - 0.5; e2 = noise(n, n, 40) - 0.5
    f = r + e * 0.95 + e2 * 0.16                                  # ragged distance field: < r0 = plaster gone
    hole = ss(r0 + 0.012, r0 - 0.012, f); rim = ss(r0 + 0.10, r0, f) * (1 - hole)
    c, b, nn = bricks(n); deep = ss(r0, r0 * 0.25, f)
    plaster = np.array([0.56, 0.51, 0.43]) * (0.8 + 0.35 * nn)[..., None]
    up = np.roll(hole, 7, 0); shadow = np.clip(hole - up, 0, 1)     # plaster lip casts a thin shadow on its upper edge
    k = c * (1 - 0.42 * deep)[..., None] * (1 - 0.65 * blur(shadow, 2))[..., None]
    k = k * hole[..., None] + plaster * (1 - hole[..., None])
    dust = ss(0.95, 0.35, r + e * 0.5) * 0.16 * (1 - hole) * (0.5 + noise(n, n, 24)) # pale burst dust around
    al = np.clip(hole + rim * 0.95 + dust, 0, 1) * ss(1.0, 0.86, np.maximum(abs(x), abs(y)))
    put(ox, oy, k, al, -hole * 9 + b * 2.2 * hole - deep * 5 + rim * 2 * e2 * 4 + noise(n, n, 10) * 1.6 * hole)
crater(0, 0, 0.42, 190); crater(512, 0, 0.36, 110)

def burst(ox, oy, pts):
    n = 512; y, x = np.mgrid[0:n, 0:n].astype(np.float32); c = np.ones((n, n, 3), np.float32) * [0.70, 0.65, 0.56]; al = np.zeros((n, n), np.float32); h = np.zeros((n, n), np.float32)
    nn = noise(n, n, 18); w = noise(n, n, 26) - 0.5
    for px, py, s in pts:
        d = np.hypot(x - px, y - py) + w * s * 1.5
        chip = ss(s + 1.2, s - 1.2, d); core = ss(s * 0.42, s * 0.2, d); halo = ss(s * 2.6, s * 0.8, d) * 0.28
        al = np.maximum(al, np.maximum(chip, halo)); k = np.array([0.62, 0.55, 0.45]) * (0.75 + 0.5 * nn)[..., None]
        c = c * (1 - chip[..., None]) + k * chip[..., None]; c = c * (1 - core[..., None] * 0.86)
        h -= chip * 3.5 + core * 7
    put(ox, oy, c, al * (0.85 + 0.15 * nn), h)
burst(1024, 0, [(256 + R.normal(0, 95), 256 + R.normal(0, 90), R.uniform(7, 17)) for _ in range(34)])
burst(1536, 0, [(40 + i * 27 + R.normal(0, 9), 330 - i * 9 + R.normal(0, 26), R.uniform(7, 15)) for i in range(17)])

# soot / scorch
x, y = grid(512, 512); n1 = noise(512, 512, 170); n2 = noise(512, 512, 40); r = np.hypot(x, y) + (n1 - 0.5) * 0.7
put(0, 512, np.ones((512, 512, 3)) * [0.055, 0.05, 0.045] * (0.7 + 0.8 * n2)[..., None], ss(0.85, 0.1, r) * (0.55 + 0.6 * n2) * 0.92 * ss(1, 0.8, np.maximum(abs(x), abs(y))))
# crack network: random walks
im = Image.new('L', (1024, 1024)); d = ImageDraw.Draw(im)
def walk(px, py, a, w, L):
    while L > 0 and w > 0.8:
        s = R.uniform(10, 26); a += R.normal(0, 0.38); q = (px + np.cos(a) * s, py + np.sin(a) * s); d.line([(px, py), q], fill=255, width=max(1, int(w))); px, py = q; L -= s; w *= 0.985
        if R.random() < 0.13: walk(px, py, a + R.choice([-1, 1]) * R.uniform(0.5, 1.1), w * 0.65, L * 0.5)
for a in (0.4, 1.9, 3.4, 5.0): walk(512 + R.normal(0, 20), 512, a, 7, 470)
cr = np.asarray(im.resize((512, 512), Image.LANCZOS)).astype(np.float32) / 255; put(512, 512, np.ones((512, 512, 3)) * [0.13, 0.115, 0.1], cr * 0.92, -blur(cr, 1) * 5)

# posters (fictional), sun-bleached and torn
F = '/usr/share/fonts/truetype/dejavu/'; fb = F + 'DejaVuSans-Bold.ttf'; fs = F + 'DejaVuSerif-Bold.ttf' if os.path.exists(F + 'DejaVuSerif-Bold.ttf') else fb
def poster(ox, oy, bg, fg, lines, art):
    im = Image.new('RGB', (732, 1024), bg); d = ImageDraw.Draw(im); w, h = im.size
    art(d, w, h, fg)
    for t, yy, sz, f in lines:
        ft = ImageFont.truetype(f, sz)
        while d.textlength(t, font=ft) > w * 0.86: sz -= 4; ft = ImageFont.truetype(f, sz)
        d.text((w / 2, yy * h), t, font=ft, fill=fg, anchor='mm')
    a = np.asarray(im.resize((180, 252), Image.LANCZOS)).astype(np.float32) / 255; n, m = a.shape[:2]; X, Y = grid(n, m)
    N = noise(n, m, 70); N2 = noise(n, m, 12); a = a * (0.72 + 0.4 * N[..., None]) * 0.9 + np.array([0.09, 0.08, 0.05])
    fold = np.exp(-((X - 0.02) * 60) ** 2) + np.exp(-((Y + 0.05) * 80) ** 2); a = a * (1 - 0.16 * fold[..., None])
    e = np.maximum(abs(X), abs(Y)) + (N - 0.5) * 0.35 + (N2 - 0.5) * 0.06; al = ss(0.985, 0.965, e) * ss(0.99, 0.975, np.maximum(abs(X), abs(Y)))
    tear = ss(0.70, 0.72, noise(n, m, 90)); a = a * (1 - tear[..., None]) + np.array([0.80, 0.77, 0.69]) * tear[..., None]
    A = np.zeros((256, 256), np.float32); C = np.ones((256, 256, 3), np.float32) * 0.7; A[2:254, 38:218] = al; C[2:254, 38:218] = a; put(ox, oy, C, A, None)
def sea(d, w, h, f): [d.arc([k * w / 5 - w / 5, h * 0.52 + 26 * j, k * w / 5 + w / 9, h * 0.52 + 70 + 26 * j], 0, 180, fill=f, width=9) for k in range(8) for j in range(4)]; d.polygon([(w * .3, h * .5), (w * .55, h * .5), (w * .55, h * .27)], fill=f)
def stripes(d, w, h, f): [d.polygon([(w / 2, h * 0.3), (w / 2 + np.cos(t) * 700, h * .3 + np.sin(t) * 700), (w / 2 + np.cos(t + .16) * 700, h * .3 + np.sin(t + .16) * 700)], fill=(224, 176, 74)) for t in np.arange(0, 6.28, .32)]
def frame(d, w, h, f): d.rectangle([14, 14, w - 14, h - 14], outline=f, width=8)
def cup(d, w, h, f): d.rectangle([w * .3, h * .42, w * .62, h * .6], fill=f); d.arc([w * .55, h * .44, w * .76, h * .56], 270, 90, fill=f, width=14); d.line([w * .22, h * .63, w * .72, h * .63], fill=f, width=12)
poster(1024, 512, (40, 92, 120), (238, 226, 196), [('FÊTE', .1, 90, fb), ('DE LA MER', .19, 60, fb), ('PORT-CASSIS', .84, 44, fb), ('15 AOÛT', .92, 40, fb)], sea)
poster(1280, 512, (176, 44, 34), (246, 232, 200), [('CIRQUE', .3, 100, fs), ('AZARO', .42, 100, fs), ('Place Ronde', .88, 40, fs)], stripes)
poster(1024, 768, (226, 216, 188), (28, 26, 24), [('AVIS', .12, 100, fs), ('À LA POPULATION', .22, 40, fs), ('COUVRE-FEU', .42, 56, fb), ('20 H — 6 H', .53, 50, fb), ('Évacuation', .7, 38, fs), ('par le port', .76, 38, fs), ('La Mairie', .9, 32, fs)], frame)
poster(1280, 768, (214, 158, 62), (58, 30, 18), [('CAFÉ', .14, 110, fs), ('DU PORT', .27, 60, fs), ('depuis 1962', .8, 40, fs)], cup)

# vertical water / rust streaks (from the top edge)
n, m = 512, 256; X, Y = grid(n, m); s1 = np.asarray(Image.fromarray(R.random((3, 40)).astype(np.float32)).resize((m, n), Image.BICUBIC)); ln = np.asarray(Image.fromarray(R.random((1, 24)).astype(np.float32)).resize((m, n), Image.BICUBIC))
k = ss(0.42, 0.8, s1) * ss(ln * 1.8 - 0.75, ln * 1.8 - 1.4, Y) * ss(1, .75, abs(X)) * ss(-1, -.97, Y); put(1536, 512, np.ones((n, m, 3)) * [0.17, 0.125, 0.085], k * (0.45 + 0.4 * noise(n, m, 30)))
# graffiti
im = Image.new('L', (1024, 1024)); d = ImageDraw.Draw(im); fo = ImageFont.truetype(fb, 230)
d.text((512, 330), 'PORT', font=fo, fill=255, anchor='mm'); d.text((512, 600), 'LIBRE', font=fo, fill=255, anchor='mm'); d.line([(90, 770), (560, 745), (940, 790)], fill=255, width=30)
im = im.rotate(5, Image.BICUBIC); g = np.asarray(im.filter(ImageFilter.GaussianBlur(5)).resize((256, 256), Image.LANCZOS)).astype(np.float32) / 255
for px in (60, 104, 170, 205):  # drips
    L = R.integers(20, 60); y0 = 168; g[y0:y0 + L, px:px + 2] = np.maximum(g[y0:y0 + L, px:px + 2], np.linspace(.8, .2, L)[:, None])
put(1792, 512, np.ones((256, 256, 3)) * [0.42, 0.05, 0.04], g * (0.62 + 0.4 * noise(256, 256, 14)))
# oil / damp stain
X, Y = grid(256, 256); r = np.hypot(X, Y) + (noise(256, 256, 90) - .5) * .8; put(1792, 768, np.ones((256, 256, 3)) * [0.05, 0.045, 0.04], ss(.72, .45, r) * .62 * ss(1, .85, np.maximum(abs(X), abs(Y))))

# colour bleeds under the transparent pixels (no dark fringes in the mip maps)
wgt = np.clip(alp, 0, 1)[..., None]; bl = np.stack([blur(col[..., i] * wgt[..., 0], 12) for i in range(3)], -1) / np.maximum(blur(wgt[..., 0], 12)[..., None], 1e-3)
c = np.where(wgt > 0.02, col, bl); rgba = (np.clip(np.concatenate([c, wgt], -1), 0, 1) * 255).astype(np.uint8)
hb = blur(hei, 1); gy, gx = np.gradient(hb); nx, ny, nz = -gx * .55, gy * .55, np.ones_like(gx); l = np.sqrt(nx * nx + ny * ny + 1)
nor = (np.stack([nx / l, ny / l, nz / l], -1) * .5 + .5) * 255
os.makedirs(OUT, exist_ok=True); Image.fromarray(rgba).save(OUT + '/detail_col.webp', quality=86, method=6, exact=True); Image.fromarray(nor.astype(np.uint8)).save(OUT + '/detail_nor.webp', quality=88, method=6)
print({f: os.path.getsize(OUT + '/' + f) // 1024 for f in os.listdir(OUT) if f.startswith('detail_') and f.endswith('.webp')})
