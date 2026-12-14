// The sakura clearing (MIT, Code Frames): the scene from the Code Frames anime-character video. One giant sakura in the foreground left, deep green woods round a sunlit glade,
// god rays from the upper right, drifting petals and motes. Layers back to front, each with its own parallax:
//   sky (0.05) | far woods in mist (0.15) | glade floor (0.6) | mid green trees + back bushes (0.4 / 0.55 / 0.75)
//   | god rays | animated glade grass | hero sakura: back blossom, wood, front blossom (1.15)
//   | [character slot] | low foreground grass strip across the bottom ~12%, corner sprigs (1.18) | petals, motes | post.
//   The glade's back edge carries its own shrub treeline in ground mist (edge, 0.6), blending the meadow into the far woods.
// Frames are pure functions of t (seconds). tod 0..1: golden-green morning -> warm sunset -> blue hour.
import {type C2, type Sprite, mk, rng, noise2, clamp, ss, lerpC, hx, css, paintClump, paintLimb, paintSprig, fern, leafPath, flowerPath, type BarkPal, type Limb} from './paint';
import {drawPetalBand, PETAL_BANDS} from '../sakura/petals';
import {paintTrunk, paintBarkTube} from './heroTrunk';

export const FW = 1920, FH = 1080;
export const M = 270;                                   // margin round every layer canvas (wide framing + camera drift)
/** the framing: the scene is seen pulled back ~20% (screen = VIEW.z * (scene - origin)), so the hero's Y-fork
 *  and its whole root fan fit in frame */
export const VIEW = {z: 0.82, ox: -232, oy: -150};
/** the default spot for the character: foreground plane, right behind the hero trunk's right side; the frame's bottom edge crops her at the
 *  waist (scene y of the frame bottom) and the low foreground strip's blade tips overlap her lower edge.
 *  Draw the character through drawClearing's `chr` layers: body before the trunk, grip hand after it, both before the grass strip. */
export const SPOT = {x: 560, waist: 720};   // on the meadow under the sakura boughs, right behind the trunk; the frame's bottom crops her near the knees
type Spr = Sprite & {par: number};
type GBlade = {x: number; y: number; h: number; w: number; lean: number; c0: string; c1: string; ph: number; flex: number};
export type Clearing = {
  far: HTMLCanvasElement; floor: HTMLCanvasElement; edge: HTMLCanvasElement; midA: HTMLCanvasElement; midB: HTMLCanvasElement; midC: HTMLCanvasElement;
  spraysA: Spr[]; spraysB: Spr[]; spraysC: Spr[]; rays: [HTMLCanvasElement, HTMLCanvasElement]; blades: GBlade[];
  heroBack: Spr[]; wood: HTMLCanvasElement; heroFront: Spr[]; fg: HTMLCanvasElement; fgBlades: GBlade[]; sprigs: Spr[];
  motes: {b: number; f: number; off: number; s: number; ph: number}[]; frame: [HTMLCanvasElement, HTMLCanvasElement];
  casters: {x: number; base: number; w: number; par: number}[];          // trunk feet on the glade floor (golden-hour long shadows)
};
const layerCanvas = () => { const c = mk(FW + 2 * M, FH + 2 * M), g = c.getContext('2d')!; g.translate(M, M); return {c, g}; };

// ---------- palettes ----------
const SAKURA = ['#66495E', '#8A6277', '#9E768A', '#D690A8', '#e4a7bc', '#F6C3D2', '#fadbe4', '#FFF5F7'];
const G_MID = ['#17321e', '#1F3D24', '#2c5230', '#3E6B35', '#5e8f3e', '#8EB84B'];
const LIT_R: [number, number] = [0.75, -0.65], LIT_L: [number, number] = [-0.75, -0.65];   // left-flank trees lit on their right (clearing) side, and vice versa
const SHRUB = ['#1a3020', '#234028', '#335a2f', '#4A7337', '#6f9a44', '#9BC252'];
const FLOOR = ['#1D3322', '#314F2D', '#456a34', '#5A823B', '#8FB54A', '#B9D466', '#d6e58e'];
const DIRT = ['#5C513A', '#8A7650', '#B59B65', '#C9B17C', '#ddc895'];
const BOUGH_BARK: BarkPal = {ramp: ['#1b1915', '#25231B', '#2f2924', '#3D312C', '#4B4335', '#6a5e48'], crack: 'rgba(16,14,11,0.5)', ridge: 'rgba(203,185,133,0.2)', moss: ['#3a4c24', '#485E2B', '#5f7834', '#7C9640']};
const TREE_BARK: BarkPal = {ramp: ['#1f241d', '#2a3127', '#353d32', '#41493c', '#4C5446', '#5f6756'], crack: 'rgba(16,18,14,0.6)', ridge: 'rgba(190,190,160,0.2)', moss: ['#3a4c24', '#485E2B', '#5f7834', '#7C9640']};
const MID_RAMP = ['#1f241d', '#2b3229', '#394135', '#4C5446', '#596150', '#666e5a', '#737A63', '#8f957b'];
const SPRIG_DARK = ['#0d2216', '#112a1a', '#16331f', '#1b3a22'];

// ---------- light on the glade floor (0 shade .. 1 full sun) ----------
const BACK = (x: number) => 688 + 8 * Math.sin(x * 0.006) + 4 * Math.sin(x * 0.021);
export const pathX = (y: number) => 1070 - 0.1 * (y - 690) + 130 * Math.sin((y - 690) / 92 + 0.2) * ss(690, 780, y);
const pathHW = (y: number) => 7 + (y - 690) * 0.3;
function lightAt(x: number, y: number) {
  const patch = Math.exp(-(((x - 1180) / 560) ** 2) - (((y - 820) / 170) ** 2));
  const dap = noise2(x / 70, y / 26) * 0.6 + noise2(x / 23, y / 11) * 0.4;
  let l = 0.22 + 0.78 * patch + (dap > 0.6 ? 0.22 : dap < 0.32 ? -0.12 : 0) * (0.4 + patch);
  l -= ss(760, 240, x) * 0.42 + ss(1480, 1900, x) * 0.35 + ss(930, 1080, y) * 0.3;
  return clamp(l);
}
const tone = (P: string[], v: number) => P[Math.max(0, Math.min(P.length - 1, Math.floor(v * P.length)))];

