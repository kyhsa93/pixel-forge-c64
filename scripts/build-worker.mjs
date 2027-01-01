import fs from "node:fs";
import { createHash } from "node:crypto";
const files = fs
  .readdirSync("out", { recursive: true })
  .filter(
    (f) =>
      fs.statSync("out/" + f).isFile() &&
      !/^(sw\.js|404|_not-found)/.test(f) &&
      !f.endsWith(".txt"),
  );
const hash = createHash("sha256");
for (const f of files) hash.update(f).update(fs.readFileSync("out/" + f));
const worker = fs.readFileSync("scripts/offline.js", "utf8");
fs.writeFileSync(
  "out/sw.js",
  'const version="forge-c64-' +
    hash.update(worker).digest("hex").slice(0, 16) +
    '",files=' +
    JSON.stringify(files) +
    ";\n" +
    worker,
);
