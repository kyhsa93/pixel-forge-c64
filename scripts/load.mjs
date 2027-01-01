import vm from "node:vm";
import fs from "node:fs";
const ctx = vm.createContext({});
for (const s of [
  "master",
  "legacy",
  "standard",
  "human",
  "engine",
  "library",
  "variants",
  "pipeline",
])
  vm.runInContext(fs.readFileSync("public/editor/" + s + ".js", "utf8"), ctx, {
    filename: s,
  });
export const legacyMaster = ctx.C64Master;
export const {
  C64: C,
  ForgeLibrary: L,
  ForgeStandard: S,
  ForgePipeline: F,
  ForgeVariants: V,
} = ctx;