// ---------- far woods: receding bands, each grounded, separated by cool mist ----------
function paintFar() {
  const {c, g} = layerCanvas(), r = rng(311);
  const veil = (y0: number, y1: number, a0: number, a1: number, col: string) => { const mg = g.createLinearGradient(0, y0, 0, y1); mg.addColorStop(0, `rgba(${col},${a0})`); mg.addColorStop(1, `rgba(${col},${a1})`); g.fillStyle = mg; g.fillRect(-M, -M, FW + 2 * M, FH + 2 * M); };
  // one band: trunks standing on the band's own floor, a canopy row along one line (side by side, never stacked)
  const band = (pal: string[], canopy: number, rr: [number, number], trunk: string, tw: number, floor: number, step: number, seed: number) => {
    const xs: number[] = []; for (let x = -M - 40; x < FW + M + 40; x += step * (0.7 + r() * 0.6)) xs.push(x);
    const fg = g.createLinearGradient(0, canopy, 0, floor + 20); fg.addColorStop(0, css(hx(pal[0]), 0)); fg.addColorStop(1, css(hx(pal[0]), 0.9));
    g.fillStyle = fg; g.fillRect(-M, canopy, FW + 2 * M, floor + 20 - canopy);
    g.lineCap = 'round';
    for (const x of xs) { if (r() < 0.45) continue; const w = tw * (0.5 + r() * 1.1), lean = (r() - 0.5) * 40, mx = x + lean * 0.4 + (r() - 0.5) * 10, my = (floor + canopy) / 2; g.globalAlpha = 0.45 + r() * 0.5; g.fillStyle = trunk; g.beginPath(); g.moveTo(x - w / 2, floor + 6); g.quadraticCurveTo(mx - w * 0.38, my, x + lean - w * 0.2, canopy - 90); g.lineTo(x + lean + w * 0.2, canopy - 90); g.quadraticCurveTo(mx + w * 0.38, my, x + w / 2, floor + 6); g.closePath(); g.fill(); } g.globalAlpha = 1;
    for (const x of xs) for (let k = 0; k < 3; k++) {
      const lift = (noise2(x / 300, seed) - 0.5) * 140 + (r() - 0.5) * 50, rad = (rr[0] + r() * (rr[1] - rr[0])) * (0.55 + 1.0 * r()), s = paintClump({cx: 0, cy: 0, r: rad, pal: r() < 0.5 ? pal : [pal[0], pal[0], pal[1], pal[2]], size: 7 + r() * 4, seed: seed + ((x * 7 + k) | 0) * 13, kind: 'leaf', dens: 0.5 + r() * 0.4, squash: 0.5 + r() * 0.6});
      g.drawImage(s.c, x + (r() - 0.5) * rad * 1.8 + s.x, canopy + lift - rad * (k === 2 ? 1.2 : 0.35) + (r() - 0.5) * 50 + s.y);
    }
    // undergrowth along the band's floor, so nothing floats
    for (let x = -M; x < FW + M; x += 34 + r() * 34) { const s = paintClump({cx: 0, cy: 0, r: 18 + r() * 26, pal, size: 6, seed: seed + 3000 + (x | 0), kind: 'leaf', squash: 0.55, lift: -0.1}); g.drawImage(s.c, x + s.x, floor - 6 + r() * 10 + s.y); }
  };
  // the deep woods sit in bright daytime haze: the furthest band is palest, nearer ones step toward teal
  const hz = g.createLinearGradient(0, 200, 0, 700); hz.addColorStop(0, 'rgba(139,181,184,0)'); hz.addColorStop(0.5, 'rgba(139,181,184,0.85)'); hz.addColorStop(1, '#C6E2DC');
  g.fillStyle = hz; g.fillRect(-M, 200, FW + 2 * M, 520);
  band(['#8BB5B8', '#93bcbd', '#a1c7c4', '#b2d3cd'], 330, [54, 86], '#86afb1', 8, 682, 56, 10);    // deepest: palest misty blue
  veil(260, 700, 0.05, 0.55, '198,226,220');
  band(['#6f9895', '#7AA19E', '#88aea9', '#9dbfb7'], 400, [60, 96], '#6f9895', 12, 688, 70, 500);  // mid-far
  veil(320, 705, 0.03, 0.42, '170,206,204');
  band(['#55807c', '#5D8582', '#6b918b', '#82a69c'], 460, [62, 100], '#58807c', 16, 694, 90, 900); // nearer, still misty
  veil(400, 712, 0, 0.35, '170,206,204');
  // sunlit haze pooling at the vanishing point of the clearing
  const vp = g.createRadialGradient(1060, 600, 0, 1060, 600, 520); vp.addColorStop(0, 'rgba(198,226,220,0.85)'); vp.addColorStop(0.5, 'rgba(198,226,220,0.35)'); vp.addColorStop(1, 'rgba(198,226,220,0)');
  g.fillStyle = vp; g.fillRect(-M, -M, FW + 2 * M, FH + 2 * M);
  return c;
}

function paintFloor() {
  const {c, g} = layerCanvas(), r = rng(57), y0 = 660;
  // cel tones from the light map, softened
  const B = mk(FW + 2 * M, FH + 2 * M), b = B.getContext('2d')!;
  for (let y = y0; y < FH + M; y += 4) for (let x = -M; x < FW + M; x += 4) { b.fillStyle = tone(FLOOR, lightAt(x, y)); b.fillRect(x + M, y + M, 4, 4); }
  g.save(); g.beginPath(); g.moveTo(-M, FH + M); for (let x = -M; x <= FW + M; x += 8) g.lineTo(x, BACK(x)); g.lineTo(FW + M, FH + M); g.closePath(); g.clip();
  g.filter = 'blur(3px)'; g.drawImage(B, -M, -M); g.filter = 'none';
  // the foot trail: worn earth and moss, winding into the trees
  const PT = mk(FW + 2 * M, FH + 2 * M), pt = PT.getContext('2d')!; pt.translate(M, M);
  { const g = pt;
  for (let y = 692; y < FH + M; y += 3) for (let x = pathX(y) - pathHW(y) * 1.3; x < pathX(y) + pathHW(y) * 1.3; x += 3) { g.fillStyle = tone(DIRT, lightAt(x, y) * 0.75 - 0.02 + 0.2 * noise2(x / 14, y / 9) - 0.4 * ss(0.5, 1.05, Math.abs(x - pathX(y)) / pathHW(y))); g.fillRect(x, y, 3.4, 3.4); }
  for (let i = 0; i < 700; i++) { const y = 700 + Math.pow(r(), 0.7) * 420, x = pathX(y) + (r() * 2 - 1) * pathHW(y) * 0.95, k = (y - 680) / 400, rr = (0.6 + r() * 1.6) * (0.4 + k * 1.6); g.fillStyle = 'rgba(40,34,24,0.45)'; g.beginPath(); g.ellipse(x + rr * 0.3, y + rr * 0.4, rr * 1.1, rr * 0.7, 0, 0, 6.28); g.fill(); g.fillStyle = r() < 0.5 ? '#a89a7c' : '#c9bc9a'; g.beginPath(); g.ellipse(x, y, rr, rr * 0.7, r(), 0, 6.28); g.fill(); }
  for (let i = 0; i < 120; i++) { const y = 700 + r() * 400, x = pathX(y) + (r() * 2 - 1) * pathHW(y); g.fillStyle = tone(FLOOR, lightAt(x, y) * 0.9); g.beginPath(); g.ellipse(x, y, 2 + (y - 690) * 0.03 * r(), 1 + (y - 690) * 0.012, 0, 0, 6.28); g.fill(); }
    // feather: keep the dirt only inside a blurred mask of the trail
    const MK = mk(FW + 2 * M, FH + 2 * M), mg = MK.getContext('2d')!; mg.translate(M, M); mg.filter = 'blur(7px)'; mg.fillStyle = '#000';
    mg.beginPath(); for (let y = 692; y <= FH + M; y += 6) mg.lineTo(pathX(y) - pathHW(y) * 1.05 * (0.85 + 0.3 * noise2(y / 30, 1)), y); for (let y = FH + M; y >= 692; y -= 6) mg.lineTo(pathX(y) + pathHW(y) * 1.05 * (0.85 + 0.3 * noise2(y / 30, 5)), y); mg.closePath(); mg.fill();
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-in'; g.drawImage(MK, 0, 0); g.globalCompositeOperation = 'source-over';
  }
  g.drawImage(PT, -M, -M);
  // fine grass strokes everywhere off the trail (the reference's soft vertical texture)
  g.lineCap = 'round';
  for (let i = 0; i < 110000; i++) {
    const y = y0 + Math.pow(r(), 0.85) * (FH + M - y0), x = -M + r() * (FW + 2 * M);
    if (Math.abs(x - pathX(y)) < pathHW(y) * (0.75 + 0.35 * r())) continue;
    const k = (y - 680) / 400, l = lightAt(x, y) + (r() - 0.45) * 0.2;
    g.strokeStyle = tone(FLOOR, l); g.lineWidth = 0.7 + k * 1.6 * r();
    const len = 3 + k * 13 * (0.5 + r()), a = -Math.PI / 2 + (r() - 0.4) * 0.5;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  // clover in the shade, tiny white and yellow wildflowers in the light
  for (let i = 0; i < 3400; i++) {
    const y = 700 + Math.pow(r(), 0.8) * 420, x = -M + r() * (FW + 2 * M), l = lightAt(x, y), k = (y - 680) / 400;
    if (Math.abs(x - pathX(y)) < pathHW(y)) continue;
    if (l < 0.45 && r() < 0.6) { g.fillStyle = tone(FLOOR, l + 0.12); g.beginPath(); for (let j = 0; j < 3; j++) { const a = j * 2.09 + r(); g.ellipse(x + Math.cos(a) * 3 * k, y + Math.sin(a) * 2 * k, 2.6 * k + 0.6, 2 * k + 0.5, a, 0, 6.28); } g.fill(); continue; }
    g.fillStyle = r() < 0.6 ? '#F5F7EC' : '#E8D96B'; g.beginPath(); flowerPath(g, x, y, 1.2 + k * 4.2 * (0.6 + r() * 0.6), r() * 6); g.fill();
    g.fillStyle = '#c9a83a'; g.beginPath(); g.arc(x, y, 0.4 + k, 0, 6.28); g.fill();
  }
  // layered grass tufts across the whole glade: a dark core, lit tips, fanned blades
  for (let i = 0; i < 4200; i++) {
    const y = 694 + Math.pow(r(), 1.1) * 400, x = -M + r() * (FW + 2 * M), k = (y - 680) / 400, l = lightAt(x, y);
    const dp = Math.abs(x - pathX(y)) / pathHW(y); if (dp < 0.85 || (dp < 1.3 && r() < 0.4)) continue;   // tufts overlap the path's edges, never its middle
    const nb = 4 + ((r() * 5) | 0), h = (12 + r() * 22) * (0.5 + k * 1.3);
    for (let j = 0; j < nb; j++) {
      const a = -Math.PI / 2 + (j / (nb - 1) - 0.5) * 1.1 + (r() - 0.5) * 0.2, hh = h * (0.6 + r() * 0.5);
      const gr = g.createLinearGradient(x, y, x, y - hh); gr.addColorStop(0, tone(FLOOR, l - 0.3)); gr.addColorStop(1, tone(FLOOR, l + 0.05 + r() * 0.1));
      g.strokeStyle = gr; g.lineWidth = 1.1 + k * 1.6; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * hh * 0.5, y + Math.sin(a) * hh * 0.5 - 1, x + Math.cos(a) * hh, y + Math.sin(a) * hh); g.stroke();
    }
    if (r() < 0.32) { const fx = x + (r() - 0.5) * h * 0.6, fy = y - h * (0.5 + r() * 0.4); g.fillStyle = 'rgba(20,52,26,0.45)'; g.beginPath(); g.ellipse(fx, fy + 3 + k * 2, 3 + k * 4, 1.4 + k * 1.5, 0, 0, 6.283); g.fill(); g.fillStyle = r() < 0.6 ? '#F5F7EC' : '#E8D96B'; g.beginPath(); flowerPath(g, fx, fy, 2.6 + k * 4.2, r() * 6); g.fill(); g.fillStyle = '#c9a83a'; g.beginPath(); g.arc(fx, fy, 0.4 + k * 0.8, 0, 6.28); g.fill(); }
  }
  g.restore();
  return c;
}

