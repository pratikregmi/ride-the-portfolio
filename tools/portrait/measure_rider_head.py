"""Measures Pratik's face in the photo for the rider on /ride/.

MediaPipe finds 468 points on the face and their depth. They are turned to face
forwards, made symmetric (the side the camera sees counts most) and joined to a
skull, which gives the head as a table of distances from its axis. Runs on this
Mac only; nothing is uploaded.

    python tools/portrait/measure_rider_head.py tools/portrait/input/photo.jpg \
        tools/portrait/input/face_landmarker.task tools/portrait/input/landmarks.npz src/ride/riderFace.ts
"""
import sys
import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as tasks
from mediapipe.tasks.python import vision
from scipy.interpolate import PchipInterpolator, RBFInterpolator
from scipy.optimize import linear_sum_assignment

photo, model, points, table = sys.argv[1:5]

# ---- the 468 points, found in an enlarged cut-out of the head
X0, Y0, X1, Y1 = 200, 200, 680, 760
img = cv2.resize(cv2.imread(photo)[Y0:Y1, X0:X1], None, fx=2, fy=2, interpolation=cv2.INTER_CUBIC)
opt = vision.FaceLandmarkerOptions(
    base_options=tasks.BaseOptions(model_asset_path=model, delegate=tasks.BaseOptions.Delegate.CPU),
    output_facial_transformation_matrixes=True, min_face_detection_confidence=.2, min_face_presence_confidence=.2)
res = vision.FaceLandmarker.create_from_options(opt).detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.ascontiguousarray(img[:, :, ::-1])))
h, w = img.shape[:2]
L = np.array([[p.x * w, p.y * h, p.z * w] for p in res.face_landmarks[0]])[:468]
pose = np.array(res.facial_transformation_matrixes[0])[:3, :3]
px = L[:, :2] / 2 + [X0, Y0]

# ---- facing forwards, in metres
F = np.c_[L[:, 0], -L[:, 1], -L[:, 2]]
F = (F - F[1]) @ pose
pairs = [(33, 263), (133, 362), (61, 291), (234, 454), (172, 397), (129, 358), (105, 334), (132, 361), (58, 288), (136, 365), (149, 378), (50, 280), (127, 356), (54, 284), (67, 297)]
n = np.linalg.svd(np.array([F[b] - F[a] for a, b in pairs]))[2][0]
n *= np.sign(n[0])
z = np.array([0, 0, 1.]) - n * n[2]
z /= np.linalg.norm(z)
F = F @ np.c_[n, np.cross(z, n), z]
F[:, 0] -= np.mean([(F[a, 0] + F[b, 0]) / 2 for a, b in pairs])
F *= .140 / (F[454, 0] - F[234, 0])      # 140 mm across the cheekbones, an average man's
F -= [0, F[1, 1], F[1, 2]]
seen = F[:, 0] < .002                     # the camera sees his right side
# every point's partner on the other side of the face
mirror = linear_sum_assignment((((F[:, None] - F[None] * [-1, 1, 1]) ** 2) * [1, 1, .6]).sum(-1))[1]
k = np.where(F[:, 0] < 0, .7, .3)[:, None]
S = F * k + F[mirror] * [-1, 1, 1] * (1 - k)
S[mirror == np.arange(468), 0] = 0
S += [0, -.017, .108]                     # into the space of the head in riderGeometry.ts
np.savez(points, S=S, px=px, seen=seen)

# ---- the skull behind the face
ang, rad = np.abs(np.arctan2(S[:, 0], S[:, 2])), np.hypot(S[:, 0], S[:, 2])
skip = np.zeros(468, bool)
keep = ang < np.radians(84)
def curve(rows):
    a = np.array(rows)
    return lambda y: np.interp(y, a[:, 0], a[:, 1])
