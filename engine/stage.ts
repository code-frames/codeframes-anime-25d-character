// The stage: turns a shot file (shots/*.json) into pictures. Every frame is a pure function of its frame number:
// params from the clip's keys, hair physics simulated once from frame 0, blinks from a seed. So any frame can be drawn
// in any order and always gives the same pixels (preview, stills and the video all match).
//
//   const stage = await createStage(shot, '/');     // base URL of the project root
//   stage.draw(42);                                 // draws frame 42 into stage.canvas
//
// Scenes: 'plain' (a flat background, auto framing) or 'clearing' (the sakura clearing, 1920 x 1080 painted scene).
import type {Rig, RigPart} from './rig25/types';
import {type Clip, type Key, type ParamName, type Params, type Vowel, computeParams, evalTrack, PARAM_NAMES} from './rig25/params';
import {deformPart, partAlpha} from './rig25/deform';
import {presim} from './rig25/physics';
import {RigRenderer} from './rig25/renderer';
import {loadRig} from './rig25/load';
import {lineKeys, parseVowels, parseWav, vowelsFrom} from './rig25/lipsync';
import {paintClearing, drawClearing, trunkEdge, type Clearing, type CharLayers, type Knobs, FW, FH, M, SPOT} from './clearing/paintClearing';

export type Knob = number | Key[];
export type Say = {wav: string; at: number; text?: string; vowels?: string; times?: [number, Vowel][]; gain?: number};
export type Shot = {
  rig: string;                                   // the rig folder, relative to the project root ("characters/maru")
  duration: number;                              // seconds
  fps?: number;                                  // default 30
  width?: number; height?: number;               // default 1920 x 1080
  scene?: 'plain' | 'clearing';                  // default 'plain'
  background?: string;                           // plain scene: a CSS colour or 'transparent' (default a soft mint)
  framing?: 'face' | 'bust' | 'waist' | 'full';  // plain scene: how much of her shows (default 'waist')
  character?: {x?: number; waist?: number; scale?: number; par?: number; grip?: {y: number; x?: number; mirror?: boolean}};
  clearing?: {tod?: Knob; gold?: Knob; bloom?: Knob; ray?: Knob; cam?: {z?: Knob; dx?: Knob; dy?: Knob}};
  gust?: Key[];                                  // a wind gust (0..1.5) that moves the grass, the petals and her hair together
  clip: Partial<Clip>;                           // her performance: tracks, vowels, blinks (see references/sentences.md)
  say?: Say[];                                   // voice lines: lip-sync is made from each wav, and the render mixes them in
  music?: {file: string; gain?: number};         // optional audio bed (only used by the render)
};
export type Stage = {canvas: HTMLCanvasElement; fps: number; frames: number; draw: (frame: number) => void; params: (t: number) => Params};

