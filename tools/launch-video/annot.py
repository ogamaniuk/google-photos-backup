# Callouts drawn over the real recording and screenshots: yellow stickers, red boxes, red arrows.
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import math, json, os
F = 'C:/Windows/Fonts/'
YEL, INK, RED = (255, 228, 92, 255), (22, 24, 29, 255), (240, 68, 58, 255)
SS = 2  # supersample
os.makedirs('vid', exist_ok=True); os.makedirs('gal', exist_ok=True)


def font(n, s):
    return ImageFont.truetype(F + n, s)


class Layer:
    def __init__(s, W, H, map_xy, scale):
        s.W, s.H, s.map, s.k = W, H, map_xy, scale
        s.im = Image.new('RGBA', (W * SS, H * SS), (0, 0, 0, 0))

    def P(s, x, y):
        X, Y = s.map(x, y)
        return X * SS, Y * SS

    def box(s, x0, y0, x1, y1, pad=10):
        d = ImageDraw.Draw(s.im)
        a = s.P(x0 - pad, y0 - pad); b = s.P(x1 + pad, y1 + pad)
        w = max(3, round(6 * s.k)) * SS
        d.rounded_rectangle((*a, *b), radius=14 * SS * s.k, outline=RED, width=w)

    def arrow(s, x0, y0, x1, y1, bend=0.18):
        (ax, ay), (bx, by) = s.P(x0, y0), s.P(x1, y1)
        mx, my = (ax + bx) / 2, (ay + by) / 2
        dx, dy = bx - ax, by - ay
        cx, cy = mx - dy * bend, my + dx * bend
        pts = [((1 - t) ** 2 * ax + 2 * (1 - t) * t * cx + t * t * bx,
                (1 - t) ** 2 * ay + 2 * (1 - t) * t * cy + t * t * by) for t in [i / 40 for i in range(41)]]
        w = max(3, round(6 * s.k)) * SS
        d = ImageDraw.Draw(s.im)
        d.line(pts, fill=RED, width=w, joint='curve')
        ex, ey = pts[-1]; px, py = pts[-5]
        ang = math.atan2(ey - py, ex - px); L = 24 * SS * max(s.k, .7)
        d.polygon([(ex, ey), (ex - L * math.cos(ang - .45), ey - L * math.sin(ang - .45)),
                   (ex - L * math.cos(ang + .45), ey - L * math.sin(ang + .45))], fill=RED)

    def sticker(s, x, y, lines, size=40, rot=-2, anchor='lt', fill=YEL, ink=INK):
        """(x, y) in source coords; size in output px. First line semibold, the rest regular and smaller."""
        fz = round(size * SS)
        f1 = font('seguisb.ttf', fz); f2 = font('segoeui.ttf', round(fz * .74))
        rows = [(lines[0], f1)] + [(l, f2) for l in lines[1:]]
        tmp = ImageDraw.Draw(Image.new('L', (1, 1)))
        ws = [tmp.textlength(t, font=f) for t, f in rows]
        hs = [f.size * 1.3 for t, f in rows]
        padx, pady = fz * .55, fz * .4
        w, h = max(ws) + 2 * padx, sum(hs) + 2 * pady - fz * .22
        o = 24 * SS
        card = Image.new('RGBA', (int(w + 2 * o), int(h + 2 * o)), (0, 0, 0, 0))
        d = ImageDraw.Draw(card)
        d.rounded_rectangle((o, o, o + w, o + h), radius=fz * .35, fill=fill)
        yy = o + pady - fz * .14
        for (t, f), hh in zip(rows, hs):
            d.text((o + padx, yy), t, font=f, fill=ink); yy += hh
        card = card.rotate(rot, resample=Image.BICUBIC, expand=True)
        alpha = card.split()[3].point(lambda a: int(a * .38)).filter(ImageFilter.GaussianBlur(9 * SS))
        sh = Image.new('RGBA', card.size, (0, 0, 0, 255)); sh.putalpha(alpha)
        X, Y = s.P(x, y)
        if anchor[0] == 'c': X -= card.width / 2
        if anchor[0] == 'r': X -= card.width - o
        if anchor[0] == 'l': X -= o
        if anchor[1] == 'c': Y -= card.height / 2
        if anchor[1] == 'b': Y -= card.height - o
        if anchor[1] == 't': Y -= o
        X, Y = int(X), int(Y)
        s.im.alpha_composite(sh, (max(0, X + 3 * SS), max(0, Y + 7 * SS)))
        s.im.alpha_composite(card, (max(0, X), max(0, Y)))

    def scrim(s, a=110):
        s.im.alpha_composite(Image.new('RGBA', s.im.size, (10, 14, 30, a)))

    def done(s):
        return s.im.resize((s.W, s.H), Image.LANCZOS)


