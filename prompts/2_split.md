# Step 2: split the master into parts

Each part gets **its own chat**, with the **same block of rules on top**: same canvas, same position, real
transparency. Then `rig_check.py` tells you which parts to keep and which to redo.

## How to run each part
1. Start a **new chat** (long chats make the picture drift).
2. Attach `master.png` (nothing else, unless the prompt says so).
3. Paste the **shared rules**, then the part's own text from the tables below.
4. Download the **PNG** and save it as `characters/<name>/raw/<file name>.png`. Extra tries: `rear_hair_try2.png`
   (files with `_try` in the name are ignored; rename the one you keep).

**Left / right = the character's own.** `_L` is HER left, which is on the **viewer's right** side of the picture.

## Shared rules (paste at the top of every part prompt)

```
This is a layer-separation job for an animation rig. Edit the attached character image.
STRICT RULES:
1. Output exactly the same canvas size as the input. Do not crop, zoom, move, rotate or rescale.
   The requested part must stay at exactly the same pixel position as in the input image.
2. Keep the exact same drawing style, line weight, colours and shading as the input.
3. Output ONLY the requested part. Everything else must be fully transparent.
4. Where the part is normally hidden by other parts, paint the hidden area in complete, so the part
   is whole on its own (described below).
5. PNG with a real transparent background. No checkerboard, no outline glow, no drop shadow.
"Left" and "right" always mean the CHARACTER'S own left and right.
```

## Three lines that save you a redo
They are already in the rules above and in the part texts below. If a part comes back wrong, add the matching line
again at the end of that part's prompt:

1. **Real transparency:** `PNG with a real transparent background, no checkerboard painted in.`
   Otherwise you get a fake grey-white checkerboard baked into the picture.
