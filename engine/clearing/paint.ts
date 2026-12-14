// Sakura clearing: shared painters (code-only, original, MIT). Flat cel-shaded leaf sprays and blossom puffs,
// limbs shaded as cylinders in 3-4 flat tones (works for trunks, boughs and roots), moss, grass strokes, sprigs.

export type C2 = CanvasRenderingContext2D;
export type RGB = [number, number, number];
// seeded generator (mulberry32 variant): every paint loop is reproducible
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const mk = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
export const hx = (c: string): RGB => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const lerpC = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const css = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
export const mixHex = (a: string, b: string, k: number) => css(lerpC(hx(a), hx(b), k));
export const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ss = (a: number, b: number, x: number) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
// smooth value noise
export function noise2(x: number, y: number) {
  const h = (i: number, j: number) => { let t = Math.imul(i * 374761393 + j * 668265263, 1274126177); t ^= t >>> 15; return ((t >>> 0) % 10000) / 10000; };
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return h(xi, yi) * (1 - u) * (1 - v) + h(xi + 1, yi) * u * (1 - v) + h(xi, yi + 1) * (1 - u) * v + h(xi + 1, yi + 1) * u * v;
}

// ---------- leaf and flower shapes ----------
/** an ovate leaf from its base (x, y), length L, pointing at angle a */
export function leafPath(g: C2, x: number, y: number, L: number, a: number) {
  const c = Math.cos(a), s = Math.sin(a), W = L * 0.4;
  const P = (u: number, v: number): [number, number] => [x + u * c - v * s, y + u * s + v * c];
  const t = P(L, 0), c1 = P(L * 0.42, -W), c2 = P(L * 0.42, W);
  g.moveTo(x, y); g.quadraticCurveTo(c1[0], c1[1], t[0], t[1]); g.quadraticCurveTo(c2[0], c2[1], x, y);
}
/** a 5-petal blossom of radius s */
export function flowerPath(g: C2, x: number, y: number, s: number, a: number) {
  for (let k = 0; k < 5; k++) {
    const an = a + k * 1.2566, px = x + Math.cos(an) * s * 0.5, py = y + Math.sin(an) * s * 0.5;
    g.moveTo(px + s * 0.48, py); g.arc(px, py, s * 0.48, 0, Math.PI * 2);
  }
}