# ---------------- video overlays (1920x1080; recording crop 2405x1239 scaled to 1920 wide at y=45)
VS = 1920 / 2405
vmap = lambda x, y: (x * VS, 45 + y * VS)
V = []


def vlayer(name, t0, t1):
    V.append((name, t0, t1))
    return Layer(1920, 1080, vmap, VS)


def save(L, name):
    L.done().save(f'vid/{name}.png')


L = vlayer('a1', 0.3, 5.7)
L.sticker(1250, 12, ['Back up your whole Google Photos library'], size=48, rot=-1.5, anchor='ct'); save(L, 'a1')
L = vlayer('a2', 1.5, 5.7)
L.box(362, 500, 622, 552, pad=12)
L.sticker(720, 440, ['51,799 photos and videos, 2004 to 2026'], size=38, rot=-2)
L.arrow(715, 500, 645, 527, bend=.3); save(L, 'a2')
L = vlayer('a3', 3.0, 5.7)
L.box(190, 978, 830, 1182, pad=8)
L.sticker(930, 1010, ['Original files, not compressed copies', 'one folder per month'], size=38, rot=-2)
L.arrow(925, 1075, 852, 1078, bend=.25); save(L, 'a3')
L = vlayer('b1', 7.1, 13.6)
L.box(1845, 732, 1968, 792, pad=8)
L.sticker(900, 690, ['Gentle, Normal or Fast:', 'you pick the pace'], size=38, rot=-2)
L.arrow(1500, 760, 1828, 762, bend=-.15); save(L, 'b1')
L = vlayer('b2', 8.8, 13.6)
L.box(192, 498, 705, 600, pad=10)
L.sticker(940, 500, ['Speed up, time left down'], size=38, rot=2)
L.arrow(935, 548, 728, 550, bend=.2); save(L, 'b2')
L = vlayer('c1', 13.9, 24.2)
L.sticker(1250, 12, ['Every month from 2004 to today'], size=48, rot=-1.5, anchor='ct'); save(L, 'c1')
L = vlayer('c2', 15.0, 20.6)
L.box(1065, 418, 2065, 490, pad=8)
L.sticker(1250, 560, ['Backed-up months turn green'], size=38, rot=-2)
L.arrow(1500, 560, 1560, 505, bend=.2); save(L, 'c2')
L = vlayer('d1', 24.5, 31.5)
L.box(1728, 182, 2212, 330, pad=10)
L.sticker(1690, 12, ['Your own S3, Azure, R2 or a folder.', 'Your keys.'], size=40, rot=-1.5, anchor='rt')
L.arrow(1700, 105, 1755, 172, bend=-.3); save(L, 'd1')
L = vlayer('d2', 26.3, 31.5)
L.sticker(930, 1010, ['Straight from your browser to your bucket.', 'No server in between, no tracking.'], size=38, rot=-2); save(L, 'd2')
L = vlayer('e1', 31.7, 99)
L.scrim(120)
L.sticker(1202, 480, ['Free and open source (MIT)', 'Chrome and Edge  ·  AWS S3  ·  Azure  ·  Cloudflare R2'], size=60, rot=-2, anchor='cc')
L.sticker(1202, 780, ['github.com/ogamaniuk/google-photos-backup'], size=46, rot=1.5, anchor='cc',
          fill=(255, 255, 255, 255), ink=(26, 115, 232, 255)); save(L, 'e1')
