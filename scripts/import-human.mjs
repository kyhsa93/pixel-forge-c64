import sharp from "sharp";
import fs from "node:fs";
import { createHash } from "node:crypto";
import { C, S } from "./load.mjs";
const source = fs.readFileSync("public/editor/HumanReference.png");
const data = await sharp(source).removeAlpha().raw().toBuffer();
const pixels = Array(96 * 96).fill(0),
  parts = Object.fromEntries(C.BODY.map((s) => [s, pixels.slice()]));
for (let y = 40; y <= 103; y++) {
  for (let x = 49; x <= 79; x++) {
    const u = Math.round(535 + (x - 64) * 20.57),
      v = Math.round(78 + (y - 39.5) * 20.57);
    const colors = [];
    for (let dy = -8; dy <= 8; dy += 2)
      for (let dx = -8; dx <= 8; dx += 2) {
        const i = ((v + dy) * 1080 + u + dx) * 3,
          r = data[i],
          g = data[i + 1],
          b = data[i + 2];
        if (r - g > 10) colors.push([r, g, b]);
      }
    const rgb = [0, 1, 2].map(
      (k) => colors.map((c) => c[k]).sort((a, b) => a - b)[colors.length >> 1],
    );
    let c = colors.length >= 38 ? C.colorIndex(rgb) : 0;
    if (c > 100) c = c === 106 ? 35 : c === 105 ? 31 : 27;
    if (c && c > 40 && y < 81) c = c === 76 ? 40 : c === 60 ? 21 : 29;
    // Restore the one-pixel contours and expression lost during sampling.
    if (c && colors.length < 65 && y > 65) c = 6;
    const details = {
      "64,60": 2,
      "65,60": 2,
      "66,60": 2,
      "67,60": 2,
      "65,61": 40,
      "65,62": 40,
      "66,61": 4,
      "67,61": 4,
      "72,59": 2,
      "73,59": 2,
      "73,60": 38,
      "73,61": 38,
      "69,64": 27,
      "70,64": 27,
      "71,64": 39,
      "70,65": 39,
      "71,65": 39,
      "72,65": 8,
    };
    c = details[x + "," + y] ?? c;
    const slot =
      y < 67
        ? "head"
        : x < (y < 73 ? 59 : y < 79 ? 58 : 57) && y < 90
          ? "nearArm"
          : x >= (y < 72 ? 72 : y < 80 ? 71 : 72) && y < 87
            ? "farArm"
            : y < 87
              ? "torso"
              : x < 65
                ? "nearLeg"
                : "farLeg";
    const index = (y - 22) * 96 + x - 16;
    pixels[index] = parts[slot][index] = c;
  }
}
const rgba = Buffer.from(
  pixels.flatMap((c) =>
    c ? [...Buffer.from(S.palette[c].slice(1), "hex"), 255] : [0, 0, 0, 0],
  ),
);
const png = await sharp(rgba, { raw: { width: 96, height: 96, channels: 4 } })
  .png()
  .toBuffer();
const sha = (b) => createHash("sha256").update(b).digest("hex");
fs.writeFileSync("public/editor/Human.png", png);
fs.writeFileSync(
  "public/editor/human.js",
  "globalThis.ForgeHuman=" +
    JSON.stringify({
      pixels,
      parts,
      sourceHash: sha(source).slice(0, 8),
      pngSHA256: sha(png),
      pixelHash: C.hash(pixels),
    }) +
    ";\n",
);
