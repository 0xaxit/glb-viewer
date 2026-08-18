---
name: img2asset
description: Turn a reference render into a detailed 3D model — decompose the image into parts, generate per-part references and meshes (hybrid routing), assemble in Blender, export GLB into GLB Studio. Use when the user provides a concept/reference image and wants it built as a 3D asset, mentions img2asset, or asks to rebuild an image as a Blender/GLB model.
---

# img2asset — reference image → assembled 3D model

Build the model the way a 3D artist would: small detailed parts, each made with the technique that suits it, assembled at the end. Feeding the whole image to Blender-code generation produces slop on plants and logos — that failure is why this skill exists.

Two rules govern every phase:

- **Gate**: after every generated artifact (part image, mesh, render), show it to the user (SendUserFile) and AskUserQuestion — approve / regenerate with their fix / skip part — before spending credits on, or building on top of, that artifact. Exactly one paid generation call (Higgsfield, inference.sh) in flight at a time; batch tools stay unused in this skill.
- **Lessons**: `feedback.md` (sibling file) is the memory. Read it before Phase 0 and before composing each generation prompt; apply matching lessons. On every rejection, append what was wrong and what fixed it (see the format at the top of that file).
- **Close the loop yourself**: never hand the user a change you have not already checked against the reference. After every edit, render the model from the angles that actually show what you changed — a facade decal needs a head-on view of that face, a railing profile needs a near-elevation, overall massing needs the source's 3/4 angle — then view the render *and* `source.jpg` side by side and fix what does not match. Repeat: edit → render → compare → edit. Iterate until the render matches the reference or three rounds pass with no improvement, and only then report, with the render and whatever gaps remain. The user is the final gate, not the error detector: do not ask which mismatches to fix, and do not narrate a mismatch list you could have fixed yourself.
- **Obey physics in the loop**: every render you compare must also pass a support check — each part rests on, grows out of, or is fixed to something that could hold it. Plants root in soil inside their planter; nothing sprouts from the middle of a solid wall, floats unattached, or passes through structure it should sit on. Placing by an outer-face coordinate is the usual cause: offset from the *inner* face of a wall, not its outer one, and remember a wall has thickness. Check this every round, not once at the end.
- **Measure the reference, don't eyeball it**: when something is misplaced, read its position off `source.jpg` in pixels (PIL), convert to a fraction of the face or run it sits on, and apply that fraction to the model. Placing by eye from a 3/4 render is what produces visibly-off signage.

## Folder layout (per run)

`<project>` = kebab-case name for this asset (ask the user if not obvious).

```
src/assets/concepts/<project>/
  source.jpg            # the input reference image (copy it here; JPEG — see below)
  manifest.json         # decomposition + layout spec
  parts/<part-id>/      # keepers only — exactly four kinds of file, see below
  scratch/              # gitignored, deleted at the end of the run — see below
assets/blender/<project>.blend
src/assets/glb/<project>.glb    # final export — the viewer's glob picks it up, no registration
```

**Every comparison render goes in `scratch/` and is deleted once it has been used.** The compare loop
generates a render per round per angle; kept around they add hundreds of MB of near-identical PNGs to
the repo for no lasting value (one run left 93 MB of `compare-v*.png` behind). Create the folder once,
at the start, with a `.gitignore` that ignores itself so nothing under it can ever be staged:

```bash
mkdir -p src/assets/concepts/<project>/scratch && printf '*\n' > src/assets/concepts/<project>/scratch/.gitignore
```

Write every render, compare sheet, crop and per-iteration screenshot there — `scratch/compare-v12.png`,
`scratch/render-v12-face-a.png`, `scratch/shot-c-signs.png`. Delete each comparison file as soon as you
have acted on it, and `rm -rf scratch/` when the run ends (Phase 4).

**`parts/<part-id>/` holds exactly four kinds of file** — nothing else survives the run:

| keep | what it is |
|---|---|
| `reference.jpg` | the one final image that went to `generate_3d`, not the candidates that lost |
| `texture.png` | the texture actually applied to the material |
| `sign.html` | the page that renders a signage texture, so it can be re-rendered |
| an SVG an `.html` loads | only when a kept html references it by name |

