"""Build a 2.5D rig from full-canvas part PNGs (the split prompts' output).

Reads   characters/<name>/raw/<part>.png      every part on the same canvas, at its place on the design
        characters/<name>/rig.config.json     optional: fixes and overrides (see references/rig-format.md)
Writes  characters/<name>/parts/<part>.png    each part cropped to its content (+ padding)
        characters/<name>/rig.json            bounds, draw order, depth, roles, masks, pivots, landmarks, physics
        characters/<name>/qa/landmarks.png    the rest pose with every landmark and joint marked: LOOK AT IT

Part names follow prompts/2_split.md (rear_hair, body, face_base, eye_white_R, ...). Files with other names are
added as plain parts (head or body, by where they sit) with a warning. The landmarks (head centre, eyes, mouth,
shoulders, elbow, wrist, waist...) are measured from the parts; any of them can be overridden in rig.config.json.

Usage (from the project folder):
    python anime25/tools/rig_build.py characters/maru
    python anime25/tools/rig_build.py characters/maru --clean     also re-ink jagged outlines (Nano Banana cut-outs)
Needs Python 3 with numpy and Pillow.
"""
import argparse
import json
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

PAD = 6

# ------------------------------------------------------------------------------------------------ the part table
# id: (group, depth, mesh, extra).  Draw order = this order (back to front).
#   group: body | head | armR | armL | grip     depth: head-turn parallax (nose 1.24 moves most, ears -0.6 the other way)
#   bend: ('head', f) = starts f of the way down the head; 'bottom'/'top' = the part's own lower/upper end
TABLE = [
    ('rear_hair', 'head', -0.55, (12, 16), dict(bend=(('head', 0.56), 'bottom'), phys='hairBack', ramp=True)),
    ('body', 'body', 0, (10, 20), {}),
    ('arm_R_fore', 'armR', 0, (4, 10), dict(role='armFore')),
    ('hand_R_relaxed', 'armR', 0, (4, 6), dict(role='hand', hand=0)),
    ('hand_R_open', 'armR', 0, (4, 6), dict(role='hand', hand=1)),
    ('hand_R_point', 'armR', 0, (4, 6), dict(role='hand', hand=2)),
    ('arm_R_upper', 'armR', 0, (5, 14), dict(role='armUpper')),
    ('arm_R', 'armR', 0, (5, 24), dict(role='arm')),            # a one-piece right arm (no elbow)
    ('arm_L', 'armL', 0, (5, 24), dict(role='arm')),
    ('neck_shadow', 'body', 0, (4, 2), {}),
    ('necklace', 'body', 0, (8, 4), {}),
    ('pendant', 'body', 0, (3, 4), dict(role='pendant', phys='pendant')),
    ('ear_R', 'head', -0.6, (3, 4), {}),
    ('ear_L', 'head', -0.6, (3, 4), {}),
    ('face_base', 'head', 0.35, (12, 14), {}),
    ('blush', 'head', 0.8, (6, 3), dict(role='blush')),
]
for s, ch in (('R', 'R'), ('L', 'G')):
    TABLE += [
        (f'eye_white_{s}', 'head', 0.85, (6, 6), dict(role='eyeWhite', mask=ch)),
        (f'iris_{s}', 'head', 0.85, (4, 4), dict(role='iris', clip=ch)),
        (f'highlight_{s}', 'head', 0.88, (3, 3), dict(role='highlight', clip=ch)),
        (f'eye_star_{s}', 'head', 0.88, (3, 3), dict(role='star', clip=ch)),
        (f'lash_lower_{s}', 'head', 0.86, (6, 3), dict(role='lashLower')),
        (f'lash_upper_{s}', 'head', 0.86, (8, 5), dict(role='lashUpper')),
        (f'eye_closed_{s}', 'head', 0.86, (6, 3), dict(role='eyeClosed')),
        (f'eye_smile_{s}', 'head', 0.86, (6, 3), dict(role='eyeSmile')),
    ]