half = curve([(-.094, .012), (-.088, .026), (-.078, .040), (-.068, .049), (-.055, .0575), (-.04, .064), (-.02, .0695), (.005, .0725), (.03, .0755), (.055, .0765), (.075, .073), (.09, .062), (.102, .042), (.110, .006)])
back = curve([(-.094, .0), (-.085, .012), (-.07, .034), (-.045, .06), (-.02, .078), (.01, .09), (.04, .093), (.065, .088), (.085, .072), (.1, .044), (.110, .006)])
front = curve([(-.094, .02), (-.0885, .066), (.062, .0806), (.075, .0765), (.09, .0635), (.102, .042), (.110, .006)])
# the lower edge of the jaw, from the chin to under the ear
jaw = curve([(0, -.0875), (27, -.082), (45, -.072), (60, -.062), (71, -.050), (84, -.036)])
def skull(a, y):
    c, s = np.cos(a), abs(np.sin(a))
    d = max(.003, front(y) if c > 0 else back(y))
    return ((s / half(y)) ** 2.15 + (abs(c) / d) ** 2.15) ** (-1 / 2.15)
A, Y, R = list(ang[keep]), list(S[keep, 1]), list(rad[keep])
for y in np.arange(-.094, .1101, .006):
    for a in np.radians(np.arange(0, 181, 9)):
        face = jaw(np.degrees(a)) - .005 < y < .066 and a < np.radians(92)
        if not face:
            A.append(a), Y.append(y), R.append(skull(a, y))
# mirrored past both ends, so the front and the back are smooth across the middle
A, Y, R = np.array(A), np.array(Y), np.array(R)
m0, m1 = (A > .02) & (A < .5), (A > np.pi - .5) & (A < np.pi - .02)
A, Y, R = np.r_[A, -A[m0], 2 * np.pi - A[m1]], np.r_[Y, Y[m0], Y[m1]], np.r_[R, R[m0], R[m1]]
fit = RBFInterpolator(np.c_[A * .08, Y], R, neighbors=60, smoothing=2e-7, kernel='thin_plate_spline')

rows, cols = np.arange(.110, -.0941, -.002), np.pi * (np.arange(61) / 60) ** 1.5
gy, ga = np.meshgrid(rows, cols, indexing='ij')
T = np.clip(fit(np.c_[ga.ravel() * .08, gy.ravel()]).reshape(gy.shape), .003, .13)
print('points', keep.sum(), 'fit error mm', (np.abs(fit(np.c_[ang[keep] * .08, S[keep, 1]]) - rad[keep]).mean() * 1000).round(2))
# the lips: upper edge, the line between them and lower edge, at every degree from straight ahead to the corner
def edge(ids):
    q = np.array([[np.degrees(ang_of(i)), S[i, 1]] for i in ids])
    q = q[np.argsort(q[:, 0])]
    return PchipInterpolator(q[:, 0], q[:, 1])
ang_of = lambda i: np.arctan2(abs(S[i, 0]), S[i, 2])
corner = np.degrees(ang_of(61))
deg = np.linspace(0, corner, 19)
upper, lower = edge((0, 37, 39, 40, 185, 61)), edge((17, 84, 181, 91, 146, 61))
inner = [edge(ids) for ids in ((13, 82, 81, 80, 191, 61), (14, 87, 178, 88, 95, 61))]
# In the photo the lower lip is 1.4 mm fuller than the points say.
full = lambda a: lower(a) - .0014 * np.sqrt(np.clip(1 - (a / corner) ** 2, 0, 1))
line = lambda a: (inner[0](a) + inner[1](a)) / 2
lips = {k: [round(float(v) * 1e4) for v in f(deg)] for k, f in (('top', upper), ('line', line), ('low', full))}
body = '\n'.join("  '" + ' '.join(str(int(round(v * 1e4))) for v in row) + "'," for row in T)
open(table, 'w').write(f'''/**
 * The shape of Pratik's head, measured from his photo: made by
 * tools/portrait/measure_rider_head.py, not by hand. Each row is one height, from
 * the crown down in 2 mm steps; each number is the distance from the head's axis
 * in tenths of a millimetre, from straight ahead to the back, at 180 degrees times
 * (column / 60) to the power 1.5, so the nose and mouth get the most detail.
 */
export const HEAD_TOP = {rows[0]:.3f}
export const HEAD_STEP = 0.002
export const HEAD_ROWS = [
{body}
]
/**
 * His lips at rest, from straight ahead to the corner of the mouth (LIP_CORNER degrees
 * round) in equal steps: heights in tenths of a millimetre.
 */
export const LIP_CORNER = {corner:.2f}
export const LIPS = {{
  top: {lips['top']},
  line: {lips['line']},
  low: {lips['low']},
}}
''')
