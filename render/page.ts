// The page that draws a shot. Three modes (URL parameters):
//   ?shot=/shots/x.json                      preview: plays in real time, with a scrubber
//   ?shot=...&mode=render&from=0&to=150      sends every frame to render.mjs (which pipes them into FFmpeg)
//   ?shot=...&mode=still&t=2.5               sends one frame (a PNG still)
import {createStage, type Shot} from '../engine/stage';

const q = new URLSearchParams(location.search);
const mode = q.get('mode') ?? 'preview';
const msg = document.getElementById('msg')!;
const say = (s: string) => { msg.textContent = s; };
const report = (path: string, body: string) => fetch(path, {method: 'POST', body}).catch(() => {});

window.addEventListener('error', (e) => { say('Error: ' + e.message); if (mode !== 'preview') report('/__error', String(e.error?.stack ?? e.message)); });
window.addEventListener('unhandledrejection', (e) => { say('Error: ' + String(e.reason?.message ?? e.reason)); if (mode !== 'preview') report('/__error', String(e.reason?.stack ?? e.reason)); });

const png = (c: HTMLCanvasElement) => new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('toBlob failed'))), 'image/png'));

(async () => {
  const shotUrl = q.get('shot');
  if (!shotUrl) { say('Add ?shot=/shots/<name>.json to the address.'); return; }
  const res = await fetch(shotUrl);
  if (!res.ok) throw new Error(`cannot load the shot file ${shotUrl} (${res.status})`);
  const shot: Shot = await res.json();
  const stage = await createStage(shot, '/');
  const {canvas, fps, frames} = stage;

  if (mode === 'render' || mode === 'still') {
    document.body.className = 'render';
    const list = mode === 'still'
      ? [Math.round(Number(q.get('t') ?? 0) * fps)]
      : Array.from({length: Math.min(frames, Number(q.get('to') ?? frames)) - Number(q.get('from') ?? 0)}, (_, i) => i + Number(q.get('from') ?? 0));
    for (const f of list) {
      stage.draw(f);
      const r = await fetch(`/__frame?i=${f}`, {method: 'POST', body: await png(canvas)});
      if (!r.ok) throw new Error('the renderer refused frame ' + f);
    }
    await report('/__done', String(list.length));
    say('done');
    return;
  }

  // preview
  msg.remove();
  canvas.id = 'view';
  document.body.prepend(canvas);
  const bar = document.getElementById('bar')!, scrub = document.getElementById('scrub') as HTMLInputElement;
  const time = document.getElementById('time')!, play = document.getElementById('play') as HTMLButtonElement;
  bar.hidden = false;
  scrub.max = String(frames - 1);
  let f = 0, playing = true, last = performance.now(), acc = 0;
  const show = () => { stage.draw(f); scrub.value = String(f); time.textContent = `${(f / fps).toFixed(2)} s  (frame ${f})`; };
  play.onclick = () => { playing = !playing; play.textContent = playing ? 'Pause' : 'Play'; last = performance.now(); };
  scrub.oninput = () => { f = Number(scrub.value); show(); };
  const tick = (now: number) => {
    if (playing) {
      acc += (now - last) / 1000;
      const step = Math.floor(acc * fps);
      if (step > 0) { acc -= step / fps; f = (f + step) % frames; show(); }
    }
    last = now;
    requestAnimationFrame(tick);
  };
  show();
  requestAnimationFrame(tick);
})().catch((e) => {
  say('Error: ' + String(e?.message ?? e));
  if (mode !== 'preview') report('/__error', String(e?.stack ?? e));
});