const FACE = /^(mouth|eye|iris|highlight|lash|brow|blush|star)/;
const kv = (k: Knob | undefined, t: number, def: number) => (k === undefined ? def : typeof k === 'number' ? k : evalTrack(k, t, def));
const join = (base: string, p: string) => (/^(https?:)?\//.test(p) ? p : base.replace(/\/?$/, '/') + p.replace(/^\.\//, ''));

/** the shot's clip with the lip-sync of every `say` line and the gust merged in */
async function buildClip(shot: Shot, base: string, fps: number): Promise<Clip> {
  const c = shot.clip ?? {};
  const tracks: Partial<Record<ParamName, Key[]>> = {};
  for (const [n, keys] of Object.entries(c.tracks ?? {})) {
    if (!(PARAM_NAMES as readonly string[]).includes(n)) throw new Error(`shot: unknown param "${n}". Known: ${PARAM_NAMES.join(', ')}`);
    tracks[n as ParamName] = [...(keys as Key[])].sort((a, b) => a[0] - b[0]);
  }
  let vowels: [number, Vowel][] | undefined = c.vowels ? [...c.vowels] : undefined;
  if (shot.say?.length) {
    const open: Key[] = [];
    vowels = vowels ?? [];
    for (const s of shot.say) {
      const res = await fetch(join(base, s.wav));
      if (!res.ok) throw new Error(`say: cannot load ${s.wav}`);
      const w = parseWav(await res.arrayBuffer());
      const vs = s.vowels ? parseVowels(s.vowels) : s.text ? vowelsFrom(s.text) : [];
      const k = lineKeys(w, s.at, fps, vs, s.times);
      open.push(...k.open);
      vowels.push(...k.vowels);
    }
    if (!tracks.mouthOpen) tracks.mouthOpen = open.sort((a, b) => a[0] - b[0]);
    vowels.sort((a, b) => a[0] - b[0]);
  }
  if (shot.gust && !tracks.wind) tracks.wind = shot.gust;
  const id = c.id ?? `shot-${JSON.stringify(c).length}-${shot.duration}-${JSON.stringify(tracks).length}`;
  return {...c, id, duration: shot.duration, tracks, vowels} as Clip;
}

/** wraps deformPart with the "paper doll" mode: rigid = 1 makes each part a stiff card that only slides */
const makeDeform = (rig: Rig, p: Params, sim: Map<string, Float32Array>, fi: number) =>
  (part: RigPart, rest: Float32Array, out: Float32Array) => {
    const r = FACE.test(String(part.role ?? '')) ? 0 : p.rigid;   // blinks and lip-sync stay live in every mode
    deformPart(rig, p, part, rest, out, (sim.get(part.id)?.[fi] ?? 0) * (1 - r));
    if (r > 0) {
      let mx = 0, my = 0; const n = rest.length / 2;
      for (let i = 0; i < rest.length; i += 2) { mx += out[i] - rest[i]; my += out[i + 1] - rest[i + 1]; }
      mx /= n; my /= n;
      for (let i = 0; i < rest.length; i += 2) { out[i] += (rest[i] + mx - out[i]) * r; out[i + 1] += (rest[i + 1] + my - out[i + 1]) * r; }
    }
  };

/** where the waist is on the model canvas (scene placement) */
const waistY = (rig: Rig) => rig.landmarks.waist ?? rig.landmarks.chestBottom + 0.35 * (rig.landmarks.hipPivot[1] - rig.landmarks.chestBottom);

export async function createStage(shot: Shot, base = '/'): Promise<Stage> {
  const fps = shot.fps ?? 30, frames = Math.round(shot.duration * fps);
  const {rig, images} = await loadRig(join(base, shot.rig));
  const clip = await buildClip(shot, base, fps);
  const sim = () => presim(rig, clip, fps);
  const frameIndex = (f: number) => Math.max(0, Math.min(f, Math.ceil(clip.duration * fps)));
  const L = rig.landmarks;

  if ((shot.scene ?? 'plain') === 'plain') {
    const W = shot.width ?? 1920, H = shot.height ?? 1080;
    const out = document.createElement('canvas'); out.width = W; out.height = H;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const gl = new RigRenderer(cv, rig, images);
    const fr = shot.framing ?? 'waist';
    const top = L.headCenter[1] - L.headRadius[1] * 1.3;
    const bottom = fr === 'face' ? L.neckPivot[1] + L.headRadius[1] * 0.15 : fr === 'bust' ? L.chestBottom : fr === 'waist' ? waistY(rig) + L.headRadius[1] * 0.3 : rig.canvas[1];
    const t0 = fr === 'full' ? 0 : top, s0 = (H * 0.94) / (bottom - t0);
    const cx = L.hipPivot[0], cy = (t0 + bottom) / 2;
    const g = out.getContext('2d')!;
    return {
      canvas: out, fps, frames, params: (t) => computeParams(clip, t),
      draw(f) {
        const t = f / fps, p = computeParams(clip, t);
        gl.draw([cx - p.camX, cy - p.camY, s0 * p.camScale], makeDeform(rig, p, sim(), frameIndex(f)), (q) => (q.group === 'grip' ? 0 : partAlpha(rig, p, q)));
        g.clearRect(0, 0, W, H);
        if (shot.background !== 'transparent') { g.fillStyle = shot.background ?? '#dfe9e4'; g.fillRect(0, 0, W, H); }
        g.drawImage(cv, 0, 0);
      },
    };
  }

  // ------------------------------------------------------------ the sakura clearing
  const W = shot.width ?? FW, H = shot.height ?? FH;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const sc = W === FW && H === FH ? out : Object.assign(document.createElement('canvas'), {width: FW, height: FH});
  const cv = document.createElement('canvas'); cv.width = FW + 2 * M; cv.height = FH + 2 * M;
  const tmp = document.createElement('canvas'); tmp.width = cv.width; tmp.height = cv.height;
  const gl = new RigRenderer(cv, rig, images);
  const scene: Clearing = paintClearing();             // painted once (a few seconds), then reused every frame
  const C = shot.character ?? {}, cs = shot.clearing ?? {};
  const s = C.scale ?? 82.5 / L.headRadius[1], par = C.par ?? 1.1, cx0 = C.x ?? SPOT.x, wy0 = C.waist ?? SPOT.waist;
  const res: [number, number] = [cv.width, cv.height];
  // model point A lands on scene point B
  const camFor = (A: [number, number], B: [number, number]): [number, number, number] => [A[0] - (B[0] + M - res[0] / 2) / s, A[1] - (B[1] + M - res[1] / 2) / s, s];
  const gust = shot.gust;
  return {
    canvas: out, fps, frames, params: (t) => computeParams(clip, t),
    draw(f) {
      const t = f / fps, p = computeParams(clip, t), fi = frameIndex(f), deform = makeDeform(rig, p, sim(), fi);
      const gold = kv(cs.gold, t, 0);
      const knobs: Knobs = {bloom: kv(cs.bloom, t, 1), ray: kv(cs.ray, t, 1), gold,
        gust: gust ? (x: number) => evalTrack(gust, t - (x - cx0) / 1400, 0) : undefined};   // the front crosses left to right
      const layers: CharLayers = {
        back: (g2, setCam) => {
          gl.draw(camFor([L.hipPivot[0], waistY(rig)], [cx0, wy0]), deform, (q) => (q.group === 'grip' ? 0 : partAlpha(rig, p, q)));
          setCam(par);
          g2.drawImage(cv, -M, -M);
          if (gold > 0.001) goldenLight(g2, cv, cx0 + p.bodyX * s, gold);
        },
        front: C.grip ? (g2, setCam, wood) => {
          const G = C.grip!, gp = rig.parts.find((q) => q.group === 'grip');
          if (!gp) return;
          const [bx, by, bw, bh] = gp.bounds;
          const gx = G.x ?? trunkEdge(scene, G.y) - bw * s * 0.4;           // the hand's back straddles the edge
          gl.draw(camFor([bx + bw / 2, by + bh / 2], [gx, G.y]), deform, (q) => (q.group === 'grip' ? 1 : 0));
          const t2 = tmp.getContext('2d')!;
          t2.setTransform(1, 0, 0, 1, 0, 0); t2.globalCompositeOperation = 'source-over'; t2.clearRect(0, 0, tmp.width, tmp.height);
          if (G.mirror) { t2.translate(gx + M, 0); t2.scale(-1, 1); t2.translate(-(gx + M), 0); }
          t2.drawImage(cv, 0, 0); t2.setTransform(1, 0, 0, 1, 0, 0);
          t2.globalCompositeOperation = 'destination-in'; t2.drawImage(wood, 0, 0); t2.globalCompositeOperation = 'source-over';
          setCam(1.15); g2.drawImage(tmp, -M, -M);                            // only what lies on the bark shows
        } : undefined,
      };
      const cam = cs.cam ? {z: kv(cs.cam.z, t, 1), dx: kv(cs.cam.dx, t, 0), dy: kv(cs.cam.dy, t, 0)} : undefined;
      drawClearing(sc, scene, t, kv(cs.tod, t, 0.12), layers, cam, knobs);
      if (sc !== out) { const g = out.getContext('2d')!; g.clearRect(0, 0, W, H); g.drawImage(sc, 0, 0, W, H); }
    },
  };
}

// golden hour on the character: the low sun is behind her, upper right. Her front falls into a soft violet shade
// (strongest away from the sun), a warm wash keeps the skin clean, and every edge facing the sun gets a thin warm rim.
let RIM: HTMLCanvasElement | null = null, SHADE: HTMLCanvasElement | null = null;
const SUN_DIR: [number, number] = [0.94, -0.34];
function goldenLight(g: CanvasRenderingContext2D, cv: HTMLCanvasElement, cx: number, gold: number) {
  const mk = () => Object.assign(document.createElement('canvas'), {width: cv.width, height: cv.height});
  if (!RIM) RIM = mk(); if (!SHADE) SHADE = mk();
  const sh = SHADE.getContext('2d')!;
  sh.globalCompositeOperation = 'source-over'; sh.clearRect(0, 0, SHADE.width, SHADE.height); sh.drawImage(cv, 0, 0);
  sh.globalCompositeOperation = 'source-in';
  const lg = sh.createLinearGradient(cx + M - 240, 0, cx + M + 160, 0); lg.addColorStop(0, 'rgba(84,66,130,1)'); lg.addColorStop(1, 'rgba(84,66,130,0)');
  sh.fillStyle = lg; sh.fillRect(0, 0, SHADE.width, SHADE.height); sh.globalCompositeOperation = 'source-over';
  g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.3 * gold; g.drawImage(SHADE, -M, -M);
  sh.globalCompositeOperation = 'source-in'; sh.fillStyle = '#ffd6b4'; sh.fillRect(0, 0, SHADE.width, SHADE.height); sh.globalCompositeOperation = 'source-over';
  g.globalAlpha = 0.28 * gold; g.drawImage(SHADE, -M, -M);
  const r = RIM.getContext('2d')!, d = 5.5;
  r.globalCompositeOperation = 'source-over'; r.clearRect(0, 0, RIM.width, RIM.height); r.drawImage(cv, 0, 0);
  r.globalCompositeOperation = 'destination-out'; r.drawImage(cv, -SUN_DIR[0] * d, -SUN_DIR[1] * d);
  const rg = r.createLinearGradient(cx + M - 40, 0, cx + M + 110, 0); rg.addColorStop(0, '#ffc47a00'); rg.addColorStop(1, '#ffc47a');
  r.globalCompositeOperation = 'source-in'; r.fillStyle = rg; r.fillRect(0, 0, RIM.width, RIM.height); r.globalCompositeOperation = 'source-over';
  g.globalCompositeOperation = 'lighter'; g.globalAlpha = gold; g.filter = 'blur(0.6px)'; g.drawImage(RIM, -M, -M);
  g.filter = 'none'; g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
}
