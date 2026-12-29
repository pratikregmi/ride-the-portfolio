# Builds the /me/ page assets from the photo, the Vision person matte and
# the local depth map (Depth Anything V2 Small, run by depth.py). Nothing leaves the machine.
#
# Usage, from the portfolio folder (see README.md in this folder):
#   python tools/portrait/build_assets.py tools/portrait/input public/portrait [relief, default 0.55]
# Preview images for checking by eye go to tools/portrait/previews/.
#
# Outputs (in argv[2]):
#   pratik-color.webp  RGBA cutout, edge colours decontaminated
#   pratik-data.png    R depth, G head weight, B lens mask (upper half) or hand weight (lower half)
#   pratik-normal.jpg  R,G normal x,y (z is rebuilt in the shader), B soft matte for the rim light
#
# v3 (this file) keeps v2's colour, matte, normals and masks, and changes only the geometry so the
# face keeps its shape when the head turns: the head weight is exactly 1 over the whole head, chin
# and jaw included (the neck alone twists, below the chin); inside the head the depth is smoothed
# with a head-only blur and its relief pulled towards the head's typical depth, which removes the
# cliffs at the far cheek, the far lens and the ear that made features slide during a turn.
# Relief factor: argv[3] (default 0.55).
#
# v2 fixes the artefacts of v1: the head bulge (sqrt of an ellipse) had an infinite slope at its
# rim, which the normal map turned into a hard ring down the cheek and round the hair; the depth
# outside the silhouette now continues the edge instead of averaging the interior, so the mesh
# does not stretch into a wall when the camera moves; the head weight covers the whole jaw.
import os
import sys
import json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

d = sys.argv[1]  # photo.jpg, mask-person.png, depth-1022.npy, depth-728.npy
out = sys.argv[2]
previews = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'previews')
os.makedirs(previews, exist_ok=True)
photo = np.asarray(Image.open(f'{d}/photo.jpg').convert('RGB'), dtype=np.float32) / 255.0
H, W, _ = photo.shape
alpha = np.asarray(Image.open(f'{d}/mask-person.png').convert('L'), dtype=np.float32) / 255.0
disp = 0.6 * np.load(f'{d}/depth-1022.npy') + 0.4 * np.load(f'{d}/depth-728.npy')

yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def blur(a, r):
    # separable box blur x3, close to a Gaussian with sigma ~ r
    k = max(1, int(round(r * 1.2)))
    o = a.astype(np.float32)
    for _ in range(3):
        for axis in (0, 1):
            pad = [(0, 0)] * o.ndim
            pad[axis] = (k + 1, k)
            p = np.pad(o, pad, mode='edge')
            c = np.cumsum(p, axis=axis, dtype=np.float64)
            n = o.shape[axis]
            hi = np.take(c, np.arange(2 * k + 1, 2 * k + 1 + n), axis=axis)
            lo = np.take(c, np.arange(0, n), axis=axis)
            o = ((hi - lo) / (2 * k + 1)).astype(np.float32)
    return o


def polygon(pts, size=(W, H)):
    img = Image.new('L', size, 0)
    ImageDraw.Draw(img).polygon(pts, fill=255)
    return np.asarray(img, dtype=np.float32) / 255.0


def erode(mask, px):
    im = Image.fromarray((mask * 255).astype(np.uint8))
    return np.asarray(im.filter(ImageFilter.MinFilter(px)), dtype=np.float32) / 255.0 > 0.5


# 1. Matte clean-up: the chair and the lower corners come through as partial alpha.
low = smoothstep(820, 900, yy)
alpha_c = alpha * (1 - low) + smoothstep(0.45, 0.85, alpha) * low
alpha_c[alpha_c < 0.02] = 0

