"""Bakes the face texture of the rider on /ride/ from the portrait photo.

The photo shows the face from three quarters. This unwraps the side the camera
sees onto a cylinder around the head (angle across, height down), mirrors it to
the other side, and fills the skin under the sunglasses, which are real 3D
glasses on the rider. Runs on this Mac only; nothing is uploaded.

    python tools/portrait/build_rider_face.py public/portrait/pratik-color.webp public/portrait/rider-face.webp
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src, out = sys.argv[1:3]
photo = Image.open(src).convert('RGB')

# (angle from straight ahead in degrees, height on the head in metres) -> photo pixel.
# The heights and angles match the sculpted head in src/ride/riderGeometry.ts.
MARKS = [
    (0, .080, 445, 377), (0, .060, 452, 402), (0, .026, 460, 437), (0, -.010, 474, 482), (0, -.024, 470, 503),
    (0, -.034, 470, 515), (0, -.043, 470, 527), (0, -.060, 474, 549), (0, -.082, 474, 580), (0, -.103, 468, 603),
    (24, .017, 416, 452), (42, .020, 380, 441), (24, -.010, 408, 484), (11, -.016, 443, 490), (25, -.050, 425, 533),
    (19, -.045, 437, 530), (50, -.022, 370, 500), (68, .012, 338, 460), (84, -.012, 322, 500), (84, -.040, 330, 543),
    (78, -.066, 346, 575), (45, -.090, 400, 598), (25, -.100, 435, 603), (60, .056, 352, 400), (45, .070, 372, 382),
]
W, H = 512, 512
SPAN = np.radians(110)       # the texture covers -110 to 110 degrees
TOP, BOTTOM = .11, -.15      # metres

# ---- take the sunglasses off the texture: diffuse the skin around them inwards
glasses = Image.new('L', photo.size, 0)
d = ImageDraw.Draw(glasses)
d.polygon([(292, 478), (292, 462), (372, 428), (392, 416), (440, 413), (462, 423), (500, 411), (542, 414), (545, 480), (505, 484), (484, 470), (466, 441), (454, 442), (448, 478), (430, 488), (392, 487), (374, 452), (330, 466)], fill=255)
hole = np.asarray(glasses) > 0
rgb = np.asarray(photo).astype(np.float32)
x0, x1, y0, y1 = 280, 560, 380, 520
crop, h = rgb[y0:y1, x0:x1].copy(), hole[y0:y1, x0:x1]
crop[:, 505 - x0:] = crop[:, 440 - x0:441 - x0]   # the backdrop is not skin
skin = np.median(rgb[485:560, 350:410].reshape(-1, 3), axis=0)
crop[h] = skin
for _ in range(4000):
    avg = (np.roll(crop, 1, 0) + np.roll(crop, -1, 0) + np.roll(crop, 1, 1) + np.roll(crop, -1, 1)) / 4
    crop[h] = avg[h]
rgb[y0:y1, x0:505] = crop[:, :505 - x0]

# ---- thin-plate spline from (angle, height) to the photo
m = np.array(MARKS, float)
P = np.c_[np.radians(m[:, 0]), m[:, 1] * 10]
Q = m[:, 2:]
def kernel(a, b):
    r2 = ((a[:, None] - b[None]) ** 2).sum(-1)
    return r2 * np.log(r2 + 1e-12)
n = len(P)
A = np.zeros((n + 3, n + 3))
A[:n, :n] = kernel(P, P) + np.eye(n) * 2e-3
A[:n, n:] = np.c_[np.ones(n), P]
A[n:, :n] = A[:n, n:].T
coef = np.linalg.solve(A, np.r_[Q, np.zeros((3, 2))])
ang = np.abs((np.arange(W) + .5) / W * 2 - 1) * SPAN
hgt = TOP + (np.arange(H) + .5) / H * (BOTTOM - TOP)
gx, gy = np.meshgrid(np.minimum(ang, np.radians(80)), np.clip(hgt, -.100, .082))
grid = np.c_[gx.ravel(), gy.ravel() * 10]
uv = kernel(grid, P) @ coef[:n] + np.c_[np.ones(len(grid)), grid] @ coef[n:]

x, y = np.clip(uv[:, 0], 0, 958), np.clip(uv[:, 1], 0, 1278)
xi, yi = x.astype(int), y.astype(int)
fx, fy = (x - xi)[:, None], (y - yi)[:, None]
tex = (rgb[yi, xi] * (1 - fx) + rgb[yi, xi + 1] * fx) * (1 - fy) + (rgb[yi + 1, xi] * (1 - fx) + rgb[yi + 1, xi + 1] * fx) * fy
tex = tex.reshape(H, W, 3)

# ---- plain skin where the photo has none: behind the ears and down the neck
A2, H2 = np.meshgrid(ang, hgt)
def ramp(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
k = np.maximum(ramp(A2, np.radians(66), np.radians(82)), ramp(-H2, .098, .112))[..., None]
tex = tex * (1 - k) + skin * (.86 - .1 * ramp(-H2, .1, .15))[..., None] * k

# ---- clean albedo: even light, smooth skin, crisp beard
def blur(x, r):
    pad = np.pad(x, ((r * 3, r * 3), (r * 3, r * 3)) + ((0, 0),) * (x.ndim - 2), mode='edge')
    t = np.arange(-r * 3, r * 3 + 1)
    g = np.exp(-(t / r) ** 2 / 2)
    g /= g.sum()
    for axis in (0, 1):
        pad = np.apply_along_axis(lambda v: np.convolve(v, g, mode='same'), axis, pad)
    return pad[r * 3:-r * 3, r * 3:-r * 3]
lum = tex @ [.3, .59, .11]
# Moustache, goatee and lips keep their detail; everything else is skin.
hair = ramp(-lum, -125, -85)
red = ramp(tex[..., 0] - tex[..., 1], 62, 84) * ramp(-np.abs(H2 + .043), -.02, -.013) * ramp(-A2, -np.radians(24), -np.radians(16))
keep = np.clip(blur(np.maximum(hair * (H2 < -.018) * (A2 < np.radians(40)), red), 2) * 1.6, 0, 1)
nose = ramp(-A2, -np.radians(20), -np.radians(12)) * ramp(H2, -.03, -.024) * ramp(-H2, -.006, .004)
keep = np.maximum(keep, nose * .8)[..., None]
# Smooth the skin without letting the beard bleed into it.
w = 1 - keep
soft = blur(tex * w, 7) / np.maximum(blur(w, 7), 1e-3)
wide = blur(tex * w, 34) / np.maximum(blur(w, 34), 1e-3)
even = soft * (skin / np.maximum(wide, 1)) ** .72
fine = tex - blur(tex, 3)                       # a little pore texture stays
calm = even + np.clip(fine, -7, 7) * .3
# The beard is lit evenly too, but not lightened.
beard = tex * (skin / np.maximum(wide, 1)) ** .3
# Beard hair is black: take the red of the skin between the hairs out of it.
dark = np.clip(blur(hair * (H2 < -.018) * (A2 < np.radians(40)), 2) * 1.5, 0, 1)[..., None] * (1 - red[..., None])
beard = beard * (1 - .85 * dark) + (beard @ [.3, .59, .11])[..., None] * np.array([.58, .56, .58]) * .85 * dark
out_tex = calm * (1 - keep) + beard * keep
# Plain skin where the photo only has shadow: under the jaw, and around the glasses.
jaw = ramp(-H2, .074, .092) * ramp(A2, np.radians(15), np.radians(21))
eyes = ramp(H2, -.012, .0) * ramp(-H2, -.05, -.036) * ramp(A2, np.radians(9), np.radians(15))
sides = ramp(A2, np.radians(56), np.radians(70))
plain = np.maximum(np.maximum(jaw, eyes * .85), sides)[..., None]
out_tex = out_tex * (1 - plain) + skin * np.array([.985, .975, .97]) * plain
# Warmth in the cheeks, nose and chin, as living skin has.
flush = np.exp(-((A2 - np.radians(38)) / np.radians(17)) ** 2 - ((H2 + .018) / .02) ** 2) * .5 + np.exp(-(A2 / np.radians(9)) ** 2 - ((H2 + .008) / .012) ** 2) * .5
out_tex = out_tex * (1 - flush[..., None] * np.array([.0, .07, .075]))
# The hairline fades out: the hair itself is 3D.
top = ramp(H2, .062, .072)[..., None]
out_tex = out_tex * (1 - top) + skin * np.array([.93, .9, .88]) * top
img = Image.fromarray(np.clip(out_tex, 0, 255).astype(np.uint8)).resize((1024, 1024), Image.LANCZOS)
img.filter(ImageFilter.UnsharpMask(2.2, 70, 3)).save(out, quality=90, method=6)
print('residual px', np.abs(kernel(P, P) @ coef[:n] + np.c_[np.ones(n), P] @ coef[n:] - Q).max().round(2), 'skin', skin)
