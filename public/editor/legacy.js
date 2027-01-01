/* C64 SOFT FANTASY — immutable indexed source + frame-aligned paper doll. */
(function (root, factory) {
  if (typeof module === "object" && module.exports)
    module.exports = factory(require("./master-data.js"));
  else root.C64Legacy = factory(root.C64Master);
})(typeof globalThis === "object" ? globalThis : this, function (M) {
  "use strict";
  const W = 96,
    H = 96,
    N = W * H,
    GROUND = Object.freeze([48, 81]),
    HEIGHT = 64,
    STANDARD = "C64-ISO.1",
    POSE_LIMIT = 16,
    PALETTE = Object.freeze([...M.palette]),
    ISO = Object.freeze({
      tile: Object.freeze([64, 32]),
      level: 16,
      projection: "2:1 dimetric",
      formula: "sx=(x-y)*32; sy=(x+y)*16-z*16",
    });
  const VIEWS = ["se", "nw"],
    DIRECTIONS = ["se", "sw", "nw", "ne"],
    ACTIONS = {
      idle: { name: "대기", n: 4, ms: 180 },
      walk: { name: "걷기", n: 6, ms: 100 },
      run: { name: "달리기", n: 6, ms: 75 },
      attack: { name: "공격", n: 6, ms: 85 },
    };
  const RIG = Object.freeze(
    Object.fromEntries(
      Object.entries({
        torso: [48, 54],
        head: [50, 43],
        farArm: [57, 49],
        nearArm: [41, 49],
        farLeg: [55, 66],
        nearLeg: [45, 66],
        offHand: [59, 61],
        mainHand: [38, 64],
      }).map(([k, p]) => [k, Object.freeze(p)]),
    ),
  );
  const SLOTS = {
    back: { name: "등 장비 / 망토", bone: "torso", kind: "gear" },
    farLeg: { name: "먼 다리", bone: "farLeg", kind: "body" },
    farBoot: { name: "먼 장화", bone: "farLeg", kind: "gear" },
    nearLeg: { name: "가까운 다리", bone: "nearLeg", kind: "body" },
    nearBoot: { name: "가까운 장화", bone: "nearLeg", kind: "gear" },
    farArm: { name: "먼 팔", bone: "farArm", kind: "body" },
    farGlove: { name: "먼 팔 장비", bone: "farArm", kind: "gear" },
    torso: { name: "몸통", bone: "torso", kind: "body" },
    chest: { name: "흉갑 / 상의", bone: "torso", kind: "gear" },
    head: { name: "머리 / 얼굴", bone: "head", kind: "body" },
    helmet: { name: "투구", bone: "head", kind: "gear" },
    weapon: { name: "주무기", bone: "mainHand", kind: "gear" },
    shield: { name: "보조 무기", bone: "offHand", kind: "gear" },
    nearArm: { name: "가까운 팔", bone: "nearArm", kind: "body" },
    nearGlove: { name: "가까운 팔 장비", bone: "nearArm", kind: "gear" },
  };
  const ORDER = Object.keys(SLOTS),
    BODY = ORDER.filter((k) => SLOTS[k].kind === "body"),
    GEAR = ORDER.filter((k) => SLOTS[k].kind === "gear");
  const blank = () => Array(N).fill(0),
    copy = (v) => JSON.parse(JSON.stringify(v)),
    clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  function hash(x) {
    let n = 2166136261;
    for (let c of JSON.stringify(x)) {
      n ^= c.charCodeAt(0);
      n = Math.imul(n, 16777619);
    }
    return (n >>> 0).toString(16).padStart(8, "0");
  }
  function packed(p) {
    if (p.length !== N) throw Error("96×96 픽셀 필요");
    let a = [];
    for (let i = 0; i < N; i++) if (p[i]) a.push(i, p[i]);
    return a;
  }
  function unpack(a) {
    let p = blank();
    if (!a) return p;
    for (let i = 0; i < a.length; i += 2) p[a[i]] = a[i + 1];
    return p;
  }
  function validPacked(a) {
    return (
      Array.isArray(a) &&
      a.length % 2 === 0 &&
      a.every(
        (n, i) =>
          Number.isInteger(n) &&
          (i % 2
            ? n > 0 && n < PALETTE.length
            : n >= 0 && n < N && (i === 0 || n > a[i - 2])),
      )
    );
  }
  function canonical(dir) {
    return dir === "ne" || dir === "nw" ? "nw" : "se";
  }
  function mirror(dir) {
    return dir === "sw" || dir === "ne";
  }
  function key(dir, act, frame) {
    return canonical(dir) + "/" + act + "/" + frame;
  }
  function validKey(k) {
    const [v, a, f, ...more] = k.split("/");
    return (
      VIEWS.includes(v) &&
      ACTIONS[a] &&
      !more.length &&
      String(+f) === f &&
      Number.isInteger(+f) &&
      +f >= 0 &&
      +f < ACTIONS[a].n
    );
  }
  function keys() {
    return VIEWS.flatMap((v) =>
      Object.entries(ACTIONS).flatMap(([a, o]) =>
        Array.from({ length: o.n }, (_, i) => key(v, a, i)),
      ),
    );
  }
  const SE0 = "se/idle/0";
  // Exact indexed pixels of the approved C64 human image; no resampling.
  function partition() {
    return Object.fromEntries(BODY.map((k) => [k, [...M.parts[k]]]));
  }
  const ORIG = partition(),
    MASTER_PIXEL_HASH = hash(M.pixels),
    SOURCE_HASH = hash({
      standard: STANDARD,
      palette: PALETTE,
      rig: RIG,
      ground: GROUND,
      pngSHA256: M.pngSHA256,
      pixels: M.pixels,
      parts: ORIG,
    });
  for (const p of Object.values(M.parts)) Object.freeze(p);
  Object.freeze(M.parts);
  Object.freeze(M.pixels);
  Object.freeze(M.palette);
  Object.freeze(M.ground);
  Object.freeze(M);
  function masterRender(direction = "se") {
    let pixels = blank();
    if (canonical(direction) !== "se")
      return { w: W, h: H, pixels, available: false };
    for (let i = 0; i < N; i++) {
      let j = targetPixel(i, [0, 0], mirror(direction));
      if (j >= 0) pixels[j] = M.pixels[i];
    }
    return { w: W, h: H, pixels, available: true };
  }
  function compareMaster(p, direction = "se") {
    const reference = masterRender(direction);
    if (!reference.available) return null;
    const current = render(p, { direction, action: "idle", frame: 0 });
    let changed = 0;
    for (let i = 0; i < N; i++)
      if (current.pixels[i] !== reference.pixels[i]) changed++;
    return { changed, exact: changed === 0, reference: MASTER_PIXEL_HASH };
  }
  function masterAssets() {
    return BODY.map((slot) => ({
      id: "c-master-" + slot,
      name: "C64 인간 마스터 · " + SLOTS[slot].name,
      slot,
      locked: true,
      master: true,
      reuse: slot === "head",
      frames: { [SE0]: packed(ORIG[slot]) },
    })).map((a) => ({ ...a, lockHash: assetHash(a) }));
  }
  function assetHash(a) {
    return hash({ slot: a.slot, reuse: !!a.reuse, frames: a.frames });
  }
  function initial() {
    let assets = masterAssets();
    for (let slot of GEAR)
      assets.push({
        id: "c-draft-" + slot,
        name: SLOTS[slot].name + " · 빈 파츠",
        slot,
        locked: false,
        master: false,
        reuse: slot === "helmet",
        frames: { [SE0]: [] },
      });
    return {
      standard: STANDARD,
      schema: 1,
      sourceHash: SOURCE_HASH,
      name: "Original C · Human C64",
      assets,
      loadout: Object.fromEntries(
        ORDER.map((s) => [s, BODY.includes(s) ? "c-master-" + s : null]),
      ),
      poses: {},
      reviews: {},
    };
  }
  function offset(project, k, bone) {
    let p = project.poses[k] || {};
    let own = p[bone] || [0, 0],
      root = p.torso || [0, 0];
    if (bone === "torso") return [...root];
    let parent =
        bone === "mainHand" ? "nearArm" : bone === "offHand" ? "farArm" : null,
      par = parent ? p[parent] || [0, 0] : [0, 0];
    return [own[0] + root[0] + par[0], own[1] + root[1] + par[1]];
  }
  function bones(project, dir, act, frame) {
    let k = key(dir, act, frame);
    return Object.fromEntries(
      Object.entries(RIG).map(([b, p]) => {
        let d = offset(project, k, b),
          x = p[0] + d[0],
          y = p[1] + d[1];
        return [b, [mirror(dir) ? 2 * GROUND[0] - x : x, y]];
      }),
    );
  }
  function draftPose(act, i) {
    let n = ACTIONS[act].n,
      t = (i / n) * Math.PI * 2;
    let si = Math.round(Math.sin(t) * 2),
      s = act === "run" ? 1.5 : 1,
      p = {};
    if (act === "idle") p.torso = [0, i === 2 ? -1 : 0];
    else if (act === "walk" || act === "run") {
      p.torso = [0, -Math.abs(Math.round((si * s) / 2))];
      p.nearArm = [si, Math.round(-si / 2)];
      p.farArm = [-si, Math.round(si / 2)];
      p.nearLeg = [
        -Math.round(si * s),
        -Math.max(0, Math.round(Math.cos(t) * 2)),
      ];
      p.farLeg = [
        Math.round(si * s),
        -Math.max(0, Math.round(-Math.cos(t) * 2)),
      ];
    } else {
      p.torso = [i === 3 ? 2 : 0, 0];
      p.nearArm = [[0, -1, -3, 4, 2, 0][i], [0, -2, -4, -2, 0, 0][i]];
      p.mainHand = [0, [0, 0, -2, 0, 0, 0][i]];
    }
    return Object.fromEntries(
      Object.entries(p).map(([b, d]) => [
        b,
        d.map((v) => Math.round((v * 4) / 3)),
      ]),
    );
  }
  function frameSource(a, k) {
    if (!a) return { pixels: blank(), source: null, exact: false };
    let v = k.split("/")[0],
      base = v + "/idle/0";
    if (Object.hasOwn(a.frames, k))
      return { pixels: unpack(a.frames[k]), source: k, exact: true };
    if (Object.hasOwn(a.frames, base))
      return { pixels: unpack(a.frames[base]), source: base, exact: !!a.reuse };
    return { pixels: blank(), source: null, exact: false };
  }
  function placement(project, a, dir, act, frame) {
    let k = key(dir, act, frame),
      d = offset(project, k, SLOTS[a.slot].bone);
    return { source: frameSource(a, k), d, k, flip: mirror(dir) };
  }
  function targetPixel(i, d, flip) {
    let x = (i % W) + d[0],
      y = ((i / W) | 0) + d[1];
    if (flip) x = 2 * GROUND[0] - x;
    return x < 0 || x >= W || y < 0 || y >= H ? -1 : y * W + x;
  }
  function sourcePoint(x, y, d, flip) {
    if (flip) x = 2 * GROUND[0] - x;
    x -= d[0];
    y -= d[1];
    return x >= 0 && x < W && y >= 0 && y < H ? [x, y] : null;
  }
  function render(
    project,
    {
      direction = "se",
      action = "idle",
      frame = 0,
      loadout = project.loadout,
      only = null,
    } = {},
  ) {
    let out = blank(),
      layers = [],
      missing = [],
      fallback = [],
      clipped = 0,
      k = key(direction, action, frame),
      assets = new Map(project.assets.map((a) => [a.id, a]));
    function paint(p, d, slot, id) {
      let n = 0;
      for (let i = 0; i < N; i++)
        if (p[i]) {
          let j = targetPixel(i, d, mirror(direction));
          if (j < 0) clipped++;
          else {
            out[j] = p[i];
            n++;
          }
        }
      layers.push({
        slot,
        id,
        pixelCount: n,
        bone: SLOTS[slot]?.bone || "torso",
        offset: d,
      });
    }
    for (let s of ORDER) {
      let a = assets.get(loadout[s]);
      if (!a) {
        if (BODY.includes(s) && (!only || only === s)) missing.push(s);
        continue;
      }
      if (only && s !== only) continue;
      let pl = placement(project, a, direction, action, frame);
      if (!pl.source.source || !pl.source.pixels.some(Boolean)) missing.push(s);
      else if (!pl.source.exact) fallback.push(s);
      paint(pl.source.pixels, pl.d, s, a.id);
    }
    return {
      w: W,
      h: H,
      pixels: out,
      clipped,
      layers,
      missing,
      fallback,
      rig: bones(project, direction, action, frame),
      key: k,
    };
  }
  function bounds(p) {
    let x0 = W,
      y0 = H,
      x1 = -1,
      y1 = -1;
    for (let i = 0; i < N; i++)
      if (p[i]) {
        let x = i % W,
          y = (i / W) | 0;
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
    return x1 < 0
      ? null
      : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, bottom: y1 };
  }
  function frameSignature(p, k) {
    let [direction, action, f] = k.split("/");
    let r = render(p, { direction, action, frame: +f });
    return hash({
      source: p.sourceHash,
      pixels: r.pixels,
      rig: r.rig,
      loadout: p.loadout,
      missing: r.missing,
      fallback: r.fallback,
    });
  }
  function approved(p, k) {
    return (
      typeof p.reviews[k] === "string" && p.reviews[k] === frameSignature(p, k)
    );
  }
  function approve(p, k) {
    if (!validKey(k)) throw Error("잘못된 프레임");
    let [direction, action, f] = k.split("/"),
      r = render(p, { direction, action, frame: +f });
    const other = render(p, {
      direction: direction === "se" ? "sw" : "ne",
      action,
      frame: +f,
    });
    if (r.missing.length || r.clipped || other.clipped)
      throw Error("누락 파츠 또는 정방향/반전 프레임 이탈을 수정해 주세요.");
    if (r.fallback.length)
      throw Error("자동 재사용 초안을 실제 프레임으로 복제/완성해 주세요.");
    if (action === "idle" && +f === 0) {
      let bare = Object.fromEntries(
          ORDER.map((s) => [s, BODY.includes(s) ? p.loadout[s] : null]),
        ),
        b = bounds(
          render(p, { direction, action, frame: +f, loadout: bare }).pixels,
        );
      if (!b || b.h < 62 || b.h > 66 || Math.abs(b.bottom - GROUND[1]) > 2)
        throw Error(
          "기본 신체의 높이 62–66px 및 발 기준점(81±2)을 맞춰 주세요.",
        );
    }
    p.reviews[k] = frameSignature(p, k);
  }
  function check(p) {
    let errors = [],
      warnings = [];
    const fail = (msg) => ({
      valid: false,
      errors: [msg],
      warnings,
      approved: 0,
      total: 44,
    });
    if (!p || typeof p !== "object") return fail("프로젝트 구조 누락");
    if (
      p.standard !== STANDARD ||
      p.sourceHash !== SOURCE_HASH ||
      p.schema !== 1
    )
      return fail(
        "C64 마스터/규격 불일치 · C48 프로젝트는 자동 변환하지 않습니다. 원본 48px JSON은 기존 도구에서 열어 주세요.",
      );
    const record = (x) => x && typeof x === "object" && !Array.isArray(x);
    if (
      !Array.isArray(p.assets) ||
      !record(p.loadout) ||
      !record(p.poses) ||
      !record(p.reviews) ||
      typeof p.name !== "string" ||
      p.assets.some((a) => !record(a))
    )
      return fail("프로젝트 구조 누락");
    const ids = new Set();
    for (let a of p.assets) {
      if (
        !a ||
        !a.id ||
        ids.has(a.id) ||
        !SLOTS[a.slot] ||
        !record(a.frames) ||
        typeof a.name !== "string"
      ) {
        errors.push("파츠 구조/ID 위반");
        continue;
      }
      ids.add(a.id);
      if (a.locked && a.lockHash !== assetHash(a))
        errors.push(a.name + " : 잠금 해시 불일치");
      for (let [k, v] of Object.entries(a.frames))
        if (!validKey(k) || !validPacked(v))
          errors.push(a.name + " : 픽셀 또는 프레임 규격 위반 " + k);
    }
    for (let m of masterAssets()) {
      let a = p.assets.find((x) => x.id === m.id);
      if (
        !a ||
        !a.master ||
        !a.locked ||
        a.slot !== m.slot ||
        a.reuse !== m.reuse ||
        JSON.stringify(a.frames) !== JSON.stringify(m.frames)
      )
        errors.push(m.name + " : 원본 변경/누락");
    }
    for (let s of ORDER) {
      let a = p.assets.find((a) => a.id === p.loadout[s]);
      if ((p.loadout[s] && a?.slot !== s) || (BODY.includes(s) && !a))
        errors.push(s + " : 장착 슬롯 불일치");
    }
    for (let [k, bs] of Object.entries(p.poses)) {
      if (!validKey(k) || !record(bs)) {
        errors.push("잘못된 포즈 " + k);
        continue;
      }
      for (let [b, d] of Object.entries(bs))
        if (
          !RIG[b] ||
          !Array.isArray(d) ||
          d.length !== 2 ||
          d.some((x) => !Number.isInteger(x) || Math.abs(x) > POSE_LIMIT)
        )
          errors.push("공통 관절 이동 범위 위반 " + k + "/" + b);
    }
    let count = 0;
    if (!errors.length) for (let k of keys()) if (approved(p, k)) count++;
    if (!errors.length) {
      let bare = Object.fromEntries(
        ORDER.map((s) => [s, BODY.includes(s) ? p.loadout[s] : null]),
      );
      let r = render(p, { loadout: bare }),
        b = bounds(r.pixels);
      if (b && (b.h < 62 || b.h > 66 || Math.abs(b.bottom - GROUND[1]) > 2))
        warnings.push(
          "SE 기본 신체 높이 또는 발 위치가 C64 규격을 벗어났습니다.",
        );
    }
    if (count < 44)
      warnings.push(
        "미승인 원화 " +
          (44 - count) +
          "개 · 승인 완료한 프레임만 제작용 내보내기 지원",
      );
    return {
      valid: !errors.length,
      errors: [...new Set(errors)],
      warnings,
      approved: count,
      total: 44,
    };
  }
  function newAsset(slot, name, id) {
    if (!SLOTS[slot]) throw Error("슬롯");
    return {
      id,
      slot,
      name,
      locked: false,
      master: false,
      reuse: slot === "head" || slot === "helmet",
      frames: {},
    };
  }
  function duplicate(a, id) {
    return {
      ...copy(a),
      id,
      name: a.name + " · 복제",
      master: false,
      locked: false,
      lockHash: undefined,
    };
  }
  function atlas(p, { draft = false, parts = false } = {}) {
    const report = check(p);
    if (!report.valid) throw Error(report.errors.join(" / "));
    let items = [];
    if (parts) {
      for (let a of p.assets)
        for (let k of Object.keys(a.frames))
          if (a.frames[k].length)
            items.push({
              id: a.id,
              slot: a.slot,
              key: k,
              pixels: unpack(a.frames[k]),
              pivot: RIG[SLOTS[a.slot].bone],
              hash: assetHash(a),
            });
    } else
      for (let dir of DIRECTIONS)
        for (let [act, o] of Object.entries(ACTIONS))
          for (let f = 0; f < o.n; f++) {
            let k = key(dir, act, f),
              ok = approved(p, k);
            if (!draft && !ok) continue;
            let r = render(p, { direction: dir, action: act, frame: f });
            if (!r.pixels.some(Boolean)) continue;
            items.push({
              id: dir + "-" + act + "-" + f,
              direction: dir,
              action: act,
              index: f,
              pixels: r.pixels,
              pivot: GROUND,
              rig: r.rig,
              durationMs: o.ms,
              approved: ok,
              missing: r.missing,
              fallback: r.fallback,
            });
          }
    if (!items.length)
      throw Error("내보낼 프레임 없음. SE 첫 프레임 승인 또는 초안 내보내기.");
    let cols = 8,
      w = W * cols,
      h = H * Math.ceil(items.length / cols),
      pixels = Array(w * h).fill(0),
      frames = [];
    items.forEach((a, i) => {
      let x = (i % cols) * W,
        y = Math.floor(i / cols) * H;
      for (let j = 0; j < H; j++)
        for (let k = 0; k < W; k++)
          pixels[(y + j) * w + x + k] = a.pixels[j * W + k];
      let { pixels: _, ...meta } = a;
      frames.push({ ...meta, rect: [x, y, W, H] });
    });
    return {
      w,
      h,
      pixels,
      metadata: {
        standard: STANDARD,
        sourceHash: SOURCE_HASH,
        masterPixelHash: MASTER_PIXEL_HASH,
        masterPngSha256: M.pngSHA256,
        kind: parts
          ? "parts"
          : draft
            ? "draft-character"
            : "approved-character",
        palette: PALETTE,
        frameSize: [W, H],
        characterHeight: HEIGHT,
        ground: GROUND,
        iso: ISO,
        rig: RIG,
        layerOrder: ORDER,
        frames,
        loadout: copy(p.loadout),
        poses: copy(p.poses),
      },
    };
  }
  function colorIndex(rgb) {
    let best = 0,
      dd = Infinity;
    for (let i = 1; i < PALETTE.length; i++) {
      let h = PALETTE[i],
        r = parseInt(h.slice(1, 3), 16),
        g = parseInt(h.slice(3, 5), 16),
        b = parseInt(h.slice(5, 7), 16),
        v =
          2 * (r - rgb[0]) ** 2 + 4 * (g - rgb[1]) ** 2 + 3 * (b - rgb[2]) ** 2;
      if (v < dd) {
        best = i;
        dd = v;
      }
    }
    return best;
  }
  return {
    W,
    H,
    N,
    GROUND,
    HEIGHT,
    STANDARD,
    POSE_LIMIT,
    MASTER_PIXEL_HASH,
    masterRender,
    compareMaster,
    PALETTE,
    ISO,
    RIG,
    SLOTS,
    ORDER,
    BODY,
    GEAR,
    VIEWS,
    DIRECTIONS,
    ACTIONS,
    SOURCE_HASH,
    M,
    SE0,
    blank,
    copy,
    clamp,
    hash,
    packed,
    unpack,
    validPacked,
    key,
    keys,
    canonical,
    mirror,
    validKey,
    partition,
    assetHash,
    initial,
    offset,
    bones,
    draftPose,
    frameSource,
    placement,
    targetPixel,
    sourcePoint,
    render,
    bounds,
    frameSignature,
    approved,
    approve,
    check,
    newAsset,
    duplicate,
    atlas,
    colorIndex,
  };
});
