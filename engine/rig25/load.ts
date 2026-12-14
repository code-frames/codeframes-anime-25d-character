// Loads a rig folder (rig.json + its part PNGs) in the browser. `dir` is a URL, e.g. "/characters/maru".
import type {Rig} from './types';

export type LoadedRig = {rig: Rig; images: Record<string, HTMLImageElement>};
const loads = new Map<string, Promise<LoadedRig>>();

export const loadRig = (dir: string): Promise<LoadedRig> => {
  const base = dir.replace(/\/+$/, '');
  let pr = loads.get(base);
  if (!pr) {
    pr = (async () => {
      const res = await fetch(`${base}/rig.json`);
      if (!res.ok) throw new Error(`rig25: no rig.json in ${base} (${res.status}). Run tools/rig_build.py first.`);
      const rig: Rig = await res.json();
      const images: Record<string, HTMLImageElement> = {};
      await Promise.all(
        [...new Set(rig.parts.map((q) => q.src))].map(async (src) => {
          const img = new Image();
          img.src = `${base}/${src}`;
          try {
            await img.decode();
          } catch {
            throw new Error(`rig25: could not load ${base}/${src}`);
          }
          images[src] = img;
        }),
      );
      return {rig, images};
    })();
    loads.set(base, pr);
  }
  return pr;
};