// ---------- back edge of the glade: a low woodland treeline veiled in ground mist ----------
// sits on the floor's own parallax so it never slides off the meadow's back edge
const EDGE = ['#1a3020', '#25422B', '#2f5530', '#436B36', '#5d8842', '#7fa64e'];
function paintEdge() {
  const {c, g} = layerCanvas(), r = rng(4242);
  // a dark continuous base so no hard horizontal line survives between the meadow and the far woods
  g.fillStyle = '#25422B'; g.beginPath(); g.moveTo(-M, BACK(-M) + 10);
  for (let x = -M; x <= FW + M; x += 10) g.lineTo(x, BACK(x) - 18 - 14 * noise2(x / 60, 3) * (0.7 + 0.3 * Math.sin(x * 0.013)));
  g.lineTo(FW + M, BACK(FW + M) + 14); for (let x = FW + M; x >= -M; x -= 10) g.lineTo(x, BACK(x) + 10 + 6 * noise2(x / 40, 9)); g.closePath();
  g.filter = 'blur(2px)'; g.fill(); g.filter = 'none';
  // shrubs and bushes: irregular heights, back row darker, lower and thinner where the trail enters the trees
  const low = (x: number) => 1 - 0.45 * Math.exp(-(((x - pathX(690)) / 90) ** 2));
  for (const [row, dy, sc, pal] of [[0, -16, 1.15, EDGE.slice(0, 4)], [1, -4, 1, EDGE], [2, 6, 0.7, EDGE]] as const) {
    for (let x = -M; x < FW + M; x += (row === 2 ? 26 : 34) + r() * 26) {
      const h = (14 + 46 * noise2(x / 110, row * 7) ** 1.6 + r() * 18) * (r() < 0.12 ? 1.3 : 1) * sc * low(x), rr = h * (0.7 + r() * 0.45);
      const s = paintClump({cx: 0, cy: 0, r: rr, pal: [...pal], size: 5 + r() * 3, seed: 7000 + row * 997 + (x | 0), kind: 'leaf', squash: 0.45 + r() * 0.35, lift: row === 0 ? -0.15 : (r() - 0.4) * 0.25, sun: [-(x - 1060) / 900, -0.8]});
      g.drawImage(s.c, x + s.x, BACK(x) + dy - rr * 0.25 + s.y);
    }
  }
  // ferns fanning out of the shrub line
  for (let x = -M; x < FW + M; x += 40 + r() * 70) fern(g, x, BACK(x) + 8, (22 + r() * 22) * low(x), -Math.PI / 2 + (r() - 0.5) * 1.2, r() < 0.5 ? '#25422B' : '#436B36');
  // low-lying ground mist: thick over the shrubs' feet, thinning upward into the far woods' haze
  const mist = g.createLinearGradient(0, 600, 0, 740);
  mist.addColorStop(0, 'rgba(155,191,185,0)'); mist.addColorStop(0.45, 'rgba(155,191,185,0.42)'); mist.addColorStop(0.75, 'rgba(155,191,185,0.55)'); mist.addColorStop(1, 'rgba(155,191,185,0)');
  g.fillStyle = mist; g.fillRect(-M, 600, FW + 2 * M, 140);
  // wisps: soft drifting banks so the mist line isn't ruler-straight
  g.filter = 'blur(18px)';
  for (let i = 0; i < 26; i++) { const x = -M + r() * (FW + 2 * M), y = BACK(x) - 10 + (r() - 0.5) * 30; g.fillStyle = `rgba(155,191,185,${0.18 + r() * 0.22})`; g.beginPath(); g.ellipse(x, y, 90 + r() * 160, 12 + r() * 14, 0, 0, 6.283); g.fill(); }
  g.filter = 'none';
  return c;
}

