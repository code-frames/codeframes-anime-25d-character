---
name: anime-25d-character
description: Make your own 2.5D anime character and move it with plain sentences, all in code (Live2D-style, no Live2D, no animation software, no AI video). Five steps - design the character in Nano Banana with the master prompt, split it into ~38 transparent parts with the split prompts, build the rig (bending meshes, masked eyes and mouth, head-turn parallax, hair physics) with rig_check.py and rig_build.py, direct it with sentences (gaze, expressions, lip-sync to a voice file, waves, peeks, wind) and put it in a scene (the sakura clearing with bloom, golden hour and gusts) - then render an MP4 with a headless browser and FFmpeg, no Remotion and no npm packages. Use when someone wants an anime character, a VTuber-style or Live2D-style rig, a talking or lip-synced character, a character that waves, blinks, smiles or peeks, Nano Banana character parts, or to animate a 2.5D character in a scene.
---

# 2.5D anime character (Code Frames)

The art comes from an image model (Nano Banana); everything that moves it is code in this skill: a WebGL2 engine
that bends each picture as a mesh, masks the eyes and mouth, slides every layer at its own depth when the head turns
and swings the hair with physics. Every frame is a pure function of its frame number, so previews, stills and the
final video always match.

**This skill never needs Remotion or npm packages.** It needs Node 22.13+, Python 3 with numpy + Pillow, Chrome or
Edge, and FFmpeg (only for video).

## Defaults
Use these unless the person says otherwise. They can change them (or ask Claude to): every shot after that follows.
- size 1920 x 1080, 30 fps, MP4 (H.264, CRF 18)
- scene: `plain` with framing `waist` for tests; the sakura `clearing` for finished shots
- the character folder: `characters/<name>/` in the project; shots in `shots/`, videos in `out/`

## Setup (once per project)
Run everything from the **project folder**: the folder that will hold `anime25/`, `characters/`, `shots/` and `out/`
(usually the folder Claude Code was started in; `cd` there first if not).
1. **Check the tools:** `node --version` (22.13 or newer), `python --version` and
   `python -c "import numpy, PIL"` (if it fails: `pip install numpy pillow`), and `ffmpeg -version`. Chrome or Edge
   must be installed (`render.mjs` finds it; or set `CHROME_PATH`). Tell the person plainly what is missing and how
   to install it (Windows: `winget install OpenJS.NodeJS.LTS`, `winget install Gyan.FFmpeg`). Ask before installing.
2. **Copy the code into the project:** copy this skill's `engine/`, `render/` and `tools/` folders into
   `anime25/` in the project (so `anime25/engine/stage.ts`, `anime25/render/render.mjs` and
   `anime25/tools/rig_build.py` exist), and its `shots/*.json` into the project's `shots/`. Copy, don't move:
   the skill stays untouched. With the skill at `.claude/skills/anime-25d-character/` (PowerShell):
   ```
   $k = ".claude/skills/anime-25d-character"; New-Item -ItemType Directory -Force anime25, shots | Out-Null
   Copy-Item -Recurse "$k/engine", "$k/render", "$k/tools" anime25/; Copy-Item "$k/shots/*.json" shots/
   ```
   (Bash: `mkdir -p anime25 shots && cp -r $k/engine $k/render $k/tools anime25/ && cp $k/shots/*.json shots/`.)
   If the skill is installed elsewhere (for example `~/.claude/skills/`), use that path for `$k`.
3. **Test it with the sample character** (Maru, drawn in code: a placeholder, not art to keep):
   ```
   python anime25/tools/make_sample.py
   python anime25/tools/rig_check.py characters/maru
   python anime25/tools/rig_build.py characters/maru
   node anime25/render/render.mjs shots/hello.json out/hello.mp4
   ```
   Then **look**: pull frames and view them (`ffmpeg -y -ss 4.2 -i out/hello.mp4 -frames:v 1 out/hello_4s.png`).
   At 0.9 s her mouth is open (lip-sync), at 4-5 s she waves with an open hand, at 4.8 s her eyes smile. Fix any
   failure before going on.
   For the clearing: `node anime25/render/render.mjs shots/clearing.json out/clearing.mp4` (about a minute). Pull
   frames at 2.5 s (she peeks from behind the trunk), 4.2 s (she has stepped out), 6.0 s (she waves, eyes smiling)
   and 8.5 s (golden hour). This video has no sound track: the shot has no `say` lines.
   Expected with the sample, not failures: `rig_check` lists missing optional parts and `rig_build` says
   "peek grip hand NO" (Maru has no `hand_grip_R`, so no hand holds the trunk); her dress ends in a straight hem with
   no legs, so in the clearing she looks like a paper cut-out standing on the grass. A real character drawn
   knee-length (prompts/1_design.md) does not have that problem.

If a render fails with a WebGL error, add `--software` (no graphics card: much slower). If `node` complains about
`stripTypeScriptTypes`, Node is older than 22.13.

