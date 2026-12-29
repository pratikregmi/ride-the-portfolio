"""Prints depth, head weight and matte at face landmarks, plus depth profiles across the face.

Usage: python tools/portrait/inspect_maps.py [path/to/pratik-data.png]
(default: public/portrait/pratik-data.png; the colour cutout is always public/portrait/pratik-color.webp).
"""
import os
import sys
import numpy as np
from PIL import Image
portrait = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'portrait')
data_path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(portrait, 'pratik-data.png')
color_path = os.path.join(portrait, 'pratik-color.webp')
D = np.asarray(Image.open(data_path).convert('RGBA')).astype(np.float32) / 255.0
C = np.asarray(Image.open(color_path).convert('RGBA')).astype(np.float32) / 255.0
print('data', D.shape, 'color', C.shape)
s = D.shape[1] / 960.0
def at(ch, x, y):
    return float(D[int(round(y * s)), int(round(x * s)), ch])
L = {
  'hair top': (400, 305), 'forehead': (430, 395), 'lens L': (415, 455), 'lens R': (500, 448),
  'frame bridge': (458, 445), 'cheek L': (380, 500), 'cheek R (far)': (500, 520), 'nose tip': (470, 492),
  'mouth L': (425, 530), 'mouth R': (495, 525), 'lips': (460, 530), 'chin': (455, 598), 'jaw L': (360, 575),
  'jaw R': (495, 585), 'ear': (305, 505), 'temple': (340, 430), 'neck top': (440, 625), 'neck mid': (430, 650),
  'neckline': (430, 675), 'collar L': (330, 650), 'collar R': (530, 640),
}
print(f"{'landmark':16s} {'depth':>6s} {'headW':>6s} {'alpha':>6s}")
for k, (x, y) in L.items():
    a = float(C[int(y), int(x), 3])
    print(f"{k:16s} {at(0,x,y):6.3f} {at(1,x,y):6.3f} {a:6.2f}")
# head weight statistics over the face area (alpha > 0.9, inside a box ear..chin)
ys, xs = np.mgrid[0:D.shape[0], 0:D.shape[1]]
X, Y = xs / s, ys / s
alpha = np.asarray(Image.open(color_path).convert('RGBA').resize((D.shape[1], D.shape[0]))).astype(np.float32)[..., 3] / 255
face = (X > 300) & (X < 520) & (Y > 300) & (Y < 600) & (alpha > 0.9)
w = D[..., 1]
print('face area: head weight min %.3f, 1st pct %.3f, share below 0.99: %.1f%%' % (w[face].min(), np.percentile(w[face], 1), 100 * (w[face] < 0.99).mean()))
for y0 in (560, 580, 590, 600, 610, 620, 640, 660, 680):
    row = (np.abs(Y - y0) < 1.1) & (X > 380) & (X < 500) & (alpha > 0.9)
    print('  y=%d  head weight across chin/neck: min %.2f max %.2f' % (y0, w[row].min(), w[row].max()))
# depth profiles
def prof(y0, x0, x1):
    xsel = np.arange(x0, x1, 8)
    return ' '.join('%.2f' % at(0, x, y0) for x in xsel)
print('depth across eyes  y=452 x=300..540:', prof(452, 300, 540))
print('depth across nose  y=492 x=300..540:', prof(492, 300, 540))
print('depth across mouth y=528 x=300..540:', prof(528, 300, 540))
print('depth down centre x=455 y=300..700:', ' '.join('%.2f' % at(0, 455, y) for y in range(300, 700, 12)))
