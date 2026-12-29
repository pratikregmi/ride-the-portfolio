"""Bakes the face texture of the rider on /ride/ from the portrait photo.

The photo shows the face from three quarters. This unwraps the side the camera
sees onto a cylinder around the head (angle across, height down) through the 468
measured points, mirrors it to the other side, takes the photo's own light out,
and fills the skin under the sunglasses, which are real 3D glasses on the rider.
Runs on this Mac only; nothing is uploaded.

    python tools/portrait/build_rider_face.py tools/portrait/input/photo.jpg \
        tools/portrait/input/landmarks.npz public/portrait/rider-face.webp src/ride/riderBeard.ts
"""
import sys
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy.interpolate import PchipInterpolator, RBFInterpolator
from scipy.ndimage import gaussian_filter

src, points, out, beard_ts = sys.argv[1:5]
photo = Image.open(src).convert('RGB')
rgb = np.asarray(photo).astype(np.float32)
W, H = 1024, 1024
SPAN = np.radians(110)       # the texture covers -110 to 110 degrees
TOP, BOTTOM = .09, -.11      # metres; both also in src/ride/riderGeometry.ts

# ---- from (angle, height) on the head to a pixel of the photo
d = np.load(points)
S, px, seen = d['S'], d['px'], d['seen']
A = np.c_[S, np.ones(len(S))]
flat = np.linalg.lstsq(A[seen], px[seen], rcond=None)[0]      # the camera, near enough
use = seen & (S[:, 0] <= 1e-6)
ang, hgt = np.arctan2(-S[use, 0], S[use, 2]), S[use, 1]
P, Q = [np.c_[ang * .08, hgt]], [px[use]]
# past the measured points (towards the ear, the hairline, under the jaw) follow the camera
more = [(a, y) for a in np.radians([0, 12, 24, 36, 48, 60, 72, 84, 96, 108]) for y in (.068, .08, .09, -.095, -.11)]
more += [(np.radians(a), y) for a in (92, 100, 108) for y in np.arange(-.08, .07, .015)]
for a, y in more:
    r = np.interp(np.degrees(a), [0, 80, 110], [.079, .0735, .074])
    P.append([[a * .08, y]])
    Q.append([np.array([-np.sin(a) * r, y, np.cos(a) * r, 1]) @ flat])
warp = RBFInterpolator(np.concatenate(P), np.concatenate(Q), neighbors=50, smoothing=1e-7)
a1 = np.abs((np.arange(W) + .5) / W * 2 - 1) * SPAN
y1 = TOP + (np.arange(H) + .5) / H * (BOTTOM - TOP)
half = W // 2
ga, gy = np.meshgrid(a1[half:], y1)
uv = warp(np.c_[ga.ravel() * .08, gy.ravel()]).reshape(H, half, 2).astype(np.float32)

