// Lip-sync from a voice file, in two layers:
//   1. HOW WIDE the mouth opens comes from the wav's loudness, one value per video frame (smoothed, 0..1).
//   2. WHICH SHAPE (a i u e o, n = closed) comes from the line's text: one vowel per syllable (mora), spread evenly
//      over the voiced part of the wav. Loudness alone can't tell vowels apart, so the text supplies them.
// Hand-placed vowel times (`vowels: [[0.00,"a"],[0.42,"o"]]` in the shot) override the spread for close-ups.
import type {Key, Vowel} from './params';

// ---------------------------------------------------------------- the wav: a tiny PCM reader (no audio APIs needed)
export type Wav = {sr: number; samples: Float32Array; duration: number};
export const parseWav = (buf: ArrayBuffer): Wav => {
  const v = new DataView(buf);
  const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('lipsync: not a WAV file (convert mp3/m4a to wav first)');
  let o = 12, fmt = 1, ch = 1, sr = 44100, bits = 16, data = -1, len = 0;
  while (o + 8 <= v.byteLength) {
    const id = tag(o), size = v.getUint32(o + 4, true);
    if (id === 'fmt ') {
      fmt = v.getUint16(o + 8, true); ch = v.getUint16(o + 10, true); sr = v.getUint32(o + 12, true); bits = v.getUint16(o + 22, true);
      if (fmt === 0xfffe) fmt = v.getUint16(o + 32, true);       // WAVE_FORMAT_EXTENSIBLE: the real format code
    } else if (id === 'data') { data = o + 8; len = Math.min(size, v.byteLength - data); break; }
    o += 8 + size + (size & 1);
  }
  if (data < 0) throw new Error('lipsync: WAV has no data chunk');
  const bps = bits / 8, n = Math.floor(len / (bps * ch)), out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let c = 0; c < ch; c++) {
      const p = data + (i * ch + c) * bps;
      s += fmt === 3 ? (bits === 64 ? v.getFloat64(p, true) : v.getFloat32(p, true))
        : bits === 16 ? v.getInt16(p, true) / 32768
        : bits === 24 ? ((v.getUint8(p) | (v.getUint8(p + 1) << 8) | (v.getInt8(p + 2) << 16)) / 8388608)
        : bits === 32 ? v.getInt32(p, true) / 2147483648
        : (v.getUint8(p) - 128) / 128;
    }
    out[i] = s / ch;
  }
  return {sr, samples: out, duration: n / sr};
};

/** loudness per video frame, 0..1 (-42 dBFS = closed, -12 dBFS and louder = fully open) */
export const envelope = (w: Wav, fps: number): number[] => {
  const hop = Math.floor(w.sr / fps), out: number[] = [];
  for (let f = 0; (f + 1) * hop <= w.samples.length; f++) {
    let e = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) e += w.samples[i] * w.samples[i];
    const db = 20 * Math.log10(Math.sqrt(e / hop) + 1e-9);
    out.push(Math.min(1, Math.max(0, (db + 42) / 30)));
  }
  return out;
};

// ---------------------------------------------------------------- text -> vowels
const KANA_ROWS: [string, Vowel][] = [
  ['あかさたなはまやらわがざだばぱぁゃゎ', 'a'], ['いきしちにひみりぎじぢびぴぃ', 'i'], ['うくすつぬふむゆるぐずづぶぷぅゅゔ', 'u'],
  ['えけせてねへめれげぜでべぺぇ', 'e'], ['おこそとのほもよろをごぞどぼぽぉょ', 'o'],
];
const KANA = new Map<string, Vowel>();
for (const [row, v] of KANA_ROWS) for (const ch of row) {
  KANA.set(ch, v);
  KANA.set(String.fromCharCode(ch.charCodeAt(0) + 0x60), v);     // the katakana twin
}
const SMALL = 'ゃゅょャュョ';

/**
 * One vowel per syllable from a line of text: Japanese kana (hiragana or katakana), romaji or plain English.
 * ん = n (closed); っ (a held closure) is skipped; ー holds the previous vowel. Kanji can't be read: write the line
 * in kana (or romaji) for lip-sync. English is a rough guess (one vowel per vowel group).
 */
export const vowelsFrom = (text: string): Vowel[] => {
  const out: Vowel[] = [];
  const t = text.normalize('NFKC');
  if (/[぀-ヿ]/.test(t)) {
    for (const ch of t) {
      if (SMALL.includes(ch)) { const v = KANA.get(ch); if (v && out.length) out[out.length - 1] = v; continue; }   // きゃ = kya: one mora
      if (ch === 'ん' || ch === 'ン') { out.push('n'); continue; }
      if (ch === 'ー' && out.length) { out.push(out[out.length - 1]); continue; }
      const v = KANA.get(ch);
      if (v) out.push(v);
    }
    return out;
  }
  const s = t.toLowerCase().replace(/[^a-z\s]/g, ' ');
  for (const word of s.split(/\s+/).filter(Boolean)) {
    const m = word.match(/[aeiouy]+|n(?![aeiouy])/g) ?? [];
    for (const g of m) {
      if (g === 'n') { out.push('n'); continue; }
      const c = g.replace(/y/g, '')[0] ?? 'i';
      out.push((c === 'y' ? 'i' : c) as Vowel);
    }
  }
  return out;
};

export const parseVowels = (s: string): Vowel[] => s.trim().split(/[\s,]+/).filter(Boolean).map((v) => {
  if (!/^[aiueon]$/.test(v)) throw new Error(`lipsync: "${v}" is not a vowel (use a i u e o n)`);
  return v as Vowel;
});

/**
 * Lip-sync keys for one line placed at `at` seconds: mouthOpen keys from the loudness, vowel entries spread over the
 * voiced span (or given times, relative to the line start).
 */
export const lineKeys = (w: Wav, at: number, fps: number, vowels: Vowel[], times?: [number, Vowel][]) => {
  const env = envelope(w, fps);
  const open: Key[] = env.map((v, i) => [at + (i - 1) / fps, Math.pow(v, 0.7), 'lin']);   // one frame early: the mouth leads the sound
  open.push([at + w.duration + 0.05, 0]);
  const on = env.map((v, i) => (v > 0.25 ? i : -1)).filter((i) => i >= 0);
  const a = on.length ? on[0] / fps : 0, b = on.length ? (on[on.length - 1] + 1) / fps : w.duration;
  let vk: [number, Vowel][];
  if (times && times.length) vk = times.map(([t, v]) => [at + t, v]);
  else if (vowels.length) vk = vowels.map((v, k) => [at + a + ((b - a) * k) / vowels.length, v]);
  else vk = [[at + a, 'a']];
  vk.push([at + b, 'n']);
  return {open, vowels: vk, start: at, end: at + w.duration};
};