Everything else is scratch, even when it feels like provenance: candidate reference images (`iso_*.png`,
`user-original.png`), texture variants (`texture-tight.png`, `texture-full.png`), intermediate crops,
scraped source art that is re-scrapable, and raw multi-hundred-MB `mesh.glb` downloads once the mesh is
imported into the `.blend`. Write those to `scratch/` in the first place. Name the winning candidate
`reference.jpg` at the moment the user approves it, rather than keeping five `iso_*.png` and hoping to
remember which one was sent.

The repo's `.gitignore` also ignores `compare-v*.png`, `render-v*.png`, `shot-*.png`, `shot_*.png`,
`iter/` and `scratch/` anywhere under `src/assets/concepts/`, so a stray working file cannot reach a
commit even if the loop is interrupted. Keep using those names for loop output — the ignore rules and
the naming convention are one mechanism, so inventing a new prefix silently defeats it. The belt-and-
braces ignore is not a licence to skip the deletion: files left on disk still cost the user disk and
still have to be sorted out by hand later.

Keepers are stored small: photographic images — `source.jpg`, `reference.jpg`, anything AI-rendered
or camera-shot — are saved as JPEG (quality ~88), which is 5-10x smaller than PNG with no loss that
matters for a reference. PNG is reserved for what needs exact pixels or alpha: sign/decal
`texture.png` and SVG-derived art. Working files in `scratch/` can be whatever is fastest.

## Phase 0 — Decompose

Look at the source image and write `manifest.json` — schema and a worked example in [`manifest-schema.md`](manifest-schema.md). Every visually distinct element becomes a part with a route:

| route | what belongs here | built by |
|---|---|---|
| `architecture` | slabs, walls, railings, base, parametric/boxy forms | LLM-procedural `bpy` code |
| `prop` | tanks, AC units, furniture — detailed but rigid | LLM-procedural `bpy` code |
| `signage` | logos, text, graphics on surfaces | image texture on a plane — never modeled |
| `organic` | plants, trees, anything grown or irregular | image → 3D (Higgsfield `generate_3d`) |

**Build it in Blender first.** Paid image→3D is opt-in, not the default: model every part procedurally with `bpy`, render it, and show the user. Escalate to `generate_3d` only when the user asks for it after seeing the procedural attempt. Rigid manufactured objects — tanks, condensers, pipes, boxes, furniture — are lathes, arrays and booleans, which `bpy` does well and cheaply; a generated mesh costs credits, lands at 500k+ verts, and needs decimating anyway. The one standing exception is `organic`: hand-coded plants came out as grass blades, so those go straight to image→3D (still behind the credit gate).

### Phase 0b — Measure everything first

Measure **every** part before a single asset is generated or any Blender MCP call is made — no part gets built from a guessed size, and no measurement happens mid-build.

1. Pick one reference dimension in the source and fix it (e.g. building height = 4 m). Everything else is derived from it.
2. Measure each part off the source image by pixel-ratio: read the part's pixel extents against the reference's pixel extents, then convert to metres. Do this in a script (PIL) rather than by eye, and account for the perspective foreshortening of receding faces.
3. Record per part in `manifest.json`: `dimensions_m` (x/y/z), `anchor`, and one `placement` entry per instance in scene coordinates — plus a `derivation` note saying which pixel measurement produced it.
4. Sanity-check the set: parts must stack and abut without gaps or overlaps (slab tops match railing bases, tower height matches fence top, plinth covers the footprint). Fix contradictions here, on paper, where it is free.
5. Show the user the measurement table and get approval — this is a gate.

Completion: every visible element of the source image is claimed by exactly one part; every part has measured dimensions, anchor, and placement recorded in the manifest with its derivation; the numbers are mutually consistent; and the user has approved both the part list and the measurement table before any generation or Blender work starts.

## Phase 1 — Part reference images (sequential, scrape-first)

For each part needing a reference image, one at a time, in this order:

