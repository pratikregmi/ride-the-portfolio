"""CPU copy of the portrait vertex shader: how much do face landmarks deform under a turn?

For each head turn and camera orbit, it moves 14 face landmarks the way the shader does,
removes the normal move, turn and scale (a 2D similarity fit) and reports what is left: the
change in the face's shape, in pixels, on a 1280x800 screen. Lower keeps the face truer.

Usage: python tools/portrait/check_face_shape.py [path/to/pratik-data.png]
(default: public/portrait/pratik-data.png). Keep the constants in step with portraitMaterial.ts,
rig.ts and PortraitScene.tsx if those change.
"""
import os, sys, math
import numpy as np
from PIL import Image

DEPTH_SCALE, PLANE, IMG, FOV = 2.2, (3.0, 4.0), (960, 1280), 30.0
TAN = math.tan(math.radians(FOV / 2))
W, H = 1280, 800                       # desktop viewport
REST = np.array([0.0, -0.3, 3.95 / (2 * TAN)])
LMK = {  # photo px: features that define the face's shape
  'lens L': (415, 455), 'lens R': (500, 448), 'bridge': (458, 445), 'nose tip': (470, 492),
  'mouth L': (425, 530), 'mouth R': (495, 525), 'chin': (455, 598), 'cheek L': (380, 500),
  'cheek R': (500, 520), 'jaw L': (360, 575), 'jaw R': (492, 585), 'ear': (305, 505),
  'temple': (340, 430), 'forehead': (430, 395),
}
PIVOT_PX, PIVOT_DEPTH = (388, 560), 0.12

def load(path):
    d = np.asarray(Image.open(path).convert('RGBA')).astype(np.float64) / 255
    return d

def sample(d, x, y, ch):
    s = d.shape[1] / IMG[0]
    fx, fy = x * s, y * s
    x0, y0 = int(fx), int(fy); ax, ay = fx - x0, fy - y0
    v = (d[y0, x0, ch] * (1 - ax) + d[y0, x0 + 1, ch] * ax) * (1 - ay) + (d[y0 + 1, x0, ch] * (1 - ax) + d[y0 + 1, x0 + 1, ch] * ax) * ay
    return v

def place(px, py, depth, cam0):
    x = (px / IMG[0] - 0.5) * PLANE[0]; y = (0.5 - py / IMG[1]) * PLANE[1]
    z = depth * DEPTH_SCALE; s = 1 - z / cam0[2]
    return np.array([cam0[0] + (x - cam0[0]) * s, cam0[1] + (y - cam0[1]) * s, z])

def rotY(a):
    c, s = math.cos(a), math.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])  # GLSL mat3 is column-major
def rotX(a):
    c, s = math.cos(a), math.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])

def camera(yaw, pitch):
    r = REST[2] - 1.0
    pos = np.array([REST[0] + r * math.sin(yaw) * math.cos(pitch), REST[1] + r * math.sin(pitch), 1.0 + r * math.cos(yaw) * math.cos(pitch)])
    tgt = np.array([REST[0], REST[1], 1.0])
    f = tgt - pos; f /= np.linalg.norm(f)
    rgt = np.cross(f, [0, 1, 0]); rgt /= np.linalg.norm(rgt)
    up = np.cross(rgt, f)
    return pos, f, rgt, up

def project(p, cam):
    pos, f, rgt, up = cam
    v = p - pos; z = v @ f
    ndc_x = (v @ rgt) / (z * TAN * (W / H)); ndc_y = (v @ up) / (z * TAN)
    return np.array([(ndc_x + 1) / 2 * W, (1 - ndc_y) / 2 * H])

def landmarks(d, head_yaw, head_pitch, cam_yaw):
    piv = place(*PIVOT_PX, PIVOT_DEPTH, REST)
    R = rotY(head_yaw) @ rotX(head_pitch)
    cam = camera(cam_yaw, 0.0)
    out = []
    for name, (x, y) in LMK.items():
        p = place(x, y, sample(d, x, y, 0), REST)
        w = sample(d, x, y, 1)
        Rw = rotY(head_yaw * w) @ rotX(head_pitch * w)
        p = piv + Rw @ (p - piv)
        out.append(project(p, cam))
    return np.array(out)

def nonrigid(a, b):
    """RMS and max residual (px) of b vs a after the best 2D similarity fit (Procrustes)."""
    A = a - a.mean(0); B = b - b.mean(0)
    U, S, Vt = np.linalg.svd(B.T @ A)
    Rm = U @ Vt
    scale = S.sum() / (B ** 2).sum()
    fit = (B @ Rm) * scale
    r = np.linalg.norm(fit - A, axis=1)
    return math.sqrt((r ** 2).mean()), r.max(), list(LMK)[int(r.argmax())]

here = os.path.dirname(os.path.abspath(__file__))
d = load(sys.argv[1] if len(sys.argv) > 1 else os.path.join(here, '..', '..', 'public', 'portrait', 'pratik-data.png'))
rest = landmarks(d, 0, 0, 0)
span = np.linalg.norm(rest[list(LMK).index('ear')] - rest[list(LMK).index('lens R')])
print(f'face span on a 1280x800 screen: {span:.0f}px (ear to far lens)')
for label, hy, hp, cy in [('head -0.08', -0.08, 0, 0), ('head +0.12', 0.12, 0, 0), ('head pitch +0.06', 0, 0.06, 0),
                          ('orbit -0.14', 0, 0, -0.14), ('orbit +0.14', 0, 0, 0.14), ('worst: orbit 0.2 + head -0.08', -0.08, 0.06, 0.2)]:
    rms, mx, who = nonrigid(rest, landmarks(d, hy, hp, cy))
    print(f'{label:32s} shape change RMS {rms:5.2f}px  max {mx:5.2f}px ({who})')