// ---------- a clump: sprays of leaves (or blossoms) in flat cel tones ----------
export type Sprite = {c: HTMLCanvasElement; x: number; y: number; px: number; py: number; amp: number; f: number; ph: number};
export type ClumpOpts = {
  cx: number; cy: number; r: number; pal: string[]; size: number; seed: number; kind: 'leaf' | 'flower';
  sun?: [number, number]; dens?: number; squash?: number; hang?: number; base?: boolean; lift?: number;
};
const SUN2: [number, number] = [0.62, -0.78];   // the sun is upper right
export function paintClump(o: ClumpOpts): Sprite {
  const r = rng(o.seed), sq = o.squash ?? 0.8, pad = o.size * 3 + (o.hang ? o.size * 6 : 0);
  const w = o.r * 2 + pad * 2, h = o.r * 2 * sq + pad * 2 + (o.hang ? o.size * 8 : 0);
  const c = mk(w, h), g = c.getContext('2d')!, X = w / 2, Y = o.r * sq + pad, sun = o.sun ?? SUN2, P = o.pal;
  const tone = (v: number) => P[Math.max(0, Math.min(P.length - 1, Math.floor(v * P.length)))];
  if (o.kind === 'flower') { cloudBlossom(g, X, Y, o, r, sq); return {c, x: o.cx - X, y: o.cy - Y, px: o.cx, py: o.cy - o.r * sq * 0.6, amp: 0, f: 0, ph: 0}; }
  // the dark body: overlapping round lobes, so no sky shows straight through the middle
  if (o.base !== false) {
    g.fillStyle = (o.kind as string) === 'flower' ? P[3] : P[1];
    for (let i = 0; i < 9; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * o.r * 0.42; g.beginPath(); g.ellipse(X + Math.cos(a) * d, Y + Math.sin(a) * d * sq, o.r * (0.34 + r() * 0.22), o.r * (0.34 + r() * 0.22) * sq, 0, 0, Math.PI * 2); g.fill(); }
  }
  // sprays: a few leaves (or flowers) round a twig end, sharing one tone
  type Sp = {x: number; y: number; v: number; out: number};
  const sprays: Sp[] = [], n = Math.round((o.dens ?? 1) * Math.pow(o.r / o.size, 2) * ((o.kind as string) === 'flower' ? 1.5 : 2.2));
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.pow(r(), 0.42), x = Math.cos(a) * d, y = Math.sin(a) * d;
    const lit = x * sun[0] + y * sun[1];
    const v = 0.5 + 0.42 * lit * (0.35 + 0.65 * d) + 0.14 * (noise2(x * 2.2 + o.seed, y * 2.2) - 0.5) - 0.16 * ss(0.3, 0.9, y) + (o.lift ?? 0);
    sprays.push({x: X + x * o.r, y: Y + y * o.r * sq, v: clamp(v, 0, 0.999), out: a});
  }
  sprays.sort((a, b) => a.v - b.v);
  for (const S of sprays) {
    g.fillStyle = tone(S.v + (r() - 0.5) * 0.06);
    g.beginPath();
    const k = (o.kind as string) === 'flower' ? 3 + ((r() * 3) | 0) : 4 + ((r() * 4) | 0);
    for (let j = 0; j < k; j++) {
      const an = S.out + (r() - 0.5) * 2.6, L = o.size * (0.75 + r() * 0.5);
      if (o.kind === 'leaf') leafPath(g, S.x + (r() - 0.5) * o.size * 0.4, S.y + (r() - 0.5) * o.size * 0.4, L, an);
      else flowerPath(g, S.x + Math.cos(an) * L * 0.55, S.y + Math.sin(an) * L * 0.55, L * 0.62, r() * 6.28);
    }
    g.fill();
  }
  // blossom detail: little rose centres on the lit flowers, drooping strings along the bottom fringe
  if ((o.kind as string) === 'flower') {
    for (const S of sprays) if (S.v > 0.55 && r() < 0.35) { g.fillStyle = 'rgba(214,92,128,0.55)'; g.beginPath(); g.arc(S.x, S.y, o.size * 0.13, 0, Math.PI * 2); g.fill(); }
    const hn = Math.round((o.hang ?? 0) * o.r / o.size * 0.6);
    for (let i = 0; i < hn; i++) {
      const a = 0.35 + r() * 2.4, x0 = X + Math.cos(a) * o.r * 0.82, y0 = Y + Math.sin(a) * o.r * sq * 0.82, n2 = 2 + ((r() * 4) | 0);
      g.strokeStyle = 'rgba(70,40,40,0.6)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x0 + 2, y0 + n2 * o.size * 0.9); g.stroke();
      for (let j = 1; j <= n2; j++) {
        g.fillStyle = tone(0.45 + (r() * 0.25) - j * 0.03); g.beginPath();
        flowerPath(g, x0 + (r() - 0.5) * 4 + j * 0.6, y0 + j * o.size * 0.85, o.size * (0.62 - j * 0.04), r() * 6.28); g.fill();
      }
    }
  }
  return {c, x: o.cx - X, y: o.cy - Y, px: o.cx, py: o.cy - o.r * sq * 0.6, amp: 0, f: 0, ph: 0};
}

