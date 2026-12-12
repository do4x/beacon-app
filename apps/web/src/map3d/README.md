# map3d: the 3D festival scene

The NIBIRU festival as a real-scale 3D scene. It replaces the old voxel view in `components/Map3D.tsx`, and the
2D "satellite" map is a top-down render of the same scene.

## Two sources of truth

- **Positions, orientation, footprints**: the official map (nibiru.net/harta). Its data is imported by
  `scripts/map3d/import-official-scene.ts` into `public/map/festival-scene.json`. Nothing is ever moved by hand.
- **Appearance**: the real photos. Where a place has no photo, the official 3D screenshots are used and the model
  counts as "aproximat".

## Coordinates

Everything is modelled in the **festival frame**: metres, `x = east`, `y = up`, `z = south`. An official point
`(east, north)` at height `h` is `P(east, north, h)` (`frame.ts`). `placeFestival()` lays the frame over the app's map
image, so the scene lines up with the image pixels used by POIs, routes, the CCTV grid and the heatmap.

For a building, `buildingFrame(b)` gives the official oriented box and front edge, and `frontGroup(front)` a group
whose axes follow it: origin at the middle of the front edge on the ground, `+X` along the front (to your right when
you look at the building from outside), `+Y` up, `+Z` out of the front. Model the facade at `z = 0` and the body
towards `-z`, `width` wide and `depth` deep.

## Files

| File | What it holds |
|---|---|
| `types.ts`, `frame.ts`, `kit.ts` | data types, coordinates, shared materials and primitives |
| `scene.ts` | assembles everything; one top-level object per official structure, named by its id |
| `ground.ts`, `environment.ts`, `vegetation.ts`, `lighting.ts` | ground surfaces, surroundings, trees, light by hour |
| `generic.ts` | model of every official building without a hand-made model |
| `landmarks/*.ts` | hand-made models: `registry` (official id -> model) and `extras` (objects that are not official buildings) |
| `props.ts` | planets, domes, totems, ATM, lockers |
| `logos.ts` | brand logos and their official sign placements |

## Rules for model code

- Real size in metres. Stay on the official footprint (awnings and roofs may overhang a little); the front goes on
  the official front edge.
- Every official structure stays a separate object with height: the CCTV planner uses them as obstacles and mounts.
- Use `mat()` / `glow()` from `kit.ts` (cached, so meshes merge into few draw calls). `glow()` is for things that
  light up at night. Canvas textures go through `canvasTexture(key, …)`.
- Moving parts: set `userData.tick = (tSeconds) => { … }` on the object that moves (it is kept out of the merge).
- A mesh that must not cast or receive shadows: `userData.noShadow = true`.
- TypeScript that can be type-stripped: `import type` for types, relative imports end in `.ts`, no enums, no
  parameter properties, no namespaces. No new dependencies.
- Deterministic: use `rand(seed)` from `kit.ts`, never `Math.random()`.

## Preview and screenshots (no build step, no dependencies)

```
node scripts/map3d/serve.ts                 # http://localhost:5180/  (?only=nib-350  ?hour=21)
node scripts/map3d/shot.ts --out <folder> --only nib-350 --view "name=fata;id=nib-350" --view "name=sus;id=nib-350;el=70"
```

See the comment at the top of `scripts/map3d/shot.ts` for all view options. A model that throws is replaced by the
generic one and the error is printed.