# 2. Edge colour decontamination: estimate the foreground colour from solid interior pixels.
solid = (alpha_c > 0.97).astype(np.float32)
num = np.stack([blur(photo[..., i] * solid, 5) for i in range(3)], -1)
den = blur(solid, 5)[..., None]
fg = np.where(den > 1e-3, num / np.maximum(den, 1e-3), photo)
edge = smoothstep(0.98, 0.6, alpha_c)[..., None]
ext = fg.copy()
have = den[..., 0] > 0.02
for r in (12, 30, 80, 200):
    bn = np.stack([blur(photo[..., i] * solid, r) for i in range(3)], -1)
    bw = blur(solid, r)[..., None]
    est = np.where(bw > 1e-4, bn / np.maximum(bw, 1e-4), 0)
    take = (~have) & (bw[..., 0] > 1e-3)
    ext = np.where(take[..., None], est, ext)
    have = have | take
color = photo * (1 - edge) + np.where(den > 0.02, fg, ext) * edge
rgba = np.dstack([np.clip(color, 0, 1), alpha_c])
Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA').save(
    f'{out}/pratik-color.webp', quality=90, method=6, alpha_quality=95)

# 3. Depth. Normalise on trusted interior pixels (the model blurs the silhouette into the
#    background), then grow the trusted values outward one pixel at a time, so the edge band and
#    the outside continue the nearest interior depth instead of stepping away from it.
m = alpha_c > 0.5
trust = erode(m.astype(np.float32), 11)
lo_v, hi_v = np.percentile(disp[trust], [0.5, 99.8])
dn = np.clip((disp - lo_v) / (hi_v - lo_v), 0, 1).astype(np.float32)
val = np.where(trust, dn, 0).astype(np.float32)
known = trust.astype(np.float32)


def shift(a, dy, dx):
    # move content by (dy, dx) with zeros coming in (no wrap-around)
    o = np.zeros_like(a)
    o[max(dy, 0):H + min(dy, 0), max(dx, 0):W + min(dx, 0)] = a[max(-dy, 0):H + min(-dy, 0), max(-dx, 0):W + min(-dx, 0)]
    return o


for it in range(80):
    s_ = np.zeros_like(val)
    c_ = np.zeros_like(val)
    vk = val * known
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            if dx or dy:
                s_ += shift(vk, dy, dx)
                c_ += shift(known, dy, dx)
    grow = (known == 0) & (c_ > 0)
    if not grow.any():
        break
    val = np.where(grow, s_ / np.maximum(c_, 1e-6), val)
    known = np.where(grow, 1.0, known)
# whatever is still unknown (far from the person) gets a coarse multi-scale fill
res = val.copy()
wsum = known.copy()
for r in (20, 60, 160):
    bn = blur(val * known, r)
    bw = blur(known, r)
    est = np.where(bw > 1e-4, bn / np.maximum(bw, 1e-4), 0)
    take = (wsum < 0.5) & (bw > 1e-3)
    res = np.where(take, est, res)
    wsum = np.where(take, 1.0, wsum)
# relax the filled region (trusted pixels fixed), so the extension is smooth, without the
# ridges where growth fronts meet; coarse passes first, then fine ones near the silhouette
for r, n in ((8, 6), (3, 10)):
    for _ in range(n):
        res = np.where(trust, res, blur(res, r))
for _ in range(60):
    p_ = np.pad(res, 1, mode='edge')
    res = np.where(trust, res, (p_[:-2, 1:-1] + p_[2:, 1:-1] + p_[1:-1, :-2] + p_[1:-1, 2:]) * 0.25)
depth = blur(res, 1.6)
C = 0.45
Z = 1.0 / (depth + C)
z_near, z_far = 1.0 / (1.0 + C), 1.0 / C
depth = (z_far - Z) / (z_far - z_near)

