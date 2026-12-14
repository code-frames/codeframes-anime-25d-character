# Directing with sentences: the expression, motion and lip-sync guide

The person writes a sentence ("Follow the petal, then look surprised, then starry."). Claude turns it into keys in a
**shot file** (`shots/<name>.json`) and renders it. This page is the dictionary from words to keys.

## A shot file
```jsonc
{
  "rig": "characters/hana",            // the character folder
  "duration": 6,                        // seconds
  "fps": 30,                            // optional, default 30
  "scene": "plain",                     // "plain" (flat colour) or "clearing" (the sakura clearing)
  "framing": "waist",                   // plain only: "face" | "bust" | "waist" | "full"
  "background": "#dfe9e4",              // plain only: a CSS colour or "transparent"
  "clip": {
    "tracks": { "headYaw": [[0, 0], [1.2, 0.6], [2.0, 0.6, "hold"]], "...": [] },
    "blinkSeed": 7, "autoBlink": true, "blinks": [3.2],   // extra blinks at these times
    "idle": 1                            // idle sway/breath amount (0 = none)
  },
  "say": [ { "wav": "voice/line1.wav", "at": 0.8, "text": "はじめまして！" } ]   // lip-sync + audio
}
```
A **track** is a list of keys `[time, value]` or `[time, value, ease]`. Between two keys the value eases from one to
the next; the ease belongs to the second key: `"io"` ease in-out (default), `"out"` fast then settle (snappy anime
moves), `"in"` slow start, `"lin"` linear, `"hold"` stays at the old value and jumps at the key (hard cuts: hand
swaps). Before the first key the first value holds; after the last key the last value holds.

**Breathing, a small idle sway, blinks and the hair physics run by themselves.** She is never frozen; only write
what the sentence asks for.

