// Piecewise nearest-neighbour retargeting. Never scale the master in place.
globalThis.ForgeVariants = (() => {
  const C = C64,
    L = ForgeLibrary;
  function build(p, source, name, id, shape, prior) {
    if (!L.races.includes(source) || !name.trim())
      throw Error("기준 종족과 이름을 확인하세요.");
    const { head, chest, legs, headWidth, torsoWidth, legWidth } = shape;
    const limits = [
      [head, 14, 34],
      [chest, 12, 32],
      [legs, 9, 30],
      [headWidth, 16, 48],
      [torsoWidth, 16, 50],
      [legWidth, 14, 46],
    ];
    if (!limits.every(([x, a, b]) => Number.isInteger(x) && x >= a && x <= b))
      throw Error("체형 수치 범위 오류");
    const height = head + chest + legs;
    const start =
        prior && source === "human"
          ? { y: [40, 66, 88, 104], width: [31, 31, 31] }
          : prior && source === "dwarf"
            ? { y: [50, 74, 92, 104], width: [30, 38, 30] }
            : L.proportions[source],
      end = {
        y: [104 - height, 104 - chest - legs, 104 - legs, 104],
        width: [headWidth, torsoWidth, legWidth],
      };
    const src = prior || L.project(),
      q = C.view(src, source);
    const result = C.copy(p);
    const pr = C.addRace(result, id, name.trim(), height, headWidth);
    pr.order = C.copy(C.profile(q).order);
    pr.strictGear = pr.strictMaterials = pr.strictMotion = true;
    C.switchRace(result, id);
    // Each band is sampled independently, so feet stay registered to the ground.
    function mapBand(y, from) {
      return y < from.y[1] ? 0 : y < from.y[2] ? 1 : 2;
    }
    function project(x, y, from, to) {
      const k = mapBand(y, from),
        f = (y + 0.5 - from.y[k]) / (from.y[k + 1] - from.y[k]);
      return [
        64 + Math.round(((x - 64) * to.width[k]) / from.width[k]),
        Math.floor(to.y[k] + f * (to.y[k + 1] - to.y[k])),
      ];
    }
    function warp(sourcePixels) {
      const out = C.blank();
      for (let y = end.y[0]; y < 104; y++)
        for (let x = 24; x < 106; x++) {
          const [u, v] = project(x, y, end, start);
          if (u >= 0 && u < 128) out[y * 128 + x] = sourcePixels[v * 128 + u];
        }
      return out;
    }
    const [, eyeY] = project(...L.faces[source], start, end);
    for (const dir of C.VIEWS)
      for (const b of C.BONES)
        pr.rig[dir][b] = project(...C.profile(q).rig[dir][b], start, end);
    for (const slot of [...C.BODY, "chest", "weapon"]) {
      const model = src.assets.find(
        (a) => a.id === "grove-" + source + "-" + slot,
      );
      const a = C.newAsset(
        slot,
        pr.name + " · " + C.SLOTS[slot].name,
        "grove-" + id + "-" + slot,
        result,
      );
      a.material = model.material;
      if (a.gear) a.gear.design = model.gear.design;
      for (const dir of C.VIEWS) {
        const key = dir + "/idle/0",
          raw = C.unpack(model.frames[key]);
        if (slot === "weapon") {
          // Weapon length is a property of the item, not the wearer.
          const [x, y] = pr.rig[dir].mainHand,
            [ox, oy] = model.gear.anchor[dir],
            buf = C.blank();
          raw.forEach((v, i) => {
            if (v) {
              const index = C.targetPixel(i, [x - ox, y - oy], false);
              if (index >= 0) buf[index] = v;
            }
          });
          a.frames[key] = C.packed(buf);
        } else a.frames[key] = C.packed(warp(raw));
      }
      result.assets.push(a);
      if (!a.gear) result.loadout[slot] = a.id;
    }
    for (const dir of C.VIEWS) {
      const render = (only) =>
        C.render(result, { direction: dir, only }).pixels;
      const px = render(),
        b = C.bounds(px),
        hb = C.bounds(render("head"));
      if (!b || !hb) throw Error("머리 또는 몸통이 비었습니다.");
      if (dir === "se") pr.width = b.w;
      Object.assign(pr.guide[dir], {
        headW: hb.w,
        headH: hb.h,
        eyeY,
        shoulderY: pr.rig[dir].nearArm[1],
        hipY: end.y[2],
      });
      for (const side of ["near", "far"])
        pr.feet[dir][side] = C.bounds(render(side + "Leg")).bottom;
      const packed = C.packed(px);
      result.references[dir] = { pixels: packed, hash: C.hash(packed) };
    }
    result.templates ??= {};
    result.templates[id] = { source, shape: C.copy(shape) };
    return result;
  }
  function cast(p) {
    return [
      ...L.races,
      ...Object.keys(p.templates || {}).filter(
        (id) => p.profiles[id] && !L.races.includes(id),
      ),
    ];
  }
  return { build, cast };
})();
