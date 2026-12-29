"""The reel's soundtrack, synthesized here from nothing: no samples, no recordings.
    python3 tools/reel/music.py sound.wav        (needs numpy)
120 beats a minute, 30 seconds. The sound effects sit on the cuts in cut.mjs."""
import sys
import wave
import numpy as np

SR, BPM, LONG = 48000, 120, 30.0
N = int(SR * LONG)
B = 60 / BPM
rng = np.random.default_rng(7)
L, R = np.zeros(N), np.zeros(N)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)


def put(x, at, vol=1.0, pan=0.0):
    i = int(at * SR)
    x = x[: max(0, N - i)]
    L[i : i + len(x)] += x * vol * np.cos((pan + 1) * np.pi / 4)
    R[i : i + len(x)] += x * vol * np.sin((pan + 1) * np.pi / 4)


def time(d):
    return np.arange(int(d * SR)) / SR


def low(x, cut):
    """One-pole low-pass, run twice; `cut` in Hz, one number or one per sample."""
    a = 1 - np.exp(-2 * np.pi * np.broadcast_to(cut, x.shape) / SR)
    for _ in range(2):
        y, out = 0.0, np.empty_like(x)
        for i in range(len(x)):
            y += a[i] * (x[i] - y)
            out[i] = y
        x = out
    return x


def saw(f, t, voices=(0,)):
    out = 0
    for cents in voices:
        g = f * 2 ** (cents / 1200)
        out = out + sum(np.sin(2 * np.pi * g * k * t + cents) / k for k in range(1, int(min(24, 9000 / g)) + 1))
    return out / len(voices)


def kick():
    t = time(0.34)
    return np.sin(2 * np.pi * (46 * t + 9.5 * (1 - np.exp(-t * 34)))) * np.exp(-t * 9) + 0.25 * rng.standard_normal(len(t)) * np.exp(-t * 400)


def clap():
    t = time(0.22)
    n = rng.standard_normal(len(t))
    n = n - low(n, 1100)
    return n * (np.exp(-t * 26) + 0.6 * np.exp(-((t - 0.012) ** 2) / 1e-5))


def hat(d=0.045):
    t = time(d)
    n = rng.standard_normal(len(t))
    return (n - low(n, 6500)) * np.exp(-t * 4 / d)


def pluck(m, d=0.42):
    t = time(d)
    f = hz(m)
    return (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(4 * np.pi * f * t) * np.exp(-t * 14) + 0.28 * np.sin(6 * np.pi * f * t) * np.exp(-t * 22)) * np.exp(-t * 7) * np.minimum(1, t / 0.003)


def boom():
    t = time(1.5)
    return np.sin(2 * np.pi * (34 * t + 5 * (1 - np.exp(-t * 9)))) * np.exp(-t * 3.2) + 0.2 * low(rng.standard_normal(len(t)), 500) * np.exp(-t * 6)


def riser(d):
    t = time(d)
    k = t / d
    return low(rng.standard_normal(len(t)), 300 + 7000 * k**2) * k**2 * 1.6


def whoosh(d=0.5):
    t = time(d)
    return low(rng.standard_normal(len(t)), 500 + 4200 * np.sin(np.pi * t / d) ** 2) * np.sin(np.pi * t / d) ** 2


def click():
    t = time(0.02)
    return rng.standard_normal(len(t)) * np.exp(-t * 420)


def refuse():
    t = time(0.26)
    f = np.where(t < 0.09, 196, 147)
    return np.sign(np.sin(2 * np.pi * np.cumsum(f) / SR)) * np.exp(-t * 9) * 0.6


def engine(d, start, end):
    """The bike: firing pulses that rise in pitch, with road noise under them."""
    t = time(d)
    f = start + (end - start) * (t / d) ** 0.7
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = sum(np.sin(ph * k + k * k) * a for k, a in ((0.5, 0.7), (1, 1), (1.5, 0.4), (2, 0.6), (3, 0.35), (4, 0.25), (6, 0.12)))
    return low(np.tanh(1.6 * x), 900 + 700 * t / d) * np.minimum(1, t / 0.05) * np.minimum(1, (d - t) / 0.5)


