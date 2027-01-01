import test from "node:test";
import assert from "node:assert/strict";
import { C, L, F, V, S } from "./load.mjs";
test("reference and complete starter sheet", () => {
  const p = L.project(),
    r = F.batch(p);
  assert.equal(S.palette.length, 113);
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
    standardHash: "605ebfd6",
    reviews: { "se/idle/0": "old" },
  };
  const p = C.migrate(old);
  assert.equal(p.schema, 3);
  assert.equal(Object.keys(p.reviews).length, 0);
  assert.equal(old.schema, 2);
});
