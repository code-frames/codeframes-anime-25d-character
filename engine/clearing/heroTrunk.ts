// Sakura clearing: the hero sakura's trunk and root flare, painted as ONE continuous silhouette.
// The outline is a single closed run of cubic Beziers: the trunk's left edge flares out into a buttress root that
// runs off frame left, a broad front root drops out of the bottom of the frame, a long right root reaches toward
// the glade (its tip sinks into the turf), and a smaller root behind it. Inside that one shape the wood is shaded
// softly (blurred, not banded) as tubes against the upper-right sun: cool deep shadow on the left, rich brown in
// the middle, a warm sunlit rim on the right edges. Bark is layered painted ridges (soft dark furrows with a lit
// lip beside each), moss is soft dab clusters hugging the tops of the roots, contact shadows sit under the roots,
// and grass tufts are painted over the root ends so they sink into the ground. Code-only, original.
import {type C2, mk, rng, noise2, clamp, hx, lerpC, css} from './paint';

type P = [number, number];
const L3 = (() => { const v = [0.62, -0.42, 0.66], l = Math.hypot(v[0], v[1], v[2]); return v.map((x) => x / l); })();

// trunk column: centreline x and half-width by height
const CL: P[] = [[-240, 270], [-60, 290], [150, 320], [340, 335], [520, 318], [720, 292], [900, 285], [1210, 300]];
const HW: P[] = [[-240, 118], [340, 170], [700, 188], [900, 250], [1000, 280]];
const tab = (T: P[], y: number) => {
  if (y <= T[0][0]) return T[0][1];
  for (let i = 1; i < T.length; i++) if (y <= T[i][0]) { const k = (y - T[i - 1][0]) / (T[i][0] - T[i - 1][0]); return T[i - 1][1] + (T[i][1] - T[i - 1][1]) * k; }
  return T[T.length - 1][1];
};
export const trunkCx = (y: number) => tab(CL, y);
export const trunkHw = (y: number) => tab(HW, y);

/** the outline commands: [x, y] = move/line, [c1x, c1y, c2x, c2y, x, y] = cubic Bezier */
const OUTLINE: number[][] = [
  [152, -240],
  [162, 60, 152, 330, 114, 560],
  [102, 690, 80, 800, 20, 890],
  [-30, 950, -110, 985, -220, 1002],
  [-220, 1130],
  [-120, 1096, -10, 1062, 70, 1036],
  [84, 1020, 94, 1008, 104, 1000],
  [124, 1034, 128, 1110, 122, 1210],
  [300, 1210],
  [300, 1120, 290, 1062, 304, 1030],
  [322, 1060, 332, 1120, 334, 1210],
  [522, 1210],
  [522, 1120, 532, 1060, 560, 1034],
  [624, 1038, 690, 1046, 764, 1050],
  [752, 1030, 730, 1016, 700, 1006],
  [640, 976, 562, 904, 512, 800],
  [488, 720, 472, 640, 486, 520],
  [500, 420, 506, 360, 502, 300],
  [484, 120, 424, -60, 390, -240],
];
// knots and bark bumps that swell the edge (x, y, radius, height)
const BUMPS: [number, number, number, number][] = [[118, 470, 70, 16], [150, 150, 45, 9], [126, 300, 40, -10], [108, 690, 55, 14], [492, 380, 55, 12], [486, 640, 40, 9], [40, 880, 50, 10], [600, 930, 40, 7]];
/** the outline as a polyline, with organic wobble, uneven taper and a few bumps (no mathematically smooth curve) */
function outlinePts(): P[] {
  const pts: P[] = []; let cur: P = [OUTLINE[0][0], OUTLINE[0][1]]; pts.push(cur);
  for (const c of OUTLINE.slice(1)) {
    if (c.length === 2) { const n = Math.max(2, Math.round(Math.hypot(c[0] - cur[0], c[1] - cur[1]) / 8)); for (let k = 1; k <= n; k++) pts.push([cur[0] + (c[0] - cur[0]) * k / n, cur[1] + (c[1] - cur[1]) * k / n]); cur = [c[0], c[1]]; continue; }
    const [a, b, d, e, x, y] = c, n = 48;
    for (let k = 1; k <= n; k++) { const t = k / n, u = 1 - t; pts.push([u * u * u * cur[0] + 3 * u * u * t * a + 3 * u * t * t * d + t * t * t * x, u * u * u * cur[1] + 3 * u * u * t * b + 3 * u * t * t * e + t * t * t * y]); }
    cur = [x, y];
  }
  // push each point out along its normal; the outline runs clockwise on screen, so (-ty, tx) points outward
  const out: P[] = []; let arc = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    if (i) arc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const [x, y] = pts[i];
    if (y > 1180 || x < -200) { out.push([x, y]); continue; }                         // off frame: leave alone
    let o = 18 * (noise2(arc / 220, 3.1) - 0.5) + 3.2 * (noise2(arc / 34, 7.7) - 0.5) + 1.2 * (noise2(arc / 9, 1.3) - 0.5);
    for (const [bx, by, br, bh] of BUMPS) { const d = Math.hypot(x - bx, y - by); if (d < br) o += bh * Math.pow(Math.cos(d / br * Math.PI / 2), 2); }
    out.push([x - ty / l * o, y + tx / l * o]);
  }
  return out;
}
let OUTP: P[] | null = null;
/** the whole silhouette: trunk + root flare, one closed path */
export function trunkPath() {
  if (!OUTP) OUTP = outlinePts();
  const p = new Path2D(); OUTP.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); p.closePath();
  return p;
}
const RIM = () => { const p = new Path2D(); p.moveTo(700, 1006); p.bezierCurveTo(640, 976, 562, 904, 512, 800); p.bezierCurveTo(488, 720, 472, 640, 486, 520); p.bezierCurveTo(500, 420, 506, 360, 502, 300); p.bezierCurveTo(484, 120, 424, -60, 390, -240); return p; };
const SHADE = () => { const p = new Path2D(); p.moveTo(152, -240); p.bezierCurveTo(162, 60, 152, 330, 114, 560); p.bezierCurveTo(102, 690, 80, 800, 20, 890); p.bezierCurveTo(-30, 950, -110, 985, -220, 1002); return p; };
const UNDER = () => { const p = new Path2D(); p.moveTo(-220, 1130); p.bezierCurveTo(-120, 1096, -10, 1062, 70, 1036); p.moveTo(560, 1034); p.bezierCurveTo(624, 1038, 690, 1046, 764, 1050); return p; };

