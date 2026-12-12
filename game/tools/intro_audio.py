# Siege Nexus intro soundtrack (8 s, 48 kHz stereo), synced to trailer_entry.js cues.
import numpy as np, sys
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile
SR = 48000; DUR = 8.0; N = int(SR * DUR); rng = np.random.default_rng(7)
L = np.zeros(N); Rr = np.zeros(N); t = np.arange(N) / SR
def filt(x, kind, f, order=2):
    w = [f[0] / (SR / 2), f[1] / (SR / 2)] if kind == 'band' else f / (SR / 2)
    return sosfilt(butter(order, w, 'bandpass' if kind == 'band' else kind, output='sos'), x)
def env(n, a, d):
    e = np.ones(n); an = max(1, int(a * SR)); e[:an] = np.linspace(0, 1, an); e[an:] = np.exp(-np.arange(n - an) / (d * SR)); return e
def put(x, t0, g=1.0, pan=0.0):
    i = int(t0 * SR); n = min(len(x), N - i)
    if n <= 0: return
    L[i:i+n] += x[:n] * g * np.cos((pan + 1) * np.pi / 4) * 1.414; Rr[i:i+n] += x[:n] * g * np.sin((pan + 1) * np.pi / 4) * 1.414
def hz(m): return 440 * 2 ** ((m - 69) / 12)
def saw(f, n): ph = np.cumsum(np.full(n, f) if np.isscalar(f) else f) / SR; return 2 * (ph % 1) - 1
def kick(g=1.0):
    n = int(0.6 * SR); f = 40 + 110 * np.exp(-np.arange(n) / (0.04 * SR)); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.002, 0.18)
    return x * g + filt(rng.standard_normal(n) * env(n, 0.001, 0.01), 'high', 2000) * 0.2 * g
def taiko(g=1.0):
    n = int(1.2 * SR); f = 55 + 60 * np.exp(-np.arange(n) / (0.05 * SR)); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * env(n, 0.003, 0.35)
    return x * g + filt(rng.standard_normal(n), 'low', 400) * env(n, 0.001, 0.08) * 0.6 * g
def snare(g=1.0):
    n = int(0.4 * SR); return (filt(rng.standard_normal(n), 'band', [900, 6000]) * env(n, 0.001, 0.09) + np.sin(2 * np.pi * 190 * np.arange(n) / SR) * env(n, 0.001, 0.05) * 0.5) * g
def boom(g=1.0, d=2.0):
    n = int(d * SR); nz = rng.standard_normal(n); x = filt(nz, 'low', 600) * env(n, 0.002, 0.5) * 1.6
    x += np.sin(2 * np.pi * np.cumsum(30 + 60 * np.exp(-np.arange(n) / (0.15 * SR))) / SR) * env(n, 0.005, 0.7) * 1.2
    return x * g
# 1) rising string/brass pad (D minor -> Bb) with filter sweep
for m, t0, d in [((50, 57, 62, 65), 0.0, 2.9), ((46, 53, 58, 62), 2.8, 2.9)]:
    n = int(d * SR); sweep = np.linspace(400, 3200, n)
    for k, note in enumerate(m):
        for det in (-0.12, 0.0, 0.12):
            x = saw(hz(note + det) * np.ones(n), n)
            x = sosfilt(butter(2, 2200 / (SR / 2), 'low', output='sos'), x)
            e = np.minimum(1, np.arange(n) / (0.4 * SR)) * np.minimum(1, (n - np.arange(n)) / (0.3 * SR))
            put(x * e * 0.035, t0, pan=(k - 1.5) * 0.4)
# 2) drums: accelerating war rhythm
bpm = 132; b = 60 / bpm
for i in range(16):
    tt = i * b / 2
    if tt > 5.4: break
    if i % 4 == 0: put(taiko(0.55), tt)
    if i % 4 == 2: put(snare(0.3), tt, pan=0.2)
    if i % 2 == 1: put(kick(0.35), tt)
for k in range(8): put(snare(0.18 + k * 0.03), 4.6 + k * 0.1, pan=-0.2 + k * 0.05)  # roll into the logo
# 3) jet flyby 2.6 -> 4.2
n = int(1.8 * SR); nz = rng.standard_normal(n)
fc = np.linspace(300, 2600, n); x = np.zeros(n)
for i in range(0, n, 2400): seg = nz[i:i+2400]; x[i:i+len(seg)] = filt(seg, 'band', [max(80, fc[i] * 0.6), fc[i] * 1.4])
x *= np.sin(np.linspace(0, np.pi, n)) ** 1.5 * 0.5
put(x, 2.6, 0.9, pan=-0.6)
# 4) explosion at 3.9
put(boom(1.0, 2.5), 3.9)
# 5) logo slams at 5.6 and 5.78 + shimmer
put(taiko(1.0) + boom(0.6, 1.5)[:int(1.2 * SR)], 5.6); put(taiko(0.9), 5.78)
for k, note in enumerate((62, 69, 74, 77, 81)):
    n = int(2.4 * SR); x = np.sin(2 * np.pi * hz(note) * np.arange(n) / SR) + 0.3 * np.sin(2 * np.pi * hz(note) * 2 * np.arange(n) / SR)
    put(x * env(n, 0.02, 0.9) * 0.05, 5.62 + k * 0.03, pan=(k - 2) * 0.3)
n = int(2.3 * SR); put(filt(rng.standard_normal(n), 'high', 6000) * env(n, 0.01, 0.4) * 0.15, 5.6)
for note in (38, 45, 50):
    n = int(2.4 * SR); put(saw(hz(note) * np.ones(n), n) * env(n, 0.01, 0.8) * 0.06, 5.6)
# reverb + master
ir_n = int(1.8 * SR); ir = rng.standard_normal(ir_n) * np.exp(-np.arange(ir_n) / (0.35 * SR)); ir /= np.abs(ir).sum() / 30
Lw = L + fftconvolve(L, ir)[:N] * 0.25; Rw = Rr + fftconvolve(Rr, ir[::-1] * 0.98)[:N] * 0.25
st = np.stack([Lw, Rw], 1); st = np.tanh(st * 1.2) ; st /= np.abs(st).max() / 0.95
fade = np.ones(N); fn = int(0.6 * SR); fade[-fn:] = np.linspace(1, 0, fn); st *= fade[:, None]
wavfile.write(sys.argv[1] if len(sys.argv) > 1 else '/tmp/intro.wav', SR, (st * 32767).astype(np.int16))
print('ok')
