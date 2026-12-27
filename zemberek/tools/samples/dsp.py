import numpy as np, scipy.io.wavfile as wf, scipy.signal as ss, warnings
warnings.filterwarnings('ignore')
SR = 44100
def load(p):
    sr, x = wf.read(p); k = {np.dtype('int16'): 32768., np.dtype('int32'): 2147483648.}.get(x.dtype, 1.); x = x.astype(np.float64) / k
    if x.ndim == 2:
        L, R = x[:, 0], x[:, 1]; c = np.sum(L * R) / (np.sqrt(np.sum(L * L) * np.sum(R * R)) + 1e-12)
        x = (L + R) / 2 if c > 0.6 else (L if np.sum(L * L) >= np.sum(R * R) else R)       # faz iptali varsa tek mikrofon
    if sr != SR: x = ss.resample_poly(x, SR, sr)
    return x
def env(x, win=0.006, hop=0.001):
    h = int(hop * SR); w = int(win * SR); c = np.cumsum(np.concatenate([[0], np.pad(x, (w // 2, w)) ** 2])); i = np.arange(0, len(x), h); return np.sqrt(np.maximum(0, (c[i + w] - c[i]) / w))
def attack(x, span=0.35):
    """(sesin başladığı sn, algısal atak sn): ilk `span` içindeki tepe zarfın %50'si; başlangıç = %6."""
    e = env(x); n0 = np.argmax(e > e.max() * 0.06); pk = e[n0:n0 + int(span * 1000)].max(); a = n0 + np.argmax(e[n0:n0 + int(span * 1000)] >= pk * 0.5)
    b = a
    while b > 0 and e[b] > pk * 0.05: b -= 1
    return b / 1000, a / 1000
def yin(x, fmin, fmax):
    """tek çerçeve otokorelasyon perdesi (kaba)"""
    n = 1 << 15; x = x[:n] - np.mean(x[:n]); X = np.fft.rfft(x * np.hanning(len(x)), 2 * n); ac = np.fft.irfft(np.abs(X) ** 2)[:n]; ac /= np.maximum(1, (n - np.arange(n))); ac /= ac[0]
    lo, hi = int(SR / fmax), int(SR / fmin); s = ac[lo:hi]; pk, _ = ss.find_peaks(s)
    if not len(pk): return 0
    m = s[pk].max(); i = pk[np.argmax(s[pk] > 0.9 * m)] + lo; a, b, c = ac[i - 1], ac[i], ac[i + 1]; return SR / (i + 0.5 * (a - c) / (a - 2 * b + c + 1e-12))
def tune(x, f0, cents=90, H=8):
    """f0 çevresinde harmonik toplamıyla ince perde sapması (cent)."""
    n = 1 << 17; w = x[:min(len(x), n)]; X = np.abs(np.fft.rfft(w * np.hanning(len(w)), n)); X = np.convolve(X, np.ones(5) / 5, 'same') ** 0.7
    cs = np.arange(-cents, cents + 1, 1.0); s = np.zeros(len(cs))
    for h in range(1, H + 1):
        f = f0 * h * 2 ** (cs / 1200) * n / SR
        if f[-1] < len(X) - 2 and f0 * h < 9000: v = np.interp(f, np.arange(len(X)), X); s += v / (v.max() + 1e-9) * v.max() ** 0.5
    s = np.convolve(np.pad(s, 4, 'edge'), np.hanning(9) / np.hanning(9).sum(), 'valid'); return float(cs[np.argmax(s)])
def kweight(x):
    b, a = ss.butter(1, 250 / (SR / 2), 'high'); y = ss.lfilter(b, a, x); b, a = ss.butter(1, 6000 / (SR / 2), 'low'); return ss.lfilter(b, a, y)
hz = lambda m: 440 * 2 ** ((m - 69) / 12); mid = lambda f: 69 + 12 * np.log2(f / 440)
