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
