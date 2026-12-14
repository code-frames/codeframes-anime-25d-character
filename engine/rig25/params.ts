// Character parameters as pure functions of time.
// A Clip holds keyframe tracks (from a shot file), vowel timings for lip-sync, and blink settings.
// Breathing, idle sway and blinks run automatically underneath so the character is never frozen.

export const PARAM_NAMES = [
  'headYaw', 'headPitch', 'headRoll', 'bodySway', 'bodyX', 'bodyY',
  'eyeOpenL', 'eyeOpenR', 'eyeSmile', 'gazeX', 'gazeY', 'starEyes',
  'browY', 'browAngle', 'mouthOpen', 'blush', 'armR', 'armL',
  'elbowR', 'wristR', 'handR', 'irisScale', 'rigid', 'wind', 'grip', 'gripX', 'gripY', 'gripRot', 'wave', 'waveHz', 'foreLen',
  'camX', 'camY', 'camScale',
] as const;
export type ParamName = (typeof PARAM_NAMES)[number];

// [time s, value] or [time, value, ease]: 'io' = ease in-out (default), 'out' = ease out, 'in' = ease in, 'lin', 'hold'
export type Key = [number, number] | [number, number, 'io' | 'out' | 'in' | 'lin' | 'hold'];
export type Vowel = 'a' | 'i' | 'u' | 'e' | 'o' | 'n';

export type Clip = {
  id: string;                                   // cache key for the physics pre-sim
  duration: number;                             // seconds
  tracks: Partial<Record<ParamName, Key[]>>;
  vowels?: [number, Vowel][];                   // each vowel holds until the next entry ('n' = closed)
  blinkSeed?: number;                           // auto blinks (seeded, deterministic)
  autoBlink?: boolean;                          // default true
  blinks?: number[];                            // extra blinks at these times
  idle?: number;                                // idle motion amount, default 1
};

export const DEFAULTS: Record<ParamName, number> = {
  headYaw: 0, headPitch: 0, headRoll: 0, bodySway: 0, bodyX: 0, bodyY: 0,
  eyeOpenL: 1, eyeOpenR: 1, eyeSmile: 0, gazeX: 0, gazeY: 0, starEyes: 0,
  browY: 0, browAngle: 0, mouthOpen: 1, blush: 0.35, armR: 0, armL: 0,
  // right arm joints (degrees, clockwise on screen) and hand pose: 0 relaxed, 1 open, 2 point (hard cut, anime style)
  elbowR: 0, wristR: 0, handR: 0,
  // iris (+ highlight / star) size: < 1 = shocked pin-prick irises
  irisScale: 1,
  // 0..1: 1 = every part moves as one stiff card (no mesh bend, no hair physics): the "paper doll" v2 look
  rigid: 0,
  // 0..1+: a wind gust on the hair, ahoge and pendant (pushes their spring target; the scene's gust drives it)
  wind: 0,
  // grip hand: visibility 0..1, offset (model px) from where it was painted, roll (deg); mirrored by the scene if needed
  grip: 0, gripX: 0, gripY: 0, gripRot: 0,
  // wave: 0..1 amount of the procedural wave cycle laid over the arm keys (see computeParams), waveHz its speed
  wave: 0, waveHz: 1.5,
  // forearm (+ hand) length along its own axis: < 1 foreshortens it, so a fold reads as bending toward the camera
  foreLen: 1,
  // camera: pan (model px) and zoom (1 = the stage's own framing); see engine/stage.ts
  camX: 0, camY: 0, camScale: 1,
};

export type Params = Record<ParamName, number> & {
  breath: number;                                // 0..1
  blinkL: number; blinkR: number;                // eye openness after blinks, 0..1
  mouthSx: number; mouthH: number;               // mouth cavity width scale, open height 0..1
  teeth: number; tongue: number;                 // visibility 0..1
  mouthRound: number;                            // 0..1, O / U shapes
};

const ease = (u: number) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
export const smoothstep = (a: number, b: number, x: number) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};

export const evalTrack = (keys: Key[] | undefined, t: number, def: number): number => {
  if (!keys || keys.length === 0) return def;
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const k1 = keys[i];
    if (t < k1[0]) {
      const k0 = keys[i - 1];
      const u = (t - k0[0]) / (k1[0] - k0[0]);
      const mode = k1[2] ?? 'io';
      const w = mode === 'lin' ? u : mode === 'hold' ? 0 : mode === 'out' ? 1 - Math.pow(1 - u, 3) : mode === 'in' ? u * u * u : ease(u);
      return k0[1] + (k1[1] - k0[1]) * w;
    }
  }
  return keys[keys.length - 1][1];
};

// small seeded generator (mulberry32)
export const rng = (seed: number) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
  return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
};

const blinkCache = new Map<string, number[]>();
const blinkTimes = (clip: Clip): number[] => {
  const key = `${clip.id}|${clip.blinkSeed ?? 7}|${clip.duration}`;
  const hit = blinkCache.get(key);
  if (hit) return hit;
  const out: number[] = [];
  if (clip.autoBlink !== false) {
    const r = rng(clip.blinkSeed ?? 7);
    let t = 0.7 + r() * 1.4;
    while (t < clip.duration) {
      out.push(t);
      if (r() < 0.15) out.push(t + 0.32);     // occasional double blink
      t += 2.0 + r() * 3.0;
    }
  }
  for (const b of clip.blinks ?? []) out.push(b);
  out.sort((a, b) => a - b);
  blinkCache.set(key, out);
  return out;
};

