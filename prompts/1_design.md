# Step 1: design your character (the master picture)

Claude can move anything you give it, but it doesn't draw like an illustrator. So the art comes from an image
model (we used **Nano Banana** in Google AI Studio or the Gemini app), and the code moves it.

This step makes ONE picture: the **master**. Every part in step 2 is cut from it, so it decides everything.

## Before you start
1. **Highest resolution.** Pick the largest size offered (2K or 4K) and a **3:4 portrait** shape. The master should
   be at least **2048 px wide**. Smaller works, but close-ups look soft.
2. **Transparent PNG.** Download the **PNG**, never a JPG (JPG has no transparency and leaves a coloured edge).
3. If you have a reference (a sketch, a 3D model screenshot, a character you drew), attach it. Text alone works too.
4. Save it as `characters/<name>/master.png` (for example `characters/hana/master.png`).

## The master prompt (word for word; fill in the [brackets])

```
Create a single clean 2D anime character illustration of [WHO: e.g. "a cheerful girl" / "the girl in this
reference"], called [NAME].

Framing and pose:
- Portrait 3:4 canvas, highest resolution (at least 2048 x 2731 px).
- Framed from slightly above the top of her hair down to mid-thigh. Her head is in the upper third,
  with clear empty space above the top of the hair.
- Perfectly front-facing and symmetrical, standing straight, shoulders level.
- Relaxed A-pose: arms hanging down and slightly away from her body, so there is a clear gap of
  background between each arm and the clothes all the way down. Hands relaxed, fingers together, palms
  facing her thighs.
- Eyes fully open, looking straight at the viewer, irises centred.
- Mouth closed with a small gentle smile. Brows soft and slightly arched, not angled down.

Design (keep exactly):
- Hair: [e.g. brown shoulder-length bob with soft straight bangs, two long side locks, one ahoge curl on top]
- Eyes: [e.g. warm brown eyes with clear white highlights]
- Outfit: [e.g. pale pink off-shoulder dress with a darker sash and a full A-line skirt]
- Accessories: [e.g. a pearl necklace with a small pink drop pendant] (or: none)

Rendering:
- Clean anime cel shading: flat base colours, one soft shadow tone, a few highlights. Lighting soft
  and even from the front, no strong rim light, no dramatic shadows.
- Clean thin lineart in dark warm brown (not black, not green), sharp and continuous.
- No blush stickers, no text, no watermark, no frame, no props, no background objects.

Output a PNG with a fully transparent background (real alpha channel), no checkerboard painted in.
```

For a boy or a non-human character, change "her" to "his" / "its" everywhere.

> **Green-screen fallback** (only if the tool can't give real transparency): replace the last line with
> `Background: one perfectly flat solid pure green (#00FF00) with no shading, no shadow, no gradient.`
> The rig builder keys out a flat green background by itself.

## The four lines that matter
1. **A straight-on front pose.** The rig turns the head by sliding each layer at its own depth; that only works from
   a symmetrical front view.
2. **Arms away from the body,** so nothing hides the clothes. Every part must be cut out whole.
3. **A plain (transparent) background,** so the cut-outs come out clean.
4. **The same soft, even lighting everywhere,** so the parts match when they move. A strong rim light or cast
   shadow would slide around with the parts and give the trick away.

## Make it yours
Change the **hair, the outfit and the colours** in the Design block. Keep the **pose, the canvas and the background**
exactly as they are.

Design tips (they avoid the known 2.5D break points):

| Choose | Avoid | Why |
|---|---|---|
| Shoulder-length hair, two side locks, an ahoge | Very long loose hair over the arms | Side locks and the ahoge swing with physics; long hair fights with the arms |
| A ribbon, a pendant, drawstrings | Hats, hoods up, glasses | Dangling things get their own swing; glasses can't turn in 2.5D |
| Closed clothes (dress, closed cardigan, hoodie) | An open jacket or a cape | An open garment can only go on one layer and breaks when she turns |
| Framing to mid-thigh | Full-body walking shots | Legs and walking are the weakest thing in 2.5D |
| Clear eyes: a 2-tone iris + 1-2 highlights | Busy patterned irises | Highlights swap cleanly into "starry eyes" |

## Check before step 2
- She is front-facing and symmetrical; the eyes look straight ahead.
- There is background between each arm and the body all the way down.
- The PNG really is transparent (no grey-white checkerboard baked into the picture).
- It is at least 2048 px wide (Claude can check: `python -c "from PIL import Image; print(Image.open('characters/<name>/master.png').size)"`).
