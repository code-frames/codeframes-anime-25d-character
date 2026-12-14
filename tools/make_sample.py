"""Draw a simple test character ("Maru") in code, as separate full-canvas part PNGs, exactly the way the split
prompts ask Nano Banana for them. Use it to test the whole pipeline (check -> build -> render) before you make your
own character. Maru is deliberately plain: your Nano Banana art replaces her.

Writes  characters/maru/raw/<part>.png   (each part on the same 1024 x 1366 canvas)
        characters/maru/master.png       (all parts stacked: the "design" picture)
        characters/maru/aiueo.wav        a test "voice": five buzzes for a, i, u, e, o (to test lip-sync)

Usage (from the project folder):  python anime25/tools/make_sample.py [characters/maru]
Needs Python 3 with numpy and Pillow (pip install numpy pillow).
"""
import math
import os
import sys
import wave

import numpy as np

from PIL import Image, ImageDraw, ImageFilter

S = 2                      # drawn at 2x, then scaled down (smooth edges)
W, H = 1024, 1366
INK = (58, 40, 48, 255)
SKIN, SKIN_SH = (255, 228, 212, 255), (240, 196, 182, 255)
HAIR, HAIR_SH, HAIR_HI = (92, 64, 96, 255), (66, 44, 72, 255), (130, 98, 132, 255)
DRESS, DRESS_SH = (96, 150, 196, 255), (70, 116, 162, 255)
COLLAR = (250, 248, 240, 255)


def canvas():
    im = Image.new('RGBA', (W * S, H * S), (0, 0, 0, 0))
    return im, ImageDraw.Draw(im)


def s(*v):
    return [x * S for x in v]


def done(im):
    return im.resize((W, H), Image.LANCZOS)


def ellipse(d, cx, cy, rx, ry, fill, ink=INK, lw=3):
    d.ellipse(s(cx - rx, cy - ry, cx + rx, cy + ry), fill=fill, outline=ink, width=lw * S if ink else 0)


def poly(d, pts, fill, ink=INK, lw=3):
    p = [(x * S, y * S) for x, y in pts]
    d.polygon(p, fill=fill)
    if ink:
        d.line(p + [p[0]], fill=ink, width=lw * S, joint='curve')


def limb(d, a, b, r0, r1, fill, ink=INK):
    """a tapered limb from a to b (round ends)"""
    ax, ay = a
    bx, by = b
    ang = math.atan2(by - ay, bx - ax) + math.pi / 2
    c, sn = math.cos(ang), math.sin(ang)
    pts = [(ax + c * r0, ay + sn * r0), (bx + c * r1, by + sn * r1), (bx - c * r1, by - sn * r1), (ax - c * r0, ay - sn * r0)]
    for (x, y, r) in ((ax, ay, r0), (bx, by, r1)):
        d.ellipse(s(x - r - 1.5, y - r - 1.5, x + r + 1.5, y + r + 1.5), fill=ink)
    p = [(x * S, y * S) for x, y in pts]
    d.line(p[:2], fill=ink, width=6 * S)
    d.line(p[2:], fill=ink, width=6 * S)
    d.polygon(p, fill=fill)
    for (x, y, r) in ((ax, ay, r0), (bx, by, r1)):
        d.ellipse(s(x - r + 1.5, y - r + 1.5, x + r - 1.5, y + r - 1.5), fill=fill)


def curve(d, pts, fill, width):
    d.line([(x * S, y * S) for x, y in pts], fill=fill, width=int(width * S), joint='curve')


