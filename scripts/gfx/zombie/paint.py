# Zombie skins, painted in object space: every pattern (rot, veins, wounds, blood, dirt, tears) is a function of the 3D point
# under the texel, so nothing breaks at the UV seams. Input: the avatar's own colour / normal / specular textures in one atlas.
import numpy as np, cv2
from scipy import ndimage

def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, k): return a + (b - a) * (k[..., None] if np.shape(a)[-1:] == (3,) or np.shape(b)[-1:] == (3,) else k)  # colours or scalars
def lum(c): return c @ np.array([.3, .59, .11], np.float32)
class Noise:  # value noise on a wrapped 64^3 lattice, sampled at (N, 3) points
    def __init__(s, seed): s.g = np.random.default_rng(seed).random((64, 64, 64)).astype(np.float32)
    def __call__(s, p, f):
        q = p * np.float32(f) if np.ndim(f) == 0 else p * np.asarray(f, np.float32)
        i = np.floor(q).astype(np.int32); t = q - i; t = t * t * (3 - 2 * t); i &= 63; j = (i + 1) & 63; g = s.g
        x0, y0, z0 = i.T; x1, y1, z1 = j.T; u, v, w = t.T
        a = g[x0, y0, z0] * (1 - u) + g[x1, y0, z0] * u; b = g[x0, y1, z0] * (1 - u) + g[x1, y1, z0] * u
        c = g[x0, y0, z1] * (1 - u) + g[x1, y0, z1] * u; d = g[x0, y1, z1] * (1 - u) + g[x1, y1, z1] * u
        return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w
    def fbm(s, p, f, o=4): 
        r = 0; a = .5; n = 0
        for k in range(o): r = r + a * s(p + k * 7.3, np.asarray(f) * 2 ** k); n += a; a *= .55
        return r / n
def ridge(n, w): return np.clip(1 - np.abs(n - .5) / w, 0, 1)  # thin lines where the noise crosses 0.5

def raster(tri_uv, attrs, W, H):
    """tri_uv (T,3,2) in texels, attrs (T,3,K): per-texel interpolated attributes and triangle id (-1 = empty)"""
    K = attrs.shape[2]; out = np.zeros((H, W, K), np.float32); tid = np.full((H, W), -1, np.int32); best = np.full((H, W), -9., np.float32)
    for t in range(len(tri_uv)):
        q = tri_uv[t]; x0, y0 = np.floor(q.min(0)).astype(int) - 2; x1, y1 = np.ceil(q.max(0)).astype(int) + 3
        x0, y0 = max(x0, 0), max(y0, 0); x1, y1 = min(x1, W), min(y1, H)
        if x1 <= x0 or y1 <= y0: continue
        (ax, ay), (bx, by), (cx, cy) = q; d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
        if abs(d) < 1e-6: continue
        X, Y = np.meshgrid(np.arange(x0, x1) + .5, np.arange(y0, y1) + .5)
        u = ((by - cy) * (X - cx) + (cx - bx) * (Y - cy)) / d; v = ((cy - ay) * (X - cx) + (ax - cx) * (Y - cy)) / d; w = 1 - u - v
        size = np.sqrt(abs(d)); m = np.minimum(np.minimum(u, v), w) * size  # ~ distance to the edge in texels (negative outside)
        s = (slice(y0, y1), slice(x0, x1)); ok = (m > -2.2) & (np.minimum(m, 0) > best[s])
        best[s][ok] = np.minimum(m, 0)[ok]; tid[s][ok] = t
        out[s][ok] = (u[..., None] * attrs[t, 0] + v[..., None] * attrs[t, 1] + w[..., None] * attrs[t, 2])[ok]
    return out, tid

PALE, GREEN, PURPLE, YELLOW, NECRO = [np.array(c, np.float32) for c in ((.54, .53, .46), (.37, .40, .31), (.33, .24, .27), (.50, .43, .29), (.13, .115, .095))]
FLESH, FLESH2, DEEP, BONE, FAT = [np.array(c, np.float32) for c in ((.43, .07, .05), (.62, .17, .12), (.10, .012, .012), (.80, .72, .54), (.70, .52, .30))]
WET, DRY, DIRT = [np.array(c, np.float32) for c in ((.30, .012, .012), (.20, .035, .025), (.21, .165, .11))]