TABLE += [
    ('nose', 'head', 1.24, (2, 2), {}),
    ('mouth_cavity', 'head', 0.95, (8, 6), dict(role='mouthCavity', mask='B')),
    ('mouth_teeth', 'head', 0.95, (6, 3), dict(role='mouthTeeth', clip='B')),
    ('mouth_tongue', 'head', 0.95, (6, 3), dict(role='mouthTongue', clip='B')),
    ('mouth_closed', 'head', 0.95, (8, 2), dict(role='mouthClosed')),
    ('brow_R', 'head', 0.9, (6, 2), dict(role='brow')),
    ('brow_L', 'head', 0.9, (6, 2), dict(role='brow')),
    ('side_hair_R', 'head', 0.5, (6, 20), dict(bend=(('head', 0.3), 'bottom'), phys='side', ramp=True)),
    ('side_hair_L', 'head', 0.5, (6, 20), dict(bend=(('head', 0.3), 'bottom'), phys='side', ramp=True)),
    ('braid_R', 'head', 0.5, (4, 16), dict(bend=(('head', 0.3), 'bottom'), phys='side', ramp=True)),
    ('braid_L', 'head', 0.5, (4, 16), dict(bend=(('head', 0.3), 'bottom'), phys='side', ramp=True)),
    ('bangs', 'head', 0.9, (14, 12), dict(bend=(('head', 0.2), 'bottom'), phys='bangs', ramp=True)),
    ('brow_R_over', 'head', 0.9, (6, 2), dict(role='brow', src='brow_R', alpha=0.75)),   # brows show through the bangs
    ('brow_L_over', 'head', 0.9, (6, 2), dict(role='brow', src='brow_L', alpha=0.75)),
    ('ahoge', 'head', 0.1, (3, 8), dict(bend=('bottom', 'top'), phys='ahoge')),
    ('hand_grip_R', 'grip', 0, (4, 4), dict(role='grip')),
]
KNOWN = {t[0] for t in TABLE}
ALT = {'eyeClosed', 'eyeSmile', 'star', 'mouthCavity', 'mouthTeeth', 'mouthTongue', 'grip'}   # not in the rest pose
ALT_HANDS = {'hand_R_open', 'hand_R_point'}

PHYS = {
    # f: natural frequency (Hz, lower = floatier), z: damping (lower = more swing), gain: how hard head motion kicks it,
    # grav: how much it keeps hanging down when the head tilts, max: largest bend at the tip (radians)
    'hairBack': dict(f=1.1, z=0.30, gain=0.7, grav=0.35, max=0.06),
    'side': dict(f=1.3, z=0.24, gain=1.0, grav=0.55, max=0.11),
    'bangs': dict(f=1.9, z=0.36, gain=0.6, grav=0.25, max=0.06),
    'ahoge': dict(f=3.0, z=0.11, gain=1.2, grav=0.0, max=0.40),
    'pendant': dict(f=1.5, z=0.16, gain=1.0, grav=0.9, max=0.45),
}


# ------------------------------------------------------------------------------------------------ helpers
def load_part(path):
    im = Image.open(path)
    if path.lower().endswith(('.jpg', '.jpeg')):
        sys.exit(f'{path}: JPG has no transparency. Download the PNG (see prompts/2_split.md).')
    im = im.convert('RGBA')
    a = np.array(im)
    if a[..., 3].min() == 255:      # no transparency: a green screen can be keyed, anything else must be redone
        c = np.concatenate([a[:8, :8, :3].reshape(-1, 3), a[:8, -8:, :3].reshape(-1, 3), a[-8:, :8, :3].reshape(-1, 3), a[-8:, -8:, :3].reshape(-1, 3)])
        g = c.mean(0)
        if g[1] > 180 and g[0] < 90 and g[2] < 90:
            return key_green(a)
        sys.exit(f'{path}: no transparency (solid or checkerboard background). Run rig_check.py and redo this part.')
    return im


def key_green(a):
    """remove a flat green-screen background (soft edge, green spill removed)"""
    f = a[..., :3].astype(float)
    r, g, b = f[..., 0], f[..., 1], f[..., 2]
    greenness = g - np.maximum(r, b)
    alpha = np.clip(1 - (greenness - 30) / 90, 0, 1)
    f[..., 1] = np.minimum(g, np.maximum(r, b) + 8)           # despill
    out = np.dstack([f, alpha * 255]).astype('uint8')
    return Image.fromarray(out)


def bbox(a, thr=8):
    ys, xs = np.where(a > thr)
    if len(xs) == 0:
        return None
    return int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1