## The parameters
| Param | Default | Range | What it does |
|---|---|---|---|
| `headYaw` | 0 | -1.5 .. 1.5 | head turn; 1 = about 20 deg, + = toward screen right. **Past ~1.5 (30 deg) there is no art** |
| `headPitch` | 0 | -1 .. 1 | nod; + = down |
| `headRoll` | 0 | -15 .. 15 | head tilt in degrees; + = clockwise on screen |
| `bodySway` | 0 | -6 .. 6 | body lean about the hips, degrees |
| `bodyX`, `bodyY` | 0 | model px | move her; -Y = up (a hop, a shrug) |
| `gazeX`, `gazeY` | 0 | -1 .. 1 | where the irises look; + = screen right / down |
| `eyeOpenL`, `eyeOpenR` | 1 | 0 .. 1 | lid opening (sleepy 0.4, a wink 0 on one side) |
| `eyeSmile` | 0 | 0 .. 1 | happy closed "^^" eyes (use 0 or 1; it switches) |
| `starEyes` | 0 | 0 .. 1 | star highlights instead of the round ones |
| `irisScale` | 1 | 0.5 .. 1.1 | < 1: shocked pin-prick irises |
| `browY` | 0 | -1 .. 1 | brows up (+, surprise) / down (-, cross) |
| `browAngle` | 0 | -1 .. 1 | + = worried (inner ends up), - = angry (inner ends down) |
| `blush` | 0.35 | 0 .. 1 | cheek blush |
| `mouthOpen` | auto | 0 .. 1 | how wide; filled in from the voice by `say`. Without `say`, it opens an "ah" |
| `armR` | 0 | -10 .. 25 | right upper arm out from the body, degrees (clamped at 25: the shoulder pinches past it) |
| `armL` | 0 | -10 .. 25 | left arm (one piece) |
| `elbowR` | 0 | -148 .. 148 | right elbow bend, degrees (jointed arm only) |
| `wristR` | 0 | -30 .. 30 | wrist turn |
| `handR` | 0 | 0, 1, 2 | hand pose: relaxed, open, point (use `"hold"` keys: hands swap with a cut) |
| `wave`, `waveHz` | 0, 1.5 | 0 .. 1 | a ready-made wave laid over the arm keys (wrist-led, with follow-through) |
| `foreLen` | 1 | 0.6 .. 1 | foreshorten the forearm (reaching toward the camera) |
| `rigid` | 0 | 0 .. 1 | 1 = the "paper doll" look: every part a stiff card, no bending, no hair physics (the face stays live) |
| `wind` | 0 | 0 .. 1.5 | wind on the hair (the shot's `gust` fills this in) |
| `grip`, `gripX`, `gripY`, `gripRot` | 0 | | the grip hand (scene `character.grip`) |
| `camX`, `camY`, `camScale` | 0, 0, 1 | | plain scene only: pan (model px) and zoom |

## Sentences -> keys (the recipes)
Times below are relative: put them where the sentence's moment is (t = when it starts).

**Look at something / follow it.** `gazeX`/`gazeY` toward it, then the head follows ~0.15 s later with a smaller turn:
`gazeX: [[t,0],[t+0.12,-0.8,"out"]]`, `headYaw: [[t+0.1,0],[t+0.5,-0.4]]`. To follow a moving thing (a falling
petal), key the gaze along its path every ~0.5 s with `"lin"`.

**Look around / nervous darting eyes.** Quick gaze jumps (0.12 s) with holds between: `gazeX: [[t,0],[t+0.12,-1],
[t+0.6,-1],[t+0.72,0.9],[t+1.25,0.9],[t+1.37,0]]`.

**Surprised / shocked** (about 12 frames, then settle): `irisScale: [[t,1],[t+0.06,0.5,"out"],[t+0.4,0.5],[t+0.55,1]]`,
`browY: [[t,0],[t+0.06,0.9],[t+0.45,0.9],[t+0.75,0.3]]`, a jump `bodyY: [[t,0],[t+0.07,-22,"out"],[t+0.4,-14],[t+0.7,0]]`
(model px; scale with her size), and the mouth a little open (a short `mouthOpen` key, or an "a" in `vowels`).

**Starry eyes / excited.** `starEyes: [[t,0],[t+0.15,1]]` plus `browY` 0.3 and a small hop.

**Happy / smile / laugh ("^^", "><").** `eyeSmile: [[t,0,"hold"],[t+0.01,1,"hold"],[t+0.8,1,"hold"],[t+0.81,0,"hold"]]`
(it switches like a cut), `blush` up to 0.6, a head tilt `headRoll` 6-10.

**Shy.** `blush: [[t,0.35],[t+0.6,0.95]]`, eyes look away and down (`gazeX` -0.7, `gazeY` 0.2), head tilt `headRoll` 10-13,
a small shrug `bodyY` -10 and back.

**Sad / worried.** `browAngle` 0.8, `browY` 0.2, `gazeY` 0.4, `headPitch` 0.3, `eyeOpenL/R` 0.75.

**Cross / pout.** `browAngle` -0.8, `browY` -0.4, `headRoll` -6, `gazeX` to the side; mouth closed (no vowels).

**Sleepy.** `eyeOpenL/R` 0.4 with a slow `headPitch` drift to 0.4 and back, `idle` 0.5, slow blinks (`blinks`).

**Wink.** `eyeOpenL: [[t,1],[t+0.07,0],[t+0.4,0],[t+0.52,1]]`.

**Nod / "yes".** `headPitch: [[t,0],[t+0.15,0.6],[t+0.35,0],[t+0.5,0.4],[t+0.7,0]]`. **Shake / "no":** `headYaw`
0, 0.5, -0.5, 0.3, 0 every 0.18 s.

**Turn her head.** `headYaw` up to +-1 is safe, +-1.5 is the limit. "Turn around" is impossible in 2.5D: there is no
art for the back of her head. Say so, and offer a quick head turn + a body lean instead.

**Wave (jointed arm).** The forearm swings OUT and up, the wrist does the waving, and it returns the same way:
```json
"armR":   [[t,0],[t+0.15,-3],[t+0.6,8],[T,8],[T+0.55,0]],
"elbowR": [[t+0.05,0],[t+0.65,142],[T,142],[T+0.6,0]],
"wristR": [[t+0.05,0],[t+0.65,-4],[T,-4],[T+0.6,0]],
"wave":   [[t+0.65,0],[t+0.9,1,"out"],[T-0.3,1],[T,0]],
"handR":  [[t+0.32,0,"hold"],[t+0.33,1,"hold"],[T+0.3,1,"hold"],[T+0.31,0,"hold"]]
```
(t = start, T = when the waving stops.) Keep `armR` small (about 8) in held poses: 20 opens a gap under the arm.
A one-piece arm (`arm_R`) can only swing at the shoulder: `armR` 0 -> 20 -> 0.

**Point.** `elbowR` 90-100, `armR` 8, `handR` 2 (hold keys), chest height, aimed into open space.

**Peek from behind the tree (clearing), shy, then wave.** She starts hidden behind the trunk (`bodyX` negative),
leans out head first (`headRoll` 10, `headYaw` 0.25), darts her eyes, blushes, then steps out to the right
(`bodyX` up, small hops in `bodyY`) **before** waving: while she stands behind the trunk her right arm is hidden.
See `shots/clearing.json` for a full example.

**Step / hop / bounce.** `bodyY` dips of -10 to -20 (model px) every 0.25 s while `bodyX` moves.

**Make her hair floatier.** Lower the spring numbers in `rig.config.json` `physics` (e.g. side `f` 1.3 -> 0.9, `z`
0.24 -> 0.16, `max` 0.11 -> 0.14), rebuild, and add a gust (below) to show it.

**Stiff / paper doll / cardboard.** `rigid: [[0,1]]`: what the layers look like with no mesh and no physics. Ramp
`rigid` 1 -> 0 to show the rig "switching on".

**Make her talk / say this.** Add a `say` entry (next section).

## Lip-sync: "make her say this"
```json
"say": [ { "wav": "voice/hello.wav", "at": 1.0, "text": "はじめまして、ハナです！" } ]
```
- **How wide** the mouth opens comes from the wav's loudness, frame by frame (the mouth leads the sound by one frame).
- **Which shape** comes from the text: one vowel (a i u e o, n = closed) per syllable, spread over the voiced part
  of the wav. Write Japanese **in kana** (hiragana or katakana; kanji can't be read: "見えてる" -> "みえてる"), or
  romaji, or give the vowels directly: `"vowels": "a i u e o"`. English text works roughly (one vowel per vowel
  group); for a hero close-up give exact times: `"times": [[0.00,"a"],[0.42,"o"],[1.10,"n"]]` (seconds from the
  line's start).
- The render mixes every `say` wav into the video at its `at` time. **WAV files only** (convert others with
  `ffmpeg -i in.mp3 out.wav`). Never time-stretch a voice to fit: move the keys instead.
- Several lines: several `say` entries. Lines must not overlap.

## The scene (step 5): the sakura clearing
```jsonc
"scene": "clearing",
"character": { "x": 560, "waist": 720, "scale": 0.25 },   // where she stands (scene px); scale = model px -> scene px
"clearing": {
  "tod": 0.12,              // time of day 0..1: 0 golden-green morning, 0.5 warm sunset, 1 blue hour (a number or keys)
  "gold": [[2, 0], [4, 1]], // golden hour 0..1: warm grade, long violet shadows, a sun rim on her
  "bloom": 1,               // sakura bloom 0..1: 0 = bare boughs; the blossom clumps open one by one; petals follow
  "ray": 1,                 // god rays 1..2
  "cam": { "z": [[0, 1], [6, 1.05]], "dx": [[0, 0], [6, 40]], "dy": 0 }   // push-in and pan (default: a slow drift)
},
"gust": [[2, 0], [2.6, 1], [3.6, 0.8], [4.4, 0]]   // one gust moves the grass, the petals and her hair together
```
- The clearing is 1920 x 1080 (other sizes are scaled). It paints itself once at the start (a few seconds).
- The default `character.scale` (82.5 / headRadius.y) makes every character's head the same size; she stands right of the big
  trunk, cropped near the knees by the grass. `bodyX` in her keys is in **model px**: to move her N scene px, use
  N / scale.
- "Add a sakura tree, full bloom, petals falling" = `bloom: [[t,0],[t+4,1]]`. "Make it golden hour" =
  `gold: [[t,0],[t+2,1]]` (and `tod` 0.12 -> 0.3 for a warmer sky). "Blue hour" = `tod` -> 1.
- `character.grip: {"y": 560}` puts the grip hand on the trunk edge at scene height y (with `grip` keys 0 -> 1).
- Want another place? The clearing is plain canvas code in `anime25/engine/clearing/`: ask Claude to build a new
  scene the same way (painted layers, each with its own parallax, and the character slot between them).

## Timing that reads as anime
- Fast moves are short (4-8 frames, `"out"` ease) and then **hold**; slow drifts are rare.
- One thing at a time: let a reaction land (about 0.5 s) before the next.
- Lead with the eyes, then the head, then the body (each ~0.1-0.15 s later).
- Never stop everything: idle and blinks keep running; for a "freeze" moment hold the keys, not the frame.
