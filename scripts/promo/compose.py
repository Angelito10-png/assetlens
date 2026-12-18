"""Compose promo videos and photos from promo-raw/ screenshots and the brand layers made by layers.cjs.
usage: python3 compose.py RAW LAYERS OUT.mp4 lang(el/en) fmt(v/s/w)   or   ... OUTDIR lang p photos"""
import sys, subprocess, numpy as np
from PIL import Image, ImageFilter, ImageDraw
RAW, LAY, OUT, LANG, FMT = sys.argv[1:6]
FPS = 30
W, H = {"v": (1080, 1920), "s": (1080, 1080), "w": (1920, 1080), "p": (1080, 1350)}[FMT]
BOX = {"v": (50, 430, 980, 1350), "s": (60, 268, 960, 712), "w": (110, 232, 1700, 748), "p": (60, 322, 960, 916)}[FMT]  # x,y,w,h
PHOTOS = len(sys.argv) > 6 and sys.argv[6] == "photos"
PAPER = (242, 237, 227)
SRC = f"{RAW}/{LANG}-{'phone' if FMT == 'v' else 'desktop'}"
OTHER = f"{RAW}/{'en' if LANG == 'el' else 'el'}-{'phone' if FMT == 'v' else 'desktop'}"
def L(n): return Image.open(f"{LAY}/{LANG}-{FMT}/{n}").convert("RGBA")
def img(n, d=None): return Image.open(f"{d or SRC}/{n}.png").convert("RGB")
def stack(ims, gap=24):
    w = max(i.width for i in ims); h = sum(i.height for i in ims) + gap * (len(ims) - 1)
    c = Image.new("RGB", (w, h), PAPER); y = 0
    for i in ims: c.paste(i, ((w - i.width) // 2, y)); y += i.height + gap
    return c

class Media:
    """A screenshot fitted to the box: scrolls if taller than the box, else drifts gently."""
    def __init__(self, im):
        bx, by, bw, bh = BOX
        s = bw / im.width
        if im.height * s <= bh * (1.25 if PHOTOS else {"v": 1.8, "s": 1.12, "w": 1.6, "p": 1.25}[FMT]):  # fits (or nearly): fit inside the box
            s = min(bw / im.width, bh / im.height)
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
        self.im = np.asarray(im)
        self.scroll = im.height > bh
        self.w, self.h = im.width, min(im.height, bh)
        self.x = bx + (bw - self.w) // 2
        self.y = by + (bh - self.h) // 2
        # shadow + border frame, drawn once
        fr = Image.new("RGBA", (W, H), (0, 0, 0, 0)); d = ImageDraw.Draw(fr)
        d.rectangle([self.x - 2, self.y + 10, self.x + self.w + 2, self.y + self.h + 16], fill=(26, 24, 20, 60))
        fr = fr.filter(ImageFilter.GaussianBlur(14))
        d = ImageDraw.Draw(fr); d.rectangle([self.x - 2, self.y - 2, self.x + self.w + 1, self.y + self.h + 1], fill=(26, 24, 20, 255))
        base = Image.new("RGBA", (W, H), PAPER + (255,)); base.alpha_composite(fr)
        self.base = np.asarray(base.convert("RGB")).copy()
    def draw(self, f, p):  # p in [0,1]
        f[:] = self.base
        if self.scroll:
            e = 0 if p < .18 else 1 if p > .9 else (1 - np.cos(np.pi * (p - .18) / .72)) / 2
            off = int(e * (self.im.shape[0] - self.h))
            f[self.y:self.y + self.h, self.x:self.x + self.w] = self.im[off:off + self.h]
        else:
            f[self.y:self.y + self.h, self.x:self.x + self.w] = self.im
def over(f, layer):  # alpha composite an RGBA numpy layer onto f
    a = layer[..., 3:4].astype(np.uint16)
    f[:] = ((layer[..., :3] * a + f.astype(np.uint16) * (255 - a)) // 255).astype(np.uint8)

class Scene:
    def __init__(self, dur, cap=None, medias=(), full=None):
        self.dur, self.medias = dur, [Media(m) for m in medias]
        self.cap = np.asarray(L(f"cap{cap}.png")) if cap is not None else None
        self.full = np.asarray(full.convert("RGB")) if full is not None else None
    def frame(self, t):
        f = np.empty((H, W, 3), np.uint8)
        if self.full is not None:
            f[:] = self.full; return f
        n = len(self.medias); seg = self.dur / n; i = min(int(t / seg), n - 1)
        self.medias[i].draw(f, (t - i * seg) / seg)
        xf = .35  # crossfade between images inside a scene
        if i + 1 < n and t > (i + 1) * seg - xf:
            g = np.empty_like(f); self.medias[i + 1].draw(g, 0)
            a = (t - ((i + 1) * seg - xf)) / xf
            f = (f * (1 - a) + g * a).astype(np.uint8)
        over(f, self.cap); return f

hero = img("crypto-longterm-part0")
def col(n, d=None, box=(265, 0, 1175, 900)):
    """Desktop viewport shot cropped to the main column (square-ish), for the smaller formats."""
    im = img(n, d)
    if FMT == "v" or FMT == "w": return im
    s = im.width / 1440
    return im.crop(tuple(int(v * s) for v in box))
def pick(v, other):
    return v if FMT == "v" else other
def profiles():
    import os
    k = "card" if FMT == "v" else "hero"
    if os.path.exists(f"{SRC}/profile-aggressive-{k}.png"):
        return [img(f"profile-{p}-{k}") for p in ("aggressive", "defensive", "longterm")]
    return [hero, img("crypto-aggressive-hero"), img("crypto-defensive-hero")]
scenes = [
    Scene(2.6, full=L("intro.png")),
    Scene(3.6, 0, [pick(img("crypto-card"), hero)]),
    Scene(4.5, 1, profiles()[-1:] if PHOTOS else profiles()),
    Scene(4.4, 2, [img("crypto-longterm-part4").crop((0, 0, 1680, 1560)) if PHOTOS else img("crypto-longterm-part4")]),
    Scene(3.6, 3, [img("crypto-longterm-part2")]),
    Scene(4.2, 4, [stack([img("stock-live"), img("stock-fv")])]),
    Scene(4.0, 5, [img("portfolio-part0")]),
    Scene(3.8, 6, [img("invest-calc")]),
    Scene(4.4, 7, [col("library-search", box=(180, 90, 1260, 900)), pick(img("helper"), img("helper") if FMT == "w" else img("helper-panel"))]),
    Scene(4.0, 8, [col("dark-crypto-top"), col("crypto-top", OTHER)]),
    Scene(3.8, full=L("outro.png")),
]
X = .4  # crossfade between scenes
starts, t0 = [], 0
for s in scenes: starts.append(t0); t0 += s.dur - X
total = t0 + X
ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                       "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-movflags", "+faststart", OUT], stdin=subprocess.PIPE)
stills = [float(x) for x in (sys.argv[6].split(",") if len(sys.argv) > 6 and not PHOTOS else [])]
if PHOTOS:  # one still per scene, first image, scrolled to the top
    import os; os.makedirs(OUT, exist_ok=True)
    for i, sc in enumerate(scenes):
        if sc.full is not None and i == 0: continue
        for j, m in enumerate(sc.medias or [None]):
            f = np.empty((H, W, 3), np.uint8)
            if m is None: f[:] = sc.full
            else: m.draw(f, 0); over(f, sc.cap)
            Image.fromarray(f).save(f"{OUT}/{i:02d}{'abcdef'[j] if len(sc.medias) > 1 else ''}.png")
    sys.exit()
for k in range(int(total * FPS)):
    t = k / FPS
    i = max(j for j in range(len(scenes)) if starts[j] <= t)
    f = scenes[i].frame(min(t - starts[i], scenes[i].dur))
    if i > 0 and t - starts[i] < X:
        g = scenes[i - 1].frame(t - starts[i - 1]); a = (t - starts[i]) / X
        f = (g * (1 - a) + f * a).astype(np.uint8)
    if stills:
        if any(abs(t - s) < .5 / FPS for s in stills): Image.fromarray(f).save(f"{OUT}.{t:.1f}.png")
        continue
    ff.stdin.write(f.tobytes())
ff.stdin.close(); ff.wait()
print(OUT, round(total, 1), "s")
