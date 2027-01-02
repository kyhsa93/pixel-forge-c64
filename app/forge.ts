import { z } from "zod";
import { create } from "zustand";
import { Dexie, type Table } from "dexie";
import { zipSync, strToU8 } from "fflate";
export const base = "/pixel-forge-c64";
export type Shape = {
  head: number;
  chest: number;
  legs: number;
  headWidth: number;
  torsoWidth: number;
  legWidth: number;
};
export type Point = [number, number];
export type Raster = { pixels: number[]; w: number; h: number };
export type Sprite = Raster & {
  id: string;
  pivot: Point;
  name?: string;
  kind?: string;
  footprint?: Point;
  race?: string;
  mode?: string;
  dir?: string;
};
export type Project = {
  name: string;
  standard: string;
  activeRace: string;
  profiles: Record<string, { name: string; height: number; width: number }>;
  assets: unknown[];
  worldAssets: unknown[];
  standardHash: string;
};
export type Figure = {
  id: string;
  name: string;
  frame: number;
  width: number;
  height: number;
  pixels: number[];
  ref: number[];
  gear: Record<string, string>;
  diff: { changed: number; percent: number };
  style: {
    tones: number;
    colors: number;
    edgeDark: number;
    isolated: number;
    pixels: number;
    lightBalance: number;
  };
  rig: Record<string, Point>;
  guide: Record<string, number>;
  errors: string[];
  warnings: string[];
};
export type MapArt = Raster & {
  items: { id: string; x: number; y: number }[];
  tiles: [number, number, string][];
  origin: Point;
};
export type Scene = { map: MapArt; cast: Figure[]; world: Sprite[] };
export type Report = {
  hash: string;
  issues: string[];
  advice: string[];
  sprites: Sprite[];
  refs: unknown[];
  standard: string;
};
export type Motion = {
  errors: string[];
  frames: {
    key: string;
    ok: boolean;
    errors: string[];
    warnings: string[];
    approved: boolean;
  }[];
};
export interface Bridge extends Window {
  C64: {
    PALETTE: (string | null)[];
    MATERIALS: Record<string, { name: string; colors: number[] }>;
    ISO: object;
    STANDARD: string;
    STANDARD_HASH: string;
    SOURCE_HASH: string;
    MASTER_PIXEL_HASH: string;
    atlas: (p: Project) => Raster & { metadata: object };
    check: (p: Project) => { valid: boolean; errors: string[] };
    migrate: (p: unknown) => Project;
  };
  ForgeLibrary: {
    project: () => Project;
    proportions: Record<string, { y: number[]; width: number[] }>;
  };
  ForgeVariants: {
    build: (
      p: Project,
      source: string,
      name: string,
      id: string,
      shape: Shape,
    ) => Project;
  };
  ForgeStandard: {
    starter: Record<string, unknown>;
    rules: Record<string, unknown>;
  };
  ForgePipeline: {
    describe: (
      p: Project,
      mode: string,
      dir: string,
      grid: boolean,
      selected?: string,
    ) => Scene;
  };
  __C64Studio: {
    getProject: () => Project;
    replace: (p: Project) => void;
    open: (race: string, section: string, dir: string) => void;
  };
}
export type Tab =
  "heroic" | "world" | "reference" | "editor" | "standard" | "review" | "archive";
export const useStudio = create<{
  tab: Tab;
  race: string;
  dir: string;
  mode: string;
  grid: boolean;
}>(() => ({
  tab: "heroic",
  race: "human",
  dir: "se",
  mode: "armed",
  grid: false,
}));
export const change = useStudio.setState;
export const schema = z
  .object({
    name: z.string(),
    standard: z.string(),
    assets: z.array(z.unknown()),
  })
  .passthrough();
