import test from "node:test";
import assert from "node:assert/strict";
import { C, L, F, V, S, legacyMaster } from "./load.mjs";
test("reference and complete starter sheet", () => {
  const p = L.project(),
    r = F.batch(p);
  assert.equal(S.palette.length, 113);
  assert.equal(C.compareMaster(C.initial()).changed, 0);
  assert.equal(C.compareMaster(p).changed, 0);
  assert.equal(r.issues.length, 0);
  assert.equal(new Set(r.sprites.map((s) => s.id)).size, 40);
});
test("new body types preserve their source", () => {
  for (const race of L.races) {
    const p = L.project(),
      before = JSON.stringify(p);
    const q = V.build(p, race, "테스트", "custom", {
      head: 25,
      chest: 20,
      legs: 16,
      headWidth: 33,
      torsoWidth: 33,
      legWidth: 26,
    });
    assert.equal(JSON.stringify(p), before);
    const report = F.batch(q);
    assert.equal(report.issues.length, 0);
    assert.equal(report.sprites.length, 52);
  }
});
test("reject single stray pixel and flat tiles", () => {
  const a = L.project().worldAssets[0];
  assert.ok(C.worldCheck(a).ok);
  assert.ok(!C.worldCheck({ ...a, pixels: [0, 5, ...a.pixels] }).ok);
  assert.ok(
    !C.worldCheck({ ...a, pixels: a.pixels.map((x, i) => (i % 2 ? 1 : x)) }).ok,
  );
});
test("cannot approve repeated drafts", () => {
  const p = L.project(),
    m = F.motionCheck(p);
  assert.equal(m.frames.length, 44);
  assert.ok(m.errors.length);
  assert.throws(() => C.approve(p, "se/idle/1"));
});
test("v2 approval reset on migration", () => {
  const old = {
    ...C.initial(),
    standard: "C64-ISO.2",
    schema: 2,
    sourceHash: "cf4d4f0e",
    standardHash: "605ebfd6",
    reviews: { "se/idle/0": "old" },
  };
  for (const a of old.assets.filter((a) => a.master)) {
    const px = C.blank();
    legacyMaster.parts[a.slot].forEach(
      (v, i) => (px[(22 + Math.floor(i / 96)) * 128 + 16 + (i % 96)] = v),
    );
    a.frames[C.SE0] = C.packed(px);
  }
  const p = C.migrate(old);
  assert.equal(p.schema, 3);
  assert.ok(C.check(p).valid);
  assert.equal(Object.keys(p.reviews).length, 0);
  assert.equal(old.schema, 2);
});
test("guard stance follows the facing direction and vest stays inside torso", () => {
  const p = L.project();
  const blade = p.assets.find((a) => a.id === "grove-human-weapon");
  const vest = p.assets.find((a) => a.id === "grove-human-chest");
  const key = "se/idle/0";
  const bad = C.blank();
  C.unpack(blade.frames[key]).forEach((v, i) => {
    if (v) bad[(i >> 7) * 128 + 108 - (i % 128)] = v;
  });
  blade.frames[key] = C.packed(bad);
  vest.frames[key].unshift(65 * 128 + 56, 10);
  const issues = F.batch(p).issues.join();
  assert.match(issues, /검 방향/);
  assert.match(issues, /조끼가 몸통/);
});
test("hands cover grips and rear swords pass behind the body", () => {
  const p = L.project();
  for (const race of L.races) {
    const q = C.view(p, race);
    for (const slot of ["chest", "weapon"])
      q.loadout[slot] = "grove-" + race + "-" + slot;
    for (const direction of C.DIRECTIONS) {
      const r = C.render(q, { direction }),
        [x, y] = r.rig.mainHand;
      const arm = C.render(q, { direction, only: "nearArm" }).pixels;
      assert.ok(arm[y * 128 + x], race + direction);
      assert.equal(r.pixels[y * 128 + x], arm[y * 128 + x]);
      if (direction.startsWith("n")) {
        const plain = C.render(q, {
          direction,
          loadout: { ...q.loadout, weapon: null },
        }).pixels;
        assert.ok(plain.every((v, i) => !v || v === r.pixels[i]));
      }
    }
  }
});
test("base limbs are bare, and the vest cannot change shorts or limbs", () => {
  const p = L.project();
  for (const id of L.races) {
    const q = C.view(p, id),
      waist = L.proportions[id].y[2] - (id === "dwarf" ? 6 : 7);
    for (const direction of C.DIRECTIONS) {
      const body = C.render(q, { direction }).pixels;
      for (const only of ["nearArm", "farArm", "nearLeg", "farLeg"]) {
        const limb = C.render(q, { direction, only }).pixels;
        assert.ok(limb.some((v) => v === 39 || v === 35));
        assert.ok(limb.every((v) => v <= 40 || (v >= 59 && v <= 64)));
      }
      q.loadout.chest = "grove-" + id + "-chest";
      const dressed = C.render(q, { direction }).pixels;
      assert.ok(body.some((v, i) => v !== dressed[i]));
      assert.ok(body.every((v, i) => i < waist * 128 || v === dressed[i]));
      assert.ok(body.some((v, i) => i >= waist * 128 && v >= 59 && v <= 64));
      q.loadout.chest = null;
      assert.equal(C.hash(body), C.hash(C.render(q, { direction }).pixels));
    }
  }
});
test("face landmarks must survive mirroring and reject damaged eyes", () => {
  const p = L.project();
  for (const id of L.races) {
    const a = p.assets.find((a) => a.id === "grove-" + id + "-head");
    const raw = C.unpack(a.frames["se/idle/0"]);
    const [x, y] = L.faces[id];
    raw[y * 128 + x] = 39;
    a.frames["se/idle/0"] = C.packed(raw);
  }
  assert.equal(
    F.batch(p).issues.filter((s) => s.includes("눈·코·입")).length,
    6,
  );
});
test("supplied human head and underwear reference remain pixel-exact", () => {
  const p = L.project();
  assert.equal(C.hash(C.render(p, { only: "head" }).pixels), "0d62cef7");
  for (const dir of ["se", "sw"]) {
    const master = C.masterRender(dir).pixels;
    const ref = F.describe(p, "body", dir, false).cast.find(
      (f) => f.id === "human",
    ).ref;
    assert.deepEqual([...ref], [...master]);
    for (const race of L.races) {
      const q = C.view(p, race);
      const head = C.render(q, { direction: dir, only: "head" }).pixels;
      const [x, y] = L.faces[race];
      for (let j = -3; j <= 5; j++)
        for (let i = -3; i <= 8; i++) {
          const c = master[(60 + j) * 128 + (dir === "se" ? 67 + i : 61 - i)];
          if (c)
            assert.equal(
              head[(y + j) * 128 + (dir === "se" ? x + i : 128 - x - i)],
              c,
            );
        }
    }
  }
});
test("new master PNG matches all six reassembled body parts", async () => {
  const sharp = (await import("sharp")).default;
  const rgba = await sharp("public/editor/Human.png")
    .ensureAlpha()
    .raw()
    .toBuffer();
  const p = L.project(),
    r = C.crop(C.render(p).pixels, C.profile(p));
  assert.equal(r.pixels.length, 96 * 96);
  assert.ok(
    rgba.equals(
      Buffer.from(
        r.pixels.flatMap((c) =>
          c
            ? [...Buffer.from(S.palette[c].slice(1), "hex"), 255]
            : [0, 0, 0, 0],
        ),
      ),
    ),
  );
});