// a loose cherry-blossom mass: no filled cloud. It is hundreds of small florets (a few notched five-petal
// flowers each) scattered inside a ragged outline with real gaps; a sparse cool underlayer shows through the gaps
// as depth. Florets are tinted by where they sit: creamy white-pink toward the upper-right sun, warm sakura
// pink in the body, lavender-magenta underneath. On top, large detailed flowers with deep rose centres and
// stamens sit along the lit side and the edges, so it reads as cherry blossom up close, not pink cloud.
function cloudBlossom(g: C2, X: number, Y: number, o: ClumpOpts, r: () => number, sq: number) {
  const P = o.pal, R = o.r, s = o.size, lift = o.lift ?? 0;
  const sl = Math.hypot(...(o.sun ?? SUN2)), sun: [number, number] = [(o.sun ?? SUN2)[0] / sl, (o.sun ?? SUN2)[1] / sl];
  const pick = (v: number) => { const t = clamp(v) * (P.length - 1), i = Math.min(P.length - 2, Math.floor(t)); return mixHex(P[i], P[i + 1], t - i); };
  // dark gnarled twigs, drawn FIRST so the blossom sits over them: they show only in gaps and below the mass
  g.lineCap = 'round'; g.lineJoin = 'round';
  const nt = 2 + ((r() * 3) | 0);
  for (let i = 0; i < nt; i++) {
    let x = X + (r() - 0.5) * R * 1.0, y = Y + R * sq * (0.95 + r() * 0.15), a = -Math.PI / 2 + (r() - 0.5) * 1.6, w = 3 + r() * 3;
    const steps = 4 + ((r() * 3) | 0), seg = R * 0.075;
    for (let k = 0; k < steps; k++) {
      const nx = x + Math.cos(a) * seg, ny = y + Math.sin(a) * seg;
      g.strokeStyle = k < 2 ? 'rgba(61,49,44,0.85)' : 'rgba(61,49,44,0.7)'; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(nx, ny); g.stroke();
      if (r() < 0.35) { const fa = a + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 0.5); g.lineWidth = w * 0.55; g.beginPath(); g.moveTo(nx, ny); g.lineTo(nx + Math.cos(fa) * seg * 0.8, ny + Math.sin(fa) * seg * 0.8); g.stroke(); }
      x = nx; y = ny; a += (r() - 0.5) * 0.7; w *= 0.85;
    }
  }
  // ragged outline: the reach varies with angle, with a few lobes pushed out and bites taken in
  const reach = (a: number) => R * (0.62 + 0.42 * noise2(Math.cos(a) * 1.7 + o.seed * 0.013, Math.sin(a) * 1.7 + 4) + 0.12 * Math.sin(a * 5 + o.seed));
  type F = {x: number; y: number; v: number; d: number; sz: number};
  const F: F[] = [], n = Math.round(Math.pow(R / s, 2) * 1.9);
  for (let i = 0; i < n; i++) {
    const a = r() * 6.283, d = Math.sqrt(r()), x = X + Math.cos(a) * d * reach(a), y = Y + Math.sin(a) * d * reach(a) * sq;
    if (noise2(x / (s * 2.6) + o.seed, y / (s * 2.6)) < 0.33 && d > 0.3) continue;      // micro-gaps
    const nx = (x - X) / R, ny = (y - Y) / (R * sq), lit = nx * sun[0] + ny * sun[1];
    F.push({x, y, d, sz: s * (0.42 + r() * 0.22), v: 0.5 + 0.6 * lit * (0.3 + 0.7 * d) - 0.46 * ss(-0.2, 0.9, ny) - 0.14 * ss(0.2, 0.9, -nx) + (r() - 0.5) * 0.14 + lift});
  }
  // sparse cool underlayer: depth inside the mass, gaps left open
  g.fillStyle = pick(0.12 + lift);
  for (const f of F) if (r() < 0.55 && f.d < 0.85) { g.beginPath(); sakuraPath(g, f.x, f.y + s * 0.35, s * (0.6 + r() * 0.3), r() * 6.28); g.fill(); }
  g.fillStyle = pick(0.2 + lift);
  for (const f of F) if (r() < 0.25 && f.d < 0.8) { g.beginPath(); sakuraPath(g, f.x, f.y + s * 0.2, s * 0.55, r() * 6.28); g.fill(); }
  // florets, darkest first, so the lit ones sit on top
  F.sort((a, b) => a.v - b.v);
  for (const f of F) {
    g.fillStyle = f.v < 0.34 && f.v >= 0.2 ? '#9E768A' : pick(f.v); g.beginPath();
    const k = 2 + ((r() * 3) | 0);
    for (let j = 0; j < k; j++) sakuraPath(g, f.x + (r() - 0.5) * s * 0.9, f.y + (r() - 0.5) * s * 0.7, f.sz * (0.8 + r() * 0.4), r() * 6.28);
    g.fill();
    if (f.v > 0.5 && r() < 0.3) { g.fillStyle = 'rgba(168,74,106,0.8)'; g.beginPath(); g.arc(f.x, f.y, f.sz * 0.18, 0, 6.283); g.fill(); }
  }
  // detailed flowers on the lit side and the rim: notched petals, a deep rose centre, stamens
  const big = F.filter((f) => f.v > 0.56 || f.d > 0.82);
  const nd = Math.round(big.length * 0.14);
  for (let i = 0; i < nd; i++) {
    const f = big[(r() * big.length) | 0], sz = s * (0.75 + r() * 0.4) * (s >= 13 && r() < 0.25 ? 1.7 : 1), rot = r() * 6.28, x = f.x + (r() - 0.5) * s, y = f.y + (r() - 0.5) * s;
    g.fillStyle = pick(Math.min(0.97, f.v + 0.1)); g.beginPath(); sakuraPath(g, x, y, sz, rot); g.fill();
    g.strokeStyle = 'rgba(190,110,140,0.35)'; g.lineWidth = 0.7; g.beginPath(); sakuraPath(g, x, y, sz, rot); g.stroke();
    g.fillStyle = '#A84A6A'; g.beginPath(); g.arc(x, y, sz * 0.2, 0, 6.283); g.fill();
    g.fillStyle = 'rgba(140,50,80,0.85)';
    for (let q = 0; q < 6; q++) { const a = rot + q * 1.047, sx = x + Math.cos(a) * sz * 0.34, sy = y + Math.sin(a) * sz * 0.34; g.beginPath(); g.arc(sx, sy, Math.max(0.6, sz * 0.05), 0, 6.283); g.fill(); }
  }
  // loose petals and lone flowers drifting off the ragged edge
  for (let i = 0; i < Math.round(R / s * 2.2); i++) {
    const a = r() * 6.283, d = reach(a) * (1.0 + r() * 0.25), x = X + Math.cos(a) * d, y = Y + Math.sin(a) * d * sq, lit = Math.cos(a) * sun[0] + Math.sin(a) * sun[1];
    g.fillStyle = pick((lit > 0.2 ? 0.8 : lit > -0.4 ? 0.55 : 0.3) + lift); g.globalAlpha = 0.65 + r() * 0.35; g.beginPath();
    if (r() < 0.6) sakuraPath(g, x, y, s * (0.4 + r() * 0.2), r() * 6.28); else g.ellipse(x, y, s * 0.3, s * 0.17, r() * 3.14, 0, 6.283);
    g.fill(); g.globalAlpha = 1;
  }
}

