# GLB Studio

A dark asset-manager shell for browsing and inspecting `.glb` models — library grid on the
outside, object-locked 3D viewer on the inside.

## Design system

Single dark theme, no light mode. Near-black chrome (`--background`) with one elevated inset
panel (`--surface`) and card surfaces on top of it (`--elevated`), hairline white-alpha borders,
generous corner radii (`--radius: 0.75rem`, panels at `rounded-3xl`), Geist Sans for UI and Geist
Mono only for file names. Magenta (`--brand`) is the single accent — favourites, the active
library dot, the avatar ring — and appears at most once or twice per screen.

Tokens live in `src/index.css`; components are shadcn/ui (Base UI primitives) restyled through
those tokens rather than ad-hoc colors.

## Features

- **Library grid** — every `.glb` in `src/assets/glb/` appears automatically. Card size is
  driven by the slider in the panel header.
- **Cover art** — each model has a 1024px `<id>.thumb.jpg` in the bucket next to it, rendered
  once when assets are refreshed (see below) rather than in every visitor's browser. Cards are
  plain `<img>` tags: instant, sharp, no client-side GLB downloads or IndexedDB cache.
- **Best-angle framing** — a GLB says nothing about which way is "front", and a fixed
  three-quarter camera lands on the back of about half of them. The thumbnail pass renders four
  candidate azimuths and scores each by local contrast (signage, foliage, panel lines), with the
  lights swung to match the camera so the score measures detail rather than which side faces the
  lamp. The winner becomes the card image, and its azimuth is recorded in the manifest so the
  viewer opens on the same side.
- **File weight** — every card and the viewer header carry a size chip, so an asset's cost is
  visible without leaving the library.
- **Search & favourites** — sidebar search filters by name or file; favourites persist to
  `localStorage`.
- **Object-locked camera** — orbit from any angle and dolly in/out, but panning is disabled so
  you can never drift away from the model.
- **Auto-framed** — each model is re-centred on the origin and the camera distance is derived
  from its bounding sphere, so big and small models both land nicely in frame.

## Stack

Vite · React 19 · TypeScript · Tailwind CSS v4 · shadcn/ui · three.js · @react-three/fiber · drei

## Assets live in R2

The `.glb` files are served from the Cloudflare R2 bucket `glb` at
`https://glb.blrstartup.club`, and are **gitignored locally** — the committed record is
`src/glb-manifest.json` (id + size per model), which is what the library reads.

`VITE_GLB_BASE_URL` (see `.env.example`) picks the source: set it and models stream from R2;
unset it and the local `src/assets/glb/` folder is used instead, so dev works offline with
whatever you have on disk.

## Adding a model

Drop the file into `src/assets/glb/` (sub-folders become collapsible sidebar folders), then:

```bash
pnpm assets:upload    # upload to R2 + refresh the manifest
```

To (re)generate cover art, open `/scripts/thumbs.html` on the dev server in a browser (headless
or not); it renders every manifest model at 1024px, scores the four angles, and exposes results
on `window.__thumbs`. Save each as `src/assets/glb/<id>.thumb.jpg`, then `pnpm assets:upload`
pushes them with the models and keeps their azimuths in the manifest.

In dev the manifest also refreshes automatically when the folder changes. The file name
becomes the id and the label (dashes/underscores become spaces, words are title-cased);
`building-blocks/palm.glb` keeps the same key in the bucket, so the folder tree is identical
from either source. Bucket CORS allows `localhost` dev origins — add your production origin
to the CORS rules when this deploys.

## Controls

| Action | Input |
| --- | --- |
| Rotate | drag |
| Zoom | scroll, the header slider, or the `+` / `−` keys |
| Auto orbit | orbit toggle in the viewer header |
| Reset view | reset button, or `R` |

## Scripts

```bash
pnpm dev      # dev server
pnpm build    # typecheck + production build
pnpm lint     # oxlint
```

## Notes

- Lighting uses an in-scene `Environment` built from `Lightformer`s rather than an HDRI from a
  CDN, so reflections work offline.
- Camera limits (`minDistance` / `maxDistance`) are recomputed per model in
  `src/components/Viewer.tsx`; the zoom slider maps 0–100 across that range.
