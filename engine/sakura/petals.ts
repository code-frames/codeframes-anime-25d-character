// Sakura petals: the notched teardrop petal, and a falling-petal field that is a pure function of time.
// Each petal falls at its depth band's speed, drifts with the wind, sways side to side and flips (its width follows
// cos of a spin), so it shows its pale back and narrows to an edge. Colours: flat soft salmon pinks.
type C2 = CanvasRenderingContext2D;

export const PETAL_COLS = ['#f9cfd2', '#f6bcc3', '#f3aeb7', '#fbdfe0', '#f0a4b0'];

/** one petal at (x, y), size s, rotation a, flip -1..1 (width scale), colour, alpha */
export function drawPetal(g: C2, x: number, y: number, s: number, a: number, flip: number, col: string, alpha = 1) {
  const w = Math.max(0.12, Math.abs(flip));
  g.save(); g.translate(x, y); g.rotate(a); g.scale(w, 1);
  g.globalAlpha = alpha; g.fillStyle = col;
  g.beginPath();
  g.moveTo(0, s * 0.62);                                                   // the narrow base
  g.bezierCurveTo(-s * 0.5, s * 0.3, -s * 0.52, -s * 0.38, -s * 0.2, -s * 0.6);   // left side up to the left lobe
  g.quadraticCurveTo(-s * 0.06, -s * 0.66, 0, -s * 0.44);                  // into the notch
  g.quadraticCurveTo(s * 0.06, -s * 0.66, s * 0.2, -s * 0.6);              // out of the notch
  g.bezierCurveTo(s * 0.52, -s * 0.38, s * 0.5, s * 0.3, 0, s * 0.62);     // right side back down
  g.fill();
  // a faint darker vein toward the base when it faces us
  if (flip > 0.3) { g.globalAlpha = alpha * 0.25; g.strokeStyle = '#d98896'; g.lineWidth = s * 0.06; g.beginPath(); g.moveTo(0, s * 0.5); g.lineTo(0, -s * 0.1); g.stroke(); }
  g.restore();
}

const hash = (n: number) => { const t = Math.sin(n * 127.1 + 311.7) * 43758.5453; return t - Math.floor(t); };

export type PetalBand = {n: number; size: number; speed: number; drift: number; alpha: number; blur?: number; seed: number};
/** the three depth bands used by default: far (tiny, hazy), mid, near (big, fast, few) */
export const PETAL_BANDS: PetalBand[] = [
  {n: 70, size: 5, speed: 38, drift: 26, alpha: 0.55, seed: 11},
  {n: 40, size: 10, speed: 62, drift: 44, alpha: 0.85, seed: 23},
  {n: 10, size: 22, speed: 110, drift: 80, alpha: 0.95, blur: 2.2, seed: 37},
];

/**
 * draw a band of falling petals at time t over a w x h area. wind(x, t) is the scene's shared wind (about 0.2 calm,
 * up to 1.6 in a gust); a gust speeds the drift and spins the petals faster.
 */
export function drawPetalBand(g: C2, B: PetalBand, t: number, w: number, h: number, wind: (x: number, t: number) => number = () => 0.3, amount = 1, cols: string[] = PETAL_COLS) {
  const n = Math.round(B.n * amount);
  if (B.blur) g.filter = `blur(${B.blur}px)`;
  for (let i = 0; i < n; i++) {
    const k = B.seed * 1000 + i, sp = B.speed * (0.75 + hash(k) * 0.5), life = (h + 120) / sp;
    const t0 = hash(k + 1) * life, tt = (t + t0) % life, x0 = hash(k + 2) * (w + 400) - 200;
    const wv = wind(Math.max(0, Math.min(w, x0)), t);
    const x = ((x0 + B.drift * tt * (0.6 + wv) + Math.sin(tt * (1.3 + hash(k + 3)) + k) * B.size * 3) % (w + 400) + w + 400) % (w + 400) - 200;
    const y = -60 + tt * sp;
    const spin = tt * (2.2 + hash(k + 4) * 2.5) * (0.7 + wv * 0.6) + k;
    const s = B.size * (0.7 + hash(k + 5) * 0.6);
    drawPetal(g, x, y, s, spin * 0.35 + Math.sin(tt * 1.7 + k) * 0.6, Math.cos(spin), cols[(hash(k + 6) * cols.length) | 0], B.alpha);
  }
  g.filter = 'none';
}