/** five notched cherry petals round (x, y); s = petal length */
export function sakuraPath(g: C2, x: number, y: number, s: number, a: number) {
  for (let k = 0; k < 5; k++) {
    const an = a + k * 1.2566, c = Math.cos(an), sn = Math.sin(an);
    const P = (u: number, v: number): [number, number] => [x + u * c - v * sn, y + u * sn + v * c];
    const b = P(s * 0.08, 0), l1 = P(s * 0.55, -s * 0.46), tl = P(s, -s * 0.2), nt = P(s * 0.8, 0), tr = P(s, s * 0.2), r1 = P(s * 0.55, s * 0.46);
    g.moveTo(b[0], b[1]); g.quadraticCurveTo(l1[0], l1[1], tl[0], tl[1]); g.lineTo(nt[0], nt[1]); g.lineTo(tr[0], tr[1]); g.quadraticCurveTo(r1[0], r1[1], b[0], b[1]);
  }
}

// ---------- limbs: trunk, boughs and roots shaded as cylinders in flat tones ----------
export type BarkPal = {ramp: string[]; crack: string; ridge: string; moss: string[]};
export type Limb = {pts: [number, number][]; w0: number; w1: number; flare?: number; moss?: number; cracks?: number; seed: number; bias?: number};
const SUN3 = (() => { const v = [0.55, -0.5, 0.67], l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; })();
function spline(pts: [number, number][], n: number) {
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
export function paintLimb(g: C2, L: Limb, pal: BarkPal) {
  const P = spline(L.pts, 30), N = P.length, r = rng(L.seed), U = 56;
  const wd = (i: number) => { const s = i / (N - 1); return (L.w0 + (L.w1 - L.w0) * Math.pow(s, 0.8)) * (1 + (L.flare ?? 0) * Math.pow(1 - s, 6)) * (0.94 + 0.12 * noise2(i * 0.12, L.seed)) * (1 + 0.07 * (noise2(i * 0.7, L.seed + 3) - 0.5)); };
  const nor = (i: number) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; return [-ty / l, tx / l]; };
  const at = (i: number, u: number): [number, number] => { const n = nor(i), w = wd(i) / 2; return [P[i][0] + n[0] * u * w, P[i][1] + n[1] * u * w]; };
  const R = pal.ramp;
  for (let i = 0; i < N - 1; i++) {
    const n = nor(i);
    for (let k = 0; k < U; k++) {
      const u0 = -1 + 2 * k / U, u1 = -1 + 2 * (k + 1) / U, u = (u0 + u1) / 2, z = Math.sqrt(Math.max(0, 1 - u * u));
      const Nx = n[0] * u, Ny = n[1] * u, Nz = z;
      let l = Nx * SUN3[0] + Ny * SUN3[1] + Nz * SUN3[2];
      l = 0.5 + 0.55 * l + 0.05 * (noise2(i * 0.02 + L.seed, u * 1.2) - 0.5) + (L.bias ?? 0);
      const col = R[Math.max(0, Math.min(R.length - 1, Math.floor(l * R.length)))];
      const a = at(i, u0), b = at(i, u1), c = at(i + 1, u1), d = at(i + 1, u0);
      g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 0.8;
      g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath(); g.fill(); g.stroke();
    }
  }
  // fissures that follow the grain, a lit ridge beside each on the sun side
  const nc = L.cracks ?? Math.round(N * 0.3);
  for (let j = 0; j < nc; j++) {
    const i0 = (r() * (N - 6)) | 0, len = 10 + ((r() * N * 0.5) | 0), u0 = (r() * 2 - 1) * 0.85, lw = Math.max(0.8, wd(i0) * (0.006 + r() * 0.012));
    for (const [off, colr, wf] of [[0.03, pal.ridge, 0.6], [0, pal.crack, 1]] as const) {
      g.strokeStyle = colr; g.lineWidth = lw * wf; g.lineCap = 'round'; g.beginPath();
      for (let i = i0; i < Math.min(N, i0 + len); i++) { const tp = Math.sin(Math.PI * (i - i0) / len), u = clamp(u0 + off + 0.05 * (noise2(i * 0.08, j) - 0.5), -0.95, 0.95), p = at(i, u); g.lineWidth = lw * wf * (0.3 + 0.7 * tp); if (i === i0) g.moveTo(p[0], p[1]); else g.lineTo(p[0], p[1]); }
      g.stroke();
    }
  }
}
/** moss: soft clumps of small round dabs where the surface faces up, low on trunks, in noisy patches */
export function paintMoss(g: C2, L: Limb, pal: BarkPal) {
  if (!L.moss) return;
  const P = spline(L.pts, 30), N = P.length, r = rng(L.seed * 3 + 1), M = pal.moss;
  const wd = (i: number) => { const s = i / (N - 1); return (L.w0 + (L.w1 - L.w0) * Math.pow(s, 0.8)) * (1 + (L.flare ?? 0) * Math.pow(1 - s, 6)); };
  const n = Math.round(N * 60 * L.moss);
  for (let k = 0; k < n; k++) {
    const i = (r() * (N - 1)) | 0, u = r() * 2 - 1, a = P[Math.max(0, i - 1)], b = P[Math.min(N - 1, i + 1)], tx = b[0] - a[0], ty = b[1] - a[1], ll = Math.hypot(tx, ty) || 1;
    const nx = -ty / ll, ny = tx / ll, Ny = ny * u, z = Math.sqrt(1 - u * u);
    const mz = L.moss * (0.5 + 0.8 * -Ny) + 0.9 * (noise2(i * 0.06 + 3, u * 1.4 + L.seed) - 0.5) + 0.3 * ss(560, 960, P[i][1]);
    if (mz < 0.55) continue;
    const lit = clamp(0.5 + 0.5 * (nx * u * SUN3[0] + Ny * SUN3[1] + z * SUN3[2]) + (r() - 0.5) * 0.15);
    const w = wd(i) / 2, x = P[i][0] + nx * u * w, y = P[i][1] + ny * u * w, s = Math.max(1.4, w * (0.008 + r() * 0.016));
    g.fillStyle = M[Math.max(0, Math.min(M.length - 1, Math.floor(lit * M.length)))];
    g.beginPath(); for (let j = 0; j < 4; j++) { g.moveTo(x + (r() - 0.5) * s * 4 + s, y + (r() - 0.5) * s * 2); g.arc(x + (r() - 0.5) * s * 4, y + (r() - 0.5) * s * 2, s * (0.6 + r() * 0.7), 0, 6.283); } g.fill();
  }
}
/** moss crumbs and a tiny fern sprig, scattered on a region */
export function fern(g: C2, x: number, y: number, s: number, a: number, col: string) {
  g.strokeStyle = col; g.fillStyle = col; g.lineWidth = Math.max(0.8, s * 0.06);
  g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * s, y + Math.sin(a) * s); g.stroke();
  for (let k = 1; k < 7; k++) {
    const t = k / 7, px = x + Math.cos(a) * s * t, py = y + Math.sin(a) * s * t, L = s * 0.32 * (1 - t * 0.7);
    g.beginPath(); leafPath(g, px, py, L, a - 1.1); leafPath(g, px, py, L, a + 1.1); g.fill();
  }
}

