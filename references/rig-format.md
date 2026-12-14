# The rig: files and format

```
characters/<name>/
  master.png          the design (step 1)
  raw/<part>.png      the parts from step 2, every one on the master's canvas, at its place
  rig.config.json     optional fixes and overrides (below)
  rig.json            written by rig_build.py: never edit it by hand, change rig.config.json and rebuild
  parts/<part>.png    written by rig_build.py: each part cropped to its content
  qa/check.png        rig_check.py's contact sheet      qa/landmarks.png   rig_build.py's landmark picture
```

## How the engine moves a picture
Every part is a **grid mesh** (`mesh: [columns, rows]`) textured with its PNG. Each frame, every vertex goes through:

1. **the part's own motion:** blinks squash the eye white, the mouth cavity stretches into each vowel, irises follow
   the gaze, brows lift and tilt, hair bends with its physics angle, the arm turns at the shoulder / elbow / wrist;
2. **the head** (head parts only): a turn slides each vertex sideways by `depth` (the nose 1.24 moves most, the ears
   -0.6 the other way, so they tuck behind the cheeks). The slide is strongest in the middle of the face and fades
   to the head's outline, so the silhouette never doubles. Then nod and roll about the neck;
3. **the body:** breathing lifts the chest, the body sways about the hips, `bodyX/Y` moves everything.

**Masks:** the eye whites write their shape into mask channels R and G, the open mouth into B. Irises, highlights
and stars are clipped by their eye's channel, the tongue and teeth by the mouth's, so nothing leaves the eye or the
mouth and the lids close smoothly over the iris.

**Physics:** hair strands, the ahoge and the pendant are damped springs driven by how their root moves (a quick head
turn whips them, a tilt lets them hang). The springs are simulated once from frame 0 with fixed sub-steps, so every
frame renders the same in any order.

## rig.json
```jsonc
{
  "modelName": "Maru", "version": 1,
  "canvas": [1024, 1366],                       // the master's size: all coordinates are on this canvas
  "landmarks": {
    "headCenter": [512, 339], "headRadius": [162, 207],   // the head oval (turn parallax acts inside it)
    "neckPivot": [512, 486],                    // head roll / nod pivot
    "eyeR": [450, 352], "eyeL": [574, 352], "lidMeetY": 353,   // eye centres, where the lids meet
    "mouth": [512, 441],                        // the mouth's centre line
    "shoulderR": [414, 618], "shoulderL": [609, 618],          // arm pivots
    "elbowR": [368, 790], "wristR": [341, 986], // only with the jointed right arm
    "chestTop": 582, "chestBottom": 782,        // breathing fades out between these
    "hipPivot": [512, 1175],                    // body sway pivot
    "waist": 829                                // where the scene stands her
  },
  "physics": { "side": {"f": 1.3, "z": 0.24, "gain": 1.0, "grav": 0.55, "max": 0.11}, "...": {} },
  "parts": [ { "id": "rear_hair", "src": "parts/rear_hair.png", "group": "head", "depth": -0.55,
               "mesh": [12, 16], "bounds": [x, y, w, h], "bend": [y0, y1], "bendPivot": [x, y],
               "phys": "hairBack", "depthRamp": [y0, y1] }, "..." ]
}
```
Parts are drawn **in list order** (back to front).

| Field | Meaning |
|---|---|
| `group` | `body`, `head` (rides the head), `armR` / `armL` (turn at the shoulder), `grip` (placed by the scene) |
| `depth` | head-turn parallax: 0.35 face, 0.5 side hair, 0.85 eyes, 0.9 bangs/brows, 0.95 mouth, 1.24 nose, -0.55 back hair, -0.6 ears |
| `depthRamp` | hair: the depth fades to 0.1 toward the crown, so all hair layers share one outline on a turn |
| `mesh` | grid size; more rows for anything that bends (hair 16-20, body 20) |
| `role` | what the engine does to it (table below); no role = it just rides its group |
| `mask` / `clip` | writes into / is clipped by mask channel `R` `G` `B` |
| `bend`, `bendPivot`, `phys` | the part bends from `bend[0]` (stiff) to `bend[1]` (free tip) about `bendPivot`, driven by `physics[phys]` |
| `pivot` | arms: the shoulder |
| `hand` | hand pose index: `handR` 0 relaxed, 1 open, 2 point |
| `alpha` | opacity (the brows drawn again over the bangs use 0.75) |

| Role | Part | Moves with |
|---|---|---|
| `eyeWhite` | eye_white_R/L | blinks (squashes toward `lidMeetY`), writes the eye mask |
| `iris`, `highlight`, `star` | iris, highlight, eye_star | `gazeX/Y`, `irisScale`, `starEyes`; clipped by the eye |
| `lashUpper`, `lashLower` | lash_upper, lash_lower | blinks |
| `eyeClosed`, `eyeSmile` | eye_closed, eye_smile | shown while blinking / `eyeSmile` |
| `brow` | brow_R/L (+ `_over` copies) | `browY`, `browAngle` |
| `mouthCavity`, `mouthTongue`, `mouthTeeth`, `mouthClosed` | the mouth parts | lip-sync (vowel shapes, open amount) |
| `blush` | blush | `blush` (opacity) |
| `arm` | arm_L, arm_R (one piece) | `armL` / `armR` (degrees at the shoulder) |
| `armUpper`, `armFore`, `hand` | the jointed right arm | `armR`, `elbowR`, `wristR`, `handR`, `foreLen` |
| `pendant` | pendant | swings on its own spring |
| `grip` | hand_grip_R | `grip`, `gripX/Y/Rot`; the scene puts it on the tree trunk |

## rig.config.json (optional)
Everything rig_build guesses can be overridden here; then run rig_build again.
```jsonc
{
  "name": "Hana",
  "landmarks": { "shoulderR": [770, 1022], "waist": 1490 },      // if a dot in qa/landmarks.png is off
  "parts": {                                                      // per-part overrides, by id
    "braid_L": { "group": "head", "depth": 0.5, "mesh": [4, 16] },
    "side_hair_R": { "mesh": [6, 24] }
  },
  "physics": { "side": { "f": 0.9, "z": 0.18, "gain": 1.0, "grav": 0.55, "max": 0.14 } },   // floatier side locks
  "shift": { "iris_R": [-9, 6] },                                 // move a part back into place (rig_check --write-shifts)
  "skip": [ "lash_lower_R", "lash_lower_L" ]                     // leave these files out
}
```

### Physics numbers
| Number | What it does | Floatier hair |
|---|---|---|
| `f` | how fast it swings back (Hz) | lower (1.3 -> 0.9) |
| `z` | damping: how quickly the swing dies | lower (0.24 -> 0.16) |
| `gain` | how hard a head move kicks it | higher |
| `grav` | how much it keeps hanging down when the head tilts | |
| `max` | the largest bend at the tip (radians) | a little higher (0.11 -> 0.14) |

## Standard part names
`rear_hair body arm_R_fore hand_R_relaxed hand_R_open hand_R_point arm_R_upper arm_R arm_L neck_shadow necklace
pendant ear_R ear_L face_base blush eye_white_R iris_R highlight_R eye_star_R lash_lower_R lash_upper_R eye_closed_R
eye_smile_R` (and the same `_L`) `nose mouth_cavity mouth_teeth mouth_tongue mouth_closed brow_R brow_L side_hair_R
side_hair_L braid_R braid_L bangs ahoge hand_grip_R`. Any other file name becomes a plain head or body part (by
where it sits); give it a group, depth, mesh or physics in `rig.config.json`.