// one blink: close 0.07 s, hold 0.04 s, open 0.12 s
const blinkShape = (dt: number) => {
  if (dt < 0 || dt > 0.23) return 1;
  if (dt < 0.07) return 1 - smoothstep(0, 0.07, dt);
  if (dt < 0.11) return 0;
  return smoothstep(0.11, 0.23, dt);
};

// vowel shapes: width scale, open height, teeth, tongue (relative to the drawn "ah")
// width, open height, teeth, tongue, roundness (round arches the top lip into an O)
// sizes are relative to the drawn "ah" (mouth_cavity); small, soft mouths read best
const VOWEL: Record<Vowel, [number, number, number, number, number]> = {
  a: [0.74, 0.72, 0.3, 1.0, 0.2],
  i: [0.82, 0.2, 1.0, 0.0, 0],
  u: [0.26, 0.38, 0.0, 0.3, 1],
  e: [0.86, 0.38, 1.0, 0.5, 0],
  o: [0.55, 0.6, 0.1, 0.8, 1],
  n: [0.9, 0.0, 0.0, 0.0, 0],
};

const mouthAt = (clip: Clip, t: number): number[] => {
  const v = clip.vowels;
  if (!v || v.length === 0) return VOWEL.n;
  let i = -1;
  for (let k = 0; k < v.length; k++) if (v[k][0] <= t) i = k;
  if (i < 0) return VOWEL.n;
  const cur = VOWEL[v[i][1]];
  const prev = i > 0 ? VOWEL[v[i - 1][1]] : VOWEL.n;
  const w = smoothstep(v[i][0], v[i][0] + 0.075, t);
  return cur.map((c, j) => prev[j] + (c - prev[j]) * w);
};

export const computeParams = (clip: Clip, t: number): Params => {
  const p = {} as Params;
  for (const n of PARAM_NAMES) p[n] = evalTrack(clip.tracks[n], t, DEFAULTS[n]);
  const idle = clip.idle ?? 1;
  const TAU = Math.PI * 2;
  // idle life: slow, incommensurate sines, so nothing ever sits still
  p.headYaw += idle * (0.035 * Math.sin(TAU * 0.13 * t) + 0.015 * Math.sin(TAU * 0.29 * t + 1.3));
  p.headPitch += idle * 0.03 * Math.sin(TAU * 0.19 * t + 2.1);
  p.headRoll += idle * (0.9 * Math.sin(TAU * 0.16 * t + 0.7) + 0.3 * Math.sin(TAU * 0.37 * t));
  p.bodySway += idle * 0.25 * Math.sin(TAU * 0.11 * t + 0.4);
  p.gazeX += idle * 0.06 * Math.sin(TAU * 0.23 * t + 0.9);
  // the wave cycle, one joint after another (follow-through): the shoulder leads with a tiny lift, the forearm only
  // rocks (+/-5.5 deg) 2.5 frames later, and most of the wave is in the wrist (+/-13.5 deg) 2 frames after the forearm;
  // head and torso counter-sway a little so the whole body takes part
  if (p.wave > 0) {
    const w = TAU * p.waveHz, lag = 2.5 / 30, a = p.wave;
    p.armR += a * 2 * Math.sin(w * t);
    p.elbowR += a * 5.5 * Math.sin(w * (t - lag));
    p.wristR += a * 13.5 * Math.sin(w * (t - lag - 2 / 30));
    p.headRoll -= a * 1.2 * Math.sin(w * (t - lag));
    p.bodySway -= a * 1.0 * Math.sin(w * t);
  }
  // the upper arm never swings more than 25 deg out: past that the off-shoulder sleeve seam pinches and detaches
  p.armR = Math.max(-10, Math.min(25, p.armR));
  // the deepest elbow fold the art allows (the wave's top pose)
  p.elbowR = Math.max(-148, Math.min(148, p.elbowR));
  p.breath = 0.5 - 0.5 * Math.cos((TAU * t) / 3.8);
  let b = 1;
  for (const bt of blinkTimes(clip)) b = Math.min(b, blinkShape(t - bt));
  p.blinkL = Math.min(p.eyeOpenL, 1) * b;
  p.blinkR = Math.min(p.eyeOpenR, 1) * b;
  const [sx, h, teeth, tongue, round] = mouthAt(clip, t);
  p.mouthRound = clip.vowels ? round : 0;
  if (clip.vowels && clip.vowels.length) {
    p.mouthSx = sx;
    p.mouthH = h * p.mouthOpen;
  } else {
    p.mouthSx = 1;
    p.mouthH = evalTrack(clip.tracks.mouthOpen, t, 0);
  }
  p.teeth = clip.vowels ? teeth : 0.7;
  p.tongue = clip.vowels ? tongue : 1;
  return p;
};