// ---------- mid green trees ----------
type TreeDef = {x: number; base: number; w: number; top: number; lean: number; crown: [number, number, number, number]; seed: number; dense?: boolean; sun?: [number, number]};
function paintTrees(defs: TreeDef[], par: number, pal: string[], size: number, fog = 0) {
  const {c, g} = layerCanvas(), S: Spr[] = [], r = rng(defs[0].seed);
  for (const T of defs) {
    const k = T.w / 50, SH = mk(FW + 2 * M, FH + 2 * M), sh = SH.getContext('2d')!; sh.translate(M, M);
    sh.fillStyle = 'rgba(16,46,28,0.36)'; sh.beginPath(); sh.moveTo(T.x - T.w * 0.6, T.base); sh.lineTo(T.x + T.w * 0.6, T.base + 4);
    sh.lineTo(T.x - 300 * k, T.base + 80 * k); sh.lineTo(T.x - 330 * k, T.base + 64 * k); sh.closePath(); sh.fill();
    sh.ellipse(T.x - 340 * k, T.base + 60 * k, 110 * k, 26 * k, -0.2, 0, 6.283); sh.fill();
    sh.fillStyle = 'rgba(10,30,18,0.5)'; sh.beginPath(); sh.ellipse(T.x - T.w * 0.4, T.base + 4, T.w * 1.3, T.w * 0.22, -0.12, 0, 6.283); sh.fill();
    sh.globalCompositeOperation = 'destination-out';
    for (let q = 0; q < 90; q++) { sh.fillStyle = `rgba(0,0,0,${0.5 + r() * 0.5})`; sh.beginPath(); sh.ellipse(T.x - r() * 420 * k, T.base + r() * 90 * k, (4 + r() * 10) * k, (2 + r() * 4) * k, 0, 0, 6.283); sh.fill(); }
    g.filter = 'blur(14px)'; g.drawImage(SH, -M, -M); g.filter = 'none';
    const [cx, cy, rx, ry] = T.crown;
    const bend = (r() - 0.5) * T.w * 0.45, hh = T.base - T.top;
    const trunk: [number, number][] = [[T.x, T.base + 8], [T.x + T.lean * 0.15 + bend, T.base - hh * 0.3], [T.x + T.lean * 0.55 - bend * 0.6, T.base - hh * 0.65], [T.x + T.lean, T.top], [T.crown[0] + (T.x + T.lean - T.crown[0]) * 0.5, T.crown[1] + ry * 0.3]];
    // limbs up into the crown
    for (let k = 0; k < 4; k++) {
      const sy = T.top + 30 + r() * 40, ex = T.x + T.lean + (cx - T.x - T.lean) * 0.5 + (r() - 0.5) * rx * 0.5, ey = Math.max(cy - ry * 0.1, Math.min(cy + ry * 0.2, sy - 80));
      paintLimb(g, {pts: [[T.x + T.lean, sy], [(T.x + T.lean + ex) / 2, (sy + ey) / 2 - 30], [ex, ey]], w0: T.w * 0.3, w1: 4, seed: T.seed + k * 13, cracks: 2, bias: -0.12}, TREE_BARK);
    }
    // a couple of mid-height side branches carrying their own small sprays
    for (let q = 0; q < 2; q++) {
      const f = 0.5 + q * 0.16 + r() * 0.08, sx = T.x + T.lean * f, sy = T.base - hh * f, dir = q ? 1 : -1, L = Math.min(150, T.w * (0.9 + r() * 0.6));
      const ex = sx + dir * L * 0.75, ey = sy - L * (0.8 + r() * 0.3);
      paintLimb(g, {pts: [[sx, sy], [sx + dir * L * 0.45, sy - L * 0.3], [ex, ey]], w0: T.w * 0.2, w1: 2, seed: T.seed + 70 + q, cracks: 1, bias: -0.1}, TREE_BARK);
      const s = paintClump({cx: ex, cy: ey, r: 26 + T.w * 0.5, pal, size, seed: T.seed * 53 + q, kind: 'leaf', lift: 0, sun: T.sun}); S.push({...s, amp: 0.016, f: 0.6, ph: r() * 6.28, par});
    }
    paintBarkTube(g, trunk, T.w, T.w * 0.34, T.seed * 7 + 1, fog, MID_RAMP);
    // grounding: grass blades, moss and small weeds in front of the foot, matched to the glade's light
    const kk = Math.max(0.45, T.w / 60);
    g.lineCap = 'round';
    for (let q = 0; q < Math.round(110 * kk); q++) {
      const x = T.x + (r() - 0.5) * T.w * 2.6, y = T.base + 2 + r() * 12 * kk, h = (5 + r() * 20) * kk, a = -Math.PI / 2 + (r() - 0.45) * 0.8, l = lightAt(x, y);
      g.strokeStyle = tone(FLOOR, l - 0.2 + r() * 0.24); g.lineWidth = (0.8 + r() * 1.6) * Math.min(1.4, kk);
      g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * h * 0.5 + 2, y + Math.sin(a) * h * 0.5, x + Math.cos(a) * h, y + Math.sin(a) * h); g.stroke();
    }
    for (let q = 0; q < Math.round(16 * kk); q++) { const x = T.x + (r() - 0.5) * T.w * 1.4, y = T.base - r() * 10 * kk; g.fillStyle = r() < 0.5 ? 'rgba(72,94,43,0.75)' : 'rgba(124,150,64,0.6)'; g.beginPath(); g.arc(x, y, (1 + r() * 2.4) * kk, 0, 6.283); g.fill(); }
    for (let q = 0; q < Math.round(5 * kk); q++) { const x = T.x + (r() - 0.5) * T.w * 2.2, y = T.base + 4 + r() * 8; g.fillStyle = tone(FLOOR, lightAt(x, y) + 0.05); g.beginPath(); for (let j = 0; j < 4; j++) leafPath(g, x, y, (6 + r() * 6) * kk, -Math.PI / 2 + (j - 1.5) * 0.5); g.fill(); }
    if (r() < 0.7) { const x = T.x + (r() - 0.5) * T.w * 2, y = T.base + 6; g.fillStyle = r() < 0.6 ? '#F5F7EC' : '#E8D96B'; g.beginPath(); flowerPath(g, x, y, 2 + kk * 1.6, r() * 6); g.fill(); }
    // the crown: overlapping sprays, back ones darker
    const n = Math.round(rx * ry / (T.dense ? 2400 : 5200));
    const cl: [number, number, number][] = [];
    for (let k = 0; k < n; k++) { const a = r() * 6.283, d = Math.sqrt(r()); cl.push([cx + Math.cos(a) * d * rx, cy + Math.sin(a) * d * ry, 50 + r() * 50]); }
    cl.sort((a, b) => a[1] - b[1]);
    cl.forEach(([x, y, rr], k) => {
      const s = paintClump({cx: x, cy: y, r: rr, pal, size, seed: T.seed * 31 + k, kind: 'leaf', lift: -0.08 + 0.16 * (k / n), sun: T.sun});
      S.push({...s, amp: 0.012 + r() * 0.01, f: 0.45 + r() * 0.35, ph: r() * 6.28, par});
    });
  }
  return {c, S};
}

// ---------- hero sakura ----------
function paintHero() {
  const {c, g} = layerCanvas(), r = rng(808);
  const boughs: Limb[] = [
    {pts: [[300, 250], [230, 120], [170, 10], [110, -160], [60, -330]], w0: 180, w1: 60, moss: 0.2, seed: 11},
    {pts: [[330, 270], [420, 130], [510, -20], [600, -180], [650, -330]], w0: 120, w1: 30, moss: 0.15, seed: 12},
    {pts: [[340, 310], [470, 250], [610, 210], [760, 140], [960, 120], [1110, 110], [1220, 150]], w0: 120, w1: 8, moss: 0.18, seed: 13},
    {pts: [[350, 440], [480, 420], [590, 370], [690, 360], [800, 310], [880, 250]], w0: 66, w1: 8, moss: 0.1, seed: 14},
    {pts: [[600, 230], [700, 260], [790, 230], [900, 200]], w0: 34, w1: 6, seed: 16},
    {pts: [[820, 140], [900, 180], [1010, 175], [1100, 210]], w0: 26, w1: 5, seed: 17},
    {pts: [[560, -60], [700, -110], [860, -120], [1020, -90], [1160, -60], [1250, -20]], w0: 40, w1: 6, seed: 19},
    {pts: [[200, -60], [80, -120], [-60, -150], [-200, -140]], w0: 46, w1: 10, seed: 20},
    {pts: [[560, 380], [620, 330], [650, 280]], w0: 24, w1: 5, seed: 18},
    {pts: [[260, 380], [150, 330], [40, 300], [-80, 300]], w0: 90, w1: 22, moss: 0.15, seed: 15},
  ];
  // gnarl: kink every bough a little between its points
  const gn = rng(909);
  const gnarl = (L: Limb): Limb => { const pts: [number, number][] = []; L.pts.forEach((p, k) => { if (k) { const q = L.pts[k - 1], dx = p[0] - q[0], dy = p[1] - q[1], l = Math.hypot(dx, dy) || 1, o = (gn() - 0.5) * Math.min(28, l * 0.18); pts.push([(p[0] + q[0]) / 2 - dy / l * o, (p[1] + q[1]) / 2 + dx / l * o]); } pts.push(p); }); return {...L, pts, cracks: 3, moss: 0, bias: -0.2}; };
  for (const L of boughs) paintLimb(g, gnarl(L), BOUGH_BARK);
  paintTrunk(g, FW + 2 * M, FH + 2 * M, M);

  // tiny ferns and moss crumbs in the bark
  for (const [x, y, s, a] of [[150, 1030, 44, -2.5], [470, 858, 30, -0.8], [528, 1024, 36, -0.5], [120, 640, 30, -2.3]] as const) fern(g, x, y, s, a, r() < 0.5 ? '#3f6a2a' : '#5a8434');
  // blossom: back clumps (drawn before the wood, darker), front clumps over it
  // ~2x the volume of the first pass: a heavy overhanging roof over the upper-left and upper-centre, only small peek-through gaps
  const back: [number, number, number][] = [[660, 50, 150], [930, 20, 140], [300, -40, 180], [40, 100, 170], [-160, 40, 160], [780, 230, 100],
    [480, -150, 170], [760, -170, 160], [1040, -120, 140], [1180, -40, 110], [120, -160, 170], [-180, -120, 160], [560, 120, 130], [1100, 120, 100], [-60, 280, 140], [220, 220, 140], [640, 250, 120], [900, 220, 110], [700, -40, 140], [1000, -60, 130]];
  const front: [number, number, number][] = [[540, 170, 140], [790, 100, 145], [1030, 80, 130], [1180, 140, 90], [700, 300, 100], [880, 262, 86], [400, 20, 150], [160, 60, 170], [10, 230, 150], [-170, 180, 140], [1000, 236, 70],
    [600, -90, 150], [880, -110, 140], [1120, -60, 120], [1250, 20, 90], [300, -140, 150], [-40, -100, 150], [-200, 0, 130], [680, 180, 110], [940, 170, 100], [1130, 190, 80], [260, 170, 120], [460, 290, 90], [800, -10, 120],
    // pass 3: close the middle - no sky or green holes through the centre of the canopy
    [420, -150, 120], [760, -120, 130], [900, -160, 120], [1150, -90, 110], [1200, 0, 100], [1080, -10, 110], [960, 60, 110],
    [620, 320, 100], [740, 330, 90], [540, 300, 90], [1010, 250, 90], [1100, 280, 70], [860, 320, 80]];
  const mkB = (L: [number, number, number][], lift: number, hang: number, seed: number) => L.map(([x, y, rr], k): Spr => {
    const s = paintClump({cx: x, cy: y, r: rr, pal: SAKURA, size: lift < 0 ? 11 : 14, seed: seed + k * 7, kind: 'flower', squash: 0.72, hang, lift, dens: 1.1});
    return {...s, amp: 0.01 + r() * 0.008, f: 0.5 + r() * 0.3, ph: r() * 6.28, par: 1.15};
  });
  return {wood: c, heroBack: mkB(back, -0.16, 0, 100), heroFront: mkB(front, 0, 0.35, 300)};
}

