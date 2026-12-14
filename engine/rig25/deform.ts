// Vertex deformation: every mesh vertex goes through
//   1. its part's own motion (blink, mouth shape, gaze, brow, hair bend, arm swing, pendant swing)
//   2. the head (turn parallax by depth, nod, roll about the neck)  - head parts only
//   3. the body (breathing, sway about the hips, position)          - every part, so the head rides on the neck
import type {Rig, RigPart} from './types';
import type {Params} from './params';
import {smoothstep} from './params';

const DEG = Math.PI / 180;
// Distances below are for a reference head 470 px wide (headRadius.x = 235) and scale with the rig's own head,
// so any canvas size works.
export const YAW_PX = 62;     // a full head turn (yaw = 1, about 20 degrees) moves the nose this far
export const PITCH_PX = 42;
// irises sit a little toward the nose, so she looks at the camera instead of past it
export const EYE_CONVERGE_PX = 9;
/** the rig's size relative to the reference head */
export const unit = (rig: Rig) => rig.landmarks.headRadius[0] / 235;

// per-rig geometry, measured once from the parts' own boxes: the eye openings and the open mouth
type Geo = {u: number; eye: Record<'L' | 'R', {top: number; h: number; hw: number}>; cavTop: number; cavBot: number; mouthHW: number};
const GEO = new WeakMap<Rig, Geo>();
export const geo = (rig: Rig): Geo => {
  let g = GEO.get(rig);
  if (g) return g;
  const L = rig.landmarks, u = unit(rig);
  const eyeBox = (side: 'L' | 'R') => {
    const q = rig.parts.find((p) => p.role === 'eyeWhite' && p.id.endsWith('_' + side));
    if (q) return {top: q.bounds[1], h: q.bounds[3], hw: q.bounds[2] / 2 - 2.5 * u};
    const c = side === 'L' ? L.eyeL : L.eyeR;
    return {top: c[1] - 40 * u, h: 81 * u, hw: 48 * u};
  };
  const cav = rig.parts.find((p) => p.role === 'mouthCavity');
  const [, cy, cw, ch] = cav ? cav.bounds : [0, L.mouth[1] - 20 * u, 134 * u, 79 * u];
  g = {u, eye: {L: eyeBox('L'), R: eyeBox('R')}, cavTop: cy + 0.08 * ch, cavBot: cy + ch - 0.09 * ch, mouthHW: (cw / 2) * 0.9};
  GEO.set(rig, g);
  return g;
};

const rot = (x: number, y: number, cx: number, cy: number, a: number): [number, number] => {
  const c = Math.cos(a), s = Math.sin(a);
  const dx = x - cx, dy = y - cy;
  return [cx + c * dx - s * dy, cy + s * dx + c * dy];
};

export const headPoint = (rig: Rig, p: Params, depth: number, x: number, y: number): [number, number] => {
  const L = rig.landmarks;
  const u = (x - L.headCenter[0]) / L.headRadius[0];
  const v = (y - L.headCenter[1]) / L.headRadius[1];
  const k = unit(rig);
  // depth only acts inside the head's oval: the outer hair silhouette (shared by every hair layer)
  // moves as one piece, so a turn never shows a doubled outline
  const prof = Math.sqrt(Math.max(0, 1 - u * u)) * Math.sqrt(Math.max(0, 1 - v * v));
  x += p.headYaw * YAW_PX * k * (0.12 + depth * prof);
  y += p.headPitch * PITCH_PX * k * (0.1 + depth * prof);
  return rot(x, y, L.neckPivot[0], L.neckPivot[1], p.headRoll * DEG);
};

export const bodyPoint = (rig: Rig, p: Params, x: number, y: number): [number, number] => {
  const L = rig.landmarks;
  // breathing: the chest and everything above it rise a little
  const w = 1 - smoothstep(L.chestTop, L.chestBottom, y);
  y -= p.breath * 3.2 * unit(rig) * w;
  [x, y] = rot(x, y, L.hipPivot[0], L.hipPivot[1], p.bodySway * DEG);
  return [x + p.bodyX, y + p.bodyY];
};

// where a hair strand / pendant is attached, in the final picture (physics anchor)
export const anchorPoint = (rig: Rig, p: Params, part: RigPart): [number, number] => {
  const piv = part.bendPivot!;
  let [x, y] = piv;
  if (part.group === 'head') [x, y] = headPoint(rig, p, part.depth, x, y);
  return bodyPoint(rig, p, x, y);
};