type Save = { title: string; when: number; data: Project };
let files: Table<Save, number>;
export function archives() {
  if (!files) {
    const db = new Dexie("pixel-forge-c64");
    db.version(1).stores({ files: "when" });
    files = db.table("files");
  }
  return files;
}
export function paint(
  canvas: HTMLCanvasElement,
  img: Raster,
  palette: (string | null)[],
) {
  const ctx = canvas.getContext("2d")!;
  canvas.width = img.w;
  canvas.height = img.h;
  const data = ctx.createImageData(img.w, img.h);
  const colors = palette.map((v) =>
    v
      ? [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)).concat(255)
      : [0, 0, 0, 0],
  );
  for (let i = 0; i < img.pixels.length; i++)
    data.data.set(colors[img.pixels[i]] ?? colors[0], i * 4);
  ctx.putImageData(data, 0, 0);
}
export function save(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function json(name: string, data: unknown) {
  save(
    name,
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
}
export async function png(image: Raster, api: Bridge) {
  const canvas = document.createElement("canvas");
  paint(canvas, image, api.C64.PALETTE);
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(Error("PNG 생성 실패"))),
      "image/png",
    ),
  );
}
export function standard(api: Bridge) {
  const C = api.C64;
  return {
    standard: C.STANDARD,
    hash: C.STANDARD_HASH,
    source: C.SOURCE_HASH,
    master: C.MASTER_PIXEL_HASH,
    rules: { ...api.ForgeStandard.rules, ...api.ForgeStandard.starter },
    projection: C.ISO,
    palette: C.PALETTE,
    materials: C.MATERIALS,
    templates: api.ForgeLibrary.proportions,
  };
}
export async function bundle(
  api: Bridge,
  p: Project,
  report: Report,
  approved: boolean,
) {
  if (report.issues.length) throw Error("규격 오류를 먼저 수정하세요.");
  const entries: Record<string, Uint8Array> = {};
  const text = (name: string, v: unknown) => {
    entries[name + ".json"] = strToU8(JSON.stringify(v, null, 2));
  };
  const image = async (name: string, v: Raster) => {
    entries[name + ".png"] = new Uint8Array(
      await (await png(v, api)).arrayBuffer(),
    );
  };
  const scene = api.ForgePipeline.describe(p, "armed", "se", false).map;
  const { pixels, ...map } = scene;
  text("map", {
    ...map,
    actors: "<race>-armed-se",
    world: "world-<id>",
    sort: "y",
    units: "pixels",
  });
  await image("preview", scene);
  text("standard", standard(api));
  text("project", p);
  const { sprites, ...review } = report;
  text("review", {
    ...review,
    status: approved ? "visually-reviewed" : "draft",
    scope: "static idle/0 only",
  });
  const w = 8 * 128,
    h = Math.ceil(sprites.length / 8) * 128;
  const atlas = { w, h, pixels: Array(w * h).fill(0) };
  const frames = [];
  for (const [index, s] of sprites.entries()) {
    const { pixels, ...meta } = s;
    const x = (index % 8) * 128,
      y = Math.floor(index / 8) * 128;
    if (s.w <= 128 && s.h <= 128) {
      pixels.forEach(
        (v, i) =>
          (atlas.pixels[(y + Math.floor(i / s.w)) * w + x + (i % s.w)] = v),
      );
      frames.push({ ...meta, rect: [x, y, s.w, s.h], file: "atlas.png" });
    } else
      frames.push({
        ...meta,
        rect: [0, 0, s.w, s.h],
        file: "sprites/" + s.id + ".png",
      });
    await image("sprites/" + s.id, s);
  }
  await image("atlas", atlas);
  text("atlas", {
    standard: p.standard,
    hash: report.hash,
    status: approved ? "visually-reviewed" : "draft",
    profiles: p.profiles,
    frames,
  });
  save(
    "pixel-forge-" +
      (approved ? "reviewed" : "draft") +
      "-" +
      report.hash +
      ".zip",
    new Blob([Uint8Array.from(zipSync(entries, { level: 6 }))], {
      type: "application/zip",
    }),
  );
}