// ---------- foreground: turf over the trunk's right side, tall grass, sprigs ----------
export const fgTop = (x: number) => 1012 + 12 * noise2(x / 160, 2) + 5 * Math.sin(x * 0.021);   // the low foreground strip's top: screen y ~950, the bottom ~12% of the frame
function paintFg() {
  const {c, g} = layerCanvas(), r = rng(1201);
  // the solid body starts a little below the strip's top, so only soft blade tips make its upper edge (no hard line)
  const shape = () => { g.beginPath(); g.moveTo(-M, FH + M); for (let x = -M; x <= FW + M; x += 6) g.lineTo(x, fgTop(x) + 26); g.lineTo(FW + M, FH + M); g.closePath(); };
  const gr = g.createLinearGradient(0, 1000, 0, FH + 120); gr.addColorStop(0, '#2C492D'); gr.addColorStop(0.3, '#1A2E20'); gr.addColorStop(1, '#0e1c13');
  g.filter = 'blur(3px)'; shape(); g.fillStyle = gr; g.fill(); g.filter = 'none';
  g.lineCap = 'round';
  // soft low blades over the whole strip, densest along its top so they read as a grass border
  for (let i = 0; i < 16000; i++) {
    const x = -M + r() * (FW + 2 * M), y = fgTop(x) + 8 + Math.pow(r(), 1.6) * (FH + M - fgTop(x)), top = y < fgTop(x) + 50;
    g.strokeStyle = top && r() < 0.45 ? '#2C492D' : (r() < 0.5 ? '#223a26' : '#1A2E20'); g.lineWidth = 1.2 + r() * 2.4;
    const len = (top ? 14 : 10) + r() * (top ? 30 : 22), a = -Math.PI / 2 + (r() - 0.45) * 0.7;
    g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + 2, y + Math.sin(a) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
  }
  // small ferns along the strip
  for (let x = -M; x < FW + M; x += 70 + r() * 110) fern(g, x, fgTop(x) + 34 + r() * 14, 30 + r() * 28, -Math.PI / 2 + (r() - 0.5) * 1.3, r() < 0.5 ? '#2C492D' : '#1A2E20');
  // tiny wildflowers, muted by the shade
  for (let i = 0; i < 90; i++) { const x = -M + r() * (FW + 2 * M), y = fgTop(x) + 14 + r() * 70; g.globalAlpha = 0.75; g.fillStyle = r() < 0.6 ? '#dfe3d2' : '#cdbf5c'; g.beginPath(); flowerPath(g, x, y, 2.5 + r() * 2.5, r() * 6); g.fill(); g.fillStyle = '#9c8430'; g.beginPath(); g.arc(x, y, 1, 0, 6.28); g.fill(); g.globalAlpha = 1; }
  return c;
}

// ---------- corner framing: tall dark blades, ferns and broad leaves (screen space, bottom corner) ----------
function paintFrame(side: number, seed: number) {
  const W = 440, H = 400, c = mk(W, H), g = c.getContext('2d')!, r = rng(seed), X = (x: number) => (side > 0 ? x : W - x);
  const COL = ['#1A2E20', '#2C492D', '#223a26', '#14261a'];
  for (let i = 0; i < 9; i++) {
    const x = X(10 + r() * 200), y = H - r() * 40, L = 90 + r() * 130, a = -Math.PI / 2 + side * (0.15 + r() * 0.75), w = L * (0.22 + r() * 0.1);
    const tx = x + Math.cos(a) * L, ty = y + Math.sin(a) * L, nx = -Math.sin(a), ny = Math.cos(a), bend = side * L * 0.18;
    g.fillStyle = COL[(r() * 3) | 0]; g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo((x + tx) / 2 + nx * w + bend, (y + ty) / 2 + ny * w, tx, ty); g.quadraticCurveTo((x + tx) / 2 - nx * w * 0.6 + bend, (y + ty) / 2 - ny * w * 0.6, x, y); g.fill();
    g.strokeStyle = 'rgba(70,100,60,0.35)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo((x + tx) / 2 + bend * 0.8, (y + ty) / 2, tx, ty); g.stroke();
  }
  for (let i = 0; i < 3; i++) fern(g, X(40 + r() * 150), H - 10, 110 + r() * 90, -Math.PI / 2 + side * (0.35 + r() * 0.5), r() < 0.5 ? '#2C492D' : '#1A2E20');
  g.lineCap = 'round';
  for (let i = 0; i < 160; i++) {
    const d = 330 * Math.pow(r(), 1.4), x = X(d), h = 60 + r() * 230 * (1 - d / 400), a = -Math.PI / 2 + side * (r() - 0.25) * 0.6, w = 2 + r() * 4;
    const tx = x + Math.cos(a) * h, ty = H + Math.sin(a) * h;
    g.fillStyle = COL[(r() * 4) | 0]; g.beginPath(); g.moveTo(x - w, H); g.quadraticCurveTo(x + Math.cos(a) * h * 0.5 - w * 0.6, H + Math.sin(a) * h * 0.55, tx, ty); g.quadraticCurveTo(x + Math.cos(a) * h * 0.5 + w * 0.8, H + Math.sin(a) * h * 0.55, x + w, H); g.fill();
  }
  g.globalCompositeOperation = 'destination-in';
  const f = g.createRadialGradient(X(0), H, 0, X(0), H, 440); f.addColorStop(0, 'rgba(0,0,0,1)'); f.addColorStop(0.75, 'rgba(0,0,0,1)'); f.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = f; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
  return c;
}

// ---------- grass blades that move ----------
function blades(seed: number, n: number, place: (r: () => number) => [number, number, number] | null, col: (x: number, y: number, r: () => number) => [string, string]) {
  const r = rng(seed), out: GBlade[] = [];
  for (let i = 0; i < n; i++) {
    const p = place(r); if (!p) continue;
    const [x, y, h] = p, [c0, c1] = col(x, y, r);
    out.push({x, y, h, w: Math.max(0.8, h * (0.035 + r() * 0.03)), lean: (r() - 0.35) * 0.45, c0, c1, ph: r() * 6.28, flex: 0.5 + r() * 0.6});
  }
  return out.sort((a, b) => a.y - b.y);
}
// scene knobs for the episode demos, set at the top of every drawClearing call (so frames stay pure functions of t)
export type Knobs = {bloom?: number; gust?: (x: number) => number; ray?: number; gold?: number};
let KN: Knobs = {};
const breeze = (x: number, t: number) => 0.55 + 0.3 * Math.sin(t * 0.7 - x * 0.002) + 0.15 * Math.sin(t * 1.9 - x * 0.006 + 1.3) + 1.6 * (KN.gust?.(x) ?? 0);
function drawBlades(g: C2, B: GBlade[], t: number) {
  g.lineCap = 'round';
  for (const b of B) {
    const a = b.lean + b.flex * (0.12 * breeze(b.x, t) + 0.07 * Math.sin(t * 2 * Math.PI * 0.9 + b.ph + b.x * 0.01));
    const tx = b.x + Math.sin(a) * b.h, ty = b.y - Math.cos(a) * b.h, cx = b.x + Math.sin(a * 0.4) * b.h * 0.55, cy = b.y - Math.cos(a * 0.4) * b.h * 0.55;
    if (b.h < 14) { g.strokeStyle = b.c1; g.lineWidth = b.w; g.beginPath(); g.moveTo(b.x, b.y); g.quadraticCurveTo(cx, cy, tx, ty); g.stroke(); continue; }
    const gr = g.createLinearGradient(b.x, b.y, tx, ty); gr.addColorStop(0, b.c0); gr.addColorStop(1, b.c1);
    g.fillStyle = gr; g.beginPath(); g.moveTo(b.x - b.w, b.y); g.quadraticCurveTo(cx - b.w * 0.7, cy, tx, ty); g.quadraticCurveTo(cx + b.w * 0.9, cy, b.x + b.w, b.y); g.closePath(); g.fill();
  }
}

