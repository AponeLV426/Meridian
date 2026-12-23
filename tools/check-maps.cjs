'use strict';
// Read only. Inspect an extracted Meridian export without loading the editor.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const {createHash} = require('node:crypto');

function check(ok, message) {
  if (!ok) throw new Error(message);
}

// Meridian writes 8-bit, non-interlaced PNGs using the Sub filter.
// Decode the bytes directly to retain RGB values under transparent pixels.
function pixels(file, bytes, channels) {
  const shape = Buffer.from([8, {1: 0, 3: 2, 4: 6}[channels], 0, 0, 0]);
  const stride = 2048 * channels;
  check(bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a', file + ' is not PNG');
  const chunks = [];
  let end = false;
  for (let i = 8; i < bytes.length;) {
    const n = bytes.readUInt32BE(i);
    const type = bytes.toString('ascii', i + 4, i + 8);
    const next = i + n + 12;
    check(next <= bytes.length && !end, file + ' has an invalid chunk');
    check(zlib.crc32(bytes.subarray(i + 4, next - 4)) === bytes.readUInt32BE(next - 4), file + ' failed CRC');
    if (i === 8) {
      check(type === 'IHDR' && n === 13 && bytes.readUInt32BE(i + 8) === 2048 &&
        bytes.readUInt32BE(i + 12) === 1024 && bytes.subarray(i + 16, i + 21).equals(shape),
        file + ' has an unexpected size or colour format');
    } else if (type === 'IDAT') {
      chunks.push(bytes.subarray(i + 8, next - 4));
    } else if (type === 'IEND') {
      end = n === 0;
    }
    i = next;
  }
  check(end && chunks.length, file + ' is incomplete');
  const expected = (stride + 1) * 1024;
  const raw = zlib.inflateSync(Buffer.concat(chunks), {maxOutputLength: expected});
  check(raw.length === expected, file + ' has an invalid length');
  const result = Buffer.alloc(stride * 1024);
  for (let y = 0; y < 1024; y++) {
    const src = y * (stride + 1);
    check(raw[src] === 1, file + ' has been re-encoded with a different filter');
    for (let x = 0; x < stride; x++) {
      const dst = y * stride + x;
      result[dst] = raw[src + x + 1] + (x < channels ? 0 : result[dst - channels]);
    }
  }
  return result;
}

function verify(folder, companion = false) {
  const manifest = JSON.parse(fs.readFileSync(path.join(folder, 'manifest.json'), 'utf8'));
  const stellar = manifest.format === 'meridian.star-visual';
  check(manifest.version === 1 && (stellar || manifest.format === 'meridian.planet-visual'),
    'Expected a Meridian v1 export');
  const layers = stellar ? ['convection', 'starspots', 'activity', 'streamers'] : ['height', 'land', 'cities', 'clouds'];
  check(JSON.stringify(manifest.dataRGBA) === JSON.stringify(layers), 'Unexpected channel order');
  function read(file) {
    const bytes = fs.readFileSync(path.join(folder, file));
    check(createHash('sha256').update(bytes).digest('hex') === manifest.checksumsSHA256[file],
      file + ' differs from the manifest');
    return bytes;
  }
  function png(file, channels) {
    return pixels(file, read(file), channels);
  }
  const recipe = JSON.parse(read('recipe.json'));
  check(recipe.textureId === manifest.textureId, 'Texture ID mismatch');
  const colour = png(stellar ? 'Textures/photosphere.png' : 'Textures/day.png', 3);
  if (!stellar) check(colour.equals(png('Packed/PlanetDay.png', 3)), 'Day texture mismatch');
  const data = png(stellar ? 'Packed/StarData.png' : 'Packed/PlanetData.png', 4);
  layers.forEach((key, channel) => {
    const plane = png('Textures/' + key + '.png', 1);
    for (let j = 0; j < plane.length; j++) {
      if (plane[j] !== data[j * 4 + channel]) {
        throw new Error(key + ' differs at pixel ' + (j % 2048) + ', ' + Math.floor(j / 2048));
      }
    }
  });
  console.log('PASS', path.basename(folder), '· colour and four packed channels · 2048 × 1024');
  if (stellar && manifest.orbit) {
    check(!companion, 'Unexpected nested companion');
    verify(path.join(folder, 'Companion'), true);
  }
}

if (require.main === module) {
  try {
    check(process.argv.length > 2, 'Usage: node tools/check-maps.cjs EXPORT_FOLDER [...]');
    for (const dir of process.argv.slice(2)) verify(path.resolve(dir));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = {verify};