# ---- take the sunglasses off: they and everything dark outside the beard are not skin
mask = Image.new('L', photo.size, 255)
ImageDraw.Draw(mask).polygon([(292, 480), (292, 460), (372, 426), (392, 414), (440, 411), (462, 421), (500, 409), (542, 412), (545, 482), (505, 486), (484, 472), (466, 443), (454, 444), (450, 480), (430, 490), (390, 489), (372, 454), (330, 468)], fill=0)
mask = mask.filter(ImageFilter.MinFilter(9))
def pick(img):
    return cv2.remap(img, uv[..., 0], uv[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
tex = np.clip(pick(rgb), 0, 255)
free = np.clip(pick(np.asarray(mask).astype(np.float32)), 0, 255) / 255
def ramp(v, a, b):
    t = np.clip((v - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)
def blur(x, r):
    return gaussian_filter(x, (r, r) + (0,) * (x.ndim - 2), mode='nearest')
deg, lum = np.degrees(ga), tex @ [.3, .59, .11]
skin = np.median(rgb[485:560, 350:410].reshape(-1, 3), axis=0)
# moustache, lips, and the goatee without the shadow under the jaw
width = np.interp(-gy, [.02, .05, .056, .064, .076, .09], [38, 38, 12, 14, 21, 17])
zone = ramp(-gy, .021, .026) * ramp(gy, -.0935, -.088) * ramp(width - deg, -3, 3)
lips = zone * ramp(tex[..., 0] - tex[..., 1], 50, 78) * ramp(-np.abs(gy + .0435), -.0135, -.0085) * ramp(-deg, -23, -18)
dark = zone * ramp(-lum, -128, -84) * (1 - lips * .7)
# The shadow under the nose is not moustache: it parts in the middle, and thins out at the ends.
part = (1 - ramp(deg, 1.5, 7)) * ramp(gy, -.037, -.033)
ends = ramp(deg, 17, 24) * ramp(gy, -.056, -.050)
dark *= 1 - np.clip(.8 * part + .75 * ends, 0, 1)
# Between the lip and the goatee only soft stubble.
gap = ramp(-gy, .056, .060) * ramp(gy, -.076, -.070)
dark = dark * (1 - gap) + blur(dark, 9) * gap
nose = ramp(-deg, -17, -11) * ramp(gy, -.027, -.022) * ramp(-gy, -.002, .008)

# ---- plain skin: smooth, evenly lit, whole
ok = free * (1 - np.clip(blur(dark, 3) * 2.5, 0, 1)) * (1 - np.clip(blur(lips, 3) * 2.5, 0, 1)) * np.maximum(ramp(lum, 108, 135), nose)
ok *= ramp(tex[..., 0] - tex[..., 2], 8, 26)                  # nor the blue jacket and backdrop
ok *= 1 - ramp(-gy, .070, .080)  * ramp(deg, 14, 22)      # nor the shadow under the jaw
ok *= 1 - ramp(deg, 64, 76)                                   # the ear is 3D
def fill(r):
    return blur(tex * ok[..., None], r), blur(ok, r)[..., None]
acc, wt = np.zeros_like(tex), np.zeros(tex.shape[:2] + (1,))
for r in (5, 12, 30, 80, 200):
    c, k = fill(r)
    k = k + 1e-6
    take = (1 - np.clip(wt, 0, 1)) * np.clip(k * 1.6, 0, 1)
    acc, wt = acc + c / k * take, wt + take
soft = acc / np.maximum(wt, 1e-3)
wide = blur(soft, 60)
even = soft * (skin / np.maximum(wide, 1)) ** .85
fine = np.clip(tex - blur(tex, 4), -16, 12) * ok[..., None]   # moles and pores stay
base = even + fine * .8
# Warmth in the cheeks, nose and chin, as living skin has.
flush = .5 * np.exp(-((deg - 38) / 17) ** 2 - ((gy + .012) / .02) ** 2) + .5 * np.exp(-(deg / 11) ** 2 - ((gy + .013) / .012) ** 2)
base = base * (1 - flush[..., None] * np.array([.0, .06, .07]))

# ---- beard and lips from the photo
light = (skin @ [.3, .59, .11] / np.maximum(wide @ [.3, .59, .11], 1))[..., None]
mouth = np.clip(tex * light ** .6 * 1.04, 0, 255)
grey = (mouth @ [.3, .59, .11])[..., None]
mouth = grey + (mouth - grey) * np.array([.8, .86, 1.])
hair = np.clip(blur(dark, 2.5), 0, 1)[..., None]
stubble = np.clip(tex, 0, 255) @ [.3, .59, .11]
base = base * (1 - hair * .86) + (stubble[..., None] * np.array([.62, .57, .56])) * hair * .86

# The lips, along their measured edges: his own colours, evened out, because the photo's highlights
# and shadows would stay put while the light on the 3D lips moves.
def edge(ids):
    q = np.array(sorted((np.degrees(np.arctan2(abs(S[i, 0]), S[i, 2])), S[i, 1]) for i in ids))
    return PchipInterpolator(q[:, 0], q[:, 1], extrapolate=False)
corner = np.degrees(np.arctan2(abs(S[61, 0]), S[61, 2]))
at = np.clip(deg, 0, corner)
top, low = edge((0, 37, 39, 40, 185, 61))(at), edge((17, 84, 181, 91, 146, 61))(at)
low -= .0014 * np.sqrt(1 - (at / corner) ** 2)      # as in measure_rider_head.py
line = (edge((13, 82, 81, 80, 191, 61))(at) + edge((14, 87, 178, 88, 95, 61))(at)) / 2
sure = lips > .9
tone = [np.median(mouth[sure & part], axis=0) for part in (gy > line + .0015, gy < line - .0015)]
print('lips', *(t.round() for t in tone))
rng = np.random.default_rng(8)
crease = gaussian_filter(rng.normal(0, 1, (H, half)), (16, 1.5))
crease /= crease.std()
under = ramp(line - gy, -.0004, .0004)[..., None]
lip = tone[0] * (1 - under) + tone[1] * under
# Deeper towards the line between them, softer towards the skin.
deep = np.exp(-((gy - line) / .0024) ** 2)
lip = lip * (1 - .1 * deep[..., None]) * (1 + .028 * crease[..., None])
lip = lip * (1 - .1 * ramp(deg, 8, corner)[..., None])
# A man's lips: the red fades into the skin at the lower edge and the corners.
bare = .16 + .5 * ramp(low + .0022 - gy, 0, .0026) + .4 * ramp(deg, 12.5, corner) * ramp(line - gy, 0, .001)
lip = lip + (base - lip) * np.clip(bare, 0, .75)[..., None]
inside = ramp(top - gy, -.0005, .0009) * ramp(gy - low, -.0006, .0012) * ramp(corner - deg, -.4, 1.2)
k = (blur(inside, 1.2) * .94)[..., None]
base = base * (1 - k) + lip * k
seam = np.exp(-((gy - line) / .00042) ** 2) * ramp(corner + 1 - deg, 0, 3)
base = base * (1 - seam[..., None] * np.array([.5, .6, .58]))
holes = nose * ramp(-lum, -120, -70)                          # nostrils
base = base * (1 - holes[..., None] * np.array([.55, .66, .68]))

# ---- eyebrows, mostly behind the glasses, along the measured line
rng = np.random.default_rng(4)
def band(ids_top, ids_low):
    t = np.array([[np.degrees(np.arctan2(abs(S[i, 0]), S[i, 2])), S[i, 1]] for i in ids_top])
    l = np.array([[np.degrees(np.arctan2(abs(S[i, 0]), S[i, 2])), S[i, 1]] for i in ids_low])
    t, l = t[np.argsort(t[:, 0])], l[np.argsort(l[:, 0])]
    hi, lo = np.interp(deg, t[:, 0], t[:, 1]), np.interp(deg, l[:, 0], l[:, 1])
    return ramp(gy, lo - .001, lo + .0015) * ramp(-gy, -hi - .0008, -hi + .0018) * ramp(deg, t[0, 0] - 1, t[0, 0] + 5) * ramp(-deg, -t[-1, 0] - 1, -t[-1, 0] + 7)
grain = gaussian_filter(rng.normal(0, 1, (H, half)), (1.2, 5))
grain /= grain.std()
brow = band((70, 63, 105, 66, 107), (46, 53, 52, 65, 55)) * np.clip(.72 + .2 * grain, 0, 1)
base = base * (1 - brow[..., None] * .8) + np.array([34., 27, 26]) * brow[..., None] * .8

# ---- the short sides of the hair fade into the skin in front of the ear
grain = gaussian_filter(rng.normal(0, 1, (H, half)), (4, 1.4))
grain /= grain.std()
fade = ramp(deg, 60, 72) * ramp(-deg, -100, -90) * ramp(gy, -.004, .05) * np.clip(.62 + .15 * grain, 0, .9)
base = base * (1 - fade[..., None]) + np.array([36., 30, 31]) * fade[..., None]
base = np.clip(base, 0, 255)
img = Image.fromarray(np.concatenate([base[:, ::-1], base], 1).astype(np.uint8))
img.filter(ImageFilter.UnsharpMask(2.2, 60, 3)).save(out, quality=92, method=6)

# ---- where the beard grows, for the separate hairs in 3D
ya, aa = np.arange(-.022, -.0941, -.001), np.arange(0, 36)
g = np.clip(blur(dark, 3) * 1.15, 0, 1) * (1 - np.clip(blur(inside, 3) * 2, 0, 1))
rows = [''.join(str(int(round(g[int((TOP - y) / (TOP - BOTTOM) * H), min(half - 1, int(a / 110 * half))] * 9))) for a in aa) for y in ya]
body = '\n'.join(f"  '{r}'," for r in rows)
open(beard_ts, 'w').write(f'''/**
 * Where Pratik's beard grows, read from his photo by
 * tools/portrait/build_rider_face.py. One row per millimetre down from
 * BEARD_TOP, one digit per degree from straight ahead; 9 is thickest.
 */
export const BEARD_TOP = -0.022
export const BEARD_ROWS = [
{body}
]
''')
print('skin', skin)
