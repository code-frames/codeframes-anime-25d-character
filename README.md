# Code Frames 2.5D anime character (free Claude skill)

Make your own anime character move with Claude Code: design her in Nano Banana, split her into flat pictures, and
let code bend, blink, talk, wave and swing her hair, in a sakura clearing. From the Code Frames video
"Make Your Own Anime Character Move with Claude Code (Free Skill)".

No Live2D, no animation software, no AI video, no Remotion, no npm packages: the art is yours, the motion is the
code in this folder.

## What's inside
- **The prompts** (`prompts/`): the Nano Banana master prompt (`1_design.md`), the split prompts with the shared
  rules block and the three lines that save you a redo (`2_split.md`).
- **The rig tools** (`tools/`): `rig_check.py` (keep or redo, per part, with a contact sheet), `rig_build.py`
  (parts -> `rig.json`: meshes, masks, depth, joints, physics), `make_sample.py` (a code-drawn test character).
- **The engine** (`engine/rig25/`): our own WebGL2 2.5D rig engine: bending meshes, masked eyes and mouth, head-turn
  parallax, hair physics simulated from frame 0, lip-sync from a voice file.
- **The sakura clearing** (`engine/clearing/`, `engine/sakura/`): the scene from the video, painted in code, with
  bloom, golden hour, gusts and falling petals.
- **The sentence guide** (`references/sentences.md`): every expression and motion as keys, and how lip-sync works.
- **Render to video** (`render/`): a headless Chrome/Edge draws the frames, FFmpeg encodes the MP4 and mixes the
  voice. Also a live preview page.

## You need
Claude Code, **Node 22.13+**, **Python 3** with numpy and Pillow (`pip install numpy pillow`), **Chrome or Edge**,
and **FFmpeg** (Windows: `winget install Gyan.FFmpeg`). For the art: Nano Banana (Google AI Studio or the Gemini app).

## Install (Claude Code)
1. Download this repository (green **Code** button, **Download ZIP**) and unzip it.
2. Put the folder in your project at `.claude/skills/anime-25d-character/` (create the folders if they don't exist),
   so the file `.claude/skills/anime-25d-character/SKILL.md` exists.
3. Start Claude Code in that project and type:
   "Use the anime-25d-character skill: set it up and show me the sample character waving."

The first time, Claude copies the engine, the render script and the tools into `anime25/` in your project and
renders the sample character, so you know everything works.

## Make your own (five steps)
1. **Design:** fill in the master prompt (`prompts/1_design.md`), run it in Nano Banana, save `characters/<name>/master.png`.
2. **Split:** one chat per part with the shared rules on top (`prompts/2_split.md`); save them in `characters/<name>/raw/`.
   Then: "check my parts".
3. **Rig:** "build the rig from these parts".
4. **Direct:** sentences like "Follow the petal, then look surprised, then starry." or "Make her say this." (with a
   WAV file) or "Peek from behind the tree, shy, then wave."
5. **Scene:** "Put her in the sakura clearing and make it golden hour."

## Render by hand
```
node anime25/render/render.mjs shots/hello.json out/hello.mp4
node anime25/render/render.mjs shots/hello.json out/hello.png --still 2.5
node anime25/render/server.mjs          (live preview in your browser)
```

## Limits (honest ones)
The head turns about 30 degrees each way: past that there is no art for the back of her head. Legs don't walk.
That's what 3D is for.

Licence: MIT (the code, prompts and the sample character). The characters you make are yours. Made by Code Frames
(youtube.com/@codeframes).