// ---------- god rays ----------
const RAY_O: [number, number] = [1330, 20];                    // inside the sky gap, upper centre-right
function paintRays(seed: number) {
  const {c, g} = layerCanvas(), r = rng(seed), a0 = Math.atan2(900 - RAY_O[1], 880 - RAY_O[0]);
  g.filter = 'blur(14px)';
  for (let i = 0; i < 5; i++) {
    const a = a0 + (i - 2) * 0.12 + (r() - 0.5) * 0.03, wd = 0.018 + r() * 0.022, len = 1400, k = 0.6 + r() * 0.3;
    const lg = g.createLinearGradient(RAY_O[0], RAY_O[1], RAY_O[0] + Math.cos(a) * len, RAY_O[1] + Math.sin(a) * len);
    lg.addColorStop(0, 'rgba(255,255,255,0.2)'); lg.addColorStop(0.18, `rgba(255,255,255,${k})`); lg.addColorStop(0.62, `rgba(255,255,255,${k * 0.7})`); lg.addColorStop(0.95, 'rgba(255,255,255,0)');
    g.fillStyle = lg; g.beginPath(); g.moveTo(RAY_O[0], RAY_O[1]);
    g.lineTo(RAY_O[0] + Math.cos(a - wd) * len, RAY_O[1] + Math.sin(a - wd) * len); g.lineTo(RAY_O[0] + Math.cos(a + wd) * len, RAY_O[1] + Math.sin(a + wd) * len); g.closePath(); g.fill();
  }
  return c;
}

// ---------- build ----------
export function paintClearing(): Clearing {
  // the glade opens as a V down the middle; trees gather on the two flanks only
  const TA: TreeDef[] = [
    {x: 640, base: 700, w: 54, top: 330, lean: 60, crown: [700, 220, 340, 230], seed: 24, sun: LIT_R},
    {x: 1475, base: 700, w: 52, top: 330, lean: -50, crown: [1540, 250, 300, 210], seed: 25, sun: LIT_L, dense: true},
    {x: 1620, base: 704, w: 66, top: 300, lean: 44, crown: [1760, 190, 380, 250], seed: 26, sun: LIT_L},
  ];
  const A = paintTrees(TA, 0.4, G_MID, 11, 0.32);
  // woodland shrubs tucked round the flank trees' feet: irregular, several tones, sunlit tips
  const r = rng(77), bush: Spr[] = [];
  for (const [bx, by, n, sz] of [[580, 704, 8, 44], [730, 712, 6, 36], [1430, 708, 8, 40], [1560, 716, 7, 50], [1700, 722, 8, 44], [-120, 704, 7, 48], [40, 704, 5, 36]] as const)
    for (let q = 0; q < n; q++) { const x = bx + (r() - 0.5) * sz * 2.6, rr = sz * (0.45 + r() * 0.7), s = paintClump({cx: x, cy: by - rr * 0.35 + r() * 10, r: rr, pal: q % 3 === 0 ? SHRUB.slice(0, 4) : SHRUB, size: 6 + r() * 4, seed: 400 + q * 31 + (bx | 0), kind: 'leaf', squash: 0.45 + r() * 0.4, lift: (r() - 0.5) * 0.3}); bush.push({...s, amp: 0.008, f: 0.6, ph: r() * 6.28, par: 0.42}); }
  const TB: TreeDef[] = [
    {x: 690, base: 760, w: 84, top: 220, lean: -66, crown: [620, 90, 440, 300], seed: 27, sun: LIT_R},
    {x: -90, base: 742, w: 92, top: 180, lean: 24, crown: [-40, 20, 440, 340], seed: 30, dense: true, sun: LIT_R},
    {x: 1570, base: 780, w: 100, top: 200, lean: 60, crown: [1720, 90, 360, 260], seed: 28, sun: LIT_L},
    {x: 1780, base: 800, w: 110, top: 150, lean: -24, crown: [1920, -20, 460, 330], seed: 31, dense: true, sun: LIT_L}];
  const B = paintTrees(TB, 0.55, G_MID, 12, 0.06);
  // the large oak framing the foreground right
  const C = paintTrees([{x: 2010, base: 940, w: 230, top: 40, lean: -36, crown: [1900, -90, 520, 260], seed: 41, dense: true, sun: LIT_L}], 0.75, ['#0f2a1c', '#1F3D24', '#2a4f2e', '#3E6B35', '#8EB84B'], 14);
  const hero = paintHero();
  const sp = (seed: number, x: number, y: number, h: number, lean: number, par: number): Spr => { const s = paintSprig(seed, h, lean, SPRIG_DARK, '#e4bf54'); return {...s, x: x + s.x, y: y + s.y, px: x, py: y, amp: 0.025, f: 0.6 + (seed % 5) * 0.08, ph: seed * 1.7, par}; };
  const mr = rng(5);
  return {
    far: paintFar(), floor: paintFloor(), edge: paintEdge(), midA: A.c, midB: B.c, midC: C.c,
    spraysA: [...A.S, ...bush], spraysB: B.S, spraysC: C.S, rays: [paintRays(55), paintRays(56)],
    blades: blades(61, 5600, (q) => { const y = 700 + Math.pow(q(), 0.9) * 380, x = -240 + q() * 2420; if (Math.abs(x - pathX(y)) < pathHW(y) * 1.05 || (x < 700 && y > 860)) return null; return [x, y, (5 + (y - 690) * 0.07) * (0.6 + q() * 0.8)]; },
      (x, y, q) => { const l = lightAt(x, y); return [tone(FLOOR, l - 0.25), tone(FLOOR, l + 0.08 + q() * 0.1)]; }),
    heroBack: hero.heroBack, wood: hero.wood, heroFront: hero.heroFront, fg: paintFg(),
    fgBlades: blades(62, 1400, (q) => { const x = -M + q() * (FW + 2 * M), y = fgTop(x) + 18 + q() * 40; return [x, y, 18 + q() * 40]; },
      (_x, _y, q) => [q() < 0.5 ? '#101e15' : '#1A2E20', q() < 0.06 ? '#3f5e32' : q() < 0.55 ? '#2C492D' : '#1A2E20']),
    sprigs: [sp(3, 40, 1100, 380, 0.25, 1.6), sp(5, 1700, 1110, 330, -0.2, 1.6), sp(6, 1850, 1100, 430, -0.35, 1.6), sp(7, 1560, 1120, 220, 0.1, 1.6)],
    frame: [paintFrame(1, 71), paintFrame(-1, 72)],
    casters: [...TA.map(({x, base, w}) => ({x, base, w, par: 0.4})), ...TB.map(({x, base, w}) => ({x, base, w, par: 0.55}))],
    motes: Array.from({length: 140}, () => ({b: mr(), f: 0.25 + mr() * 0.6, off: (mr() - 0.5) * 60, s: 1 + mr() * 2.4, ph: mr() * 6.28})),
  };
}