type Eye = {side: 'L' | 'R'; cx: number; open: number; vis: number};
const eyeOf = (rig: Rig, p: Params, id: string): Eye => {
  const side = id.endsWith('_L') ? 'L' : 'R';
  const cx = side === 'L' ? rig.landmarks.eyeL[0] : rig.landmarks.eyeR[0];
  const open = (side === 'L' ? p.blinkL : p.blinkR) * (1 - p.eyeSmile);
  return {side, cx, open, vis: smoothstep(0.07, 0.1, open)};   // near-instant switch: anime blinks cut, never cross-fade
};

// opacity of a part this frame (before its own alpha)
export const partAlpha = (rig: Rig, p: Params, part: RigPart): number => {
  const a = part.alpha ?? 1;
  switch (part.role) {
    case 'blush': return a * p.blush;
    case 'eyeWhite': case 'iris': case 'lashUpper': case 'lashLower': return a * eyeOf(rig, p, part.id).vis;
    case 'highlight': return a * eyeOf(rig, p, part.id).vis * (1 - 0.75 * p.starEyes);
    case 'star': return a * eyeOf(rig, p, part.id).vis * p.starEyes;
    case 'eyeClosed': return a * (1 - eyeOf(rig, p, part.id).vis) * (1 - p.eyeSmile);
    case 'eyeSmile': return a * (1 - eyeOf(rig, p, part.id).vis) * p.eyeSmile;
    case 'mouthCavity': return a * smoothstep(0.02, 0.12, p.mouthH);
    case 'mouthTeeth': return a * p.teeth;
    case 'mouthTongue': return a * p.tongue;
    case 'mouthClosed': return a * (1 - smoothstep(0.05, 0.2, p.mouthH));
    case 'hand': return Math.round(p.handR) === part.hand ? a : 0;
    case 'armInk': return a * (1 - smoothstep(25, 70, Math.abs(p.elbowR)));   // gone while the elbow is folded
    case 'armCap': return a * smoothstep(25, 70, Math.abs(p.elbowR));         // the elbow tip's outline, only when bent
    case 'armCrease': {   // straight arm or deep fold: drawn; half bend: hidden (it would stick out past the notch)
      const e = Math.abs(p.elbowR);
      return a * Math.max(1 - smoothstep(25, 70, e), smoothstep(118, 138, e));
    }
    case 'grip': return a * p.grip;
    default: return a;
  }
};

