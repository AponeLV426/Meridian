# Meridian

Design a planet, light it with a star and export the texture maps. Meridian runs offline in a single HTML file. The same recipe and seed reproduce the same terrain.

![A temperate planet in Meridian’s 3D editor, with lighting controls and five texture maps](examples/Studio.webp)

## Start in your browser

Download [Meridian.html](Meridian.html) using **Download raw file**, or extract the project ZIP. Open the saved file in a recent desktop browser with WebGL 2 enabled. No installation, account or local server is required. The editor works offline, including its examples and export tools.

1. In **Planets**, pick a world type and drag the globe to turn it. Scroll to zoom. Move the sun slider to check the night side.
2. Change the terrain, clouds, atmosphere and city lights. Try **Gas giant** for moving jets, storms and rings.
3. Choose **Save recipe** to keep an editable JSON file. **Export maps** writes a ZIP with textures, an export manifest and the recipe.
4. Open **Stars** to build a single star or a binary. **Terraform** turns one terrain seed into a six-stage timeline. **Batch** creates up to 100 variations at once.

## Try a project

Use **Open** to load any of these files.

| File | Try this |
| --- | --- |
| [Worlds.json](examples/Worlds.json) | Compare all 20 planet and moon types, including shattered, artificial and bioluminescent worlds. |
| [Caldera.json](examples/Caldera.json) | Watch a cool orange primary and a blue-white companion eclipse each other. |
| [Stars.json](examples/Stars.json) | Explore 15 star types and a binary, from brown dwarfs to pulsars. |
| [Terraform.json](examples/Terraform.json) | Scrub through 500 years of surface changes, then edit the target conditions. |
| [chart.json](examples/chart.json) | Choose a system and open its planets or stars as an editable batch. |

To make a family of similar worlds, start from a planet you like, switch to **Batch**, lock the features you want to keep and set the variation amount. You can edit one card, return to the batch and export only the selected worlds. Large exports can use substantial memory. Work in smaller groups if needed.

## Use the output

The [sample planet](examples/Seabright) includes the complete 2048 × 1024 map set. Use the day image as sRGB colour. The packed data image contains height, land, city lights and clouds in RGBA order. Keep the channels linear and preserve alpha.

Read [Planet exports and the command line](INTEGRATION.md) for channel conventions, gas motion, rings and revision history. See [Working with stars](STARS.md) for emissive materials, orbital motion and companion files. Animated effects in the preview need an appropriate renderer in the destination application.

## Build and check

The generator and command-line tools use the Node.js standard library. Run these commands from the project folder with Node.js 24.

```sh
node tools/build.cjs
node tools/verify.cjs
node tools/check-maps.cjs examples/Seabright
node tools/stars-test.cjs
node tools/visuals-test.cjs
```

The build reads `src/` and the starter maps in `examples/Seabright/`. Edit the sources and rebuild to update the portable file. To regenerate the starter after changing its recipe, run `node tools/export.cjs default scratch/new-starter` and verify the new folder before replacing the sample.

Optional browser checks require Playwright and a local Chrome installation. They use a temporary browser profile and write their results under `scratch/`.

```sh
npm install --no-save --package-lock=false playwright
node tools/browser-test.cjs --large
node tools/stars-browser-test.cjs --large --motion
```

## Privacy and licence

Generation happens on your device. Check names, identifiers and chart links before sharing your own recipes and exports. The GitHub link is optional and opens in a new tab.

**[Meridian by AponeLV426](https://github.com/AponeLV426)** · [Software licence](LICENSE)

Noncommercial use of the software is free with credit. Commercial use of the software requires prior agreement and the same credit. Your own exported assets can be used or sold without credit or permission under this licence.
