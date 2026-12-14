"""Check Nano Banana part pictures before building the rig, and say which ones to keep and which to redo.

Reads   characters/<name>/raw/*.png      the parts (and characters/<name>/master.png, the design, if it is there)
Writes  characters/<name>/qa/check.png   a contact sheet: every part on a checkerboard, green = keep, red = redo
        characters/<name>/qa/check.json  the same verdicts as data

Checks, per part:
  - real transparency (not a painted checkerboard, not a solid background; a flat green screen is fine: it gets keyed)
  - PNG, not JPG; the same canvas size as the other parts; not empty
  - lined up with the design (master.png): a part that moved or was rescaled shows up as an offset
  - rear_hair has no face-shaped hole (the "paint the hidden hair in full" line)
  - irises are whole discs; the eye white covers the iris; the open mouth covers the closed mouth
  - the outline colour at the edge (an olive or grey fringe means a fake cut-out or a JPG)
Missing parts are listed with what they add (blinks, lip-sync, wave...).

Usage (from the project folder):
    python anime25/tools/rig_check.py characters/maru
    python anime25/tools/rig_check.py characters/maru --write-shifts    save small offsets to rig.config.json (fixed at build)
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

RECOMMENDED = {
    'rear_hair': 'hair behind the head', 'body': 'the body', 'face_base': 'the face', 'bangs': 'the fringe',
    'side_hair_R': 'hair physics', 'side_hair_L': 'hair physics', 'ear_R': 'ears tuck in on a turn', 'ear_L': 'ears',
    'eye_white_R': 'eyes', 'eye_white_L': 'eyes', 'iris_R': 'gaze', 'iris_L': 'gaze', 'highlight_R': 'eye shine',
    'highlight_L': 'eye shine', 'lash_upper_R': 'blinks', 'lash_upper_L': 'blinks', 'eye_closed_R': 'blinks',
    'eye_closed_L': 'blinks', 'eye_smile_R': 'smile eyes', 'eye_smile_L': 'smile eyes', 'brow_R': 'expressions',
    'brow_L': 'expressions', 'mouth_closed': 'the mouth', 'mouth_cavity': 'lip-sync', 'mouth_tongue': 'lip-sync',
    'nose': 'the nose', 'blush': 'shy blush',
}
OPTIONAL = {
    'eye_star_R': 'starry eyes', 'eye_star_L': 'starry eyes', 'ahoge': 'a springy ahoge', 'arm_R_upper': 'elbow (wave, point)',
    'arm_R_fore': 'elbow (wave, point)', 'hand_R_relaxed': 'hand poses', 'hand_R_open': 'the waving hand',
    'hand_R_point': 'the pointing hand', 'arm_L': 'the left arm', 'hand_grip_R': 'gripping the tree when she peeks',
    'necklace': '', 'pendant': 'a swinging pendant',
}


def checker_score(rgb):
    """how much a corner looks like a painted transparency checkerboard (alternating light greys)"""
    g = rgb.mean(-1)
    if g.std() < 6:
        return 0.0
    light = (g > 150)
    vals = np.unique(np.round(g[light] / 8))
    return float(((g > 150).mean() > 0.95) and len(vals) <= 4 and g.std() > 8)


def edge_fringe(a, rgb):
    """mean colour of the soft edge pixels vs the solid inside: grey/olive edges = a fake or JPG cut-out"""
    edge = (a > 20) & (a < 200)
    inside = a > 250
    if edge.sum() < 50 or inside.sum() < 50:
        return None
    e, i = rgb[edge].mean(0), rgb[inside].mean(0)
    sat = lambda c: float(c.max() - c.min())
    return dict(edge=e.round().tolist(), inside=i.round().tolist(), olive=bool(e[1] > e[2] + 18 and e[1] > e[0] - 4 and sat(e) < 60 and sat(i) > 30))


NOT_IN_DESIGN = ('eye_closed', 'eye_smile', 'eye_star', 'mouth_cavity', 'mouth_tongue', 'mouth_teeth', 'hand_R_open',
                 'hand_R_point', 'hand_grip', 'arm_R_upper', 'arm_R_fore', 'neck_shadow')


def best_shift(part, master, R=32):
    """offset (dx, dy) that lines the part up with the design: the shift where the most of its detail pixels (lines,
    edges, shading steps; flat fill could match anywhere) match the master's colour (within 14 levels). Hidden pixels
    never match, so only the visible detail counts."""
    rgb = part[..., :3].astype(int)
    gx = np.zeros(rgb.shape[:2], int); gy = np.zeros(rgb.shape[:2], int)
    gx[:, :-1] = np.abs(rgb[:, 1:] - rgb[:, :-1]).max(-1)
    gy[:-1] = np.abs(rgb[1:] - rgb[:-1]).max(-1)
    a = (part[..., 3] > 220) & (np.maximum(gx, gy) > 24)
    if a.sum() < 60:
        return None
    ys, xs = np.where(a)
    if len(xs) > 3000:                      # a fixed random sample of the detail pixels is plenty
        pick = np.random.default_rng(1).choice(len(xs), 3000, replace=False)
        ys, xs = ys[pick], xs[pick]
    col = rgb[ys, xs]
    H, W = a.shape

    def score(dx, dy):
        Y, X = ys + dy, xs + dx
        ok = (Y >= 0) & (Y < H) & (X >= 0) & (X < W)
        if ok.mean() < 0.9:
            return 0.0
        m = master[Y[ok], X[ok]]
        close = (np.abs(m[:, :3].astype(int) - col[ok]).max(-1) <= 14) & (m[:, 3] > 220)
        return float(close.sum() / len(xs))

    best = max(((score(dx, dy), dx, dy) for dy in range(-R, R + 1, 2) for dx in range(-R, R + 1, 2)))
    _, bx, by = best
    best = max(((score(dx, dy), dx, dy) for dy in range(by - 2, by + 3) for dx in range(bx - 2, bx + 3)))
    return dict(dx=best[1], dy=best[2], match=round(best[0], 2), match_at_0=round(score(0, 0), 2))


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('folder')
    ap.add_argument('--write-shifts', action='store_true')
    o = ap.parse_args()
    root = o.folder.rstrip('/\\')
    raw = os.path.join(root, 'raw')
    if not os.path.isdir(raw):
        sys.exit(f'No {raw}/ folder. Save the part pictures there (see prompts/2_split.md).')
    files = sorted(f for f in os.listdir(raw) if f.lower().endswith(('.png', '.jpg', '.jpeg', '.webp')))
    if not files:
        sys.exit(f'No pictures in {raw}/')
    mpath = os.path.join(root, 'master.png')
    master = np.array(Image.open(mpath).convert('RGBA')) if os.path.exists(mpath) else None
    ims = {}
    for f in files:
        ims[os.path.splitext(f)[0]] = (f, Image.open(os.path.join(raw, f)))
    sizes = [im.size for k, (f, im) in ims.items() if k != 'hand_grip_R']
    size = max(set(sizes), key=sizes.count) if sizes else None
    if master is not None and (master.shape[1], master.shape[0]) != size:
        print(f'note: master.png is {master.shape[1]}x{master.shape[0]} but the parts are {size[0]}x{size[1]}: alignment not checked')
        master = None

    res = {}
    for k, (f, im) in ims.items():
        bad, warn = [], []
        if f.lower().endswith(('.jpg', '.jpeg')):
            bad.append('JPG: no transparency. Download the PNG')
        a4 = np.array(im.convert('RGBA'))
        a, rgb = a4[..., 3], a4[..., :3]
        if k != 'hand_grip_R' and im.size != size:
            bad.append(f'canvas {im.size[0]}x{im.size[1]}, the others are {size[0]}x{size[1]} (it was cropped or rescaled)')
        if a.min() == 255:
            corners = np.concatenate([rgb[:24, :24].reshape(-1, 3), rgb[:24, -24:].reshape(-1, 3)])
            c = corners.mean(0)
            if c[1] > 180 and c[0] < 90 and c[2] < 90:
                warn.append('green screen (fine: rig_build keys it out)')
            elif checker_score(rgb[:48, :48]) or checker_score(rgb[-48:, -48:]):
                bad.append('a checkerboard is painted in: no real transparency')
            else:
                bad.append('no transparency (solid background)')
        else:
            if (a > 8).sum() < 30:
                bad.append('empty: nothing in the picture')
            elif (a > 8).mean() > 0.9:
                bad.append('covers almost the whole canvas: the background was not removed')
            fr = edge_fringe(a, rgb.astype(float))
            if fr and fr['olive']:
                warn.append('olive/grey fringe on the edge (a JPG or fake cut-out?)')
        if master is not None and not bad and not k.startswith(NOT_IN_DESIGN) and a.min() < 255:
            s = best_shift(a4, master)
            if s and (abs(s['dx']) > 2 or abs(s['dy']) > 2) and s['match'] > 0.45 and s['match'] > s['match_at_0'] + 0.2:
                if abs(s['dx']) > 24 or abs(s['dy']) > 24:
                    bad.append(f"far from its place on the design ({s['dx']:+d}, {s['dy']:+d} px): it was moved or rescaled")
                else:
                    warn.append(f"off by ({s['dx']:+d}, {s['dy']:+d}) px: fixable (--write-shifts)")
                    res.setdefault('_shifts', {})[k] = [s['dx'], s['dy']]
        res[k] = dict(file=f, redo=bad, notes=warn)

    def A(k):
        return np.array(ims[k][1].convert('RGBA'))[..., 3].astype(float) / 255 if k in ims else None
    # rear hair: no face-shaped hole
    if 'rear_hair' in ims and 'face_base' in ims and not res['rear_hair']['redo']:
        fb = A('face_base') > 0.5
        ys, xs = np.where(fb)
        if len(xs):
            cy0, cy1 = ys.min() + 0.2 * (ys.max() - ys.min()), ys.min() + 0.6 * (ys.max() - ys.min())
            cx0, cx1 = xs.min() + 0.25 * (xs.max() - xs.min()), xs.max() - 0.25 * (xs.max() - xs.min())
            win = A('rear_hair')[int(cy0):int(cy1), int(cx0):int(cx1)]
            cov = float((win > 0.5).mean()) if win.size else 1
            if cov < 0.85:
                res['rear_hair']['redo'].append(f'face-shaped hole: only {cov:.0%} of the area behind the face is painted. Use the line "paint the hidden hair behind the face in full"')
    for s in ('R', 'L'):
        ir = A(f'iris_{s}')
        if ir is not None and not res[f'iris_{s}']['redo']:
            ys, xs = np.where(ir > 0.5)
            if len(xs):
                w, h = xs.max() - xs.min() + 1, ys.max() - ys.min() + 1
                if not 0.65 < w / h < 1.4:
                    res[f'iris_{s}']['notes'].append(f'not a round disc ({w}x{h}): the lids may have cut it. Ask for the COMPLETE round iris')
                ew = A(f'eye_white_{s}')
                if ew is not None:
                    core = ir > 0.5
                    cy = int(np.mean(ys))
                    band = core.copy(); band[:cy - 2] = False; band[cy + 3:] = False
                    if band.sum() and (ew[band] > 0.5).mean() < 0.8:
                        res[f'eye_white_{s}']['notes'].append('the eye white does not cover the middle of the iris')
    mc, cav = A('mouth_closed'), A('mouth_cavity')
    if mc is not None and cav is not None:
        ys, xs = np.where(mc > 0.5)
        ys2, xs2 = np.where(cav > 0.5)
        if len(xs) and len(xs2) and (abs(xs.mean() - xs2.mean()) > 0.5 * (xs2.max() - xs2.min()) or abs(ys.mean() - ys2.mean()) > (ys2.max() - ys2.min())):
            res['mouth_cavity']['notes'].append('the open mouth is not where the closed mouth is')

    # ---- report
    shifts = res.pop('_shifts', {})
    keep = [k for k, r in res.items() if not r['redo']]
    redo = [k for k, r in res.items() if r['redo']]
    print(f'{len(res)} pictures: {len(keep)} keep, {len(redo)} redo' + ('' if master is not None else '   (no master.png: alignment not checked)'))
    for k in sorted(res):
        r = res[k]
        tag = 'REDO' if r['redo'] else 'keep'
        msg = '; '.join(r['redo'] + r['notes'])
        print(f'  {tag:4}  {k:16} {msg}')
    missing = [k for k in RECOMMENDED if k not in res]
    if missing:
        print('missing (recommended): ' + ', '.join(f'{k} ({RECOMMENDED[k]})' for k in missing))
    opt = [k for k in OPTIONAL if k not in res]
    if opt:
        print('not there (optional): ' + ', '.join(f'{k}' + (f' ({OPTIONAL[k]})' if OPTIONAL[k] else '') for k in opt))
    if 'arm_R_upper' in res and not ('arm_R_fore' in res and 'hand_R_relaxed' in res):
        print('note: a jointed arm needs arm_R_upper + arm_R_fore + hand_R_relaxed (and hand_R_open for the wave)')
    if shifts:
        if o.write_shifts:
            cfg_path = os.path.join(root, 'rig.config.json')
            cfg = json.load(open(cfg_path, encoding='utf-8')) if os.path.exists(cfg_path) else {}
            cfg.setdefault('shift', {}).update(shifts)
            json.dump(cfg, open(cfg_path, 'w', encoding='utf-8'), indent=1)
            print(f'saved {len(shifts)} offsets to {cfg_path}: rig_build moves those parts back into place')
        else:
            print(f'{len(shifts)} parts are a few px off: run again with --write-shifts to fix them at build time')

    # ---- contact sheet
    qa = os.path.join(root, 'qa')
    os.makedirs(qa, exist_ok=True)
    T, cols = 220, 8
    names = sorted(res)
    rows = (len(names) + cols - 1) // cols
    sheet = Image.new('RGB', (cols * T, rows * (T + 22)), (30, 32, 36))
    chk = Image.new('RGB', (T, T))
    dc = ImageDraw.Draw(chk)
    for y in range(0, T, 11):
        for x in range(0, T, 11):
            dc.rectangle([x, y, x + 10, y + 10], fill=(205, 205, 205) if (x // 11 + y // 11) % 2 else (240, 240, 240))
    d = ImageDraw.Draw(sheet)
    for i, k in enumerate(names):
        im = ims[k][1].convert('RGBA')
        bb = im.getchannel('A').getbbox() or (0, 0, im.width, im.height)
        c = im.crop(bb)
        c.thumbnail((T - 12, T - 12))
        tile = chk.copy().convert('RGBA')
        tile.alpha_composite(c, ((T - c.width) // 2, (T - c.height) // 2))
        x, y = (i % cols) * T, (i // cols) * (T + 22)
        sheet.paste(tile.convert('RGB'), (x, y))
        col = (230, 70, 70) if res[k]['redo'] else (240, 190, 60) if res[k]['notes'] else (90, 200, 110)
        d.rectangle([x, y, x + T - 1, y + T - 1], outline=col, width=4)
        d.text((x + 6, y + T + 4), k, fill=col)
    sheet.save(os.path.join(qa, 'check.png'))
    json.dump(res, open(os.path.join(qa, 'check.json'), 'w', encoding='utf-8'), indent=1)
    print(f'contact sheet: {qa}/check.png')
    sys.exit(1 if redo else 0)


if __name__ == '__main__':
    main()