# 4. Head weight: the whole head (hair, ears, glasses, jaw, chin) turns as one; the neck twists
#    from the jaw down to the T-shirt collar; the jacket collars stay put.
head_poly = [
    (226, 432), (236, 384), (262, 350), (296, 324), (338, 306), (384, 296), (432, 298), (474, 308),
    (506, 328), (526, 358), (534, 396), (556, 420), (558, 470), (534, 486), (526, 512), (520, 548),
    (514, 584), (500, 612), (474, 626), (440, 624), (404, 612), (372, 596), (346, 616), (306, 616),
    (280, 596), (258, 560), (246, 522), (234, 480),
]
head_in = polygon(head_poly)
# Rigid: 1 up to the outline (the blur ramp's inner half saturates), so no part of the face lags.
rigid = np.clip(blur(head_in, 6) * 2.0, 0, 1)
# The neck twists below the chin: fully just under the goatee (y 616), not at all past the T-shirt
# neckline (y 670). Its sides follow the real edge of the neck skin against the jacket collar (read
# off the photo at 4x zoom), with a 12 px soft edge, so the collar never twists along with it.
yl = np.array([560, 580, 600, 620, 700], np.float32)
left = np.interp(yy, yl, np.array([325, 334, 347, 352, 352], np.float32))
right = np.interp(yy, yl, np.array([499, 499, 505, 505, 505], np.float32))
neck = smoothstep(left - 6, left + 6, xx) * smoothstep(right + 6, right - 6, xx) * smoothstep(670, 616, yy) * (yy > 560)
headw = blur(np.maximum(rigid, neck), 1.5)

# 5. Face relief. The model flattens faces a little: lift the fine relief (nose, lips, brow, chin)
#    inside the face, and give the skull a gentle roundness whose slope is zero at its rim.
face_poly = [
    (332, 402), (380, 386), (440, 378), (500, 388), (538, 420), (544, 466), (520, 486), (512, 540),
    (500, 590), (470, 614), (430, 612), (382, 590), (346, 560), (330, 520), (324, 460),
]
facem = blur(polygon(face_poly), 12)
depth_v2_pre_relief = depth.copy()
detail = depth - blur(depth, 18)
depth = depth + 0.55 * detail * facem
er = np.clip(1 - ((xx - 395) / 190.0) ** 2 - ((yy - 452) / 172.0) ** 2, 0, 1)
depth = depth + 0.03 * er * er * blur(polygon(head_poly), 10)
depth = np.clip(depth, 0, 1)
depth_light = depth  # the detailed relief still drives the lighting (normal map)

# 5b. Geometry of the head for a rigid turn. Blur inside the head only (normalised, so the jacket
#     and the filled background do not leak in), pull the relief towards the head's typical depth,
#     and keep the zero-slope roundness so the head is a rounded solid, not a card.
K = float(sys.argv[3]) if len(sys.argv) > 3 else 0.55
hmask = head_in * (alpha_c > 0.5)
base = depth_v2_pre_relief
ref = float(np.median(base[(hmask > 0.5) & (alpha_c > 0.9)]))
smooth = blur(base * hmask, 14) / np.maximum(blur(hmask, 14), 1e-4)
head_geo = ref + K * (smooth - ref) + 0.03 * er * er
soft_head = blur(head_in, 8)
depth = np.clip(base * (1 - soft_head) + head_geo * soft_head, 0, 1)

# 6. Lens mask: dark glass and frame inside the two lens boxes, closed and hole-filled.
lum = photo @ np.array([0.299, 0.587, 0.114], dtype=np.float32)


def hull(pts):
    pts = sorted(set(pts))

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower, upper = [], []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    return lower[:-1] + upper[:-1]


lens_img = Image.new('L', (W, H), 0)
ld = ImageDraw.Draw(lens_img)
for (y0, y1, x0, x1) in [(417, 486, 378, 455), (412, 480, 465, 539)]:
    sub = (lum[y0:y1, x0:x1] < 0.26).astype(np.uint8) * 255
    op = Image.fromarray(sub).filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))
    ys, xs = np.nonzero(np.asarray(op) > 127)
    ld.polygon(hull([(int(x) + x0, int(y) + y0) for x, y in zip(xs, ys)]), fill=255)