// ---------- foreground sprigs: a stem with alternating ovate leaves (silhouettes, a few lit) ----------
export function paintSprig(seed: number, h: number, lean: number, dark: string[], lit: string): Sprite {
  const r = rng(seed), w = h * 1.1, c = mk(w, h * 1.15), g = c.getContext('2d')!, X = w / 2, Y = h * 1.1;
  const top: [number, number] = [X + lean * h * 0.4, Y - h], ctl: [number, number] = [X + lean * h * 0.05, Y - h * 0.55];
  g.strokeStyle = dark[0]; g.lineWidth = Math.max(1.2, h * 0.012); g.lineCap = 'round';
  g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(ctl[0], ctl[1], top[0], top[1]); g.stroke();
  const n = 7 + ((r() * 6) | 0);
  for (let k = 1; k <= n; k++) {
    const t = 0.18 + 0.82 * k / n, it = 1 - t;
    const px = it * it * X + 2 * it * t * ctl[0] + t * t * top[0], py = it * it * Y + 2 * it * t * ctl[1] + t * t * top[1];
    const side = k % 2 ? 1 : -1, L = h * (0.12 + 0.1 * (1 - t)) * (0.8 + r() * 0.4), an = -Math.PI / 2 + side * (0.9 + r() * 0.5) + lean * 0.4;
    g.fillStyle = r() < 0.08 ? lit : dark[(r() * dark.length) | 0];
    g.beginPath(); leafPath(g, px, py, L, an); g.fill();
  }
  return {c, x: -X, y: -Y, px: 0, py: 0, amp: 0, f: 0, ph: 0};
}
