# manifest.json schema

The decomposition + layout spec written in Phase 0 of [`img2asset`](SKILL.md). Lives at `src/assets/concepts/<project>/manifest.json`. It is both the build plan and the provenance record joining source image → parts → assembled GLB.

## Shape

```jsonc
{
  "project": "devfolio-building",        // kebab-case, matches folder + output names
  "source": "source.png",
  "scale": {
    "reference": "building height",       // the dimension everything is measured against
    "meters": 4.0
  },
  "parts": [
    {
      "id": "palm-cluster",               // kebab-case, unique; folder name under parts/
      "route": "organic",                 // architecture | organic | signage | prop
      "description": "dense cluster of areca palms with curved thin trunks and feathery fronds",
      "count": 4,                          // instances placed at assembly (default 1)
      "dimensions_m": { "x": 1.2, "y": 1.0, "z": 1.4 },
      "anchor": "bottom-center",          // where the part's origin sits, for placement
      "placement": [                       // one entry per instance, meters in scene space
        { "position": [0.3, 0.2, 3.1], "rotation_z_deg": 0 }
      ],
      "prompt": "single isolated areca palm cluster, ...",  // Phase 1 generation prompt
      "status": "pending"                 // pending | approved | skipped — updated as gates pass
    }
  ]
}
```

Conventions:

- Scene space: Z up, ground plane at Z=0, building footprint centered on origin — matches Blender and survives GLB export.
- `anchor` is where the Blender collection's origin goes; `placement` positions that anchor. Document it so image→3D meshes (whose origins arrive arbitrary) get re-origined before placement.
- `prompt` is filled per the route templates in `SKILL.md`, adjusted by `feedback.md` lessons.
- Parts with `route: "signage"` need no `dimensions_m.y` (thickness) — a plane plus optional extrude depth.

## Worked example — the Devfolio building

The decomposition the failed single-shot attempt should have used (~14 parts):

| id | route | notes |
|---|---|---|
| `base-slab` | architecture | concrete plinth |
| `floor-slab` | architecture | ×4, curved front edge, rough concrete |
| `railing` | architecture | ×4, thin black metal grid — array modifier |
| `facade-tower` | architecture | tall yellow monolith, LED strip edge |
| `roof-fence` | architecture | black mesh fence on top floor |
| `palm-cluster` | organic | ×4, one per floor planter |
| `fern-fill` | organic | low fill plants at slab edges |
| `water-tank` | prop | ribbed black cylinder |
| `ac-units` | prop | rooftop condenser blocks |
| `sign-fold` | signage | "fold" logo panel — circle mark must keep its inner detailing |
| `sign-kannada` | signage | ಫೋಲ್ panel |
| `sign-devfolio` | signage | "D" mark exact shape and blue, plus wordmark |
| `sign-2586` | signage | "25/86" rounded plate |
| `decal-wrench` | signage | black wrench graphic on facade, flat decal |