def centroid(mask):
    ys, xs = np.where(mask)
    if len(xs) == 0:
        return None
    return [round(float(xs.mean()), 1), round(float(ys.mean()), 1)]


def reink(im, ink=(38, 27, 26)):
    """Smooth jagged cut-out edges: rebuild the silhouette at 4x with a clean, even outline (Nano Banana cut-outs
    often come back stair-stepped)."""
    S = 4
    W, H = im.size
    bb = im.getchannel('A').getbbox()
    if not bb:
        return im
    x0, y0, x1, y1 = max(0, bb[0] - 10), max(0, bb[1] - 10), min(W, bb[2] + 10), min(H, bb[3] + 10)
    w4, h4 = (x1 - x0) * S, (y1 - y0) * S
    c = np.array(im.crop((x0, y0, x1, y1))).astype(float) / 255
    rgb, a = c[..., :3], c[..., 3]
    wgt = (a > 0.6).astype(float)
    pm = Image.fromarray((np.dstack([rgb * wgt[..., None], wgt]) * 255).astype('uint8'))
    fill = rgb.copy()
    todo = a <= 0.6
    for rad in (1.5, 3, 6, 12):
        bl = np.array(pm.filter(ImageFilter.GaussianBlur(rad))).astype(float) / 255
        ok = todo & (bl[..., 3] > 0.03)
        fill[ok] = bl[ok, :3] / bl[ok, 3:4]
        todo &= ~ok
    A = Image.fromarray((a * 255).astype('uint8')).resize((w4, h4), Image.BICUBIC).filter(ImageFilter.GaussianBlur(S * 1.2))
    A = np.clip((np.array(A).astype(float) / 255 - 0.42) / 0.16, 0, 1)
    A = A * A * (3 - 2 * A)
    lum = rgb.mean(-1) * 255
    dark_edge = (lum < 90) & (a > 0.3)
    had_line = np.array(Image.fromarray((dark_edge * 255).astype('uint8')).filter(ImageFilter.MaxFilter(5)).resize((w4, h4), Image.BICUBIC)).astype(float) / 255
    k = int(round(S * 1.15)) * 2 + 1
    er = Image.fromarray((A * 255).astype('uint8')).filter(ImageFilter.MinFilter(k)).filter(ImageFilter.GaussianBlur(S * 0.35))
    rim = np.clip(A - np.array(er).astype(float) / 255, 0, 1) * np.clip(had_line * 2, 0, 1)
    F = np.array(Image.fromarray((np.clip(fill, 0, 1) * 255).astype('uint8')).resize((w4, h4), Image.BICUBIC)).astype(float) / 255
    col = F * (1 - rim[..., None]) + np.array(ink, float) / 255 * rim[..., None]
    pmb = Image.fromarray((np.dstack([col * A[..., None], A]) * 255).astype('uint8'))
    sm = np.array(pmb.resize((x1 - x0, y1 - y0), Image.LANCZOS)).astype(float) / 255
    al = sm[..., 3:4]
    out = np.zeros((H, W, 4), 'uint8')
    out[y0:y1, x0:x1] = np.dstack([np.clip(sm[..., :3] / np.maximum(al, 1e-3), 0, 1) * 255, al * 255]).astype('uint8')
    return Image.fromarray(out)