1. **Scrape first**: search the web for a real image — official brand assets (logo SVG/PNG from the brand's site or press kit) for signage, product photos for real-world props (tanks, AC units), stock/catalog renders for plants. Real assets are free, exact, and beat generation on fidelity. Download to `parts/<part-id>/`, crop/compose locally (sips/ImageMagick) as needed.
2. **Or ask the user**: if scraping finds nothing usable (or the part is user-specific — a personal logo, a photo only they have), ask the user to supply a reference image before falling back to generation.
3. **Generate as last resort**: only then generate with Higgsfield `generate_image` (`model: "nano_banana_pro"`, count 1), prompt from the template below + `feedback.md` lessons.

Either way → save to `parts/<part-id>/` → **gate** → next part only after approval.

Prompt templates by route:

- `organic` / `prop`: "single isolated <description>, centered, plain uniform light-gray background, soft even studio lighting, 3/4 view, no ground shadow, no other objects" — this image feeds image→3D, so isolation matters more than beauty.
- `architecture`: orthographic multi-view sheet — "technical reference sheet of <description>: front view, side view, top view, arranged on white background, orthographic, no perspective, consistent scale" — proportions are the payload.
- `signage`: "flat front-on graphic of <description>, high resolution, sharp edges, solid background" — this image IS the final texture; get exact colors and lettering approved here, because nothing downstream can fix them.

## Phase 2 — Per-part 3D (routed, sequential for paid calls)

**Scene hygiene first**: before the first Blender MCP call (and after any reconnect), run `get_objects_summary`. If the scene is not empty, AskUserQuestion: clear it (delete all objects/collections, purge orphans) or build alongside. Either way, everything this run creates goes under one top-level collection `img2asset-<project>`, one sub-collection per part, origin at the anchor documented in the manifest.

- `architecture` / `prop`: write `bpy` code from the reference — parametric primitives, spin/lathe for anything round, arrays for ribs and railings, bevels for slab edges, booleans for recesses. Render the part → **gate**. Only if the user asks for a generated mesh after seeing this does the part move to `generate_3d`.
- `organic`: Higgsfield `generate_3d` on the approved part image → GLB → save to `parts/<part-id>/` → import into Blender, decimate hard (3% held the silhouette on foliage), scale to manifest dimensions → screenshot the mesh → **gate** before the next `generate_3d` call.
- `signage`: plane sized per manifest + emissive image texture from the approved Phase 1 image. For 3D relief, vectorize instead (potrace → SVG → import as curve → extrude ~2 cm). Render → **gate**.

**Approve the part before it joins the model.** Every part — procedural or generated — gets rendered *on its own*, against a plain background, from the angles that show its form, and shown to the user for approval before a single instance is placed in the assembly. Assembling first hides defects behind neighbouring geometry and makes every later fix a scene-wide edit instead of a one-object edit. Only after the user approves the isolated part does it get instanced, scaled and positioned.

Completion: every non-skipped part exists as a collection at manifest scale, each approved in isolation before placement.

## Phase 3 — Assemble + compare

Place part collections per the manifest layout, then run the **close the loop yourself** rule: render from the source's angle plus a head-on view of every face carrying detail, compare against `source.jpg`, fix, re-render. Keep iterating until it matches or three rounds bring no improvement.

Every render and compare sheet in this loop is written to `scratch/`, and each one is deleted once you
have read it and made the edit it called for. Carry at most the current round plus the previous one —
you never need round 7's PNG while working on round 20. Nothing from this loop is a deliverable except
the single final render you present.

Present once, at the end: the render, and the gaps you could not close.

## Phase 4 — Export

1. Save the `.blend` to `assets/blender/<project>.blend`.
2. Export GLB with textures packed (`bpy.ops.export_scene.gltf`, `export_format='GLB'`, selected = the `img2asset-<project>` collection) to `src/assets/glb/<project>.glb`.
3. Verify in the viewer: `pnpm dev`, confirm the model appears in GLB Studio, framed correctly, logos legible.
4. **Clear the scratch:** `rm -rf src/assets/concepts/<project>/scratch/`, then check what the run is
   about to add to the repo — `git status --short` plus `du -sh src/assets/concepts/<project>`. Anything
   left that is a comparison render, an iteration screenshot, or a raw multi-hundred-MB download that
   the `.blend` already contains does not belong in the commit. Keep the final render only if the user
   asked for it.
5. Append any run-level lessons to `feedback.md`. If a lesson has held across runs (a prompt template that passes first try), propose promoting it into this file's templates — with the user's confirmation.
