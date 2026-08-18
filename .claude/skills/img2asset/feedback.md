# img2asset feedback log

Append-only lessons from user gate feedback. Read this before Phase 0 and before composing each generation prompt in [`SKILL.md`](SKILL.md); apply every lesson that matches the part's route. On each rejection append an entry:

```
- [YYYY-MM-DD <project>/<part-id>] wrong: <what the user said> → fix: <what worked>
```

When a lesson proves stable across runs, propose promoting it into the templates in `SKILL.md` (user confirms) and mark it here as `(promoted)`.

## organic

- [2026-08 devfolio, pre-skill] wrong: palms hand-modeled via bpy came out as generic grass blades → fix: never LLM-model plants; generate an isolated reference image and run image→3D. (promoted — this is the routing rule)

## general

- [2026-08-16 devfolio-v2] wrong: generated every reference image from scratch → fix: user policy — scrape real images online first (brand assets, product photos); generate only as a last resort. (promoted into SKILL.md Phase 1)

## signage

- [2026-08-16 devfolio-v2/sign-fold] wrong: generated sign texture with large empty margins around the logo → fix: crop tight — logo block should fill most of the panel with only modest padding, like real signage photos. Keep text height/padding consistent across sibling signs.
- [2026-08-16 devfolio-v2/sign-2586] wrong: hand-designed a 25/86 plate with a divider line → fix: it's the 2586 Labs brand mark — scrape the official favicon.svg from 2586labs.com (extended-baseline 2, angled 6, rounded-corner plate). Plate-style signs want the rounded silhouette preserved: render on transparent background, crop to alpha bbox.
- [2026-08-16 devfolio-v2/sign-kannada] text-only signs need no generation at all: render locally via headless Chrome + system fonts (PIL lacks Indic shaping — dotted circles). Match layout to a real sign photo if the user has one (ಡಿ sits below-right of the wordmark, not bottom-left).

- [2026-08 devfolio, pre-skill] wrong: logos modeled as meshes lost all detail — circular mark became a plain circle, the "D" became a crescent with wrong colors → fix: never model logos; apply the generated flat graphic as an image texture, so colors and lettering are exact by construction. (promoted — this is the routing rule)

## architecture

- [2026-08-17 devfolio-v2] wrong: architecture built from eyeballed dimensions, then reproportioned four times (slab width, tower height/depth, fence panel width, plinth thickness) → fix: measure every part by pixel-ratio against a fixed reference dimension in Phase 0b and get the table approved before building. (promoted into SKILL.md Phase 0b)
- Balconies are planter troughs, not flat plates: recessed under-band, slab lip, then a tall front wall holding soil. They also need diagonal struts back to the core wall, and a solid core wall behind them — without it the slabs read as floating shelves.

## colour

- [2026-08-17 devfolio-v2/facade] wrong: the yellow read washed out and the instinct was to change the material → fix: it was Blender's AgX view transform flattening hsv(43,53,91) albedo to hsv(39,27,66) on screen. Judge colour under `Standard`, and note that AgX-lit scenes are usually exposed too hot for it (this one needed `exposure = -0.8` to stop the facade clipping). View transform and exposure are preview-only and never reach the GLB.
- [2026-08-17 devfolio-v2/facade] wrong: matched the facade colour in a Blender render when the user was judging the GLB in the viewer → fix: tune colour in the surface the user actually looks at. Drive the running viewer with Playwright, read the canvas back with `drawImage` + `getImageData` (the Canvas already sets `preserveDrawingBuffer`), mask the part's pixels and average the **top luminance quartile** so shaded faces do not drag the mean. Three export→reload→measure rounds landed hue exactly.
- [2026-08-17 devfolio-v2/facade] react-three-fiber defaults `gl.toneMapping` to `ACESFilmicToneMapping`, which desaturates much like AgX. Albedo can only pre-compensate until a channel hits the 1.0 `baseColorFactor` ceiling — past that the gap is the viewer's tone mapping, and saying so beats pushing an already-clipped colour.
- [2026-08-17 devfolio-v2/facade] match colour by measurement, not by eye: mask the part's pixels in `source.png` and in the render (e.g. `r>90 and r>b+25 and g>b+10` for a yellow wall), average each, and compare in HSV. Averaging a raw box is useless — decals and signage inside it drag the mean and freeze the hue. Tune one channel at a time and re-measure; three renders got hue/sat/value to within 3/1/1.

## prop

