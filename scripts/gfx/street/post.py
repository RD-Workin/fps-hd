# Film look for the concept renders: slight desaturation and cool tint, rain streaks, vignette, grain.
# usage: python post.py in.png out.jpg [rain 0..1]
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFilter
src, out = sys.argv[1], sys.argv[2]; rain = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
im = Image.open(src).convert('RGB'); W, H = im.size; a = np.asarray(im).astype(np.float32) / 255
l = a @ np.array([0.2126, 0.7152, 0.0722]); a = a * 0.85 + l[..., None] * 0.15; a *= np.array([0.97, 1.0, 1.04])
rng = np.random.default_rng(3)
if rain > 0:
    lay = Image.new('L', (W, H), 0); d = ImageDraw.Draw(lay)
    for _ in range(int(2600 * rain * W / 1920)):
        x, y = rng.uniform(-100, W), rng.uniform(-100, H); L = rng.uniform(25, 110) * W / 1920; dx = L * 0.18
        d.line((x, y, x + dx, y + L), fill=int(rng.uniform(25, 85)), width=1)
    lay = lay.filter(ImageFilter.GaussianBlur(0.6)); r = np.asarray(lay).astype(np.float32)[..., None] / 255
    a = a + (np.array([0.8, 0.85, 0.9]) - a) * r * 0.9
yy, xx = np.mgrid[0:H, 0:W]; v = ((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2
a *= (1 - 0.22 * np.clip(v, 0, 1.6) ** 1.5)[..., None]
a += rng.normal(0, 0.012, a.shape)
Image.fromarray((np.clip(a, 0, 1) * 255).astype(np.uint8)).save(out, quality=92)