json.dump(V, open('vid/overlays.json', 'w'))

# ---------------- gallery (1270x760): raw screenshots + callouts
GW, GH, BG = 1270, 760, (244, 245, 247)


def base_rec(src):
    s = Image.open(src).convert('RGB'); k = GW / s.width
    s = s.resize((GW, round(s.height * k)), Image.LANCZOS)
    c = Image.new('RGB', (GW, GH), BG); c.paste(s.crop((0, 0, GW, min(GH, s.height))), (0, 0))
    return c, k


def base_store(n):
    s = Image.open('C:/instafill/google-backup/docs/store/' + n).convert('RGB').crop((0, 0, 1280, 766)).resize((GW, GH), Image.LANCZOS)
    return s, GW / 1280


def gal(base, k, draw, out):
    L = Layer(GW, GH, lambda x, y: (x * k, y * k), k); draw(L)
    im = base.convert('RGBA'); im.alpha_composite(L.done()); im.convert('RGB').save(out)


b, k = base_rec('ov3.png')
def g1(L):
    L.sticker(1250, 12, ['Your whole Google Photos library, original files'], size=30, rot=-1.5, anchor='ct')
    L.box(362, 500, 622, 552, pad=12)
    L.sticker(720, 440, ['51,799 photos and videos'], size=24, rot=-2)
    L.arrow(715, 505, 645, 527, bend=.3)
    L.box(1728, 182, 2212, 330, pad=10)
    L.sticker(1745, 395, ['To your own S3, Azure, R2', 'or a folder. Your keys.'], size=26, rot=-2)
    L.arrow(1980, 400, 1975, 350, bend=0)
gal(b, k, g1, 'gal/1-overview.png')

b, k = base_rec('src_32.png')
def g2(L):
    L.sticker(1250, 12, ['Every month from 2004 to today'], size=30, rot=-1.5, anchor='ct')
    L.box(1065, 418, 2065, 490, pad=8)
    L.sticker(1250, 570, ['Backed-up months turn green'], size=26, rot=-2)
    L.arrow(1500, 570, 1560, 505, bend=.2)
gal(b, k, g2, 'gal/2-by-date.png')

b, k = base_store('3-setup-aws.png')
def g3(L):
    L.box(922, 96, 1222, 236, pad=6)
    L.sticker(870, 120, ['Paste your key:', 'it fills in and tests itself'], size=26, rot=-2, anchor='rt')
    L.arrow(875, 170, 908, 168, bend=0)
    L.box(926, 260, 1195, 282, pad=5)
    L.sticker(870, 255, ['Step-by-step guide, about 5 minutes'], size=22, rot=1.5, anchor='rt')
    L.arrow(875, 275, 915, 272, bend=0)
gal(b, k, g3, 'gal/3-setup-aws.png')

b, k = base_store('5-storage-class.png')
def g4(L):
    L.box(912, 398, 1228, 534, pad=6)
    L.sticker(860, 420, ['Pick a storage class.', 'See the monthly cost first.'], size=26, rot=-2, anchor='rt')
    L.arrow(865, 470, 900, 466, bend=0)
gal(b, k, g4, 'gal/4-storage-class.png')

b, k = base_store('4-setup-azure.png')
def g5(L):
    L.box(1003, 292, 1118, 319, pad=6)
    L.sticker(880, 330, ['One click: Deploy to Azure'], size=26, rot=-2, anchor='rt')
    L.arrow(885, 345, 992, 312, bend=-.15)
gal(b, k, g5, 'gal/5-setup-azure.png')
print('ok')
