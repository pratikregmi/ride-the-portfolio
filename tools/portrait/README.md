# Portrait pipeline (/me/)

These scripts turn the photo into the four files the `/me/` page loads from
`public/portrait/`. Everything runs on this Mac. Nothing is uploaded.

| File | What it does |
|---|---|
| `segment.swift` | Step 1. Cuts the person out of the photo with Apple Vision: `input/mask-person.png`. |
| `depth.py` | Step 2. Estimates depth with Depth Anything V2 Small, on the CPU: `input/depth-728.npy` and `input/depth-1022.npy`. |
| `build_assets.py` | Step 3. Builds `pratik-color.webp`, `pratik-data.png`, `pratik-normal.jpg` and `pratik-glow.png`. |
| `measure_rider_head.py` | Finds 468 points on the face with MediaPipe and writes the shape of the 3D rider's head: `src/ride/riderFace.ts`. |
| `build_rider_face.py` | Unwraps the photo through those points: `rider-face.webp`, and where the beard grows, `src/ride/riderBeard.ts`. |
| `check_face_shape.py` | Measures how much the face changes shape when the head turns or the camera orbits. |
| `inspect_maps.py` | Prints depth and head weight at face landmarks, to find what bends the face. |

`input/` holds the original photo (`photo.jpg`, 960×1280) and the results of
steps 1 and 2, about 10 MB. The site does not use these files.

## Setup, once

Run every command from the portfolio folder. The environment lives outside it,
so Vite never scans it.

```bash
python3.13 -m venv ~/.venvs/portrait
~/.venvs/portrait/bin/pip install -r tools/portrait/requirements.txt
```

Step 2 also needs the depth model (about 50 MB, Apache-2.0). Download it only
when the photo changes:

```bash
mkdir -p tools/portrait/model
curl -L -o tools/portrait/model/model_fp16.onnx \
  https://huggingface.co/onnx-community/depth-anything-v2-small/resolve/main/onnx/model_fp16.onnx
```

## Rebuild the portrait files

With the current photo, only step 3 is needed:

```bash
~/.venvs/portrait/bin/python tools/portrait/build_assets.py tools/portrait/input public/portrait
npm run build
```

An optional last number (default `0.55`) sets how much of the estimated depth
the head keeps. `0.4` looks flatter; `0.7` looks rounder, but the face warps
more when it turns. Each run also saves two images to `previews/` for checking
by eye: depth and head weight, and the relief shading.

For a new photo, run all three steps:

```bash
swift tools/portrait/segment.swift tools/portrait/input/photo.jpg tools/portrait/input
~/.venvs/portrait/bin/python tools/portrait/depth.py tools/portrait/input/photo.jpg \
  tools/portrait/model/model_fp16.onnx tools/portrait/input/depth
~/.venvs/portrait/bin/python tools/portrait/build_assets.py tools/portrait/input public/portrait
```

A new photo also needs new coordinates. The head, lens, hand and neck outlines
in `build_assets.py` and the landmarks in `src/me/rig.ts` are measured in this
photo's pixels.

The rider on `/ride/` has his head and face from the same photo; see the last
section. The sunglasses outline and the cut-out in those two scripts are also in
this photo's pixels.

## Why the face keeps its shape

- The resting view always matches the photo, because each point moves along
  the ray from the resting camera. Depth only shows when something moves.
- The head weight (green channel of `pratik-data.png`) is exactly 1 over the
  whole head, chin and goatee included, so the head turns as one piece. Only
  the neck twists, from just under the goatee (y 616) to the T-shirt neckline
  (y 670). Its sides follow the edge of the neck against the jacket collar.
- Inside the head the depth is smoothed, and its relief is pulled to 55% of the
  estimate. That removes the steep steps at the far lens, the far cheek and the
  ear, which made those parts slide during a turn.

## Checks

```bash
~/.venvs/portrait/bin/python tools/portrait/check_face_shape.py
~/.venvs/portrait/bin/python tools/portrait/inspect_maps.py
```

`check_face_shape.py` results, in pixels of shape change on a face about 130 px
wide on a 1280×800 screen (RMS, with the largest single landmark in brackets):

| Movement | Previous maps (27 Dec 2026) | Current maps |
|---|---|---|
| Head turn left (−0.08) | 2.30 (3.68) | 1.14 (1.87) |
| Head turn right (+0.12) | 3.46 (5.42) | 1.73 (3.11) |
| Head nod (+0.06) | 1.69 (2.43) | 0.83 (1.37) |
| Camera orbit left (−0.14) | 3.65 (5.73) | 1.82 (3.30) |
| Camera orbit right (+0.14) | 3.62 (6.01) | 1.80 (3.10) |
| Worst case (orbit 0.2 + head turn) | 7.58 (13.96) | 3.84 (7.42) |

Some change is natural: a real head also changes shape on screen when it
turns. If an edit pushes these numbers up, the face will look warped. The
script copies constants from `portraitMaterial.ts`, `rig.ts` and
`PortraitScene.tsx`, so update it if those change.

## Rebuild the rider's head and face (/ride/)

These two scripts need a few more packages and the face landmark model (4 MB,
from Google's MediaPipe). Download the model once:

```bash
~/.venvs/portrait/bin/pip install mediapipe scipy opencv-python-headless
curl -L -o tools/portrait/input/face_landmarker.task \
  https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task
```

Then run both, in this order. The first one runs without a network connection,
so nothing can leave the Mac:

```bash
sandbox-exec -p '(version 1)(allow default)(deny network*)' \
  ~/.venvs/portrait/bin/python tools/portrait/measure_rider_head.py tools/portrait/input/photo.jpg \
  tools/portrait/input/face_landmarker.task tools/portrait/input/landmarks.npz src/ride/riderFace.ts
~/.venvs/portrait/bin/python tools/portrait/build_rider_face.py tools/portrait/input/photo.jpg \
  tools/portrait/input/landmarks.npz public/portrait/rider-face.webp src/ride/riderBeard.ts
```