// ---------- time of day ----------
type TOD = {skyT: string; skyB: string; ray: string; rayA: number; mult: string; multA: number; mote: string};
const KEYS: [number, TOD][] = [
  [0, {skyT: '#CDE6EE', skyB: '#FFFCE6', ray: '#FFF7C4', rayA: 1, mult: '#ffffff', multA: 0, mote: '#FFFBE0'}],
  [0.5, {skyT: '#f0b890', skyB: '#ffdca0', ray: '#ffb468', rayA: 1.15, mult: '#ffc89e', multA: 0.38, mote: '#ffd890'}],
  [1, {skyT: '#56619e', skyB: '#a49ec8', ray: '#c8c4ff', rayA: 0.18, mult: '#6670b0', multA: 0.62, mote: '#e0e4ff'}],
];
function todAt(v: number): TOD {
  const i = v <= 0.5 ? 0 : 1, a = KEYS[i][1], b = KEYS[i + 1][1], k = clamp((v - KEYS[i][0]) / (KEYS[i + 1][0] - KEYS[i][0]));
  const m = (p: string, q: string) => css(lerpC(hx(p), hx(q), k));
  return {skyT: m(a.skyT, b.skyT), skyB: m(a.skyB, b.skyB), ray: m(a.ray, b.ray), rayA: a.rayA + (b.rayA - a.rayA) * k, mult: m(a.mult, b.mult), multA: a.multA + (b.multA - a.multA) * k, mote: m(a.mote, b.mote)};
}