2. **Paint what's hidden:** `Paint the hidden hair behind the face in full, a solid continuous hair surface with no
   face-shaped hole.` Otherwise the back hair tears open when she turns.
3. **Don't move anything:** `Same canvas size. Do not crop, move or rescale anything: the part stays at exactly the
   same pixel position.` Otherwise parts land in the wrong place.

## The parts

### A. Hair and body
| Save as | Part text (paste after the shared rules) |
|---|---|
| `rear_hair.png` | `Output ONLY the back layer of her hair: the hair that is behind her head and neck. Remove the face, ears, neck, body, bangs, side locks and ahoge. Paint in the hidden inner back hair fully behind where the face was, a solid continuous hair surface reaching down to the nape, using the darker inner-hair shadow colour and the same strand direction. No face-shaped hole, no skin, no bright patch.` |
| `bangs.png` | `Output ONLY the front bangs: the fringe hanging over the forehead between the two side locks, including the top-of-head hair cap. No ahoge, no side locks, no back hair, no face. The lower edge of the bangs is soft hair tips, never a straight cut.` |
| `side_hair_R.png` | `Output ONLY the long side lock of hair on her RIGHT side (viewer's left), from the top of the head down to its tip. Complete the parts hidden behind the cheek and shoulder so it is one whole lock.` |
| `side_hair_L.png` | `Output ONLY the long side lock of hair on her LEFT side (viewer's right), from the top of the head down to its tip. Complete the parts hidden behind the cheek and shoulder so it is one whole lock.` |
| `ahoge.png` | `Output ONLY the single ahoge curl that sticks up from the top of her head, with its base slightly extended down into the hair so it can sway.` |
| `body.png` | `Output ONLY her torso and clothes WITHOUT the arms and without the head. Include the neck and paint the neck extending upward about 20 percent further under the jaw and chin as plain skin with the same shading, so the neck continues behind where the chin was. Include the shoulders, the whole outfit and the legs down to the canvas edge. Paint in the parts of the clothes and hips that were hidden behind the arms and hands. No arms, no sleeves, no necklace, no hair.` |
| `arm_L.png` | `Output ONLY her LEFT arm (viewer's right), complete from the shoulder joint to the fingertips, including its sleeve. Paint the shoulder end complete and rounded, slightly overlapping where it meets the body.` |
| `arm_R.png` | Only if you skip the jointed right arm (section E): `Output ONLY her RIGHT arm (viewer's left), complete from the shoulder joint to the fingertips, including its sleeve. Paint the shoulder end complete and rounded, slightly overlapping where it meets the body.` |
| `necklace.png` (optional) | `Output ONLY the necklace strand, without the pendant.` |
| `pendant.png` (optional) | `Output ONLY the small pendant of the necklace with its little hanging loop.` |

Hair has a braid, a ribbon or twin tails? Add them to the hair layer they hang from (the bangs or the side locks):
a part can only live on one layer, and a separate tiny piece rarely lines up.

### B. Head
| Save as | Part text |
|---|---|
| `face_base.png` | `Output ONLY a clean bare face and head skin: the face shape, forehead and jaw, with NO eyes, NO eyelashes, NO brows, NO nose, NO mouth, NO blush, NO ears and NO hair. Paint smooth, evenly shaded skin where the eyes, brows, nose, mouth and blush were, as if they were removed. Continue the forehead skin up under where the bangs were, to the hairline. Keep the jaw outline.` |
| `ear_R.png` / `ear_L.png` | `Output ONLY her RIGHT (or LEFT) ear, complete, with its inner shading.` (one chat each) |
| `blush.png` | `Output ONLY the soft pink cheek blush, both cheeks, as soft gradient patches. No skin, nothing else.` |
| `nose.png` | `Output ONLY the small nose mark (the tiny line and its little shadow).` |
| `brow_R.png` / `brow_L.png` | `Output ONLY her RIGHT (or LEFT) eyebrow, the full thin brow line from end to end, including the part normally hidden under the bangs. Soft anti-aliased edges. Nothing else.` |

### C. Eyes: 7 layers each (make R first, then L with the same text and "LEFT")
| Save as | Part text |
|---|---|
| `eye_white_R.png` | `Output ONLY the white of her RIGHT eye (viewer's left) as one complete almond shape filling the whole eye opening, plain white with a soft light-grey shadow along the top edge. NO iris, NO pupil, NO highlights, NO lashes, NO lines.` |
| `iris_R.png` | `Output ONLY the iris of her RIGHT eye as a COMPLETE round disc: paint in the parts normally hidden under the upper and lower eyelids so it is a full circle. Include the pupil and the colour gradient. NO white highlights, NO eyelids, NO lashes.` |
| `highlight_R.png` | `Output ONLY the white highlight shapes inside her RIGHT eye (the big round highlight and the small ones). Nothing else.` |
| `lash_upper_R.png` | `Output ONLY the upper eyelid of her RIGHT eye: the thick upper lash line with its eyeliner wing and the thin double-eyelid crease line above it.` |
| `eye_closed_R.png` | `Draw ONLY her RIGHT eye CLOSED, as it would look when she blinks: one curved closed-eyelid lash line in the same style and position as the open upper lid, curving gently downward, with a few short lashes. Nothing else.` |
| `eye_smile_R.png` | `Draw ONLY her RIGHT eye closed in a happy smiling way (an upward arch, like a laughing anime eye), at the same position. Nothing else.` |
| `eye_star_R.png` | `Draw ONLY a sparkly star-shaped highlight set for her RIGHT eye (one big four-point star and two small sparkles), white with a faint pale-yellow glow, positioned over the iris. Nothing else.` |

A lower lash line (`lash_lower_R.png`) is optional; it can draw a line across the bottom of the iris, so try without.

### D. Mouth
| Save as | Part text |
|---|---|
| `mouth_closed.png` | `Output ONLY her closed smiling mouth line.` |
| `mouth_cavity.png` | `Draw ONLY the inside of her mouth OPEN as when saying "ah": one small, soft, rounded open-mouth shape filled with a warm salmon red, at the mouth's position, about 1.6 times the width of the closed mouth line. Include the lip outline in a soft brown-red. No teeth, no tongue.` |
| `mouth_tongue.png` | `Draw ONLY a small pink anime tongue that sits in the lower part of that open "ah" mouth.` |

The engine makes every vowel (a i u e o) by bending that one "ah" shape. Small, soft mouths read best; teeth are
optional (`mouth_teeth.png`: `Draw ONLY a thin white strip of upper teeth along the top edge of that open "ah"
mouth.`).

### E. The jointed right arm (for waving and pointing)
Paste the shared rules first, as before, so the pieces stay exactly where her hanging arm is.

| Save as | Part text |
|---|---|
| `arm_R_upper.png` | `Output ONLY her RIGHT upper arm (viewer's left): from the shoulder joint down to the elbow, including the sleeve. Stop at the elbow. Paint the elbow end complete and rounded, as if the forearm were removed, with a little extra skin past the elbow so it can overlap the forearm when the arm bends. Paint the shoulder end complete and rounded, slightly overlapping the body. No forearm, no hand.` |
| `arm_R_fore.png` | `Output ONLY her RIGHT forearm (viewer's left): from the elbow down to the wrist. Stop at the wrist. Paint both ends complete and rounded: the elbow end continues a little past the elbow so it can tuck under the upper arm, and the wrist end is a clean rounded wrist. No upper arm, no sleeve, no hand.` |
| `hand_R_relaxed.png` | `Output ONLY her RIGHT hand (viewer's left), exactly as it is now, from the wrist to the fingertips. Paint the wrist end complete and rounded so it can overlap the forearm a little. Nothing else.` |
| `hand_R_open.png` | `Replace her RIGHT hand (viewer's left) with an OPEN WAVING HAND: palm facing the viewer, the four fingers straight and slightly spread, thumb relaxed to the side. Keep the wrist at exactly the same position and the hand pointing in the same direction as her current hand (down). Same size, skin colour and line style as her current hand. Output ONLY this hand, from the wrist to the fingertips, with a complete rounded wrist end. Nothing else.` |
| `hand_R_point.png` | `Replace her RIGHT hand (viewer's left) with a POINTING HAND: the index finger straight, the other three fingers curled into the palm, thumb resting over the curled fingers. Keep the wrist at exactly the same position and the hand pointing in the same direction as her current hand (down). Same size, skin colour and line style. Output ONLY this hand, from the wrist to the fingertips, with a complete rounded wrist end. Nothing else.` |

The pieces must **overlap a little** at the elbow and the wrist: the builder finds the joints where they overlap.

### F. Optional: the grip hand (she holds the tree while peeking)
A new pose, so **no shared rules**. Attach `master.png` as the style reference:

```
Draw ONLY a single hand of the character in the attached image: her RIGHT hand, in exactly her art style
(same line weight, same outline colour, same skin colour and soft cel shading, same size as her hands
in the image). Square canvas, 1024 x 1024.
The hand is gripping the edge of a thick, upright tree trunk that she is hiding behind. We see it from the
front: the trunk itself is NOT drawn. The four fingers curl around the trunk's edge toward the viewer, stacked
one above the other with the fingertips pointing to the viewer's right. Only the fingers and the first part of
the back of the hand are visible. The thumb and the palm are hidden behind the trunk. The wrist is cut off
cleanly along a straight vertical line on the left side, where the trunk edge is.
PNG with a real transparent background: no checkerboard, no trunk, no shadow, no glow. Nothing else in the image.
```
Save as `hand_grip_R.png`. If the fingers come out long and thin, add: `Short, soft, slightly rounded fingers, like
her hands in the image.`

## What each part gives you
| Parts | What she can do |
|---|---|
| rear_hair, body, face_base, bangs, eyes (white, iris, highlight, upper lash), mouth_closed | stand, breathe, turn her head, look around |
| eye_closed | blink (automatic) |
| eye_smile, eye_star | smile with her eyes ("^^"), starry eyes |
| mouth_cavity, mouth_tongue | talk: lip-sync to a voice file |
| brow_R/L | surprise, worry, anger |
| side_hair, ahoge, pendant | swing with physics and the wind |
| arm_R_upper + arm_R_fore + 3 hands | wave, point, lift her hand |
| hand_grip_R | grip the tree trunk while peeking |

Order that works: the master first, then the head (B, C, D: they matter most in close-ups), then hair and body,
then the arm. You don't need everything in one sitting: the rig builds from whatever is there.

## After you've saved them
Tell Claude: **"check my parts"**. It runs:
```
python anime25/tools/rig_check.py characters/<name>
```
and shows you `characters/<name>/qa/check.png` (green = keep, red = redo, yellow = a note). Parts that are only a
few pixels off are fixed automatically (`--write-shifts`); anything marked REDO gets a new chat with the line from
"Three lines that save you a redo".
