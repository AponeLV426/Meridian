# Planet exports and the command line

## Export a world

Use Node.js 24 from the project root. Each output folder must be new. The exporter stops if the destination already exists.

```sh
node tools/export.cjs default scratch/planet
node tools/check-maps.cjs scratch/planet
node tools/export.cjs examples/Terraform.json scratch/timeline
node tools/export.cjs examples/Worlds.json scratch/worlds
```

Give the exporter a single recipe, a JSON array of 1–100 planets or 1–100 stars, or a terraforming timeline. The timeline produces six ordered folders. The checker reads an individual asset folder. It compares all four packed channels against the corresponding source images and checks the hashes of the main textures and recipe.

## Read the maps

Open `manifest.json` first. The format is `meridian.planet-visual`, version 1. Each image in the main map set is an equirectangular 2048 × 1024 PNG, with north at the top. Repeat U and clamp V. Positive Z is at U = 0 and positive X is at U = 0.25.

| Source in `Textures/` | Packed texture | Interpretation |
| --- | --- | --- |
| `day.png` | `Packed/PlanetDay.png` | RGB surface colour in sRGB |
| `height.png` | `Packed/PlanetData.png` R | Relative height |
| `land.png` | G | Land coverage, from liquid to solid |
| `cities.png` | B | Settlement lighting mask |
| `clouds.png` | A | Cloud coverage |

Treat all four data channels as linear. Disable colour conversion and alpha premultiplication when importing the packed data. Even a pixel with zero cloud coverage can contain important RGB values.

The `Extras/` directory depends on the recipe.

- Gas giants provide a flow base, band and storm masks, velocity and `motion.json`. Decode velocity bytes as `(value - 128) / 12` degrees per second eastward. The motion file also describes the storms. Use the static day map when animation is unnecessary.
- A ringed planet provides a 2048 × 1 RGBA strip from the inner edge to the outer edge. The manifest records radii, tilt, roll, style and material. Render the rings separately from the globe.
- Heat, emission, reflectivity and geometry data appear when the surface calls for them. The geometry JSON describes placements for a renderer. The export does not include a mesh.

## Import a star chart

[chart.json](examples/chart.json) is a working example. Its first system includes four spherical bodies and an asteroid belt. **Open** filters out the belt. The same chart also works in Azimuth.

Use version 1, a list of systems with unique string IDs, names, signed 32-bit seeds, star kinds and optional companions. Give each body a stable ID, name, seed and kind. The chart reader recognises `rock`, `arid`, `ice`, `temperate`, `ocean` and `gas`. The editor supports more surface types after import. A `rogue` system contributes no stars.

Keep the collection key stable to reproduce linked texture IDs. The JSON fields `campaignId` and `gameSeed` identify the collection and signed source seed. The editable terrain seed can differ from the source seed. Changing a name does not change the body ID.

## Keep a local revision history

The optional revision tool accepts JSON files and maintains a local library of planet appearances. Use it with trusted local inputs and one writer per library. Start with a new folder for the following sequence.

```sh
node tools/visuals.cjs submit examples/Editor/01-system.json scratch/survey
node tools/visuals.cjs submit examples/Editor/02-terraform.json scratch/survey
node tools/visuals.cjs submit examples/Editor/03-settlements.json scratch/survey
node tools/visuals.cjs submit examples/Editor/04-ruins.json scratch/survey
node tools/visuals.cjs submit examples/Editor/05-restore.json scratch/survey
node tools/visuals.cjs verify scratch/survey
```

The first request creates three worlds. The next two change the first world over time. The fourth dims its cities while keeping the coastline. The last restores the third revision as a new fifth revision. The library retains all seven appearances across the three bodies.

Keep the returned revision and manifest hash with any saved reference. Reusing an identical request ID and payload returns the original result. Reusing the ID with a changed payload fails. To branch from an older revision, provide its exact `expectedVisualRevision` and `baseManifestSHA256`. The host chooses which revision to display.

See [the preset catalogue](examples/Editor/presets.json) for parameter ranges, or run `node tools/visuals.cjs catalogue`. Library data can include names and notes from requests. Keep it outside a public repository.