// rest -> deformed positions (model space), for one part
export const deformPart = (rig: Rig, p: Params, part: RigPart, rest: Float32Array, out: Float32Array, bendAngle: number) => {
  const L = rig.landmarks;
  const G = geo(rig), U = G.u;
  const role = part.role;
  const eye = role && role !== 'brow' && /^(eye|iris|highlight|star|lash)/.test(role) ? eyeOf(rig, p, part.id) : null;
  const E = eye ? G.eye[eye.side] : G.eye.R;
  const lid = L.lidMeetY;
  const [mx, my] = L.mouth;
  const sy = Math.max(0.02, p.mouthH);
  const cavTop = G.cavTop, cavBot = G.cavBot;
  const browSign = part.id.startsWith('brow_L') ? 1 : -1;
  const [bx, by, bw, bh] = part.bounds;
  const bcx = bx + bw / 2, bcy = by + bh / 2;
  for (let i = 0; i < rest.length; i += 2) {
    let x = rest[i], y = rest[i + 1];
    // ---- 1. the part's own motion
    switch (role) {
      case 'eyeWhite': {
        const o = Math.max(0.03, eye!.open);
        y = y < lid ? lid + (y - lid) * o : lid + (y - lid) * (0.4 + 0.6 * o);
        break;
      }
      case 'lashUpper': {
        const u = Math.min(1.3, Math.abs(x - eye!.cx) / E.hw);
        const lineY = E.top + 0.1 * E.h + 0.37 * E.h * u * u;          // the lid line's height across the eye
        const drop = Math.max(0, lid - lineY) * (1 - eye!.open);
        y += drop * (0.3 + 0.7 * smoothstep(E.top - 0.17 * E.h, E.top + 0.05 * E.h, y));     // the crease above moves less
        break;
      }
      case 'lashLower':
        y -= (1 - eye!.open) * 6 * U;
        break;
      case 'iris':
        if (p.irisScale !== 1) { x = bcx + (x - bcx) * p.irisScale; y = bcy + (y - bcy) * p.irisScale; }
        x += (p.gazeX * 12 + (eye!.side === 'R' ? 1 : -1) * EYE_CONVERGE_PX) * U; y += p.gazeY * 9 * U;
        break;
      case 'highlight': case 'star':
        if (p.irisScale !== 1) { x = bcx + (x - bcx) * p.irisScale; y = bcy + (y - bcy) * p.irisScale; }
        x += (p.gazeX * 8 + (eye!.side === 'R' ? 1 : -1) * EYE_CONVERGE_PX) * U; y += p.gazeY * 6 * U;
        break;
      case 'brow': {
        [x, y] = rot(x, y, bcx, bcy, browSign * p.browAngle * 13 * DEG);
        y += (-p.browY * 20 + (1 - Math.min(p.blinkL, p.blinkR)) * 2.5) * U;
        break;
      }
      case 'mouthCavity': {
        const u = (x - mx) / G.mouthHW;
        x = mx + (x - mx) * p.mouthSx;
        y = my + (y - my) * sy;
        // round vowels: arch the top lip and lift the corners' bottom, so the shape reads as an O
        if (y < my) y -= p.mouthRound * 9 * U * sy * Math.max(0, 1 - u * u);
        else y -= p.mouthRound * 6 * U * sy * Math.min(1, u * u);
        break;
      }
      case 'mouthTeeth': {
        // teeth hang from the top lip and shrink with small openings, so they never poke out below it
        const top = my + (cavTop - my) * sy;
        x = mx + (x - mx) * p.mouthSx;
        y = top + (y - cavTop) * Math.min(1, 0.25 + sy * 0.9);
        break;
      }
      case 'mouthTongue':
        x = mx + (x - mx) * p.mouthSx;
        y += (cavBot - my) * (sy - 1);
        break;
      case 'mouthClosed':
        x = mx + (x - mx) * (0.5 + 0.5 * p.mouthSx);
        break;
      case 'arm': {
        const [px, py] = part.pivot!;
        const out_ = part.group === 'armR' ? p.armR : -p.armL;
        const w = smoothstep(py - 20 * U, py + 70 * U, y);
        [x, y] = rot(x, y, px, py, out_ * DEG * w);
        break;
      }
      // the jointed right arm: wrist -> elbow -> shoulder, each a rigid turn about its joint (forward kinematics)
      case 'armUpper': case 'armInk': case 'armCap': case 'armCrease': case 'armFore': case 'hand': {
        const sh = part.pivot!, el = L.elbowR!, wr = L.wristR!;
        if (role === 'hand') [x, y] = rot(x, y, wr[0], wr[1], p.wristR * DEG);
        const upper = role === 'armUpper' || role === 'armInk' || role === 'armCap' || role === 'armCrease';
        if (!upper && p.foreLen !== 1) {
          // foreshorten along the forearm's rest axis (elbow -> wrist); the hand rides along with the wrist
          const ax = wr[0] - el[0], ay = wr[1] - el[1], al = Math.hypot(ax, ay), dx = ax / al, dy = ay / al;
          const vx = x - el[0], vy = y - el[1], along = vx * dx + vy * dy, k = (p.foreLen - 1) * along;
          x += dx * k; y += dy * k;
        }
        if (!upper) [x, y] = rot(x, y, el[0], el[1], p.elbowR * DEG);
        // the cap blends into the shoulder: only the upper arm fades its turn in below the joint
        const w = upper ? smoothstep(sh[1] - 20 * U, sh[1] + 70 * U, rest[i + 1]) : 1;
        [x, y] = rot(x, y, sh[0], sh[1], p.armR * DEG * w);
        break;
      }
      case 'grip': {
        [x, y] = rot(x, y, bcx, bcy, p.gripRot * DEG);
        out[i] = x + p.gripX; out[i + 1] = y + p.gripY;
        continue;                                            // not carried by the body
      }
      case 'pendant': {
        const [px, py] = part.bendPivot!;
        [x, y] = rot(x, y, px, py, bendAngle);
        break;
      }
      default:
        break;
    }
    if (part.bend && part.bendPivot && bendAngle !== 0) {
      const [y0, y1] = part.bend;
      const tt = Math.min(1, Math.max(0, (y - y0) / (y1 - y0)));
      if (tt > 0) [x, y] = rot(x, y, part.bendPivot[0], part.bendPivot[1], bendAngle * Math.pow(tt, 1.4));
    }
    // ---- 2. head
    if (part.group === 'head') {
      const r = part.depthRamp;
      const d = r ? 0.1 + (part.depth - 0.1) * smoothstep(r[0], r[1], rest[i + 1]) : part.depth;
      [x, y] = headPoint(rig, p, d, x, y);
    }
    // ---- 3. body
    [x, y] = bodyPoint(rig, p, x, y);
    out[i] = x;
    out[i + 1] = y;
  }
};