// ---------- per frame ----------
let SHB: HTMLCanvasElement | null = null;
let RAYB: HTMLCanvasElement | null = null, BLM: HTMLCanvasElement | null = null, GRAIN: HTMLCanvasElement | null = null;
export function camera(t: number) { const k = t / 5; return {z: 1 + Math.min(0.05, 0.017 * k), dx: Math.min(80, 26 * k)}; }
/** the character's two layers, drawn in scene space by the caller: `back` (her body, behind the trunk) and `front` (the grip hand on the bark) */
export type CharLayers = {back?: (g: C2, setCam: (par: number) => void) => void; front?: (g: C2, setCam: (par: number) => void, wood: HTMLCanvasElement) => void};
/** the hero trunk's right silhouette edge at scene row y: the first solid wood pixel scanning left from SPOT.x */
const EDGE_CACHE = new Map<number, number>();
export function trunkEdge(S: Clearing, y: number) {
  const k = Math.round(y), hit = EDGE_CACHE.get(k); if (hit !== undefined) return hit;
  const row = S.wood.getContext('2d')!.getImageData(0, k + M, SPOT.x + M, 1).data; let x = SPOT.x;
  for (let i = SPOT.x + M - 1; i >= 0; i--) if (row[i * 4 + 3] > 200) { x = i - M; break; }
  EDGE_CACHE.set(k, x); return x;
}
export type Cam = {z: number; dx: number; dy?: number};
// golden hour: the low sun sits behind the glade (its glow is upper right), so every trunk throws a long shadow that
// radiates from the point on the floor under the sun, across the meadow and toward the camera (anime backlight)
const SUN_G: [number, number] = [1450, 470];
function longShadows(g: C2, S: Clearing, gold: number, setCam: (par: number) => void) {
  for (const par of [0.4, 0.55]) shadowPass(g, S.casters.filter((c) => c.par === par), gold, setCam, par);
}
function shadowPass(g: C2, casters: Clearing['casters'], gold: number, setCam: (par: number) => void, par: number) {
  if (!SHB) SHB = mk(FW + 2 * M, FH + 2 * M);
  const b = SHB.getContext('2d')!;
  b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-over'; b.clearRect(0, 0, SHB.width, SHB.height); b.translate(M, M);
  for (const T of casters) {
    let dx = T.x - SUN_G[0], dy = T.base - SUN_G[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    // long, but the ones running toward the camera end (faded out) before the foreground strip
    const y0 = T.base - 8, L = Math.min(1700 * (T.w / 70), dy > 0.05 ? (1000 - y0) / dy : 1e9), nx = -dy, ny = dx, w0 = T.w * 0.5, w1 = T.w * 1.9, ex = T.x + dx * L, ey = y0 + dy * L;
    const lg = b.createLinearGradient(T.x, y0, ex, ey); lg.addColorStop(0, 'rgba(0,0,0,0.75)'); lg.addColorStop(0.08, 'rgba(0,0,0,0.9)'); lg.addColorStop(0.6, 'rgba(0,0,0,0.5)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = lg; b.beginPath(); b.moveTo(T.x + nx * w0, y0 + ny * w0); b.lineTo(ex + nx * w1, ey + ny * w1); b.lineTo(ex - nx * w1, ey - ny * w1); b.lineTo(T.x - nx * w0, y0 - ny * w0); b.closePath(); b.fill();
  }
  // only on the floor: below the glade's back edge
  b.globalCompositeOperation = 'destination-in'; b.fillStyle = '#000'; b.beginPath(); b.moveTo(-M, FH + M);
  for (let x = -M; x <= FW + M; x += 8) b.lineTo(x, BACK(x) + 6); b.lineTo(FW + M, FH + M); b.closePath(); b.fill();
  // cool violet shade, the colour anime uses for sunset shadows
  b.setTransform(1, 0, 0, 1, 0, 0); b.globalCompositeOperation = 'source-in'; b.fillStyle = '#4a3a6e'; b.fillRect(0, 0, SHB.width, SHB.height);
  b.globalCompositeOperation = 'source-over';
  setCam(par); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.8 * gold; g.filter = 'blur(6px)';
  g.drawImage(SHB, -M, -M);
  g.filter = 'none'; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
/** `camOverride`: the episode drives the camera (push z, pan dx/dy in scene px, scaled by each layer's parallax) */
export function drawClearing(out: HTMLCanvasElement, S: Clearing, t: number, tod = 0.15, chr?: CharLayers, camOverride?: Cam, knobs: Knobs = {}) {
  KN = knobs;
  const g = out.getContext("2d")!, L = todAt(tod), cam: Cam = camOverride ?? camera(t), cdy = cam.dy ?? 0;
  const Z = VIEW.z, setCam = (par: number) => { const s = 1 + (cam.z - 1) * par; g.setTransform(Z * s, 0, 0, Z * s, Z * (FW / 2 * (1 - s) - cam.dx * par - VIEW.ox), Z * (FH / 2 * (1 - s) - cdy * par - VIEW.oy)); };
  const lay = (c: HTMLCanvasElement, par: number) => { setCam(par); g.drawImage(c, -M, -M); };
  const sprites = (list: Spr[], bloom = 1) => {
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      // bloom 0..1: the clumps open one after another (each fades in and swells from 40%), bare boughs underneath
      const b = bloom >= 1 ? 1 : Math.max(0, Math.min(1, bloom * 1.7 - (i / list.length) * 0.7));
      if (b <= 0) continue;
      setCam(s.par);
      const a = s.amp * (Math.sin(t * 6.283 * s.f + s.ph) + 0.35 * Math.sin(t * 6.283 * s.f * 2.3 + s.ph * 1.7)) * breeze(s.px, t) * 1.4;
      g.translate(s.px, s.py); g.rotate(a); g.translate(-s.px, -s.py);
      if (b < 1) { const cx = s.x + s.c.width / 2, cy = s.y + s.c.height / 2, z = 0.4 + 0.6 * b; g.globalAlpha = b; g.translate(cx, cy); g.scale(z, z); g.translate(-cx, -cy); }
      g.drawImage(s.c, s.x, s.y); g.globalAlpha = 1;
    }
  };
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.filter = 'none';
  // sky with the sun haze upper right
  const sk = g.createLinearGradient(0, 0, 0, 700); sk.addColorStop(0, L.skyT); sk.addColorStop(1, L.skyB);
  g.fillStyle = sk; g.fillRect(0, 0, FW, FH);
  // the sun breaking through the canopy gap, upper centre-right
  const gx = (RAY_O[0] - VIEW.ox) * VIEW.z, gy = (RAY_O[1] - VIEW.oy) * VIEW.z;
  const sh = g.createRadialGradient(gx, gy, 0, gx, gy, 520); sh.addColorStop(0, `rgba(255,252,230,${Math.min(1, L.rayA)})`); sh.addColorStop(0.35, `rgba(255,252,230,${0.6 * Math.min(1, L.rayA)})`); sh.addColorStop(1, 'rgba(255,252,230,0)');
  g.fillStyle = sh; g.fillRect(0, 0, FW, FH);
  lay(S.far, 0.15);
  lay(S.floor, 0.6); lay(S.edge, 0.6);
  lay(S.midA, 0.4); sprites(S.spraysA);
  // god rays, breathing, tinted by the hour
  if (!RAYB) RAYB = mk(FW + 2 * M, FH + 2 * M);
  const rb = RAYB.getContext('2d')!, k = 0.5 + 0.5 * Math.sin(t * 0.8);
  rb.globalCompositeOperation = 'source-over'; rb.clearRect(0, 0, RAYB.width, RAYB.height);
  rb.globalAlpha = 0.55 + 0.45 * k; rb.drawImage(S.rays[0], 0, 0); rb.globalAlpha = 0.55 + 0.45 * (1 - k); rb.drawImage(S.rays[1], 0, 0);
  rb.globalAlpha = 1; rb.globalCompositeOperation = 'source-in';
  const rg = rb.createLinearGradient(RAY_O[0] + M, RAY_O[1] + M, 880 + M, 1000 + M); rg.addColorStop(0, L.ray); rg.addColorStop(1, css(lerpC(hx(L.ray), hx('#E6F0C0'), 0.85))); rb.fillStyle = rg; rb.fillRect(0, 0, RAYB.width, RAYB.height);
  setCam(0.35); g.globalCompositeOperation = 'screen'; g.globalAlpha = Math.min(1, 0.85 * L.rayA); g.drawImage(RAYB, -M - 6 * Math.sin(t * 0.3), -M);
  if ((KN.ray ?? 1) > 1) { g.globalAlpha = Math.min(1, 0.85 * L.rayA * ((KN.ray ?? 1) - 1)); g.drawImage(RAYB, -M - 6 * Math.sin(t * 0.3) + 30 * Math.sin(t * 0.9), -M); }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  setCam(0.65); drawBlades(g, S.blades, t);
  if ((KN.gold ?? 0) > 0.001) longShadows(g, S, KN.gold ?? 0, setCam);
  lay(S.midB, 0.55); sprites(S.spraysB);
  lay(S.midC, 0.75); sprites(S.spraysC);
  // the hero sakura
  // the character: foreground plane, right behind the trunk; a grip hand lies on the bark; both stay behind the grass strip
  sprites(S.heroBack, KN.bloom ?? 1);
  if (chr?.back) { g.save(); chr.back(g, setCam); g.restore(); }
  lay(S.wood, 1.15);
  if (chr?.front) { g.save(); chr.front(g, setCam, S.wood); g.restore(); }
  sprites(S.heroFront, KN.bloom ?? 1);
  // motes drifting in the beams
  setCam(0.5); g.globalCompositeOperation = 'screen';
  const a0 = Math.atan2(900 - RAY_O[1], 880 - RAY_O[0]);
  for (const m of S.motes) {
    const along = 160 + ((m.b * 900 + t * 14 * m.f) % 900), a = a0 + (((m.ph * 7.3) % 1) - 0.5) * 0.55;
    const x = RAY_O[0] + Math.cos(a) * along + m.off + 14 * Math.sin(t * m.f + m.ph), y = RAY_O[1] + Math.sin(a) * along - t * 6 * m.f + 8 * Math.sin(t * 0.7 + m.ph);
    const al = (0.35 + 0.65 * Math.abs(Math.sin(t * 1.3 * m.f + m.ph))) * Math.min(1, L.rayA);
    g.fillStyle = L.mote; g.globalAlpha = al * 0.25; g.beginPath(); g.arc(x, y, m.s * 3, 0, 6.28); g.fill();
    g.globalAlpha = al; g.beginPath(); g.arc(x, y, m.s, 0, 6.28); g.fill();
  }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  // foreground turf, tall grass, sprigs
  lay(S.fg, 1.18); setCam(1.18); drawBlades(g, S.fgBlades, t); sprites(S.sprigs);
  // dark botanical framing in the two bottom corners, breathing with the wind
  g.setTransform(1, 0, 0, 1, 0, 0);
  for (const [cv, px, side, k] of [[S.frame[0], 0, 1, 0.62], [S.frame[1], FW, -1, 1]] as const) { const a = 0.012 * side * (breeze(px, t) - 0.55); g.save(); g.translate(px, FH); g.rotate(a); g.scale(k, k); g.drawImage(cv, side > 0 ? 0 : -cv.width, -cv.height); g.restore(); }
  // petals at four depths, the nearest big and soft
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'multiply';
  for (const [x, y, rr, a] of [[40, 1100, 640, 0.5], [1920, 1080, 640, 0.6]] as const) { const cg = g.createRadialGradient(x, y, 0, x, y, rr); cg.addColorStop(0, `rgba(36,62,78,${a})`); cg.addColorStop(0.55, `rgba(70,100,110,${a * 0.5})`); cg.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = cg; g.fillRect(0, 0, FW, FH); }
  g.globalCompositeOperation = 'source-over';
  const wv = (x: number, tt: number) => 0.35 + 0.4 * breeze(x, tt);
  const PC = ['#FAD1DF', '#f7c6d6', '#fcdde7', '#f3bfd0'];
  const pa = 0.08 + 0.92 * (KN.bloom ?? 1);
  for (const B of PETAL_BANDS) drawPetalBand(g, B.blur ? {...B, n: 4, blur: 0} : B, t, FW, FH, wv, pa, PC);
  if (pa > 0.6) drawPetalBand(g, {n: 1, size: 40, speed: 140, drift: 1, alpha: 0.8, blur: 5, seed: 78}, t, FW, FH, wv, 1, PC);
  // ---- post: hour grade, bloom, vignette, grain ----
  if (L.multA > 0.001) { g.globalCompositeOperation = 'multiply'; g.globalAlpha = L.multA; g.fillStyle = L.mult; g.fillRect(0, 0, FW, FH); g.globalAlpha = 1; }
  // golden hour: a warm grade, the low sun's glow from the upper right and long cool shade at the left
  const gold = KN.gold ?? 0;
  if (gold > 0.001) {
    g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.3 * gold; g.fillStyle = '#ffb978'; g.fillRect(0, 0, FW, FH);
    g.globalAlpha = 0.35 * gold; const sh = g.createLinearGradient(0, 0, FW * 0.7, 0); sh.addColorStop(0, '#6a5a8a'); sh.addColorStop(1, '#ffffff'); g.fillStyle = sh; g.fillRect(0, 0, FW, FH);
    g.globalCompositeOperation = 'screen'; g.globalAlpha = gold;
    const sg = g.createRadialGradient(RAY_O[0] + 120, RAY_O[1] + 60, 0, RAY_O[0] + 120, RAY_O[1] + 60, 1100); sg.addColorStop(0, 'rgba(255,170,90,.55)'); sg.addColorStop(0.45, 'rgba(255,140,80,.18)'); sg.addColorStop(1, 'rgba(255,140,80,0)');
    g.fillStyle = sg; g.fillRect(0, 0, FW, FH); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }
  if (!BLM) BLM = mk(480, 270);
  const bk = BLM.getContext('2d')!; bk.clearRect(0, 0, 480, 270); bk.filter = 'brightness(1.05) contrast(2.4) blur(7px)'; bk.drawImage(out, 0, 0, 480, 270); bk.filter = 'none';
  g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.12; g.drawImage(BLM, 0, 0, FW, FH);
  g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 1; g.fillStyle = 'rgba(255,220,150,0.18)'; g.fillRect(0, 0, FW, FH);
  g.globalCompositeOperation = 'source-over';
  const v = g.createRadialGradient(FW / 2, FH * 0.5, FH * 0.45, FW / 2, FH * 0.5, FH * 1.05); v.addColorStop(0, 'rgba(10,24,18,0)'); v.addColorStop(1, 'rgba(10,24,18,0.38)');
  g.fillStyle = v; g.fillRect(0, 0, FW, FH);
  if (!GRAIN) { GRAIN = mk(FW + 64, FH + 64); const gk = GRAIN.getContext('2d')!, id = gk.createImageData(GRAIN.width, GRAIN.height), q = rng(2468); for (let i = 0; i < id.data.length; i += 4) { const val = 128 + (q() + q() + q() - 1.5) * 90; id.data[i] = id.data[i + 1] = id.data[i + 2] = val; id.data[i + 3] = 255; } gk.putImageData(id, 0, 0); }
  const fr = Math.floor(t * 12);
  g.globalCompositeOperation = 'overlay'; g.globalAlpha = 0.05; g.drawImage(GRAIN, -((fr * 37) % 64), -((fr * 23) % 64));
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  void leafPath;
}
