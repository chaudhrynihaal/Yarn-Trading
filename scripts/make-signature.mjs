/**
 * Converts a light-on-dark signature image into dark ink on a transparent
 * background, which is what the Pakki Parchi needs.
 *
 *   node scripts/make-signature.mjs "<source image>"
 *
 * The bill prints black-on-white. Dropping the original white-on-black image in
 * would print a solid black block, so the luminance of the source is used as an
 * ALPHA MASK instead: bright strokes become opaque ink, the dark background
 * becomes fully transparent.
 *
 * `sharp` is only needed for this one-off conversion, so it is not a project
 * dependency — install it with `npm install --no-save sharp` when re-running.
 */

import path from "node:path";
import sharp from "sharp";

const source = process.argv[2];
if (!source) {
  console.error('Usage: node scripts/make-signature.mjs "<source image>"');
  process.exit(1);
}

const OUTPUT = path.join(process.cwd(), "public", "signature.png");

// Ink colour. Near-black rather than pure black, so it reads as ink on paper.
const INK = { r: 17, g: 17, b: 17 };

async function main() {
  const input = sharp(source).flatten({ background: "#000000" });
  const { width, height } = await input.metadata();
  if (!width || !height) throw new Error("Could not read the image dimensions.");

  // Luminance -> alpha. `normalise` stretches the range to full black/white
  // first; the linear ramp then pushes the dark background to zero alpha and
  // the strokes to fully opaque, leaving the anti-aliased edges in between so
  // the curves stay smooth rather than jagged.
  const alpha = await sharp(source)
    .flatten({ background: "#000000" })
    .greyscale()
    .normalise()
    .linear(1.7, -70)
    .raw()
    .toBuffer();

  const inked = await sharp({
    create: { width, height, channels: 3, background: INK },
  })
    .joinChannel(alpha, { raw: { width, height, channels: 1 } })
    .png()
    .toBuffer();

  // Crop the empty margin the screenshot carries, so the signature sits tight
  // above the line on the bill instead of floating in a large transparent box.
  const trimmed = await sharp(inked)
    .trim({ threshold: 1 })
    .png({ compressionLevel: 9 })
    .toBuffer();

  const cleaned = await dropStrayMarks(trimmed);
  await sharp(cleaned).toFile(OUTPUT);

  const beforeClean = await sharp(trimmed).metadata();
  const after = await sharp(cleaned).metadata();
  console.log(`source      ${width} x ${height}`);
  console.log(`trimmed     ${beforeClean.width} x ${beforeClean.height}`);
  console.log(`cleaned     ${after.width} x ${after.height}  (has alpha: ${after.hasAlpha})`);
  console.log(`written     ${OUTPUT}`);
}

/**
 * Removes marks stranded below the signature.
 *
 * A screenshot often clips the top of the line beneath, leaving a fragment far
 * below the descenders. Anything separated from the main body of ink by a wide
 * band of blank rows is not part of the signature, so the image is cut at that
 * gap. A descender is continuous with the letter above it and so is never
 * separated this way.
 */
async function dropStrayMarks(buffer) {
  const MIN_GAP_ROWS = 12;

  const { data, info } = await sharp(buffer)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height, channels } = info;

  const rowHasInk = [];
  for (let y = 0; y < height; y++) {
    let ink = false;
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * channels + 3] > 40) {
        ink = true;
        break;
      }
    }
    rowHasInk.push(ink);
  }

  // Walk down from the top; stop at the first blank band wide enough to mean
  // "the signature ended here".
  let lastInkRow = 0;
  let blankRun = 0;
  let cutAt = height;

  for (let y = 0; y < height; y++) {
    if (rowHasInk[y]) {
      lastInkRow = y;
      blankRun = 0;
    } else if (++blankRun >= MIN_GAP_ROWS && lastInkRow > 0) {
      cutAt = lastInkRow + 1;
      break;
    }
  }

  if (cutAt >= height) return buffer;

  console.log(`stray marks below row ${cutAt} removed`);
  return sharp(buffer)
    .extract({ left: 0, top: 0, width, height: cutAt })
    .png({ compressionLevel: 9 })
    .toBuffer();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