// root tubes for shading: centreline points and widths (start -> tip)
type Tube = {pts: P[]; w0: number; w1: number; shade: number};
const ROOTS: Tube[] = [
  {pts: [[150, 780], [70, 900], [-40, 990], [-230, 1066]], w0: 210, w1: 110, shade: 0.25},
  {pts: [[190, 880], [200, 1000], [205, 1210]], w0: 200, w1: 180, shade: 0.12},
  {pts: [[400, 880], [420, 1000], [428, 1210]], w0: 220, w1: 190, shade: 0},
  {pts: [[450, 830], [540, 900], [630, 975], [750, 1034]], w0: 160, w1: 36, shade: 0.05},
];
const sample = (pts: P[], n: number) => {
  const out: P[] = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(f)), u = f - k;
    const a = pts[Math.max(0, k - 1)], b = pts[k], c = pts[k + 1], d = pts[Math.min(pts.length - 1, k + 2)];
    const cr = (j: 0 | 1) => 0.5 * (2 * b[j] + (-a[j] + c[j]) * u + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * u * u + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * u * u * u);
    out.push([cr(0), cr(1)]);
  }
  return out;
};
const RAMP = ['#1a1913', '#25231B', '#352f25', '#4B4335', '#5f5541', '#776a4f', '#8E7F5E', '#ad9c72'].map(hx);
const rampAt = (v: number) => { const t = clamp(v) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(t)); return lerpC(RAMP[i], RAMP[i + 1], t - i); };

/** soft tube shading: cross-section quads, each with a gradient lit by the sun (later blurred) */
function shadeTube(g: C2, pts: P[], wAt: (s: number) => number, shade: number, fade?: (p: P) => number) {
  const S = sample(pts, Math.max(8, Math.round(pts.reduce((a, p, i) => a + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0) / 5)));
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[i], b = S[i + 1], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1, nx = -ty / l, ny = tx / l;
    const w = wAt(i / (S.length - 1)) / 2, w2 = wAt((i + 1) / (S.length - 1)) / 2;
    const gr = g.createLinearGradient(a[0] - nx * w, a[1] - ny * w, a[0] + nx * w, a[1] + ny * w);
    for (let k = 0; k <= 8; k++) {
      const u = -1 + k / 4, z = Math.sqrt(Math.max(0, 1 - u * u));
      let lam = nx * u * L3[0] + ny * u * L3[1] + z * L3[2];
      lam = clamp(0.46 * lam + 0.3) - shade + 0.05 * (noise2(i * 0.08, k) - 0.5);
      gr.addColorStop(k / 8, css(rampAt(lam)));
    }
    g.globalAlpha = fade ? fade(a) : 1; g.fillStyle = gr; g.beginPath();
    g.moveTo(a[0] - nx * w, a[1] - ny * w); g.lineTo(a[0] + nx * w, a[1] + ny * w);
    g.lineTo(b[0] + nx * w2 + tx * 0.04, b[1] + ny * w2 + ty * 0.04); g.lineTo(b[0] - nx * w2 + tx * 0.04, b[1] - ny * w2 + ty * 0.04); g.closePath(); g.fill();
  }
  g.globalAlpha = 1;
}