lens = blur(np.asarray(lens_img.filter(ImageFilter.MinFilter(3)), dtype=np.float32) / 255.0, 1.0)

# 7. Hands, for the web throw: each hand bends at the wrist (weight 0 at the cuff, 1 on the hand).
hand_l = polygon([(0, 1046), (42, 1050), (64, 1076), (82, 1122), (102, 1176), (120, 1222), (110, 1242),
                  (82, 1252), (62, 1280), (0, 1280)]) * smoothstep(1050, 1102, yy)
hand_r = polygon([(866, 1004), (900, 990), (960, 984), (960, 1212), (934, 1206), (904, 1196), (878, 1186),
                  (856, 1164), (852, 1100), (858, 1050)]) * smoothstep(988, 1034, yy)
hands = blur(np.maximum(hand_l, hand_r), 5)
blue = np.where(yy < H / 2, lens, hands)

# 8. Normal map from the smoothed depth, plus the soft matte for the rim light.
ds = blur(depth_light, 2.5)
scale = 2.2 * (W / 3.0)
gx = np.zeros_like(ds)
gy = np.zeros_like(ds)
gx[:, 1:-1] = (ds[:, 2:] - ds[:, :-2]) * 0.5
gy[1:-1, :] = (ds[:-2, :] - ds[2:, :]) * 0.5  # image y grows down, scene y grows up
nx, ny, nz = -gx * scale, -gy * scale, np.ones_like(ds)
inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz)
soft = blur(alpha_c, 3.0)
nrm = np.dstack([nx * inv * 0.5 + 0.5, ny * inv * 0.5 + 0.5, soft])
nimg = Image.fromarray((np.clip(nrm, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB').resize((W // 2, H // 2), Image.LANCZOS)
nimg.save(f'{out}/pratik-normal.jpg', quality=92, subsampling=0, optimize=True)

data = np.dstack([depth, headw, blue, np.ones_like(depth)])
Image.fromarray((np.clip(data, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGBA').resize((W // 2, H // 2), Image.LANCZOS).save(
    f'{out}/pratik-data.png', optimize=True)

# 9. Glow behind the silhouette: the matte blurred at two radii, small, for the aura layer.
glow = 0.4 * blur(alpha_c, 10) + 0.6 * blur(alpha_c, 28)
Image.fromarray((np.clip(glow, 0, 1) * 255 + 0.5).astype(np.uint8), 'L').resize((W // 8, H // 8), Image.LANCZOS).save(
    f'{out}/pratik-glow.png', optimize=True)

# previews for checking by eye
Image.fromarray((np.clip(np.dstack([depth, headw, blue]), 0, 1) * 255).astype(np.uint8), 'RGB').save(os.path.join(previews, 'preview-data.png'))
L = np.array([0.45, 0.5, 0.74])
L = L / np.linalg.norm(L)
shade = np.clip((nx * L[0] + ny * L[1] + nz * L[2]) * inv, 0, 1)
rel = np.dstack([shade] * 3) * np.where(m[..., None], 1.0, 0.35)
Image.fromarray((np.clip(rel, 0, 1) * 255).astype(np.uint8)).save(os.path.join(previews, 'preview-relief.png'))


def at(x, y):
    return round(float(depth[y, x]), 4)


print(json.dumps({
    'depth_range_person': [round(float(depth[m].min()), 3), round(float(depth[m].max()), 3)],
    'nose': at(492, 492), 'face': at(450, 500), 'ear': at(297, 505), 'head_centre': at(395, 450),
    'neck': at(425, 625), 'chest': at(470, 780), 'hand_l': at(70, 1140), 'hand_r': at(900, 1070),
    'wrist_l': at(24, 1062), 'wrist_r': at(924, 990), 'lens_px': int((lens > 0.5).sum()),
}))