- [2026-08-17 devfolio-v2] wrong: routed rigid props straight to paid image→3D → fix: user policy — model small assets procedurally in Blender first and only spend Higgsfield credits when the user asks after seeing the bpy attempt. Manufactured objects are lathes/arrays/booleans; generation costs credits and returns a 500k-vert mesh that needs decimating anyway. (promoted into SKILL.md routing table)
- [2026-08-17 devfolio-v2] wrong: parts were placed into the assembly and only then shown to the user → fix: user policy — render every part in isolation and get it approved *before* placing it. Defects hide behind neighbouring geometry once assembled, and fixing them afterwards is a scene-wide edit. (promoted into SKILL.md Phase 2)
- [2026-08-17 devfolio-v2] `tripo_h3_1_image_to_3d` fails whenever `texture_quality` or `geometry_quality` is `detailed` — three jobs died, all three `standard`/`standard` jobs succeeded. Use standard unless a run proves otherwise.
- [2026-08-16 devfolio-v2/water-tank] wrong: generated the rooftop tank black (as in the render), then plain yellow — both rejected → fix: user wants Bangalore-authentic Kaveri-style tanks: orange, domed fluted top cap, stacked ribs, yellow label band with branding. A real product photo supplied as a reference image to nano banana nailed it in one shot — for real-world props, ask for / use a product photo reference instead of describing from the render.

## assembly

- [2026-08-17 devfolio-v2] wrong: ~15 rounds of "here's a mismatch list, which do you want fixed?" — the user had to point out each defect (sign orientation 90° off, signs misplaced, mesh density uneven, railings ending in mid-air) → fix: close the loop yourself — render, compare against the source, fix, re-render, and only report when it matches. Asking the user to triage your own defects is what made this run painful. (promoted into SKILL.md)
- [2026-08-17 devfolio-v2/signage] wrong: sign planes placed and oriented by eye from a 3/4 render — normals 90° off, UVs mirrored, panels scattered across the balcony → fix: (a) build the plane normal from the railing tangent explicitly (outward = tangent rotated +90°, `rotation_z = atan2(ty,tx)`), and mirror `u` because the viewer sees the panel from outside; (b) read every sign's position off `source.png` in pixels, convert to a fraction of the run/face it sits on, and map that fraction through arc length. Eyeballing from perspective renders never converges.
- [2026-08-17 devfolio-v2/fence] wrong: diamond mesh generated by index offset along a resampled path — density varied with curvature and wires crossed the corner into an hourglass → fix: parameterise by arc length in metres, fixed diamond pitch, and generate the field **per panel** between posts.
- [2026-08-17 devfolio-v2/palm-cluster] image→3D meshes land centred on their bounding box, so placing an instance at soil height buries half the plant. Seat by offsetting the mesh's local z-min times the scale, and verify with a world-space bbox read rather than a render.
- [2026-08-17 devfolio-v2/palm-cluster] a foliage mesh survives brutal decimation — 830k verts → 3% (44k tris) with no silhouette loss — which is what makes many linked duplicates affordable. Decimate before instancing, not after.
- [2026-08-17 devfolio-v2/palm-cluster] planting a run to the very end bleeds fronds around the corner onto the adjacent face and over its signage. Taper cluster scale toward both ends of the run (~0.55-0.65) instead of clipping geometry.
- [2026-08-17 devfolio-v2/fern-fill] planting that hits the target density will bury the signage. Read the sign objects' world locations out of the scene and skip any plant within ~0.55 m of one, rather than deriving the exclusion zone from the placement math a second time.
- [2026-08-17 devfolio-v2/fern-fill] one generated plant covers several jobs: bay filler, a drape row seated below the planter wall top so fronds hang over the fascia, and small corner fills. Vary scale and seat height per role before paying for another mesh.
- [2026-08-17 devfolio-v2/plants] wrong: ferns seated below the planter wall top sprouted straight out of the concrete, and full-scale palms pushed fronds through the facade onto the roof deck → fix: root every instance from the wall's *inner* face (a wall has thickness — offsetting from the outer face puts the crown inside it), and squash x only until the crown clears the facade plane, leaving y/z at full size so height and run-wise spread survive. Verify with a world-space bbox sweep and a top-down render, not just the hero angle. (promoted into SKILL.md as the physics rule)
- [2026-08-17 devfolio-v2/plants] booleans do not clip foliage. A DIFFERENCE modifier against a half-space cutter shreds a non-manifold plant into floating fragments on the FLOAT solver and explodes the mesh on EXACT. Control the silhouette by tapering instance scale toward the boundary instead.
- [2026-08-17 devfolio-v2/railing] wrong: railings stopped in mid-air at the facade → fix: extend the path to bury ~8 cm into the wall and drop the post at that end — the bars run straight into the plaster.
