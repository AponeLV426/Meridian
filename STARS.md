# Working with stars

Open **Stars** and pick a class from the library, or load [Caldera.json](examples/Caldera.json) to start with an eclipsing pair. Use the time controls to check surface motion and orbit. Stop the spin to inspect convection on its own.

The 15 classes are artistic starting points. Temperature suggests colour. Activity, flares, plasma flow, rotation and the preview camera can be adjusted independently. The orbital controls use visual proportions and preview seconds. They are intended for illustration.

## Export and verify

```sh
node tools/export.cjs star scratch/single-star
node tools/export.cjs examples/Caldera.json scratch/binary
node tools/check-maps.cjs scratch/single-star scratch/binary
```

The export format is `meridian.star-visual`, version 1. Use `Textures/photosphere.png` as an emissive sRGB texture. It already contains the surface colour. Use a linear, straight-alpha sampler for `Packed/StarData.png`.

| Channel | Matching file in `Textures/` | Use |
| --- | --- | --- |
| R | `convection.png` | Granular structure |
| G | `starspots.png` | Dark magnetic regions |
| B | `activity.png` | Active regions |
| A | `streamers.png` | Coronal structure |

The five textures follow the same 2048 × 1024 orientation as the planet maps. In `Effects/star.json`, region positions and motion parameters describe the extra layers. The material and animation code live in `src/star.frag`, `src/star-render.js` and `src/prominences.js`. A static image will show the photosphere alone.

## Binary systems and charts

A binary export includes a complete second set in `Companion/`. Read `orbit` in the primary manifest for separation in primary radii, radius ratio, inclination, position angle, phase and angular speed. Render both bodies and draw the more distant one first so they can eclipse each other.

Chart imports turn named companions into separate, editable recipes. The editor recognises a short list of familiar star names. Other companions receive a repeatable colour suggestion derived from the system seed and identifier. Set the desired companion explicitly when you need an orbiting pair in one export.
