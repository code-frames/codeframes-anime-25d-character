// Hair, ahoge and pendant swing: damped springs driven by how their attachment point moves.
// Pre-simulated from frame 0 with 4 fixed substeps per frame, then cached, so any frame renders
// identically no matter which render worker draws it (frames stay pure functions of the frame number).
import type {Rig} from './types';
import {type Clip, computeParams} from './params';
import {anchorPoint} from './deform';

const SUB = 4;
const cache = new Map<string, Map<string, Float32Array>>();

export const presim = (rig: Rig, clip: Clip, fps: number): Map<string, Float32Array> => {
  const key = `${rig.modelName}|${clip.id}|${fps}|${clip.duration}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const frames = Math.ceil(clip.duration * fps) + 1;
  const parts = rig.parts.filter((q) => q.phys && q.bendPivot);
  const out = new Map<string, Float32Array>();
  const dt = 1 / fps / SUB;
  // anchor x at time t for every physics part
  const anchors = (t: number) => {
    const p = computeParams(clip, Math.max(0, t));
    return {p, xs: parts.map((q) => anchorPoint(rig, p, q)[0])};
  };
  const th = parts.map(() => 0);
  const om = parts.map(() => 0);
  const res = parts.map(() => new Float32Array(frames));
  // start at rest: target angle at t = 0
  {
    const {p} = anchors(0);
    parts.forEach((q, k) => {
      const c = rig.physics[q.phys!];
      const tilt = (q.group === 'head' ? p.headRoll : 0) + p.bodySway;
      th[k] = (-tilt * Math.PI) / 180 * c.grav;
    });
  }
  let prev = anchors(-dt).xs;
  let cur = anchors(0).xs;
  for (let f = 0; f < frames; f++) {
    parts.forEach((_, k) => (res[k][f] = th[k]));
    for (let s = 0; s < SUB; s++) {
      const t = f / fps + (s + 1) * dt;
      const nx = anchors(t);
      parts.forEach((q, k) => {
        const c = rig.physics[q.phys!];
        const w = 2 * Math.PI * c.f;
        const acc = (nx.xs[k] - 2 * cur[k] + prev[k]) / (dt * dt);   // anchor acceleration, px/s^2
        const tilt = (q.group === 'head' ? nx.p.headRoll : 0) + nx.p.bodySway;
        const breeze = c.max * 0.12 * Math.sin(2 * Math.PI * 0.27 * t + k * 1.7);
        const gust = nx.p.wind * c.max * (0.75 + 0.25 * Math.sin(2 * Math.PI * 1.3 * t + k * 2.1));   // blown toward screen right
        const target = (-tilt * Math.PI) / 180 * c.grav + breeze * (1 + 2 * nx.p.wind) + gust;
        const up = q.bend && q.bend[1] < q.bend[0] ? -1 : 1;         // an upward strand lags the other way
        const drive = up * c.gain * 0.6 * c.max * w * w * (acc / 1000);
        const a = -w * w * (th[k] - target) - 2 * c.z * w * om[k] + drive;
        om[k] += a * dt;               // semi-implicit Euler
        th[k] += om[k] * dt;
      });
      prev = cur;
      cur = nx.xs;
    }
  }
  parts.forEach((q, k) => {
    const c = rig.physics[q.phys!];
    // soft limit, so a hard move saturates gracefully instead of folding the hair
    out.set(q.id, res[k].map((v) => c.max * 1.4 * Math.tanh(v / (c.max * 1.4))));
  });
  cache.set(key, out);
  return out;
};