// the grain: every tube's centreline (trunk column + roots), so a point can find its local flow direction
type Flow = {S: P[]; w: number[]; shade: number};
let FLOWS: Flow[] | null = null;
function flows(): Flow[] {
  if (FLOWS) return FLOWS;
  const col: P[] = [], cw: number[] = []; for (let y = -260; y <= 1000; y += 12) { col.push([trunkCx(y), y]); cw.push(2 * trunkHw(y)); }
  FLOWS = [{S: col, w: cw, shade: 0}, ...ROOTS.map((T) => { const S = sample(T.pts, 40); return {S, w: S.map((_, i) => T.w0 + (T.w1 - T.w0) * i / 40), shade: T.shade}; })];
  return FLOWS;
}
/** local grain at a point: tangent (pointing down/out), across-coordinate u in -1..1 (sun side +), and shade */
function grain(x: number, y: number) {
  let best = {d: 1e9, tx: 0, ty: 1, u: 0, shade: 0};
  for (const F of flows()) {
    let bi = 0, bd = 1e18; for (let i = 0; i < F.S.length; i++) { const d = (F.S[i][0] - x) ** 2 + (F.S[i][1] - y) ** 2; if (d < bd) { bd = d; bi = i; } }
    const hw = F.w[bi] / 2, dn = Math.sqrt(bd) / hw;
    if (dn < best.d) {
      const a = F.S[Math.max(0, bi - 1)], b = F.S[Math.min(F.S.length - 1, bi + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
      let nx = -ty / l, ny = tx / l; if (nx * 0.62 + ny * -0.42 < 0) { nx = -nx; ny = -ny; }   // n points toward the sun
      best = {d: dn, tx: tx / l, ty: ty / l, u: clamp(((x - F.S[bi][0]) * nx + (y - F.S[bi][1]) * ny) / hw, -1, 1), shade: F.shade};
    }
  }
  return best;
}
/** bark as layered, broken plates (dark crevices, plates in dark/mid/light brown lit by the sun), cherry lenticels, lichen */
function barkPlates(pc: C2, pp: C2, le: C2, path: Path2D, r: () => number) {
  const T = mk(4, 4).getContext('2d')!;
  const inside = (x: number, y: number) => T.isPointInPath(path, x, y);
  const plate = (c: C2, x: number, y: number, tx: number, ty: number, L: number, Wd: number, jag: number[]) => {
    const nx = -ty, ny = tx; c.beginPath();
    for (let k = 0; k < jag.length; k++) { const a = k / jag.length * 6.283, ca = Math.cos(a) * L * jag[k], sa = Math.sin(a) * Wd * jag[(k + 3) % jag.length]; const px = x + tx * ca + nx * sa, py = y + ty * ca + ny * sa; if (k) c.lineTo(px, py); else c.moveTo(px, py); }
    c.closePath(); c.fill();
  };
  let n = 0;
  for (let tries = 0; tries < 9000 && n < 2300; tries++) {
    const x = -200 + r() * 1000, y = -140 + r() * 1300; if (!inside(x, y)) continue; n++;
    const G = grain(x, y), L = 16 + r() * 46, Wd = 6 + r() * 14, jag = Array.from({length: 8}, () => 0.65 + r() * 0.5);
    const lit = clamp(0.32 + 0.4 * G.u + (r() - 0.5) * 0.26 - G.shade);
    // crevice under the plate, a touch bigger and shifted to the shadow side
    pc.fillStyle = `rgba(14,9,9,${0.45 + r() * 0.25})`; plate(pc, x - (-G.ty) * 2, y - G.tx * 2, G.tx, G.ty, L * 1.1, Wd * 1.25, jag);
    // the plate itself
    const tone = rampAt(lit * 0.9 + 0.04 + (r() < 0.25 ? 0.16 : r() < 0.3 ? -0.1 : 0));
    pp.fillStyle = css(tone, 0.7 + r() * 0.3); plate(pp, x, y, G.tx, G.ty, L, Wd, jag);
    // a lit lip on the plate's sun side
    if (G.u > -0.2 && r() < 0.6) { pp.fillStyle = css(rampAt(lit + 0.22), 0.35 + 0.3 * Math.max(0, G.u)); plate(pp, x + (-G.ty) * Wd * 0.45, y + G.tx * Wd * 0.45, G.tx, G.ty, L * 0.7, Wd * 0.3, jag); }
  }
  // cherry lenticels: short marks across the grain, in loose rings
  le.lineCap = 'round';
  for (let k = 0, m = 0; k < 6000 && m < 170; k++) {
    const x = -200 + r() * 1000, y = -140 + r() * 1300; if (!inside(x, y) || noise2(x / 60, y / 14) < 0.58) continue; m++;
    const G = grain(x, y), nx = -G.ty, ny = G.tx, len = 4 + r() * r() * 22, lit = clamp(0.45 + 0.35 * G.u);
    le.strokeStyle = `rgba(18,11,11,${0.2 + r() * 0.4})`; le.lineWidth = 1.2 + r() * 2.2; le.beginPath(); le.moveTo(x - nx * len / 2, y - ny * len / 2 + 1.2); le.lineTo(x + nx * len / 2, y + ny * len / 2 + 1.2); le.stroke();
    le.strokeStyle = `rgba(190,180,150,${0.08 + 0.14 * lit})`; le.lineWidth = 1.2; le.beginPath(); le.moveTo(x - nx * len / 2, y - ny * len / 2); le.lineTo(x + nx * len / 2, y + ny * len / 2); le.stroke();
  }
  // lichen and moss dabs: pale grey-green lichen up the trunk, deeper moss low on the shaded side
  for (let k = 0, m = 0; k < 4000 && m < 26; k++) {
    const x = -200 + r() * 1000, y = -100 + r() * 1200; if (!inside(x, y)) continue; m++;
    const G = grain(x, y), low = y > 760, cnt = 6 + ((r() * 10) | 0);
    for (let q = 0; q < cnt; q++) { le.fillStyle = low && G.u < 0.3 ? (r() < 0.5 ? 'rgba(72,94,43,0.7)' : 'rgba(124,150,64,0.6)') : (r() < 0.5 ? 'rgba(150,164,132,0.35)' : 'rgba(118,136,108,0.35)'); le.beginPath(); le.arc(x + (r() - 0.5) * 16, y + (r() - 0.5) * 12, 1.2 + r() * 2.6, 0, 6.283); le.fill(); }
  }
}

/** moss: soft dab clusters hugging the upper edge of a root, in noisy patches */
function moss(g: C2, T: Tube, r: () => number, seed: number) {
  const S = sample(T.pts, 60), pal = (T.shade > 0.1 ? ['#2c3a20', '#384a25', '#485E2B', '#566e32'] : ['#3c4f25', '#485E2B', '#5f7834', '#7C9640', '#93ab52']).map(hx);
  for (let i = 1; i < S.length - 3; i++) {
    const s = i / (S.length - 1), a = S[i - 1], b = S[i + 1], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1;
    let nx = -ty / l, ny = tx / l; if (ny > 0) { nx = -nx; ny = -ny; }                 // the upper side
    const w = (T.w0 + (T.w1 - T.w0) * s) / 2, patch = noise2(s * 5 + seed, seed * 0.7);
    if (patch < 0.38) continue;
    const ex = S[i][0] + nx * w * 0.86, ey = S[i][1] + ny * w * 0.86, th = w * (0.1 + 0.2 * (patch - 0.38));
    // a soft under-layer so the patch reads as a cushion, not confetti
    g.globalAlpha = 0.45; g.filter = 'blur(3px)'; g.fillStyle = css(pal[1]); g.beginPath(); g.ellipse(ex - nx * th * 0.4, ey - ny * th * 0.4, th * 1.3, th * 0.9, Math.atan2(ty, tx), 0, 6.283); g.fill(); g.globalAlpha = 1; g.filter = 'none';
    for (let q = 0; q < 46; q++) {
      const d = (r() - 0.25) * th * 1.6, along = (r() - 0.5) * 9, lit = clamp(0.35 + 0.6 * (d / th) + (r() - 0.5) * 0.4);
      const x = ex + nx * d + tx / l * along, y = ey + ny * d + ty / l * along, rad = 1 + r() * 2.4;
      g.fillStyle = css(pal[Math.min(pal.length - 1, Math.floor(lit * pal.length))], 0.85); g.beginPath(); g.arc(x, y, rad, 0, 6.283); g.fill();
    }
  }
}

/** grass tufts painted in front of the root ends, so the roots sink into the turf */
function tufts(g: C2, r: () => number, spots: [number, number, number, number][]) {
  g.lineCap = 'round';
  for (const [x0, x1, y0, n] of spots) for (let i = 0; i < n; i++) {
    const x = x0 + r() * (x1 - x0), y = y0 + r() * 26, h = 16 + r() * 52, a = -Math.PI / 2 + (r() - 0.45) * 0.7, lit = x > 420 && r() < 0.35;
    const gr = g.createLinearGradient(x, y, x, y - h); gr.addColorStop(0, '#0f2416'); gr.addColorStop(1, lit ? '#7fae46' : r() < 0.5 ? '#2f5a2e' : '#24482a');
    g.strokeStyle = gr; g.lineWidth = 1.4 + r() * 2.6; g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * h * 0.5 + 4, y + Math.sin(a) * h * 0.5, x + Math.cos(a) * h, y + Math.sin(a) * h); g.stroke();
  }
}

/** paints the trunk and roots into g (layer coords; the canvas has margin M already translated) */
export function paintTrunk(g: C2, W: number, H: number, M: number) {
  const r = rng(4242), path = trunkPath();
  // contact shadows (ambient occlusion) on the ground under the roots
  g.save(); g.fillStyle = 'rgba(6,12,7,0.55)'; g.filter = 'blur(18px)';
  for (const [x, y, rx, ry] of [[-80, 1090, 260, 46], [210, 1110, 160, 40], [430, 1110, 170, 40], [640, 1060, 180, 30]] as const) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.283); g.fill(); }
  g.filter = 'blur(6px)'; g.fillStyle = 'rgba(4,8,5,0.6)';
  for (const [x, y, rx, ry] of [[-40, 1070, 200, 18], [96, 1040, 40, 14], [304, 1050, 40, 14], [620, 1054, 150, 10]] as const) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.283); g.fill(); }
  g.restore();

  // soft shaded wood, built on its own canvas then blurred into the silhouette
  const SH = mk(W, H), sh = SH.getContext('2d')!; sh.translate(M, M);
  sh.fillStyle = '#2f2b22'; sh.fillRect(-M, -M, W, H);
  for (const T of ROOTS) shadeTube(sh, T.pts, (s) => T.w0 + (T.w1 - T.w0) * s, T.shade);
  const colY: number[] = []; for (let y = -250; y <= 1000; y += 15) colY.push(y);
  shadeTube(sh, colY.map((y): P => [trunkCx(y), y]), (s) => 2 * trunkHw(-250 + s * 1250) * 1.02, 0, ([, y]) => 1 - Math.min(1, Math.max(0, (y - 860) / 120)));
  // bark: broken organic plates following the grain (down the trunk, curving out along each root)
  const PLC = mk(W, H), PLT = mk(W, H), LEN = mk(W, H), pc = PLC.getContext('2d')!, pp = PLT.getContext('2d')!, le = LEN.getContext('2d')!;
  for (const c of [pc, pp, le]) c.translate(M, M);
  barkPlates(pc, pp, le, path, r);
  g.save(); g.clip(path);
  g.filter = 'blur(6px)'; g.drawImage(SH, -M, -M);
  g.filter = 'blur(1.4px)'; g.drawImage(PLC, -M, -M);
  g.filter = 'blur(0.9px)'; g.drawImage(PLT, -M, -M);
  g.filter = 'blur(0.6px)'; g.drawImage(LEN, -M, -M);
  for (const [x, y, rx, ry] of [[300, 420, 20, 13], [180, 700, 16, 11], [380, 160, 12, 8]] as const) {
    g.filter = 'blur(3px)'; g.fillStyle = 'rgba(37,35,27,0.6)'; g.beginPath(); g.ellipse(x, y, rx * 1.9, ry * 1.7, 0, 0, 6.283); g.fill();
    g.filter = 'blur(1px)';
    g.fillStyle = 'rgba(37,35,27,0.8)'; g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.283); g.fill(); g.strokeStyle = 'rgba(16,14,10,0.6)'; g.lineWidth = 2; g.beginPath(); g.ellipse(x, y, rx * 0.55, ry * 0.5, 0.3, 0, 6.283); g.stroke();
  }
  // cool deep shadow along the left, a warm sunlit rim along the right edges
  g.filter = 'blur(26px)'; g.strokeStyle = 'rgba(30,34,40,0.55)'; g.lineWidth = 90; g.stroke(SHADE());
  g.filter = 'blur(8px)'; g.strokeStyle = 'rgba(142,127,94,0.85)'; g.lineWidth = 34; g.stroke(RIM());
  g.filter = 'blur(1.5px)'; g.strokeStyle = 'rgba(203,185,133,0.8)'; g.lineWidth = 10; g.stroke(RIM());
  // creases where the roots part, running up into the flare
  g.filter = 'blur(10px)'; g.strokeStyle = 'rgba(10,7,7,0.7)'; g.lineWidth = 18;
  for (const [x0, y0, x1, y1] of [[104, 1004, 150, 880], [304, 1034, 300, 900], [560, 1036, 480, 930]] as const) { g.beginPath(); g.moveTo(x0, y0 + 10); g.quadraticCurveTo((x0 + x1) / 2 + 6, (y0 + y1) / 2, x1, y1); g.stroke(); }
  // occlusion where the roots meet the ground, and in the crotches
  g.filter = 'blur(14px)'; g.strokeStyle = 'rgba(8,6,6,0.65)'; g.lineWidth = 60; g.stroke(UNDER());
  for (const [x, y] of [[96, 1030], [304, 1046], [556, 1040]] as const) { g.fillStyle = 'rgba(8,6,6,0.6)'; g.beginPath(); g.arc(x, y, 34, 0, 6.283); g.fill(); }
  g.filter = 'none';
  g.restore();
  // moss cushions hugging the tops of the roots (allowed to break the silhouette a little)
  const MS = mk(W, H), ms = MS.getContext('2d')!; ms.translate(M, M);
  ROOTS.forEach((T, i) => moss(ms, T, r, 11 + i * 7));
  g.filter = 'blur(1.2px)'; g.drawImage(MS, -M, -M); g.filter = 'none';
  // moss patches climbing the trunk from the roots, thickest low and on the shaded left
  const MC = mk(W, H), mc = MC.getContext('2d')!; mc.translate(M, M);
  for (let k = 0, m = 0; k < 16000 && m < 2200; k++) {
    const x = -200 + r() * 900, y = 420 + Math.pow(r(), 0.6) * 700; if (!mc.isPointInPath(path, x + M, y + M)) continue;
    const G = grain(x, y), want = noise2(x / 60, y / 40) + (y - 700) / 900 - G.u * 0.25; if (want < 0.86) continue; m++;
    const lit = G.u > 0.2 ? 1 : 0; mc.fillStyle = lit ? (r() < 0.6 ? 'rgba(124,150,64,0.85)' : 'rgba(95,120,52,0.8)') : (r() < 0.6 ? 'rgba(72,94,43,0.85)' : 'rgba(56,74,37,0.8)');
    mc.beginPath(); mc.arc(x, y, 1.6 + r() * 2.6, 0, 6.283); mc.fill();
  }
  g.save(); g.clip(path); g.filter = 'blur(0.5px)'; g.drawImage(MC, -M, -M); g.restore(); g.filter = 'none';
  // grass in front of every root end and along the ground line
  tufts(g, r, [[-200, 120, 1150, 160], [60, 560, 1170, 160], [640, 820, 1040, 260], [600, 760, 1000, 140]]);
}