# the drowned (T['sea']): waterlogged blue-grey skin, washed-out clothes, black blood, weed, barnacles, everything wet
S_PALE, S_BLUE, S_LILAC, S_MOSS, S_NECRO = [np.array(c, np.float32) for c in ((.66, .74, .72), (.40, .54, .57), (.40, .41, .52), (.36, .46, .34), (.11, .14, .15))]
WEED, WEED2, SHELL, SALT, TAR, TAR2 = [np.array(c, np.float32) for c in ((.035, .085, .03), (.13, .19, .045), (.56, .54, .46), (.55, .58, .56), (.035, .016, .018), (.12, .022, .022))]

def paint(T, A, col, nor, spc, P, N, tid, G):
    """T: type settings, A: anatomy (points in metres), P / N: position / normal maps, G: dict of per-texel region maps
    (head, hand, arm, leg, eye, mouth, alpha). Returns colour, normal, orm (R = eye glow, G = roughness, B = cloth tint mask)."""
    H, W = tid.shape; on = tid >= 0; idx = np.nonzero(on); p = P[idx]; n = N[idx]; c = col[idx].copy(); g = {k: v[idx] for k, v in G.items()}
    z = Noise(T['seed']); z2 = Noise(T['seed'] + 1); L = lum(c); x, y, h = p.T
    det = np.zeros_like(tid, np.float32); det[idx] = L; k = on.astype(np.float32); s = 24
    bl = cv2.GaussianBlur(det, (0, 0), s) / np.maximum(cv2.GaussianBlur(k, (0, 0), s), 1e-3); ratio = np.clip(L / np.maximum(bl[idx], .03), .25, 2.2)
    warp = np.stack([z.fbm(p + 3, 22, 3), z.fbm(p + 9, 22, 3), z.fbm(p + 17, 22, 3)], -1) - .5
    # ---- what is skin: colour test, only where the outfit leaves skin bare
    r_, g_, b_ = c.T; chroma = (r_ - b_) / np.maximum(r_, .02)
    sk = smooth(.2, .32, chroma) * smooth(.2, .32, r_) * (r_ > g_) * smooth(.75, .6, chroma)
    bare = np.clip(np.maximum(g['head'], T['skin'](x, y, h, g)), 0, 1)
    sk = np.where(g['hand'] > .5, 1, sk) if not T.get('gloves') else sk
    m = np.zeros_like(det); m[idx] = sk * bare; sk = np.clip(cv2.GaussianBlur(m, (0, 0), 2.2) / np.maximum(cv2.GaussianBlur(k, (0, 0), 2.2), 1e-3), 0, 1)[idx]; sk = smooth(.35, .65, sk)
    if T.get('blond'):  # fair hair has the colour of skin: told apart by its place on the head
        ey = (A['eyeL'] + A['eyeR']) / 2; w_ = (z.fbm(p + 191, 60, 3) - .5) * .02
        fair = np.maximum(smooth(.052, .060, h - ey[2] + w_ - .25 * np.maximum(np.abs(x) - .045, 0)), smooth(.095, .105, y - ey[1] + w_) * smooth(-.075, -.06, h - ey[2])) * g['head']; sk *= 1 - fair; c = mix(c, c * np.array([.42, .36, .30], np.float32), np.maximum(fair, g['alpha']))
    special = np.maximum(g['eye'], g['mouth']); sk *= 1 - special; hair = np.clip(g['head'] + g['alpha'], 0, 1) * (1 - sk) * (1 - special); cloth = (1 - sk) * (1 - hair) * (1 - special)
    gear = T['gear'](x, y, h, g) if T.get('gear') else 0 * x
    # ---- rotten skin
    a, b, e, f = z.fbm(p, 9, 4), z2.fbm(p + 5, 14, 4), z.fbm(p + 11, 32, 4), z2.fbm(p + 2, 6, 3)
    sea = T.get('sea', 0); pal = (S_PALE, S_BLUE, S_MOSS, S_LILAC, S_NECRO, TAR2, TAR) if sea else (PALE, GREEN, YELLOW, PURPLE, NECRO, WET, DRY); necro, wetc, dryc = pal[4:]
    skin = mix(pal[0], pal[1], smooth(.38, .62, a)); skin = mix(skin, pal[2], smooth(.52, .72, b) * .6); skin = mix(skin, pal[3], smooth(.5, .7, f) * .6)
    wr = ridge(z.fbm(p * [1, 1, 1.7] + warp * .02 + 13, 48, 3), .07); fine = z2.fbm(p + 15, 130, 3)
    skin = skin * (.80 + .40 * fine)[..., None] * (1 - .22 * wr)[..., None]; hgt = (.0014 * (e - .5) + .0007 * (fine - .5) - .00045 * wr) * (1 - .75 * cloth)
    pw = p + warp * .03; v1 = ridge(z.fbm(pw, 17, 2), .035) * smooth(.42, .6, z2(p, 7)); v2 = ridge(z2.fbm(pw + 4, 34, 2), .04) * smooth(.45, .65, z(p + 1, 11))
    vein = np.clip(v1 + .6 * v2, 0, 1) * smooth(-.2, .5, g['head'] + g['hand'] + g['arm'] + .3); skin = mix(skin, np.array([.20, .16, .22], np.float32), vein * .62); hgt += .0007 * v1
    pore = z(p, 420) * .5 + z2(p, 900) * .5; skin = skin * (.9 + .2 * pore)[..., None]
    sore = smooth(.69, .76, z.fbm(p + 21, 26, 3)); skin = mix(skin, FLESH * .75, sore * .85); hgt -= .0012 * sore
    nec = smooth(.63, .73, z2.fbm(p + 31, 12, 4)); skin = mix(skin, necro, nec * (.72 - .35 * g['head'])); hgt -= .0006 * nec
    tips = smooth(.05, .13, g['tip']) if 'tip' in g else 0 * x; skin = mix(skin, necro * .9, tips * .8)
    skin = skin * (.45 + .55 * ratio)[..., None]; rskin = .60 - .12 * a
    # ---- face: hollow eyes, dark lips
    face = g['head'] * smooth(.2, -.3, n[:, 1])
    eye = np.minimum(np.linalg.norm((p - A['eyeL']) * [1, .8, 1.15], axis=1), np.linalg.norm((p - A['eyeR']) * [1, .8, 1.15], axis=1))
    skin = mix(skin, np.array([.085, .045, .05], np.float32), smooth(.034, .015, eye + (e - .5) * .012) * .93 * face)
    skin = mix(skin, np.array([.26, .12, .13], np.float32), smooth(.045, .03, eye + (e - .5) * .02) * .45 * face)
    mo = A['mouth']; md = np.sqrt(((x - mo[0]) / .034) ** 2 + ((h - mo[2]) / T.get('gape', .021)) ** 2 + (np.maximum(y - mo[1] - .02, 0) / .03) ** 2)
    skin = mix(skin, np.array([.12, .03, .03], np.float32), smooth(1.35, .85, md + (e - .5) * .5) * .85 * face)
    if sea: skin = mix(skin, np.array([.13, .17, .24], np.float32), v1 * .55 * (1 - face * .4))  # dark veins under the pale skin
    # ---- hair: matted, greyish, bald patches
    hc = (c * .55 + lum(c)[..., None] * .22) * (.75 + .5 * b)[..., None]; bald = smooth(.56, .64, z.fbm(p + 41, 16, 3)) * T.get('bald', .8) * (1 - g['alpha']); hc = mix(hc, skin * .8, bald); hgt -= .001 * bald
    # ---- outfit: washed out, dirty, torn
    cc = mix(lum(c)[..., None] * np.ones(3, np.float32), c, np.full_like(x, T.get('sat', .72))) * T.get('dark', .74)
    dirt = np.clip(smooth(.44, .72, z.fbm(p + 51, 7, 5)) * .75 + smooth(.62, .05, h) * .6 * (.4 + b) + smooth(.6, .7, z2.fbm(p + 61, 30, 3)) * .4, 0, .92) * T.get('dirt', 1)
    cc = mix(cc, DIRT * (.55 + .6 * ratio)[..., None], np.clip(dirt * .8, 0, 1)); cc *= (.88 + .24 * e)[..., None]
    if sea:  # colours washed out by the sea, dark and soaked up to the shoulders, salt lines
        cc = mix(cc, lum(cc)[..., None] * np.array([.80, 1.02, 1.05], np.float32), np.full_like(x, .5)); salt = ridge(z.fbm(p * [1, 1, 2.2] + 201, 5, 4), .035) * smooth(.45, .62, z2(p + 203, 8)); cc = mix(cc, SALT * .8, salt * .45)
    fr = z.fbm(p + 71, 55, 3) - .5  # frayed borders
    tear = np.full_like(x, -1.)
    slit = ridge(z2.fbm((p + warp * .02) * [1, 1, .45] + 8, 9, 2), .05) * smooth(.52, .62, z(p + 81, 6)); tear = np.maximum(tear, slit - .45 + fr * .5)
    for q, r in T['holes']: tear = np.maximum(tear, (1 - np.linalg.norm((p - np.array(q)) * [1, .55, 1], axis=1) / r) + fr * .9)
    for fn in T.get('hems', []): tear = np.maximum(tear, fn(x, y, h, g) + fr * 1.1 + (z(p * [1, 1, .2], 60) - .5) * .7)
    # ---- wounds: torn cloth, raw edge, flesh, depth; ribs or teeth inside
    wd = np.full_like(x, 9.); rib = np.zeros_like(x); teeth = np.zeros_like(x)
    for w in T['wounds']:
        q = np.array(w['at'], np.float32); s3 = np.array(w.get('s', (1, 1, 1)), np.float32); dq = p - q; dd = np.linalg.norm(dq / s3, axis=1) / w['r'] + (z.fbm(p + 91, 38, 3) - .5) * .85
        if 'side' in w: dd = np.where(n @ np.array(w['side'], np.float32) < .1, 9, dd)
        wd = np.minimum(wd, dd)
        if w.get('ribs'): rib = np.maximum(rib, smooth(.45, .78, .5 + .5 * np.sin((dq[:, 2] + 2.2 * (dq[:, 0] + .03 * np.sign(q[0])) ** 2 - .12 * dq[:, 0] * np.sign(q[0])) * 2 * np.pi / .031)) * smooth(.78, .5, dd))
        if w.get('teeth'):
            t = dq[:, 1] / .0078; ft = t - np.floor(t) - .5; vz = h - (mo[2] + .002 + w.get('dz', 0)); gap = .0016
            th = smooth(.5, .36, np.abs(ft)) * smooth(gap * .6, gap, np.abs(vz)) * smooth(.0125, .0095, np.abs(vz)); teeth = np.maximum(teeth, th * smooth(.92, .7, dd))
    tear = np.maximum(tear, (1.12 - wd) * 1.4)
    hole = smooth(-.02, .05, tear) * cloth * (1 - gear); rim = smooth(-.22, -.02, tear) * (1 - hole) * cloth * (1 - gear)
    under = skin * (.62 + .38 * smooth(0, .5, tear))[..., None]  # shaded by the cloth edge
    cc = mix(cc, cc * .5 + .16, rim * .6); hgt += .0016 * cloth * (1 - hole) * smooth(-.6, 0, tear)
    out = skin * sk[..., None] + hc * hair[..., None] + mix(cc, under, hole) * cloth[..., None]; rough = rskin * sk + .78 * hair + (.93 * (1 - hole) + rskin * hole) * cloth
    body = np.clip(sk + hole * cloth + hair, 0, 1)  # where flesh can open
    fib = z.fbm(p * [1, 1, .25] + 101, 160, 3); meat = mix(FLESH, FLESH2, smooth(.45, .7, fib)); meat = mix(meat, FAT, smooth(.62, .72, z2.fbm(p + 111, 70, 2)) * .45); meat = mix(meat, DEEP, smooth(.62, .18, wd) * .85)
    meat = mix(meat, BONE * (.6 + .4 * e)[..., None], rib * .92); meat = mix(meat, BONE * np.array([.95, .88, .7], np.float32), teeth * .95)
    op = smooth(1.0, .86, wd) * body; edge = smooth(1.22, 1.0, wd) * (1 - op) * body
    out = mix(out, np.array([.24, .06, .06], np.float32), edge * .75); out = mix(out, meat, op)
    hgt += .0012 * edge - op * (.0045 * smooth(1, .3, wd) - .0011 * (fib - .5)) + .003 * rib + .0022 * teeth; rough = rough * (1 - op) + op * (.3 + .25 * rib + .1 * teeth)
    # ---- blood: soaked round the wounds, running down, from the mouth to the chest, spatter
    st = z(p * [1, 1, .035] + 7, 95) * .6 + z2(p * [1, 1, .06] + 3, 190) * .4; bn = z.fbm(p + 121, 26, 5)
    B = smooth(1.75, 1.05, wd + (bn - .5) * .9) * .95
    for w in T['wounds']:
        q = np.array(w['at']); hd = np.hypot(x - q[0], (y - q[1]) * .8) / (w['r'] * w.get('s', (1, 1, 1))[0]); dn = (q[2] - h) / w.get('run', .28)
        B = np.maximum(B, smooth(1.15, .6, hd + (bn - .5) * .6) * smooth(-.05, .05, dn) * smooth(.45, .75, st + .42 * (1 - dn)) * smooth(1.05, .6, dn))
    if T.get('bite', 1):
        dn = (mo[2] - h); front = smooth(.15, -.25, n[:, 1]); hd = np.abs(x - mo[0]) / (.034 + .10 * np.clip(dn, 0, .3) * T.get('bib', 1))
        B = np.maximum(B, T['bite'] * smooth(1.75, 1.05, md + (bn - .5) * 1.3) * face)
        B = np.maximum(B, T['bite'] * front * smooth(1.25, .7, hd + (bn - .5) * .9) * smooth(-.004, .01, dn) * smooth(.40, .62, st + .5 * (1 - dn / T.get('drool', .34))) * smooth(T.get('drool', .34), T.get('drool', .34) * .55, dn))
    rag = z.fbm(p + 143, 62, 4) - .5; B = np.maximum(B, smooth(.655, .69, z2.fbm(p + warp * .05 + 131, 12, 5) + .22 * rag) * T.get('splash', .8) * (1 - .75 * face))
    for q, fq, th in ((141, 95, .80), (147, 190, .79), (149, 330, .80)): B = np.maximum(B, smooth(th, th + .05, z(p + warp * .012 + q, fq) + .12 * rag) * smooth(.46, .6, z2(p + q, 7)) * .85)
    B = np.maximum(B, smooth(.42, .6, z.fbm(p + 151, 20, 4)) * smooth(.0, .5, g['hand']) * T.get('hands', .85)); B = np.clip(B, 0, 1) * (1 - special) * (1 - np.clip(rib + teeth, 0, 1) * .55 * op)
    fresh = smooth(.4, .62, z2.fbm(p + 161, 10, 3)); thick = smooth(.3, .7, z.fbm(p + 181, 44, 4)); bc = mix(dryc, wetc, fresh) * (.45 + .85 * thick)[..., None]; B = B * (.72 + .28 * thick)
    out = mix(out, bc * (.6 + .4 * np.clip(ratio, .5, 1.4))[..., None], B * .93); wet = B * fresh; rough = rough * (1 - B * .8) + B * .8 * (.62 - .36 * fresh); hgt += .0004 * wet
    if sea:  # weed hanging from the shoulders, the head and the waist; barnacles; a film of water over everything
        top = smooth(-.2, .7, n[:, 2]); strand = ridge(z(p * [1, 1, .05] + warp * .05 + 211, 42), .17) * smooth(.42, .58, z2(p * [1, 1, .16] + 213, 9)); clump = smooth(.56, .64, z.fbm(p + warp * .1 + 215, 10, 4) + .10 * top)
        weed = np.clip(strand * smooth(.44, .56, z.fbm(p * [1, 1, .4] + 217, 6, 3)) + clump * smooth(.35, .6, z(p * [1, 1, .1] + 219, 120)), 0, 1) * T.get('weed', 1) * (1 - special) * (1 - .8 * face) * (1 - op * .7)
        wc = mix(WEED, WEED2, z2.fbm(p * [1, 1, .2] + 221, 90, 2)) * (.6 + .8 * fine)[..., None]; out = mix(out, wc, weed * .95); rough = rough * (1 - weed) + .24 * weed; hgt += .0030 * weed
        slime = smooth(.50, .68, z.fbm(p + 223, 5, 4)) * (1 - special) * (1 - .6 * face); out = mix(out, out * np.array([.55, .80, .50], np.float32), slime * .7)
        q = p * 88; ci = np.floor(q); bd = np.full_like(x, 9.); rng = lambda c, k: np.modf(np.abs(np.sin(c @ np.array([12.9898, 78.233, 37.719]) + k * 4.13) * 43758.5453))[0]
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                for oz in (-1, 0, 1): cl = ci + [ox, oy, oz]; ce = cl + .2 + .6 * np.stack([rng(cl, 1), rng(cl, 2), rng(cl, 3)], -1); rr = .30 + .32 * rng(cl, 4); bd = np.minimum(bd, np.linalg.norm(q - ce, axis=1) / rr)
        shell = smooth(1.05, .85, bd) * smooth(.61, .66, z2.fbm(p + 231, 9, 3) + .03 * T.get('shells', 1)) * (1 - special) * (1 - .7 * face); hollow = smooth(.45, .25, bd)
        out = mix(out, mix(SHELL * (.65 + .5 * e)[..., None], np.array([.05, .05, .05], np.float32), hollow), shell); hgt += shell * (.0045 * smooth(1.05, .5, bd) - .004 * hollow); rough = rough * (1 - shell) + .75 * shell
        rough = rough - (.24 * cloth + .12 * sk + .3 * hair) * (1 - shell) * (.6 + .6 * z.fbm(p * [1, 1, .3] + 233, 18, 3)); out = out * (1 - .16 * cloth)[..., None]
    # ---- eyes: bloodshot, milky, glowing iris; mouth: stained teeth
    eu = G['eu'][idx]; er = np.hypot(eu[:, 0], eu[:, 1]); an = np.arctan2(eu[:, 1], eu[:, 0])
    ev = ridge(z(np.stack([np.cos(an) * 6, np.sin(an) * 6, er * 1.2], -1) + 20, 1.3), .07); sc = mix(np.full((len(x), 3), (.62, .55, .38), np.float32), np.array([.45, .05, .04], np.float32), np.clip(ev * .8 + smooth(1.6, 3, er) * .7, 0, 1))
    ir = mix(np.full((len(x), 3), (.98, .93, .74), np.float32), np.array([.72, .50, .16], np.float32), smooth(.5, 1, er)); ir = mix(ir, np.array([.42, .30, .12], np.float32), smooth(.26, .16, er)); ec = mix(ir, sc, smooth(.95, 1.12, er))
    if sea: ec = ec @ np.array([[.25, .35, .4], [.2, .9, .45], [.1, .1, .85]], np.float32)  # icy
    out = mix(out, ec, g['eye']); glow = g['eye'] * np.clip(smooth(1.25, .8, er) * (1 - .55 * smooth(.28, .18, er)) + .12, 0, 1); rough = rough * (1 - g['eye']) + .18 * g['eye']
    tl = lum(c); tooth = smooth(.36, .55, tl); mc = mix(c * [.55, .32, .3], np.array([.74, .62, .36], np.float32) * (.35 + .8 * tl)[..., None], tooth); mc = mix(mc, wetc * .8, smooth(.5, .62, z.fbm(p + 171, 90, 3)) * .8)
    out = mix(out, mc, g['mouth']); rough = rough * (1 - g['mouth']) + .3 * g['mouth']
    # ---- maps
    C = np.zeros((H, W, 3), np.float32); C[idx] = np.clip(out, .012, 1); O = np.zeros((H, W, 3), np.float32); O[..., 1] = .9
    tint = cloth * (1 - hole) * (1 - B) * (1 - dirt * .6) * (1 - gear); O[idx] = np.stack([glow, np.clip(rough, .16, .97), tint], -1)
    HM = np.zeros((H, W), np.float32); HM[idx] = hgt
    # the point spacing gives the size of a texel: slopes of the painted relief, added to the avatar's normal map
    far = lambda a, ax: np.linalg.norm(np.roll(a, -1, ax) - np.roll(a, 1, ax), axis=2) + 1e-6
    same = lambda ax: on & np.roll(on, 1, ax) & np.roll(on, -1, ax)
    dx = (np.roll(HM, -1, 1) - np.roll(HM, 1, 1)) / np.maximum(far(P, 1), 4e-4) * same(1); dy = (np.roll(HM, -1, 0) - np.roll(HM, 1, 0)) / np.maximum(far(P, 0), 4e-4) * same(0)
    bad = lambda a, ax: (far(P, ax) > .02); dx[bad(P, 1)] = 0; dy[bad(P, 0)] = 0
    k_ = np.clip(1.6, 0, 9); nn = nor * 2 - 1; nn[..., 0] -= np.clip(dx * k_, -1.6, 1.6); nn[..., 1] += np.clip(dy * k_, -1.6, 1.6); nn[..., 2] = np.maximum(nn[..., 2], .3); nn /= np.linalg.norm(nn, axis=2, keepdims=True)
    # bleed the borders (mip levels)
    i = ndimage.distance_transform_edt(~on, return_distances=False, return_indices=True); C = C[i[0], i[1]]; O = O[i[0], i[1]]; O[..., 0] *= on
    return C, nn * .5 + .5, O
