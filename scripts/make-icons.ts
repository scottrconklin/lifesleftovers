/**
 * `pnpm icons`: render the LL monogram (public/icon.svg) into the PNGs an installable web app
 * needs (SPEC "Exports needed before launch"): 192 and 512 for Android and the manifest, a
 * maskable 512 with room for circle/squircle crops, and Apple's 180 touch icon. Commit the output.
 */
import { readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const svg = readFileSync("public/icon.svg");

/** The monogram centered on navy with padding (maskable icons get cropped to ~80%). */
function padded(size: number, scale: number): Promise<Buffer> {
  const inner = Math.round(size * scale);
  return sharp(svg)
    .resize(inner, inner)
    .png()
    .toBuffer()
    .then((icon) =>
      sharp({
        create: { width: size, height: size, channels: 4, background: "#1B385B" },
      })
        .composite([{ input: icon, gravity: "center" }])
        .png()
        .toBuffer(),
    );
}

async function main() {
  const outputs: Array<[string, Promise<Buffer>]> = [
    ["public/icons/icon-192.png", sharp(svg).resize(192, 192).png().toBuffer()],
    ["public/icons/icon-512.png", sharp(svg).resize(512, 512).png().toBuffer()],
    ["public/icons/maskable-512.png", padded(512, 0.72)],
    // Apple adds its own rounded corners and dislikes transparency: full-bleed navy.
    ["src/app/apple-icon.png", padded(180, 0.86)],
  ];
  for (const [path, png] of outputs) {
    writeFileSync(path, await png);
    console.info(`Wrote ${path}`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