/** the hero's painterly bark, for any trunk given as a centreline (base first): soft lit shading, broken plates
 *  following the grain, cherry-free lenticel ticks, a knot or two, warm sun-side rim and cool far-side shadow,
 *  organic wobbling edges and a root flare. `fog` (0..1) cools it toward the misty woods with distance. */
export function paintBarkTube(g: C2, pts: P[], w0: number, w1: number, seed: number, fog = 0, ramp?: string[]) {
  const RP = ramp ? ramp.map(hx) : RAMP, rampAt = (v: number) => { const t = clamp(v) * (RP.length - 1), i = Math.min(RP.length - 2, Math.floor(t)); return lerpC(RP[i], RP[i + 1], t - i); };
  const r = rng(seed), S = sample(pts, 70), N = S.length, sc = clamp(w0 / 120, 0.22, 1);
  const wAt = (i: number) => { const s = i / (N - 1); return (w0 + (w1 - w0) * Math.pow(s, 0.8)) * (1 + 0.9 * Math.pow(1 - s, 10)) * (1 + 0.1 * (noise2(i * 0.18, seed) - 0.5)); };
  const nor = (i: number): P => { const a = S[Math.max(0, i - 1)], b = S[Math.min(N - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; return [-ty / l, tx / l]; };
  // outline: left side up, right side back down, each edge wobbling on its own
  const L: P[] = [], R: P[] = [];
  for (let i = 0; i < N; i++) {
    const n = nor(i), w = wAt(i) / 2, wl = w * (1 + 0.09 * (noise2(i * 0.5, seed + 1) - 0.5)) + 1.5 * (noise2(i * 2.1, seed + 5) - 0.5), wr = w * (1 + 0.09 * (noise2(i * 0.5, seed + 2) - 0.5)) + 1.5 * (noise2(i * 2.3, seed + 6) - 0.5);
    L.push([S[i][0] - n[0] * wl, S[i][1] - n[1] * wl]); R.push([S[i][0] + n[0] * wr, S[i][1] + n[1] * wr]);
  }
  // n = (-ty, tx) with the centreline running base -> top points to the RIGHT: the sun side
  const path = new Path2D(); [...L, ...R.slice().reverse()].forEach(([x, y], i) => (i ? path.lineTo(x, y) : path.moveTo(x, y))); path.closePath();
  const xs = [...L, ...R].map((p) => p[0]), ys = [...L, ...R].map((p) => p[1]);
  const bx = Math.floor(Math.min(...xs)) - 20, by = Math.floor(Math.min(...ys)) - 20, bw = Math.ceil(Math.max(...xs)) - bx + 40, bh = Math.ceil(Math.max(...ys)) - by + 40;
  const lay = () => { const c = mk(bw, bh), x = c.getContext('2d')!; x.translate(-bx, -by); return {c, x}; };
  const A = lay(), B = lay(), Cc = lay(), D = lay();
  A.x.fillStyle = css(RP[2]); A.x.fillRect(bx, by, bw, bh);
  for (let i = 0; i < N - 1; i++) { const n = nor(i), w = wAt(i) / 2 * 1.08; for (let q = -6; q < 6; q++) { const u = (q + 0.5) / 6; A.x.fillStyle = css(rampAt(0.22 + 0.46 * u)); A.x.beginPath(); A.x.moveTo(S[i][0] + n[0] * w * q / 6, S[i][1] + n[1] * w * q / 6); A.x.lineTo(S[i][0] + n[0] * w * (q + 1) / 6, S[i][1] + n[1] * w * (q + 1) / 6); A.x.lineTo(S[i + 1][0] + n[0] * w * (q + 1) / 6, S[i + 1][1] + n[1] * w * (q + 1) / 6); A.x.lineTo(S[i + 1][0] + n[0] * w * q / 6, S[i + 1][1] + n[1] * w * q / 6); A.x.closePath(); A.x.fill(); } }
  // plates along this trunk's grain
  const T = mk(4, 4).getContext('2d')!, area = bw * bh, np = Math.round(area / (260 * sc * sc) * 0.5);
  for (let k = 0, m = 0; k < np * 4 && m < np; k++) {
    const x = bx + r() * bw, y = by + r() * bh; if (!T.isPointInPath(path, x, y)) continue; m++;
    let bi = 0, bd = 1e18; for (let i = 0; i < N; i += 2) { const d = (S[i][0] - x) ** 2 + (S[i][1] - y) ** 2; if (d < bd) { bd = d; bi = i; } }
    const a = S[Math.max(0, bi - 2)], b = S[Math.min(N - 1, bi + 2)], tl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, tx = (b[0] - a[0]) / tl, ty = (b[1] - a[1]) / tl, n = nor(bi);
    const u = clamp(((x - S[bi][0]) * n[0] + (y - S[bi][1]) * n[1]) / (wAt(bi) / 2), -1, 1), lit = clamp(0.3 + 0.42 * u + (r() - 0.5) * 0.24);
    const Lp = (14 + r() * 40) * sc + 3, Wp = (5 + r() * 12) * sc + 1.5, jag = Array.from({length: 8}, () => 0.65 + r() * 0.5);
    const plate = (c: C2, px: number, py: number, l: number, w: number) => { c.beginPath(); for (let q = 0; q < 8; q++) { const an = q / 8 * 6.283, ca = Math.cos(an) * l * jag[q], sa = Math.sin(an) * w * jag[(q + 3) % 8]; const X = px + tx * ca - ty * sa, Y = py + ty * ca + tx * sa; if (q) c.lineTo(X, Y); else c.moveTo(X, Y); } c.closePath(); c.fill(); };
    B.x.fillStyle = `rgba(14,9,9,${0.42 + r() * 0.25})`; plate(B.x, x + ty * 1.5 * sc, y - tx * 1.5 * sc, Lp * 1.1, Wp * 1.25);
    Cc.x.fillStyle = css(rampAt(lit * 0.9 + 0.04 + (r() < 0.25 ? 0.15 : r() < 0.3 ? -0.1 : 0)), 0.7 + r() * 0.3); plate(Cc.x, x, y, Lp, Wp);
    if (u > -0.2 && r() < 0.55) { Cc.x.fillStyle = css(rampAt(lit + 0.22), 0.3 + 0.35 * Math.max(0, u)); plate(Cc.x, x - ty * Wp * 0.45, y + tx * Wp * 0.45, Lp * 0.7, Wp * 0.3); }
  }
  // a few fine horizontal ticks, varied
  D.x.lineCap = 'round';
  for (let k = 0, m = 0; k < 900 && m < np * 0.12; k++) {
    const i = (r() * N) | 0, u = r() * 2 - 1, n = nor(i), w = wAt(i) / 2, x = S[i][0] + n[0] * u * w, y = S[i][1] + n[1] * u * w; if (noise2(x / 50, y / 14) < 0.55) continue; m++;
    const len = (3 + r() * r() * 16) * sc + 2; D.x.strokeStyle = `rgba(18,11,11,${0.2 + r() * 0.35})`; D.x.lineWidth = Math.max(0.8, (1 + r() * 1.6) * sc);
    D.x.beginPath(); D.x.moveTo(x - n[0] * len / 2, y - n[1] * len / 2); D.x.lineTo(x + n[0] * len / 2, y + n[1] * len / 2); D.x.stroke();
  }
  g.save(); g.clip(path);
  g.filter = `blur(${(4 * sc).toFixed(1)}px)`; g.drawImage(A.c, bx, by);
  g.filter = `blur(${Math.max(0.4, 1.2 * sc).toFixed(1)}px)`; g.drawImage(B.c, bx, by);
  g.filter = `blur(${Math.max(0.3, 0.8 * sc).toFixed(1)}px)`; g.drawImage(Cc.c, bx, by); g.drawImage(D.c, bx, by);
  // knots on the bigger trunks
  if (w0 > 45) for (let q = 0; q < 1 + ((r() * 2) | 0); q++) {
    const i = Math.round(N * (0.2 + r() * 0.5)), n = nor(i), u = (r() - 0.6) * 0.8, w = wAt(i) / 2, x = S[i][0] + n[0] * u * w, y = S[i][1] + n[1] * u * w, kr = w * (0.1 + r() * 0.06);
    g.filter = 'blur(2px)'; g.fillStyle = 'rgba(40,26,20,0.55)'; g.beginPath(); g.ellipse(x, y, kr * 1.9, kr * 1.4, 0, 0, 6.283); g.fill();
    g.filter = 'none';
    g.fillStyle = css(RP[1], 0.85); g.beginPath(); g.ellipse(x, y, kr, kr * 0.7, 0, 0, 6.283); g.fill();
  }
  // cool far side, warm sunlit rim on the near-sun side
  const edge = (P2: P[]) => { const p = new Path2D(); P2.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y))); return p; };
  g.filter = `blur(${(12 * sc + 3).toFixed(1)}px)`; g.strokeStyle = 'rgba(30,36,40,0.5)'; g.lineWidth = 50 * sc + 8; g.stroke(edge(L));
  g.filter = `blur(${(5 * sc + 1.5).toFixed(1)}px)`; g.strokeStyle = 'rgba(160,150,110,0.6)'; g.lineWidth = 18 * sc + 4; g.stroke(edge(R));
  g.filter = 'blur(1px)'; g.strokeStyle = 'rgba(203,185,133,0.6)'; g.lineWidth = 4 * sc + 1.5; g.stroke(edge(R));
  // a dark foot where it meets the ground
  g.filter = `blur(${(8 * sc + 2).toFixed(1)}px)`; g.fillStyle = 'rgba(8,14,8,0.75)'; g.beginPath(); g.ellipse(S[0][0], S[0][1], wAt(0) * 0.85, 26 * sc + 6, 0, 0, 6.283); g.fill();
  g.filter = 'none';
  if (fog > 0) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = `rgba(91,122,120,${fog})`; g.fill(path); g.globalCompositeOperation = 'source-over'; }
  g.restore();
}
