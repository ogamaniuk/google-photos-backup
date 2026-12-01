# Find the Google account email in every frame of raw.mp4 and cover it with kit/email.png.
#   python3 track.py scan   -> per-frame best match stats
#   python3 track.py apply  -> writes strip.mkv (the patched 232-px column, same frame count)
import sys, subprocess, numpy as np
from PIL import Image
X0, Y0, W, H = 2108, 128, 232, 1312
def gray(a): return a[..., 0] * .299 + a[..., 1] * .587 + a[..., 2] * .114
full = np.asarray(Image.open('full3.png').convert('RGB'), dtype=np.float32)
T = gray(full[168 - 3:168 + 24, X0:X0 + W])          # 27 rows around the text
f10 = np.asarray(Image.open('full10.png').convert('RGB'), dtype=np.float32)
T2 = gray(f10[240:267, X0:X0 + W])                   # same text, other sub-pixel offset
INK = (T < 150)
P = np.asarray(Image.open('kit/email.png').convert('RGB'))   # 36 rows; text top at row 7
mode = sys.argv[1]
dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', 'raw.mp4', '-vf', f'fps=30,crop={W}:{H}:{X0}:{Y0}',
                        '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
enc = None
if mode == 'apply':
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '30', '-i', '-',
                            '-c:v', 'ffv1', 'strip.mkv'], stdin=subprocess.PIPE)
thr = float(sys.argv[2]) if len(sys.argv) > 2 else 12
i = 0; log = []
while True:
    buf = dec.stdout.read(W * H * 3)
    if len(buf) < W * H * 3: break
    f = np.frombuffer(buf, np.uint8).reshape(H, W, 3).copy()
    g = gray(f.astype(np.float32))
    # page top inside the strip: 0 before Edge's "started debugging" bar appears, 74 after it
    top = 74 if (g[70:74].mean() < 200 or i / 30 > 6.5) and i / 30 > 6.0 else 0
    best = (1e9, None)
    for y in range(top - 24, top + 70):
        r0, r1 = max(y, top), min(y + 27, H)
        if r1 - r0 < 3 or INK[r0 - y:r1 - y].sum() < 25: continue
        d = min(np.abs(g[r0:r1] - T[r0 - y:r1 - y]).mean(), np.abs(g[r0:r1] - T2[r0 - y:r1 - y]).mean())
        lim = thr if r1 - r0 >= 20 else 7
        if d < lim and d - lim < best[0]: best = (d - lim, y)
    d, y = best
    hit = y is not None
    d = round(float(d), 1) if hit else 99
    if hit:
        ty = y + 3                     # text top row
        p0 = ty - 7                    # patch top row
        r0, r1 = max(p0, top), min(p0 + 36, H)
        if r1 > r0: f[r0:r1] = P[r0 - p0:r1 - p0]
    log.append((i, round(d, 1), y, top, hit))
    if enc: enc.stdin.write(f.tobytes())
    i += 1
if enc: enc.stdin.close(); enc.wait()
if mode == 'scan':
    import collections
    for row in log:
        if row[2] not in (37, 111, 112): print(*row)
print('frames', i, 'hits', sum(r[4] for r in log))