def place_grip(g, ims, L, size, u):
    """Scale the grip hand to the open hand's width and put it on the model canvas at the right wrist's height
    (the scene then moves it onto the tree trunk)."""
    bb = g.getchannel('A').getbbox()
    g = g.crop(bb)
    ref = next((ims[h] for h in ('hand_R_open', 'hand_R_relaxed', 'hand_R_point') if h in ims), None)
    if ref is not None:
        rb = ref.getchannel('A').point(lambda v: 255 if v > 2 else 0).getbbox()
        k = (rb[2] - rb[0]) / g.width
        g = g.resize((max(1, round(g.width * k)), max(1, round(g.height * k))), Image.LANCZOS)
    wx, wy = L.get('wristR', L['shoulderR'])
    out = Image.new('RGBA', size, (0, 0, 0, 0))
    out.alpha_composite(g, (int(wx - g.width // 2), int(wy + 60 * u - g.height // 2)))
    return out


# ------------------------------------------------------------------------------------------------ landmarks
def guess_landmarks(A, W, H):
    """Measure the landmarks from the parts' alpha masks (A: id -> float alpha 0..1)."""
    L, notes = {}, []
    box = lambda n: bbox((A[n] * 255).astype('uint8')) if n in A else None
    fb = box('face_base') or box('bangs') or box('rear_hair')
    if not fb:
        sys.exit('rig_build: need at least face_base.png (or bangs / rear_hair) to find the head.')
    fw, fh = fb[2] - fb[0], fb[3] - fb[1]
    cx = (fb[0] + fb[2]) / 2
    L['headCenter'] = [round(cx, 1), round(fb[1] + 0.54 * fh, 1)]
    L['headRadius'] = [round(0.56 * fw, 1), round(0.586 * fh, 1)]
    L['neckPivot'] = [round(cx, 1), round(fb[3] - 0.045 * fh, 1)]
    u = L['headRadius'][0] / 235
    eyes = {}
    for s in ('R', 'L'):
        b = box(f'eye_white_{s}')
        if b:
            eyes[s] = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2, b[3] - b[1]]
    if len(eyes) < 2:
        notes.append('no eye_white_R/L: eye landmarks guessed from the face')
        for s, k in (('R', -1), ('L', 1)):
            eyes.setdefault(s, [cx + k * 0.22 * fw, fb[1] + 0.58 * fh, 0.14 * fh])
    L['eyeR'] = [round(eyes['R'][0], 1), round(eyes['R'][1], 1)]
    L['eyeL'] = [round(eyes['L'][0], 1), round(eyes['L'][1], 1)]
    L['lidMeetY'] = round((eyes['R'][1] + eyes['L'][1]) / 2 + 0.02 * (eyes['R'][2] + eyes['L'][2]) / 2, 1)
    mc, cav = box('mouth_closed'), box('mouth_cavity')
    if mc:
        L['mouth'] = [round((mc[0] + mc[2]) / 2, 1), round((mc[1] + mc[3]) / 2 - 0.25 * (mc[3] - mc[1]), 1)]
    elif cav:
        L['mouth'] = [round((cav[0] + cav[2]) / 2, 1), round(cav[1] + 0.25 * (cav[3] - cav[1]), 1)]
    else:
        L['mouth'] = [round(cx, 1), round(fb[1] + 0.82 * fh, 1)]
        notes.append('no mouth parts: mouth guessed from the face')
    body = A.get('body')
    # shoulders: where the top of each arm overlaps the body (the joint), else the arm's top
    for s in ('R', 'L'):
        arm = A.get(f'arm_{s}_upper' if f'arm_{s}_upper' in A else f'arm_{s}')
        if arm is None:
            continue
        b = bbox((arm * 255).astype('uint8'))
        band = np.zeros_like(arm, bool)
        band[b[1]:b[1] + max(4, int(0.3 * L['headRadius'][1])), :] = True
        c = centroid(band & (arm > 0.5) & (body > 0.5)) if body is not None else None
        if not c:
            c = centroid(band & (arm > 0.5))
        L[f'shoulder{s}'] = [c[0], round(c[1] - 0.04 * L['headRadius'][1], 1)]
    if 'shoulderR' not in L or 'shoulderL' not in L:
        y = L['neckPivot'][1] + 0.2 * fh
        L.setdefault('shoulderR', [round(cx - 0.6 * fw, 1), round(y, 1)])
        L.setdefault('shoulderL', [round(cx + 0.6 * fw, 1), round(y, 1)])
        notes.append('no arm parts: shoulders guessed')
    # jointed right arm: the elbow is where the upper arm and forearm overlap, the wrist where forearm and hand overlap
    if 'arm_R_upper' in A and 'arm_R_fore' in A:
        e = centroid((A['arm_R_upper'] > 0.5) & (A['arm_R_fore'] > 0.5))
        if not e:
            bu = bbox((A['arm_R_upper'] * 255).astype('uint8'))
            e = [(bu[0] + bu[2]) / 2, bu[3] - 10 * u]
            notes.append('upper arm and forearm do not overlap: elbow put at the upper arm end (paint a little overlap)')
        L['elbowR'] = [round(e[0], 1), round(e[1], 1)]
        hand = next((A[h] for h in ('hand_R_relaxed', 'hand_R_open', 'hand_R_point') if h in A), None)
        w = centroid((A['arm_R_fore'] > 0.5) & (hand > 0.5)) if hand is not None else None
        if not w:
            bf = bbox((A['arm_R_fore'] * 255).astype('uint8'))
            w = [(bf[0] + bf[2]) / 2, bf[3] - 6 * u]
        L['wristR'] = [round(w[0], 1), round(w[1], 1)]
    sy = (L['shoulderR'][1] + L['shoulderL'][1]) / 2
    L['chestTop'] = round(sy - 0.026 * H, 1)
    L['chestBottom'] = round(sy + 0.12 * H, 1)
    L['hipPivot'] = [round(cx, 1), round(0.86 * H, 1)]
    # waist: the narrowest row of the body between the chest and the hips
    if body is not None:
        y0, y1 = int(L['chestBottom']), int(min(H - 1, L['hipPivot'][1]))
        widths = [(int((body[y] > 0.5).sum()), y) for y in range(y0, y1)]
        widths = [(w, y) for w, y in widths if w > 0.25 * max(1, max(w for w, _ in widths))] if widths else []
        L['waist'] = float(min(widths)[1]) if widths else round(L['chestBottom'] + 0.1 * H, 1)
    else:
        L['waist'] = round(L['chestBottom'] + 0.1 * H, 1)
    return L, notes


def qa_image(path, W, H, parts, crops, L):
    st = Image.new('RGBA', (W, H), (70, 74, 82, 255))
    for q in parts:
        if q.get('role') in ALT or q['id'] in ALT_HANDS:
            continue
        im = crops[q['src'][len('parts/'):-len('.png')]]
        if q.get('alpha', 1) < 1:
            im = im.copy(); im.putalpha(im.getchannel('A').point(lambda v, k=q['alpha']: int(v * k)))
        lay = Image.new('RGBA', (W, H), (0, 0, 0, 0)); lay.paste(im, tuple(q['bounds'][:2]))
        if q.get('clip'):        # irises and highlights stay inside the eye white, as in the engine
            m = next((p for p in parts if p.get('mask') == q['clip']), None)
            if m:
                mk = Image.new('L', (W, H), 0); mk.paste(crops[m['src'][6:-4]].getchannel('A'), tuple(m['bounds'][:2]))
                lay.putalpha(Image.fromarray(np.minimum(np.array(lay.getchannel('A')), np.array(mk))))
        st.alpha_composite(lay)
    k = min(1.0, 1400 / H)
    st = st.resize((int(W * k), int(H * k)), Image.LANCZOS)
    d = ImageDraw.Draw(st)
    def dot(p, col, label):
        x, y = p[0] * k, p[1] * k
        d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=col, outline=(0, 0, 0))
        d.text((x + 9, y - 7), label, fill=col, stroke_width=2, stroke_fill=(0, 0, 0))
    hc, hr = L['headCenter'], L['headRadius']
    d.ellipse([(hc[0] - hr[0]) * k, (hc[1] - hr[1]) * k, (hc[0] + hr[0]) * k, (hc[1] + hr[1]) * k], outline=(255, 220, 0), width=2)
    for name, col in (('headCenter', (255, 220, 0)), ('neckPivot', (255, 140, 0)), ('eyeR', (0, 220, 255)), ('eyeL', (0, 220, 255)),
                      ('mouth', (255, 90, 160)), ('shoulderR', (120, 255, 120)), ('shoulderL', (120, 255, 120)),
                      ('elbowR', (120, 255, 120)), ('wristR', (120, 255, 120)), ('hipPivot', (255, 255, 255))):
        if name in L:
            dot(L[name], col, name)
    for name in ('chestTop', 'chestBottom', 'waist', 'lidMeetY'):
        y = L[name] * k
        d.line([(0, y), (st.width, y)], fill=(255, 255, 255, 90), width=1)
        d.text((6, y - 14), name, fill=(255, 255, 255), stroke_width=2, stroke_fill=(0, 0, 0))
    for q in parts:
        if q.get('bendPivot'):
            dot(q['bendPivot'], (255, 120, 255), q['id'] + ' pivot')
    st.convert('RGB').save(path)


# ------------------------------------------------------------------------------------------------ main
def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('folder', help='the character folder, e.g. characters/maru')
    ap.add_argument('--clean', action='store_true', help='re-ink jagged outlines (hair, face, body, arms, hands)')
    o = ap.parse_args()
    root = o.folder.rstrip('/\\')
    raw = os.path.join(root, 'raw')
    if not os.path.isdir(raw):
        sys.exit(f'No {raw}/ folder. Put the part PNGs there (see prompts/2_split.md).')
    cfg_path = os.path.join(root, 'rig.config.json')
    cfg = json.load(open(cfg_path, encoding='utf-8')) if os.path.exists(cfg_path) else {}
    files = {os.path.splitext(f)[0]: os.path.join(raw, f) for f in sorted(os.listdir(raw))
             if f.lower().endswith(('.png', '.jpg', '.jpeg')) and '_try' not in f}
    skip = set(cfg.get('skip', []))
    files = {k: v for k, v in files.items() if k not in skip}
    if not files:
        sys.exit(f'No part PNGs in {raw}/')
    ims = {k: load_part(v) for k, v in files.items()}
    grip = ims.pop('hand_grip_R', None)          # the grip hand is a new pose on its own canvas: placed below
    sizes = [im.size for im in ims.values()]
    size = max(set(sizes), key=sizes.count)
    W, H = size
    for k, im in ims.items():
        if im.size != size:
            sys.exit(f'{k}: canvas {im.size}, expected {size}. Every part must come back on the same canvas (redo it).')
    # optional nudges from rig_check (part shifted by a few px)
    for k, (dx, dy) in cfg.get('shift', {}).items():
        if k in ims:
            moved = Image.new('RGBA', size, (0, 0, 0, 0)); moved.paste(ims[k], (int(dx), int(dy))); ims[k] = moved
    if o.clean:
        for k in ims:
            if k.startswith(('rear_hair', 'bangs', 'side_hair', 'braid', 'face_base', 'body', 'arm_', 'hand_', 'ear_')):
                ims[k] = reink(ims[k])
    A = {k: np.array(im.getchannel('A')).astype(float) / 255 for k, im in ims.items() if im.size == size}
    L, notes = guess_landmarks(A, W, H)
    L.update(cfg.get('landmarks', {}))
    u = L['headRadius'][0] / 235
    if grip is not None:
        if grip.size != size or 'wristR' in L:
            ims['hand_grip_R'] = place_grip(grip, ims, L, size, u)
        else:
            ims['hand_grip_R'] = grip
    head_top, head_h = L['headCenter'][1] - L['headRadius'][1], 2 * L['headRadius'][1]
    ramp = [round(head_top + 0.167 * head_h, 1), round(head_top + 0.44 * head_h, 1)]
    over = cfg.get('parts', {})

    # the draw list: table parts that exist, then unknown files slotted in by where they sit
    entries = []
    for pid, group, depth, mesh, ex in TABLE:
        src = ex.get('src', pid)
        if src not in ims:
            continue
        if pid == 'arm_R' and 'arm_R_upper' in ims:
            continue
        if pid in ('brow_R_over', 'brow_L_over') and 'bangs' not in ims:
            continue
        entries.append(dict(id=pid, src=src, group=group, depth=depth, mesh=list(mesh), **{k: v for k, v in ex.items() if k != 'src'}))
    for k in ims:
        if k in KNOWN:
            continue
        bb = bbox((A[k] * 255).astype('uint8')) if k in A else None
        if not bb:
            continue
        head = (bb[1] + bb[3]) / 2 < L['neckPivot'][1]
        print(f'  note: "{k}" is not a standard part name: added as a plain {"head" if head else "body"} part (set it in rig.config.json "parts")')
        e = dict(id=k, src=k, group='head' if head else 'body', depth=0.5 if head else 0, mesh=[6, 6])
        idx = next((i for i, q in enumerate(entries) if q['id'] == ('bangs' if head else 'neck_shadow')), len(entries))
        if not head:
            idx = next((i + 1 for i, q in enumerate(entries) if q['id'] == 'body'), idx)
        entries.insert(idx, e)
    for e in entries:
        e.update(over.get(e['id'], {}))

    out_parts = os.path.join(root, 'parts')
    os.makedirs(out_parts, exist_ok=True)
    for f in os.listdir(out_parts):
        if f.endswith('.png'):
            os.remove(os.path.join(out_parts, f))
    crops, bounds = {}, {}
    for e in entries:
        s = e['src']
        if s in bounds:
            continue
        im = ims[s]
        bb = bbox(np.array(im.getchannel('A')), 2)
        if not bb:
            sys.exit(f'{s}: the picture is empty (fully transparent). Redo it.')
        x0, y0, x1, y1 = max(0, bb[0] - PAD), max(0, bb[1] - PAD), min(W, bb[2] + PAD), min(H, bb[3] + PAD)
        crops[s] = im.crop((x0, y0, x1, y1))
        crops[s].save(os.path.join(out_parts, s + '.png'), optimize=True)
        bounds[s] = [x0, y0, x1 - x0, y1 - y0]

    parts = []
    for e in entries:
        q = {k: v for k, v in e.items() if k not in ('bend', 'ramp') and v is not None}
        q['bounds'] = bounds[e['src']]
        q['src'] = f"parts/{e['src']}.png"
        bx, by, bw, bh = q['bounds']
        if e['group'] in ('armR', 'armL'):
            q['pivot'] = L['shoulderR'] if e['group'] == 'armR' else L['shoulderL']
        if e.get('ramp'):
            q['depthRamp'] = ramp
        bend = e.get('bend')
        if bend and e.get('phys'):
            def at(spec):
                if spec == 'bottom':
                    return by + bh - PAD - 8 * u
                if spec == 'top':
                    return by + PAD + 12 * u
                if isinstance(spec, (int, float)):
                    return float(spec)
                return head_top + spec[1] * head_h
            y0, y1 = at(bend[0]), at(bend[1])
            q['bend'] = [round(y0, 1), round(y1, 1)]
            # the pivot: the middle of the strand where it starts to hang free
            a = np.array(crops[e['src']].getchannel('A'))
            yy = int(np.clip(round(y0 - by), 0, a.shape[0] - 1))
            for dy in range(0, a.shape[0]):
                hit = [y for y in (yy + dy, yy - dy) if 0 <= y < a.shape[0] and (a[y] > 128).any()]
                if hit:
                    xs = np.where(a[hit[0]] > 128)[0]
                    q['bendPivot'] = [round(float(bx + (xs.min() + xs.max()) / 2), 1), round(y0, 1)]
                    break
        if e.get('role') == 'pendant':
            q['bendPivot'] = [round(bx + bw / 2, 1), round(by + PAD + 0.12 * (bh - 2 * PAD), 1)]
        parts.append(q)

    physics = {**PHYS, **cfg.get('physics', {})}
    name = cfg.get('name') or os.path.basename(os.path.abspath(root)).capitalize()
    rig = dict(modelName=name, version=1, canvas=[W, H], landmarks=L, physics=physics, parts=parts)
    with open(os.path.join(root, 'rig.json'), 'w', encoding='utf-8') as f:
        json.dump(rig, f, indent=1)
    qa = os.path.join(root, 'qa')
    os.makedirs(qa, exist_ok=True)
    qa_image(os.path.join(qa, 'landmarks.png'), W, H, parts, crops, L)
    print(f'{name}: {len(parts)} parts ({len(bounds)} pictures) -> {root}/rig.json')
    have = {p['id'] for p in parts}
    feats = [('blinks', 'eye_closed_R' in have), ('smile eyes', 'eye_smile_R' in have), ('starry eyes', 'eye_star_R' in have),
             ('lip-sync', 'mouth_cavity' in have), ('elbow + hand poses (wave, point)', 'arm_R_upper' in have),
             ('hair physics', any(p.get('phys') for p in parts)), ('peek grip hand', 'hand_grip_R' in have)]
    print('  features: ' + ', '.join(f"{n} {'yes' if ok else 'NO'}" for n, ok in feats))
    for n in notes:
        print('  note: ' + n)
    print(f'  check the landmarks: {qa}/landmarks.png (dots on the eyes, mouth, shoulders, elbow, wrist; lines at chest and waist)')


if __name__ == '__main__':
    main()