def bez(p0, p1, p2, n=24):
    return [((1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * p1[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * p1[1] + t * t * p2[1])
            for t in (i / n for i in range(n + 1))]


HX, HY = 512, 330          # head centre
EYES = {'R': 450, 'L': 574}  # her right eye is on the viewer's left
EY = 352


def parts():
    P = {}
    # ---- rear hair: one solid mass behind the head, no face-shaped hole
    im, d = canvas()
    poly(d, [(338, 300)] + bez((338, 300), (330, 120), (512, 112)) + bez((512, 112), (694, 120), (686, 300))
         + [(700, 520), (660, 600), (600, 610), (512, 560), (424, 610), (364, 600), (324, 520)], HAIR_SH)
    P['rear_hair'] = done(im)
    # ---- body: neck (painted up under the jaw) + dress, no arms
    im, d = canvas()
    poly(d, [(482, 430), (542, 430), (546, 585), (478, 585)], SKIN, ink=None)
    d.line(s(482, 470, 478, 585), fill=INK, width=3 * S)
    d.line(s(542, 470, 546, 585), fill=INK, width=3 * S)
    poly(d, [(400, 580), (624, 580), (640, 640), (612, 830), (700, 1366), (324, 1366), (412, 830), (384, 640)], DRESS)
    poly(d, [(452, 580), (572, 580), (512, 650)], COLLAR, lw=2)
    poly(d, [(414, 812), (610, 812), (606, 846), (418, 846)], DRESS_SH, lw=2)
    for x in (420, 470, 554, 604):
        d.line(s(x, 880, x + (x - 512) * 0.18, 1350), fill=DRESS_SH, width=3 * S)
    P['body'] = done(im)
    # ---- right arm (viewer's left), jointed: upper arm, forearm, three hands
    sh, el, wr = (404, 604), (368, 800), (344, 978)
    im, d = canvas(); limb(d, sh, el, 34, 25, DRESS); P['arm_R_upper'] = done(im)
    im, d = canvas(); limb(d, (el[0] + 2, el[1] - 22), wr, 23, 19, SKIN); P['arm_R_fore'] = done(im)
    im, d = canvas(); ellipse(d, 338, 1016, 28, 42, SKIN); P['hand_R_relaxed'] = done(im)
    im, d = canvas()
    for k in range(4):
        limb(d, (330 + k * 8, 1010), (306 + k * 15, 1080 - abs(k - 1.5) * 8), 9, 7, SKIN)
    ellipse(d, 340, 1012, 30, 30, SKIN)
    limb(d, (360, 1000), (382, 1040), 9, 7, SKIN)
    P['hand_R_open'] = done(im)
    im, d = canvas(); ellipse(d, 340, 1008, 27, 30, SKIN); limb(d, (336, 1020), (330, 1092), 9, 7, SKIN); P['hand_R_point'] = done(im)
    # ---- left arm (viewer's right), one piece
    im, d = canvas()
    limb(d, (686, 1016), (680, 978), 20, 20, SKIN)
    limb(d, (656, 800), (680, 978), 23, 19, SKIN)
    limb(d, (620, 604), (656, 800), 34, 25, DRESS)
    ellipse(d, 686, 1016, 28, 42, SKIN)
    P['arm_L'] = done(im)
    # ---- ears, face
    for side, x in (('R', 362), ('L', 662)):
        im, d = canvas(); ellipse(d, x, 350, 18, 32, SKIN); d.arc(s(x - 9, 335, x + 9, 370), 90 if side == 'R' else -90, 270 if side == 'R' else 90, fill=SKIN_SH, width=3 * S); P[f'ear_{side}'] = done(im)
    im, d = canvas()
    poly(d, bez((370, 300), (366, 150), (512, 150)) + bez((512, 150), (658, 150), (654, 300)) + bez((654, 300), (650, 430), (512, 500)) + bez((512, 500), (374, 430), (370, 300)), SKIN)
    P['face_base'] = done(im)
    im, d = canvas()
    for x in (EYES['R'] - 18, EYES['L'] + 18):
        d.ellipse(s(x - 36, 392, x + 36, 418), fill=(255, 150, 160, 120))
    P['blush'] = done(im).filter(ImageFilter.GaussianBlur(5))
    # ---- eyes (7 layers each)
    for side, cx in EYES.items():
        im, d = canvas(); ellipse(d, cx, EY, 36, 28, (255, 255, 255, 255), ink=None); d.arc(s(cx - 34, EY - 26, cx + 34, EY + 26), 200, 340, fill=(214, 214, 228, 255), width=4 * S); P[f'eye_white_{side}'] = done(im)
        im, d = canvas()
        d.ellipse(s(cx - 24, EY - 26, cx + 24, EY + 26), fill=(84, 60, 120, 255))
        d.ellipse(s(cx - 19, EY - 12, cx + 19, EY + 24), fill=(150, 112, 190, 255))
        d.ellipse(s(cx - 10, EY - 10, cx + 10, EY + 10), fill=(40, 26, 56, 255))
        P[f'iris_{side}'] = done(im)
        im, d = canvas(); ellipse(d, cx - 9, EY - 10, 8, 8, (255, 255, 255, 255), ink=None); ellipse(d, cx + 10, EY + 12, 4, 4, (255, 255, 255, 255), ink=None); P[f'highlight_{side}'] = done(im)
        im, d = canvas()
        st = [(cx + (13 if k % 2 == 0 else 4) * math.cos(k * math.pi / 4 - math.pi / 2), EY - 2 + (13 if k % 2 == 0 else 4) * math.sin(k * math.pi / 4 - math.pi / 2)) for k in range(8)]
        poly(d, st, (255, 255, 236, 255), ink=None)
        P[f'eye_star_{side}'] = done(im)
        im, d = canvas()
        curve(d, bez((cx - 40, EY - 6), (cx, EY - 42), (cx + 40, EY - 4)), INK, 7)
        wing = 1 if side == 'L' else -1
        curve(d, [(cx + wing * 38, EY - 5), (cx + wing * 48, EY - 12)], INK, 5)
        curve(d, bez((cx - 30, EY - 30), (cx, EY - 50), (cx + 30, EY - 30)), (120, 80, 90, 255), 2.5)
        P[f'lash_upper_{side}'] = done(im)
        im, d = canvas(); curve(d, bez((cx - 38, EY - 2), (cx, EY + 16), (cx + 38, EY - 2)), INK, 6); P[f'eye_closed_{side}'] = done(im)
        im, d = canvas(); curve(d, bez((cx - 34, EY + 8), (cx, EY - 20), (cx + 34, EY + 8)), INK, 6); P[f'eye_smile_{side}'] = done(im)
        im, d = canvas(); curve(d, bez((cx - 32, EY - 58), (cx, EY - 72), (cx + 32, EY - 60)), HAIR_SH, 6); P[f'brow_{side}'] = done(im)
    # ---- nose, mouth
    im, d = canvas(); curve(d, [(514, 392), (508, 404), (514, 406)], (196, 140, 130, 255), 3); P['nose'] = done(im)
    im, d = canvas(); curve(d, bez((492, 440), (512, 452), (532, 440)), INK, 4); P['mouth_closed'] = done(im)
    im, d = canvas(); poly(d, bez((486, 436), (512, 432), (538, 436)) + bez((538, 436), (536, 470), (512, 472)) + bez((512, 472), (488, 470), (486, 436)), (150, 52, 66, 255), ink=(110, 50, 56, 255), lw=3); P['mouth_cavity'] = done(im)
    im, d = canvas(); ellipse(d, 512, 464, 17, 9, (240, 140, 150, 255), ink=None); P['mouth_tongue'] = done(im)
    # ---- side locks, bangs, ahoge
    for side, x, k in (('R', 372, -1), ('L', 652, 1)):
        im, d = canvas()
        poly(d, bez((x - 30 * k, 230), (x - 8 * k, 420), (x + 2 * k, 640)) + [(x + 30 * k, 600)] + bez((x + 34 * k, 600), (x + 40 * k, 420), (x + 28 * k, 240)), HAIR)
        curve(d, bez((x, 300), (x + 10 * k, 460), (x + 14 * k, 590)), HAIR_HI, 5)
        P[f'side_hair_{side}'] = done(im)
    im, d = canvas()
    top = bez((350, 330), (330, 120), (512, 116)) + bez((512, 116), (694, 120), (674, 330))
    fringe = [(674, 330), (640, 270), (612, 318), (580, 250), (548, 312), (512, 246), (476, 312), (444, 250), (412, 318), (384, 270), (350, 330)]
    poly(d, top + fringe, HAIR)
    curve(d, bez((420, 170), (512, 140), (604, 170)), HAIR_HI, 7)
    P['bangs'] = done(im)
    im, d = canvas(); curve(d, bez((508, 132), (500, 70), (556, 64)), INK, 13); curve(d, bez((508, 132), (500, 70), (556, 64)), HAIR, 7); P['ahoge'] = done(im)
    return P


def test_voice(path, sr=24000):
    """five vowel-like buzzes (two formants each), 0.32 s apart: a i u e o. Not a real voice: only for testing."""
    F = {'a': (800, 1200), 'i': (300, 2300), 'u': (320, 800), 'e': (500, 1900), 'o': (500, 900)}
    y = np.zeros(int(sr * 2.4))
    for k, v in enumerate('aiueo'):
        t = np.arange(int(sr * 0.26)) / sr
        f0 = 220 * (1 + 0.05 * np.sin(2 * np.pi * 3 * t))
        ph = 2 * np.pi * np.cumsum(f0) / sr
        src = sum(np.sin(h * ph) / h for h in range(1, 16))
        sig = sum(src * (1 + np.cos(2 * np.pi * f * t)) * a for f, a in zip(F[v], (0.6, 0.3)))
        env = np.minimum(1, t / 0.03) * np.minimum(1, (0.26 - t) / 0.06)
        i0 = int(sr * (0.2 + 0.42 * k))
        y[i0:i0 + len(t)] += sig * env
    y = (y / np.abs(y).max() * 0.6 * 32767).astype(np.int16)
    with wave.open(path, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes(y.tobytes())


ORDER = ['rear_hair', 'body', 'arm_R_fore', 'hand_R_relaxed', 'arm_R_upper', 'arm_L', 'ear_R', 'ear_L', 'face_base', 'blush',
         'eye_white_R', 'iris_R', 'highlight_R', 'lash_upper_R', 'eye_white_L', 'iris_L', 'highlight_L', 'lash_upper_L',
         'nose', 'mouth_closed', 'brow_R', 'brow_L', 'side_hair_R', 'side_hair_L', 'bangs', 'ahoge']


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else os.path.join('characters', 'maru')
    raw = os.path.join(out, 'raw')
    os.makedirs(raw, exist_ok=True)
    P = parts()
    for name, im in P.items():
        im.save(os.path.join(raw, name + '.png'))
    master = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for name in ORDER:
        if name in ('iris_R', 'iris_L', 'highlight_R', 'highlight_L'):   # the eye white clips them
            eye = P['eye_white_' + name[-1]].getchannel('A')
            m = Image.new('RGBA', (W, H)); m.paste(P[name], (0, 0), Image.fromarray(np.minimum(np.array(eye), np.array(P[name].getchannel('A')))))
            master.alpha_composite(m)
        else:
            master.alpha_composite(P[name])
    master.save(os.path.join(out, 'master.png'))
    test_voice(os.path.join(out, 'aiueo.wav'))
    print(f'{len(P)} parts -> {raw}, master -> {out}/master.png')


if __name__ == '__main__':
    main()
