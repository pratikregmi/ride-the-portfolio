# Local monocular depth with Depth Anything V2 Small (Apache-2.0), ONNX, CPU. No uploads.
import sys
import numpy as np
import onnxruntime as ort
from PIL import Image

src, model, out_prefix = sys.argv[1], sys.argv[2], sys.argv[3]
img = Image.open(src).convert('RGB')
W, H = img.size
sess = ort.InferenceSession(model, providers=['CPUExecutionProvider'])
inp = sess.get_inputs()[0]
print('input', inp.name, inp.shape, inp.type)
mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
std = np.array([0.229, 0.224, 0.225], dtype=np.float32)

for (w_in, h_in) in [(546, 728), (770, 1022)]:
    x = np.asarray(img.resize((w_in, h_in), Image.BICUBIC), dtype=np.float32) / 255.0
    x = ((x - mean) / std).transpose(2, 0, 1)[None]
    dtype = np.float16 if 'float16' in inp.type else np.float32
    out = sess.run(None, {inp.name: x.astype(dtype)})[0]
    d = np.squeeze(out).astype(np.float32)
    print(w_in, h_in, '->', d.shape, float(d.min()), float(d.max()))
    full = np.asarray(Image.fromarray(d).resize((W, H), Image.BICUBIC), dtype=np.float32)
    np.save(f'{out_prefix}-{h_in}.npy', full)
    v = (full - full.min()) / (full.max() - full.min())
    Image.fromarray((v * 255).astype(np.uint8)).save(f'{out_prefix}-{h_in}.png')
print('done')