# Four bars of two chords each: D minor, B flat, G minor, A minor.
CHORDS = [(38, (62, 65, 69, 72)), (34, (62, 65, 70, 74)), (31, (62, 67, 70, 74)), (33, (60, 64, 69, 76))]
pump = np.ones(N)
# Drums from 2 s; they drop out for the typing at 10 s and 18 s, and for the last chord.
beats = [k for k in range(4, 52) if k not in (19, 20, 21, 22, 23, 35, 36, 37)]
for k in beats:
    at = k * B
    put(kick(), at, 0.8)
    i, m = int(at * SR), int(0.3 * SR)
    pump[i : i + m] = np.minimum(pump[i : i + m], 0.25 + 0.75 * np.linspace(0, 1, m) ** 0.8)
    if k % 2:
        put(clap(), at, 0.3, 0.05)
    put(hat(), at + B / 2, 0.2, 0.25)
    put(hat(), at + B / 4, 0.08, -0.3)
    put(hat(), at + 3 * B / 4, 0.1, -0.2)

bed = np.zeros(N)
for bar in range(15):
    at = bar * 2.0
    root, notes = CHORDS[bar % 4] if bar < 13 else CHORDS[0]
    d = 2.0 if bar < 13 else 4.0
    if bar == 14:
        break
    t = time(d)
    fade = np.minimum(1, t / 0.05) * np.minimum(1, (d - t) / (0.06 if bar < 13 else 2.2))
    pad = sum(saw(hz(n - 12), t, (-9, 0, 8)) for n in notes) / 4
    i = int(at * SR)
    lift = 1100 + 900 * min(bar, 8) / 8
    bed[i : i + len(t)] += low(pad, lift) * fade * 0.34
    if bar >= 1 and bar < 13:
        for e in range(8):
            tb = time(B / 2)
            x = low(saw(hz(root + (12 if e % 4 == 3 else 0)), tb, (0, 6)), 420 + 900 * np.exp(-tb * 12)) * np.minimum(1, tb / 0.004) * np.minimum(1, (B / 2 - tb) / 0.03)
            quiet = 0.45 if at in (10.0, 18.0) else 1
            bed[i + int(e * B / 2 * SR) :][: len(x)] += x * 0.42 * quiet
    if bar >= 1 and bar < 13:
        steps = [0, 2, 1, 3, 2, 1, 3, 2]
        for s in range(16):
            n = notes[steps[s % 8]] + (12 if s % 8 in (3, 6) else 0)
            for echo, v in ((0, 1), (0.375, 0.35), (0.75, 0.14)):
                put(pluck(n), at + s * B / 4 + echo, 0.24 * v, (0.55 if s % 2 else -0.55) * (1 if echo == 0 else -1))
L += bed * pump
R += bed * pump

put(engine(2.1, 62, 118), 0, 0.42)
put(engine(2.2, 118, 88), 2, 0.16, -0.2)
put(engine(2.1, 96, 150), 4, 0.3, 0.2)
for at, v in ((0, 0.9), (2, 0.8), (8, 0.8), (16, 0.95), (25, 1.0)):
    put(boom(), at, v)
for at in (4, 6, 18, 21, 23):
    put(whoosh(), at - 0.25, 0.4)
put(riser(1.0), 7, 0.4)
put(riser(1.5), 14.5, 0.38)
put(riser(1.0), 24, 0.45)
for i in range(16):
    put(click(), 10.05 + i * 0.078 + rng.uniform(-0.012, 0.012), 0.3, rng.uniform(-0.3, 0.3))
for i in range(5):
    put(refuse(), 12 + i * 0.5, 0.24)
for i, m in enumerate((74, 78, 81, 86)):
    put(pluck(m, 0.9), 14.5 + i * 0.07, 0.34, -0.3 + 0.2 * i)
for i in range(15):
    put(click(), 18.0 + i * 0.05, 0.26, 0.1)
put(pluck(81, 0.6), 18.85, 0.3)
for i, m in enumerate((50, 57, 62, 65, 69, 74)):
    put(pluck(m, 3.5) * 1.0, 25 + i * 0.03, 0.3, -0.5 + 0.2 * i)

mix = np.stack([L, R], 1)
mix = np.tanh(mix / np.max(np.abs(mix)) * 1.15)
mix[-int(0.7 * SR) :] *= np.linspace(1, 0, int(0.7 * SR))[:, None]
mix *= 0.84 / np.max(np.abs(mix))
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes((mix * 32767).astype("<i2").tobytes())