## The five steps

### 1. Design: the master picture
Give the person `prompts/1_design.md`: the master prompt to fill in and paste into Nano Banana (Google AI Studio or
the Gemini app). They run it; Claude never handles their accounts or API keys. They save the PNG as
`characters/<name>/master.png`. Check its size and real transparency before step 2 (the four lines that matter,
and "make it yours": change hair, outfit and colours; keep pose, canvas and background).

### 2. Split: one chat per part
Give them `prompts/2_split.md`: the shared rules block, the part prompts, and the **three lines that save a redo**
(real transparency, paint the hidden hair in full, don't move or rescale). They save each part in
`characters/<name>/raw/`. Then:
```
python anime25/tools/rig_check.py characters/<name>
```
Show them `characters/<name>/qa/check.png` and list keep / redo per part in plain words, with the exact line to add
for each redo. Small offsets: run again with `--write-shifts` (rig_build moves them back). They don't need every
part: the rig builds from what is there, and `rig_build` prints which features are missing.

### 3. Rig: one sentence ("build the rig from these parts")
```
python anime25/tools/rig_build.py characters/<name>            # add --clean if the outlines look jagged
```
It crops the parts, measures the landmarks (head, eyes, mouth, shoulders, elbow, wrist, waist), sets depth, masks
and physics, and writes `characters/<name>/rig.json`. **Look at `qa/landmarks.png`:** every dot must sit on its
feature (eye centres, mouth, shoulder joints, elbow, wrist). If one is off, put the right value in
`characters/<name>/rig.config.json` (`"landmarks"`) and rebuild. Format and overrides: `references/rig-format.md`.
Then render a rig test: copy `shots/hello.json`, set `"rig"` to the new folder, render, look at the frames
(blink, smile, turn, talk, wave).

### 4. Direct her with sentences
The person writes what she does; Claude writes the keys. **`references/sentences.md` is the dictionary**: every
parameter, recipes for gaze, surprise, starry eyes, shy, smile, wave, point, peek, nod, sleepy, the paper-doll look,
floatier hair, and lip-sync (`say`: a WAV + the line's text in kana or romaji). Work like this:
1. Write or edit `shots/<shot>.json` (one shot = one continuous take).
2. **Still first:** render the key moments as stills
   (`node anime25/render/render.mjs shots/x.json out/x.png --still 2.5`) and look at them.
3. Then the video (`node anime25/render/render.mjs shots/x.json out/x.mp4`), and look at 4-6 frames pulled from it.
4. Live preview for the person: `node anime25/render/server.mjs` and open the printed link (play, pause, scrub).

### 5. The scene
`"scene": "clearing"` puts her in the sakura clearing (`anime25/engine/clearing/`): painted woods, the big sakura,
god rays, petals at four depths, animated grass. Sentences: "add a sakura tree, full bloom, petals falling"
(`bloom` 0 -> 1), "make it golden hour" (`gold` 0 -> 1, `tod`), "blue hour" (`tod` -> 1), "a gust" (`gust`: grass,
petals and her hair move together), camera push-in (`clearing.cam`). Details: the scene section of
`references/sentences.md`.

## Before saying a shot is done
- Rendered without errors; the MP4 has the right length (`ffprobe`), and audio when it has `say` lines.
- You looked at 4-6 frames spread over the shot: she is where she should be, nothing is cut off or hidden by
  accident (an arm behind the tree), the face reads (eyes inside the whites, mouth small and soft).
- Nothing is frozen: idle, blinks and physics run in every frame.

## Lessons (avoid these)
- **The head turn stops at about 30 deg** (`headYaw` 1.5). Past that there is no art for the back: say so, don't
  stretch it. Turning around needs a 3D model.
- **Irises sit slightly toward the nose** (built in); centred or outward irises make the eyes look too far apart.
- **Keep mouths small and soft:** a warm salmon inside with a brown-red rim, no saturated crimson; teeth are optional
  and often look worse.
- **Arms:** the upper arm stays within ~25 deg of the body (the engine clamps it; past that the shoulder pinches).
  Lifts go out and up and come back the same way; waves are small and led by the wrist; held poses keep `armR` ~8.
- **Never freeze the face** in the stiff "paper doll" mode: blinks and lip-sync stay live (built in).
- **Behind the tree her right arm is hidden:** step out before waving.
- **The pieces of a jointed arm must overlap** at the elbow and wrist, or the joint can't be found.
- **One part per chat, the shared rules on top, PNG only.** JPGs and painted checkerboards can't be cut out; a
  green screen can.
- **Never time-stretch a voice** to fit a shot: move the keys.
- **Frames are pure functions of the frame number:** no `Math.random()` or clock time in shots or scene code (use
  the seeded `rng`).

## Change the skill itself
When the person says what every shot should have ("always 60 fps", "always golden hour", "use my character by
default"), edit the **Defaults** above (and `anime25/` code if needed) and follow them from then on.
