globalThis.ForgePipeline = (() => {
  const C = C64,
    L = ForgeLibrary,
    S = ForgeStandard;
  const dirKey = (d) => C.key(d, "idle", 0);
  const reference = L.project();
  function outfit(p, mode) {
    const loadout = C.bareLoadout(p);
    if (mode === "current") return p.loadout;
    if (mode !== "body")
      for (const slot of mode === "armor" ? ["chest"] : ["chest", "weapon"]) {
        const custom = p.assets.find((a) => a.id === p.loadout[slot]);
        loadout[slot] =
          custom?.id ??
          p.assets.find((a) => a.id === "grove-" + p.activeRace + "-" + slot)
            ?.id ??
          null;
      }
    return loadout;
  }
  function inspect(p, race, mode, dir) {
    const q = C.view(p, race),
      pr = C.profile(q),
      loadout = outfit(q, mode),
      active = { ...q, loadout };
    const m = C.render(active, { direction: dir });
    const review = C.frameReview(active, dirKey(dir));
    const ref =
      race === "human" && dir.startsWith("s")
        ? C.masterRender(dir).pixels
        : reference.profiles[race]
          ? C.render(C.view(reference, race), { direction: dir }).pixels
          : C.referenceRender(q, dir).pixels;
    const diff = C.frameDiff(ref, m.pixels),
      style = review.metrics.style ?? S.inspect(m.pixels, 128).metrics;
    const gear = Object.fromEntries(
      C.GEAR.filter((k) => loadout[k]).map((k) => [k, loadout[k]]),
    );
    return {
      id: race,
      name: pr.name,
      height: pr.height,
      width: pr.width,
      frame: pr.frame,
      pixels: m.pixels,
      gear,
      rig: m.rig,
      errors: review.errors,
      warnings: review.warnings,
      style,
      ref,
      diff,
      guide: pr.guide[C.canonical(dir)],
      feet: pr.feet[C.canonical(dir)],
    };
  }
  function unique(q, action, view) {
    const keys = C.keys().filter((k) =>
      k.startsWith(view + "/" + action + "/"),
    );
    const rendered = keys.map((k) => {
      const r = C.render(q, {
        direction: view,
        action,
        frame: +k.split("/")[2],
      });
      return r.missing.length || r.fallback.length ? null : r;
    });
    return new Set(rendered.filter(Boolean).map((r) => C.hash(r.pixels))).size;
  }
  function motionCheck(p) {
    const q = C.view(p, p.activeRace),
      errors = [],
      warnings = [];
    for (const d of C.VIEWS)
      for (const [a, s] of Object.entries(C.ACTIONS)) {
        const n = unique(q, a, d),
          required = a === "idle" ? 2 : 3;
        if (n < required)
          errors.push(
            d.toUpperCase() +
              " " +
              s.name +
              " · 서로 다른 원화 " +
              n +
              " / 최소 " +
              required,
          );
      }
    const frames = C.keys().map((k) => {
      const t = C.frameReview(q, k);
      return {
        key: k,
        ok: t.ok,
        errors: t.errors,
        warnings: t.warnings,
        approved: C.approved(q, k),
        metrics: t.metrics,
      };
    });
    const missing = frames.filter((f) => !f.ok || !f.approved).length;
    if (missing) errors.push("미승인 또는 규격 오류 " + missing + " / 44");
    if (C.regressions(q).changed.length) errors.push("회귀 기준 변경");
    return { frames, errors, warnings };
  }
  function projectXY(x, y, z = 0) {
    return [(x - y) * 32, (x + y) * 16 - z * 16];
  }
  function scene(cast, world, grid = false) {
    const w = 480,
      h = 272,
      px = Array(w * h).fill(0),
      items = [],
      tiles = [];
    function dot(x, y, c) {
      if (x >= 0 && x < w && y >= 0 && y < h) px[y * w + x] = c;
    }
    function draw(data, width, x, y, pivot) {
      data.forEach((v, i) => {
        if (v)
          dot(
            x + (i % width) - pivot[0],
            y + Math.floor(i / width) - pivot[1],
            v,
          );
      });
    }
    const sprites = Object.fromEntries(world.map((a) => [a.id, a]));
    const grass = sprites["grove-grass"],
      soil = sprites["grove-soil"];
    const origin = [240, 144];
    for (let a = -10; a <= 10; a++)
      for (let b = -10; b <= 10; b++) {
        const [u, v] = projectXY(a, b),
          x = u + origin[0],
          y = v + origin[1];
        if (x < -32 || x > w + 32 || y < -16 || y > h + 16) continue;
        const path =
          Math.abs(b) <= 1 ||
          (a === 1 && b > 0) ||
          (a === -1 && b > 2) ||
          a === 0;
        const t = path ? soil : grass;
        if (t) {
          draw(t.pixels, 64, x, y, t.pivot);
          tiles.push([a, b, t.id]);
        }
        if (!path && !grid) {
          const r = (a + 11) * 79 + (b + 11) * 163;
          for (let j = 1; j <= 4; j++) {
            const xx = x + ((r * j) % 31) - 15,
              yy = y + ((r * j) % 13) - 6;
            dot(xx, yy, 54);
            dot(xx - 1, yy - 1, 54);
            dot(xx + 1, yy - 1, 57);
            dot(xx + 1, yy - 2, 58);
            if (r % 7 === 0) {
              dot(xx, yy - 3, 40);
              dot(xx - 1, yy - 3, 38);
            }
          }
        }
        if (grid)
          for (let dx = -31; dx < 32; dx++) {
            const dy = Math.floor((32 - Math.abs(dx)) / 2);
            dot(x + dx, y + dy, 48);
          }
      }
    const props = [
      ["oak", 16, 95],
      ["oak", 88, 82],
      ["rock", 148, 69],
      ["oak", 239, 49],
      ["oak", 319, 71],
      ["rock", 375, 104],
      ["oak", 464, 88],
      ["rock", 43, 166],
      ["rock", 109, 248],
      ["oak", 4, 297],
      ["oak", 449, 279],
      ["rock", 369, 264],
      ["oak", 326, 340],
    ];
    const actors = cast.map((c, i) => ({
      id: c.id,
      x: 240 + (i - (cast.length - 1) / 2) * 86,
      y: 169 + (i % 2) * 14,
      px: c.pixels,
      pivot: C.GROUND,
      actor: true,
    }));
    const queue = [
      ...actors,
      ...props.flatMap(([id, x, y]) => {
        const a = sprites["grove-" + id];
        return a
          ? [{ id: a.id, x, y, px: a.pixels, pivot: a.pivot, actor: false }]
          : [];
      }),
    ].sort((a, b) => a.y - b.y);
    for (const item of queue) {
      const { x, y, id, actor } = item;
      const rx = actor ? 15 : id.endsWith("oak") ? 31 : 24;
      for (let yy = -9; yy <= 9; yy++)
        for (let xx = -rx; xx <= rx; xx++) {
          if ((xx / rx) ** 2 + (yy / (rx * 0.29)) ** 2 > 1) continue;
          let u = x + xx + 4,
            v = y + yy - 1,
            val = px[v * w + u];
          if (val >= 53 && val <= 64) dot(u, v, val < 59 ? 53 : 60);
        }
      draw(item.px, 128, x, y, item.pivot);
      if (grid) {
        for (let n = -3; n <= 3; n++) {
          dot(x + n, y, 40);
          dot(x, y + n, 40);
        }
      }
      items.push({ id, x, y, pivot: item.pivot });
    }
    return { w, h, pixels: px, items, tiles, origin };
  }
  function batch(p) {
    const check = C.check(p);
    if (!check.valid) throw Error(check.errors.join(" · "));
    const issues = [],
      advice = [],
      sprites = [],
      refs = [];
    const races = ForgeVariants.cast(p);
    for (const race of races) {
      if (!p.profiles[race]) {
        issues.push(race + " 프로필 없음");
        continue;
      }
      const q = C.view(p, race),
        pr = C.profile(q);
      if (C.regressions(q).changed.length)
        issues.push(pr.name + " · 회귀 기준 변경");
      for (const mode of ["body", "armor", "armed"]) {
        const loadout = outfit(q, mode);
        if (
          (mode !== "body" && !loadout.chest) ||
          (mode === "armed" && !loadout.weapon)
        )
          issues.push(pr.name + " · 장비 누락 " + mode);
        for (const dir of C.DIRECTIONS) {
          const r = C.render(q, { direction: dir, loadout }),
            crop = C.crop(r.pixels, pr),
            rect = C.frameRect(pr);
          if (
            mode === "body" &&
            dir.startsWith("s") &&
            L.races.includes(race) &&
            loadout.head === "grove-" + race + "-head"
          ) {
            const [x, y] = L.faces[race];
            const master = C.masterRender("se").pixels;
            let mismatch = false;
            for (let j = -3; j <= 5; j++)
              for (let i = -3; i <= 8; i++) {
                const c = master[(60 + j) * 128 + 67 + i];
                if (
                  c &&
                  r.pixels[
                    (y + j) * 128 + (dir === "se" ? x + i : 128 - x - i)
                  ] !== c
                )
                  mismatch = true;
              }
            if (mismatch)
              issues.push(pr.name + " · " + dir + " · 눈·코·입 기준점 확인");
          }
          // These checks apply to the starter vest and forward guard stance only.
          const part = (only) =>
            C.render(q, { direction: dir, loadout, only }).pixels;
          const design = (slot) =>
            q.assets.find((a) => a.id === loadout[slot])?.gear?.design;
          if (mode === "armor" && design("chest") === "oak-leather") {
            const torso = part("torso");
            if (part("chest").some((v, i) => v && !torso[i]))
              issues.push(
                pr.name + " · " + dir + " · 조끼가 몸통 밖으로 벗어남",
              );
          }
          if (mode === "armed" && design("weapon") === "iron-sword") {
            const sword = part("weapon"),
              [x, y] = r.rig.mainHand,
              sign = dir.endsWith("e") ? 1 : -1;
            if (
              !sword[y * 128 + x] ||
              !sword.some(
                (v, i) => v && r.pixels[i] === v && ((i % 128) - x) * sign > 30,
              )
            )
              issues.push(
                pr.name + " · " + dir + " · 검 방향 또는 손잡이 위치 오류",
              );
          }
          if (C.VIEWS.includes(dir)) {
            const review = C.frameReview({ ...q, loadout }, dirKey(dir));
            for (const e of review.errors)
              issues.push([pr.name, dir, mode, e].join(" · "));
            for (const w of review.warnings)
              advice.push([pr.name, dir, mode, w].join(" · "));
            if (mode === "body")
              refs.push({ race, dir, metrics: review.metrics });
          }
          sprites.push({
            id: race + "-" + mode + "-" + dir,
            race,
            mode,
            dir,
            w: pr.frame,
            h: pr.frame,
            pixels: crop.pixels,
            pivot: crop.pivot,
            loadout,
            rig: Object.fromEntries(
              Object.entries(r.rig).map(([id, [x, y]]) => [
                id,
                [x - rect.x, y - rect.y],
              ]),
            ),
          });
        }
      }
    }
    for (const id of ["grove-grass", "grove-soil", "grove-oak", "grove-rock"])
      if (!p.worldAssets.some((a) => a.id === id))
        issues.push("맵 에셋 누락 · " + id);
    for (const a of p.worldAssets) {
      const t = C.worldCheck(a);
      issues.push(...t.errors.map((e) => a.name + " · " + e));
      advice.push(...t.warnings.map((e) => a.name + " · " + e));
      if (t.ok) {
        const item = C.worldExport(a);
        sprites.push({
          id: "world-" + a.id,
          w: item.w,
          h: item.h,
          pixels: item.pixels,
          pivot: a.pivot,
          footprint: a.footprint,
          kind: a.kind,
        });
      }
    }
    return {
      standard: C.STANDARD,
      hash: C.hash({ stamp: C.STANDARD_HASH, sprites }),
      issues: [...new Set(issues)],
      advice: [...new Set(advice)],
      refs,
      sprites,
    };
  }
  function describe(p, mode, dir, grid, selected) {
    const world = p.worldAssets
      .filter((a) => C.worldCheck(a).ok)
      .map((a) => ({
        id: a.id,
        name: a.name,
        pivot: a.pivot,
        ...C.worldExport(a),
      }));
    const cast = ForgeVariants.cast(p)
      .filter((id) => p.profiles[id])
      .map((id) => inspect(p, id, mode, dir));
    let visible = cast.slice(0, 3);
    if (selected && cast.findIndex((a) => a.id === selected) > 2)
      visible[2] = cast.find((a) => a.id === selected);
    return { cast, world, map: scene(visible, world, grid) };
  }
  return { inspect, batch, describe, scene, motionCheck, projectXY };
})();
