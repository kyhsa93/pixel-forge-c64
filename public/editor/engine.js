/* Pixel Forge C64 v2 — original master, race-scoped art, deterministic paper doll. */
(function (root, factory) {
  if (typeof module === "object" && module.exports)
    module.exports = factory(
      require("./master-data.js"),
      require("./legacy-core.js"),
    );
  else root.C64 = factory(root.ForgeHuman, root.C64Legacy);
})(typeof globalThis === "object" ? globalThis : this, function (M, L) {
  "use strict";
  const W = 128,
    H = 128,
    N = W * H,
    GROUND = Object.freeze([64, 103]),
    HEIGHT = 64,
    STANDARD = "C64-ISO.3",
    POSE_LIMIT = 24,
    PALETTE = ForgeStandard.palette,
    ISO = L.ISO,
    SLOTS = L.SLOTS,
    ORDER = L.ORDER,
    BODY = L.BODY,
    GEAR = L.GEAR,
    VIEWS = L.VIEWS,
    DIRECTIONS = L.DIRECTIONS,
    ACTIONS = L.ACTIONS,
    SE0 = L.SE0,
    MASTER_PIXEL_HASH = M.pixelHash,
    SOURCE_HASH = M.sourceHash;
  const { copy, hash, key, keys, validKey, canonical, mirror, clamp } = L;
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
  const record = (x) => x && typeof x === "object" && !Array.isArray(x),
    int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b,
    point = (p, a = 0, b = 127) =>
      Array.isArray(p) && p.length === 2 && p.every((v) => int(v, a, b)),
    idOK = (s) =>
      typeof s === "string" &&
      /^[a-zA-Z0-9_-]{1,80}$/.test(s) &&
      !["__proto__", "constructor", "prototype"].includes(s);
  const blank = () => Array(N).fill(0);
  function packed(p) {
    if (p.length !== N) throw Error("128×128 픽셀 필요");
    let a = [];
    for (let i = 0; i < N; i++) if (p[i]) a.push(i, p[i]);
    return a;
  }
  function unpack(a, n = N) {
    let p = Array(n).fill(0);
    if (a) for (let i = 0; i < a.length; i += 2) p[a[i]] = a[i + 1];
    return p;
  }
  function validPacked(a, n = N, mask = false) {
    return (
      Array.isArray(a) &&
      a.length % 2 === 0 &&
      a.every(
        (v, i) =>
          Number.isInteger(v) &&
          (i % 2
            ? v > 0 && v < (mask ? 2 : PALETTE.length)
            : v >= 0 && v < n && (i === 0 || v > a[i - 2])),
      )
    );
  }
  function pad96(p) {
    let out = blank();
    for (let y = 0; y < 96; y++)
      for (let x = 0; x < 96; x++) out[(y + 22) * W + x + 16] = p[y * 96 + x];
    return out;
  }
  const RIG = Object.freeze(
      Object.fromEntries(
        Object.entries(L.RIG).map(([k, p]) => [
          k,
          Object.freeze([p[0] + 16, p[1] + 22]),
        ]),
      ),
    ),
    BONES = Object.keys(RIG),
    MASTER = Object.freeze(pad96(M.pixels)),
    ORIG = Object.fromEntries(
      BODY.map((s) => [s, Object.freeze(pad96(M.parts[s]))]),
    );
  const MATERIALS = Object.freeze({
    mixed: {
      name: "전체 / 복합 재질",
      colors: Array.from({ length: PALETTE.length - 1 }, (_, i) => i + 1),
    },
    ...ForgeStandard.materials,
    skin: {
      name: "피부",
      colors: [4, 10, 18, 21, 26, 33, 34, 35, 37, 38, 39, 40],
    },
    hair: {
      name: "머리카락",
      colors: [
        1, 2, 3, 5, 6, 8, 10, 11, 13, 15, 16, 18, 20, 23, 25, 27, 29, 31, 33,
        35,
      ],
    },
    leather: {
      name: "가죽 / 목재",
      colors: [
        1, 2, 3, 6, 8, 10, 11, 13, 14, 15, 16, 18, 20, 21, 23, 25, 26, 27, 29,
        31, 33, 35,
      ],
    },
    cloth: {
      name: "천",
      colors: [
        2, 5, 7, 9, 12, 14, 17, 19, 21, 22, 24, 26, 28, 29, 30, 32, 34, 36, 37,
        38, 39, 40,
      ],
    },
    metal: {
      name: "금속 (기존 중성색)",
      colors: [2, 3, 5, 7, 12, 14, 19, 24, 28, 30, 32, 36, 40],
    },
    gold: {
      name: "금속 (금빛)",
      colors: [4, 10, 15, 18, 20, 23, 27, 29, 31, 33, 35, 37, 38, 39, 40],
    },
  });
  const DEFAULT_MOTION = {
      idle: { step: 3, diff: 35, offset: 5, slide: 2, contact: "either" },
      walk: { step: 7, diff: 65, offset: 12, slide: 4, contact: "either" },
      run: { step: 10, diff: 80, offset: 18, slide: 6, contact: "either" },
      attack: { step: 15, diff: 85, offset: 24, slide: 6, contact: "off" },
    },
    CONTACT = ["off", "either", "near", "far", "both", "air"];
  const TEMPLATES = {
    back: { target: [], reach: [44, 58] },
    helmet: { target: ["head"], reach: [36, 34] },
    chest: { target: ["torso"], reach: [36, 33] },
    nearGlove: { target: ["nearArm"], reach: [28, 40] },
    farGlove: { target: ["farArm"], reach: [28, 40] },
    nearBoot: { target: ["nearLeg"], reach: [26, 40] },
    farBoot: { target: ["farLeg"], reach: [26, 40] },
    weapon: { target: [], reach: [61, 63] },
    shield: { target: [], reach: [40, 46] },
  };
  const PRESETS = [
    ["human", "인간", 64, 31],
    ["dwarf", "드워프", 48, 36],
    ["elf", "엘프", 70, 29],
    ["gnome", "노움", 36, 24],
    ["orc", "오크", 76, 42],
  ];
  function newProfile(id, name, height, width) {
    if (!idOK(id) || !int(height, 24, 96) || !int(width, 12, 88))
      throw Error("신장 24~96px, 폭 12~88px 및 유효한 ID 필요");
    const rig = Object.fromEntries(
      BONES.map((b) => [
        b,
        [
          clamp(
            Math.round(GROUND[0] + ((RIG[b][0] - GROUND[0]) * width) / 31),
            0,
            127,
          ),
          clamp(
            Math.round(GROUND[1] + ((RIG[b][1] - GROUND[1]) * height) / 64),
            0,
            127,
          ),
        ],
      ]),
    );
    const frame = Math.max(
      96,
      Math.min(128, Math.ceil((height + 32) / 16) * 16),
    );
    let guide = {
      headW: Math.max(8, Math.round((31 * width) / 31)),
      headH: Math.max(8, Math.round((26 * height) / 64)),
      eyeY: GROUND[1] - Math.round((43 * height) / 64),
      shoulderY: rig.nearArm[1],
      hipY: rig.nearLeg[1],
      tol: 3,
    };
    return {
      id,
      name,
      height,
      width,
      tolH: 2,
      tolW: 4,
      frame,
      locked: id === "human",
      guide: { se: guide, nw: copy(guide) },
      rig: { se: rig, nw: copy(rig) },
      order: { se: [...ORDER], nw: [...ORDER] },
      feet: {
        se: { near: GROUND[1], far: GROUND[1] - Math.round((4 * height) / 64) },
        nw: { near: GROUND[1], far: GROUND[1] - Math.round((4 * height) / 64) },
      },
      motion: copy(DEFAULT_MOTION),
      strictMotion: false,
      strictGear: false,
      strictMaterials: false,
    };
  }
  const HUMAN = newProfile("human", "인간", 64, 31);
  HUMAN.frame = 96; // preserve exact C64 v1 engine crop by default
  const STAMP = hash({
    standard: STANDARD,
    source: SOURCE_HASH,
    ground: GROUND,
    workspace: [W, H],
    human: HUMAN,
    palette: PALETTE,
    material: MATERIALS,
    style: ForgeStandard.rules,
  });
  function profile(p) {
    return p.profiles[p.activeRace];
  }
  function emptyState() {
    return {
      loadout: Object.fromEntries(ORDER.map((s) => [s, null])),
      poses: {},
      reviews: {},
      contacts: {},
      baselines: {},
      references: {},
    };
  }
  function view(p, id = p.activeRace) {
    if (id === p.activeRace) return p;
    if (!p.profiles[id] || !p.characters[id]) throw Error("종족 없음");
    return { ...p, ...p.characters[id], activeRace: id };
  }
  function switchRace(p, id) {
    if (!p.profiles[id]) throw Error("종족 없음");
    if (id === p.activeRace) return;
    p.characters[p.activeRace] = {
      loadout: p.loadout,
      poses: p.poses,
      reviews: p.reviews,
      contacts: p.contacts,
      baselines: p.baselines,
      references: p.references,
    };
    const state = p.characters[id] || emptyState();
    delete p.characters[id];
    Object.assign(p, state, { activeRace: id });
  }
  function addRace(p, id, name, h, w) {
    if (p.profiles[id]) throw Error("종족 ID 중복");
    p.profiles[id] = newProfile(id, name, h, w);
    p.characters[id] = emptyState();
    return p.profiles[id];
  }
  function gearSettings(pr, slot) {
    const t = TEMPLATES[slot];
    return {
      design: "",
      anchor: {
        se: [...pr.rig.se[SLOTS[slot].bone]],
        nw: [...pr.rig.nw[SLOTS[slot].bone]],
      },
      reach: [...t.reach],
      mode: "none",
      targets: [...t.target],
      masks: {},
    };
  }
  function newAsset(slot, name, id, p) {
    if (!SLOTS[slot] || !idOK(id)) throw Error("파츠 ID/슬롯 오류");
    let rid = p?.activeRace || "human";
    return {
      id,
      slot,
      name,
      raceId: rid,
      locked: false,
      master: false,
      reuse: slot === "head" || slot === "helmet",
      material: "mixed",
      frames: {},
      ...(GEAR.includes(slot)
        ? { gear: gearSettings(p ? profile(p) : HUMAN, slot) }
        : {}),
    };
  }
  function assetHash(a) {
    return hash({
      slot: a.slot,
      raceId: a.raceId,
      reuse: !!a.reuse,
      material: a.material,
      frames: a.frames,
      gear: a.gear || null,
    });
  }
  function masterAssets() {
    return BODY.map((slot) => {
      let a = {
        ...newAsset(
          slot,
          "C64 인간 마스터 · " + SLOTS[slot].name,
          "c-master-" + slot,
        ),
        locked: true,
        master: true,
        frames: { [SE0]: packed(ORIG[slot]) },
      };
      a.lockHash = assetHash(a);
      return a;
    });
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
  function initial() {
    let p = {
      standard: STANDARD,
      schema: 3,
      sourceHash: SOURCE_HASH,
      standardHash: STAMP,
      name: "Original C · Multi-race",
      profiles: {},
      characters: {},
      activeRace: "human",
      assets: masterAssets(),
      ...emptyState(),
      versions: [],
      worldAssets: [],
    };
    for (let [id, n, h, w] of PRESETS) {
      p.profiles[id] = newProfile(id, n, h, w);
      if (id !== "human") p.characters[id] = emptyState();
    }
    for (let s of BODY) p.loadout[s] = "c-master-" + s;
    for (let s of GEAR) {
      let a = newAsset(s, SLOTS[s].name + " · 빈 파츠", "c-draft-" + s, p);
      a.frames[SE0] = [];
      p.assets.push(a);
    }
    return p;
  }
  function migrate(old) {
    if (old?.standard === STANDARD && old.sourceHash === SOURCE_HASH)
      return old;
    if (
      old?.standard === STANDARD &&
      old.sourceHash === L.SOURCE_HASH &&
      old.standardHash === "accaa6f8"
    ) {
      const q = copy(old);
      q.sourceHash = SOURCE_HASH;
      q.standardHash = STAMP;
      for (const a of masterAssets()) {
        const n = q.assets.findIndex((v) => v.id === a.id);
        if (
          n < 0 ||
          !q.assets[n].locked ||
          !q.assets[n].master ||
          JSON.stringify(q.assets[n].frames) !==
            JSON.stringify({ [SE0]: packed(pad96(C64Master.parts[a.slot])) })
        )
          throw Error("이전 잠금 원본 손상");
        q.assets[n] = a;
      }
      q.versions = (old.versions || []).map((v) => {
        if (hash(v.data) !== v.hash) throw Error("버전 데이터 손상");
        const data = migrate({ ...v.data, versions: [] });
        delete data.versions;
        return { ...v, data, hash: hash(data) };
      });
      if (typeof ForgeLibrary !== "undefined" && C64.check(q).valid)
        return ForgeLibrary.refreshStarter(q, ForgeLibrary.project());
      return q;
    }
    if (
      old?.standard === "C64-ISO.2" &&
      old.schema === 2 &&
      old.standardHash === "605ebfd6" &&
      old.sourceHash === L.SOURCE_HASH
    ) {
      const q = copy(old);
      q.schema = 3;
      q.standard = STANDARD;
      q.standardHash = "accaa6f8";
      for (const rig of [q, ...Object.values(q.characters)]) rig.reviews = {};
      q.versions = (old.versions || []).map((v) => {
        if (hash(v.data) !== v.hash) throw Error("버전 데이터 손상");
        let data = migrate({ ...v.data, versions: [] });
        delete data.versions;
        return { ...v, data, hash: hash(data) };
      });
      return migrate(q);
    }
    let v = L.check(old);
    if (!v.valid)
      throw Error(
        "C64 v1 프로젝트만 무손실 패딩 이관 가능. " + v.errors.join(" / "),
      );
    let p = initial();
    p.name = old.name;
    p.assets = old.assets.map((a) => {
      let b = {
        ...newAsset(a.slot, a.name, a.id, p),
        reuse: a.reuse,
        master: a.master,
        locked: a.locked,
        frames: Object.fromEntries(
          Object.entries(a.frames).map(([k, pa]) => [
            k,
            packed(pad96(L.unpack(pa))),
          ]),
        ),
      };
      if (b.locked) b.lockHash = assetHash(b);
      return b;
    });
    p.assets = [...masterAssets(), ...p.assets.filter((a) => !a.master)];
    p.loadout = copy(old.loadout);
    p.poses = copy(old.poses);
    p.reviews = {};
    return p;
  }
  function partition() {
    return Object.fromEntries(BODY.map((s) => [s, [...ORIG[s]]]));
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
  function masterRender(direction = "se") {
    let pixels = blank();
    if (canonical(direction) !== "se")
      return { w: W, h: H, pixels, available: false };
    for (let i = 0; i < N; i++)
      if (MASTER[i]) {
        let j = targetPixel(i, [0, 0], mirror(direction));
        if (j >= 0) pixels[j] = MASTER[i];
      }
    return { w: W, h: H, pixels, available: true };
  }
  function offset(p, k, bone) {
    let pose = p.poses[k] || {},
      own = pose[bone] || [0, 0],
      root = pose.torso || [0, 0];
    if (bone === "torso") return [...root];
    let parent =
        bone === "mainHand" ? "nearArm" : bone === "offHand" ? "farArm" : null,
      par = parent ? pose[parent] || [0, 0] : [0, 0];
    return [own[0] + root[0] + par[0], own[1] + root[1] + par[1]];
  }
  function bones(p, dir, act, frame) {
    let k = key(dir, act, frame),
      r = profile(p).rig[canonical(dir)];
    return Object.fromEntries(
      BONES.map((b) => {
        let d = offset(p, k, b),
          x = r[b][0] + d[0],
          y = r[b][1] + d[1];
        return [b, [mirror(dir) ? 2 * GROUND[0] - x : x, y]];
      }),
    );
  }
  function draftPose(act, i, p) {
    let h = p ? profile(p).height : 64;
    return Object.fromEntries(
      Object.entries(L.draftPose(act, i)).map(([b, d]) => [
        b,
        d.map((v) => Math.round((v * h) / 64)),
      ]),
    );
  }
  function frameSource(a, k) {
    if (!a) return { pixels: blank(), source: null, exact: false };
    let base = k.split("/")[0] + "/idle/0";
    if (Object.hasOwn(a.frames, k))
      return { pixels: unpack(a.frames[k]), source: k, exact: true };
    if (Object.hasOwn(a.frames, base))
      return { pixels: unpack(a.frames[base]), source: base, exact: !!a.reuse };
    return { pixels: blank(), source: null, exact: false };
  }
  function maskSource(a, k) {
    let m = a?.gear?.masks || {};
    let base = k.split("/")[0] + "/idle/0";
    return unpack(m[k] ?? m[base] ?? []);
  }
  function placement(p, a, dir, act, frame) {
    let k = key(dir, act, frame),
      d = offset(p, k, SLOTS[a.slot].bone);
    if (a.gear) {
      const v = canonical(dir),
        r = profile(p).rig[v][SLOTS[a.slot].bone],
        g = a.gear.anchor[v];
      d = [d[0] + r[0] - g[0], d[1] + r[1] - g[1]];
    }
    return { source: frameSource(a, k), d, k, flip: mirror(dir) };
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
  function frameRect(pr) {
    let s = pr.frame,
      y = Math.max(0, GROUND[1] - (s - 15));
    return {
      x: GROUND[0] - s / 2,
      y,
      w: s,
      h: s,
      pivot: [s / 2, GROUND[1] - y],
    };
  }
  function crop(p, pr) {
    let r = frameRect(pr),
      pixels = [];
    for (let y = 0; y < r.h; y++)
      for (let x = 0; x < r.w; x++)
        pixels.push(p[(y + r.y) * W + x + r.x] || 0);
    return { w: r.w, h: r.h, pixels, pivot: r.pivot };
  }
  function fitsCrop(b, pr) {
    if (!b) return true;
    let r = frameRect(pr);
    return (
      b.x >= r.x && b.y >= r.y && b.x + b.w <= r.x + r.w && b.bottom < r.y + r.h
    );
  }
  function render(
    p,
    {
      direction = "se",
      action = "idle",
      frame = 0,
      loadout = p.loadout,
      only = null,
      unmasked = false,
    } = {},
  ) {
    let out = blank(),
      layers = [],
      missing = [],
      fallback = [],
      clipped = 0,
      masked = 0,
      maskClipped = 0,
      k = key(direction, action, frame),
      assets = new Map(p.assets.map((a) => [a.id, a])),
      maps = {},
      hidden = {},
      poses = {},
      gearWarnings = [];
    const pr = profile(p),
      order = pr.order[canonical(direction)];
    for (let s of order) {
      let a = assets.get(loadout[s]);
      if (!a || a.raceId !== p.activeRace) {
        if ((BODY.includes(s) || loadout[s]) && (!only || only === s))
          missing.push(s);
        continue;
      }
      if (only && s !== only) continue;
      const pl = placement(p, a, direction, action, frame);
      poses[s] = { a, pl };
      if (!pl.source.source || !pl.source.pixels.some(Boolean)) missing.push(s);
      else if (!pl.source.exact) fallback.push(s);
      if (a.gear && pl.source.pixels.some(Boolean)) {
        const g = a.gear,
          anchor = g.anchor[canonical(direction)],
          span = g.reach;
        let outOfReach = 0,
          minDist = Infinity;
        for (let i = 0; i < N; i++)
          if (pl.source.pixels[i]) {
            const dx = Math.abs((i % W) - anchor[0]),
              dy = Math.abs(((i / W) | 0) - anchor[1]);
            if (dx > span[0] || dy > span[1]) outOfReach++;
            minDist = Math.min(minDist, dx + dy);
          }
        if (outOfReach)
          gearWarnings.push(a.name + " : 허용 영역 밖 " + outOfReach + "px");
        if (["weapon", "shield"].includes(s) && minDist > 3)
          gearWarnings.push(
            a.name + " : 손 장착점과 원화 간격 " + minDist + "px",
          );
        if (!unmasked && g.mode !== "none" && g.targets.length) {
          if (g.mode === "full") {
            for (let t of g.targets) hidden[t] = true;
          } else {
            let mask =
              g.mode === "opaque" ? pl.source.pixels : maskSource(a, k);
            if (g.mode === "mask" && !mask.some(Boolean))
              gearWarnings.push(a.name + " : 현재 마스크 없음");
            let base = k.split("/")[0] + "/idle/0";
            if (
              g.mode === "mask" &&
              !Object.hasOwn(g.masks, k) &&
              Object.hasOwn(g.masks, base) &&
              !a.reuse
            )
              gearWarnings.push(a.name + " : 마스크 재사용 초안");
            let m = blank();
            for (let i = 0; i < N; i++)
              if (mask[i]) {
                let j = targetPixel(i, pl.d, pl.flip);
                if (j < 0) maskClipped++;
                else m[j] = 1;
              }
            for (let t of g.targets) {
              maps[t] ??= blank();
              for (let j = 0; j < N; j++) if (m[j]) maps[t][j] = 1;
            }
          }
        }
      }
    }
    for (let s of order) {
      if (!poses[s]) continue;
      const { a, pl } = poses[s];
      let n = 0;
      for (let i = 0; i < N; i++)
        if (pl.source.pixels[i]) {
          let j = targetPixel(i, pl.d, pl.flip);
          if (j < 0) clipped++;
          else if (hidden[s] || maps[s]?.[j]) masked++;
          else {
            out[j] = pl.source.pixels[i];
            n++;
          }
        }
      layers.push({
        slot: s,
        id: a.id,
        pixelCount: n,
        bone: SLOTS[s].bone,
        offset: pl.d,
      });
    }
    const b = bounds(out);
    return {
      w: W,
      h: H,
      pixels: out,
      clipped,
      cropClipped: !fitsCrop(b, pr),
      maskClipped,
      masked,
      layers,
      missing,
      fallback,
      gearWarnings,
      rig: bones(p, direction, action, frame),
      key: k,
    };
  }
  function bareLoadout(p) {
    return Object.fromEntries(
      ORDER.map((s) => [s, BODY.includes(s) ? p.loadout[s] : null]),
    );
  }
  function referenceRender(p, direction = "se") {
    if (p.activeRace === "human" && canonical(direction) === "se")
      return masterRender(direction);
    let ref = p.references[canonical(direction)],
      pixels = blank();
    if (!ref) return { w: W, h: H, pixels, available: false };
    let source = unpack(ref.pixels);
    for (let i = 0; i < N; i++)
      if (source[i]) {
        let j = targetPixel(i, [0, 0], mirror(direction));
        if (j >= 0) pixels[j] = source[i];
      }
    return { w: W, h: H, pixels, available: true };
  }
  function captureReference(p, direction) {
    let d = canonical(direction),
      k = key(d, "idle", 0);
    if (p.activeRace === "human" && d === "se")
      throw Error("인간 SE 원본은 변경할 수 없습니다.");
    if (GEAR.some((s) => p.loadout[s]))
      throw Error("신체 기준을 저장하려면 장비를 해제하세요.");
    if (!approved(p, k)) throw Error("현재 종족의 기본 대기 1번을 승인하세요.");
    let pixels = packed(
      render(p, { direction: d, action: "idle", frame: 0 }).pixels,
    );
    p.references[d] = { pixels, hash: hash(pixels) };
  }
  function compareMaster(p, direction = "se") {
    let reference = referenceRender(p, direction);
    if (!reference.available) return null;
    let r = render(p, {
        direction,
        action: "idle",
        frame: 0,
        loadout: bareLoadout(p),
      }),
      changed = 0;
    for (let i = 0; i < N; i++)
      if (r.pixels[i] !== reference.pixels[i]) changed++;
    return { changed, exact: changed === 0, reference: hash(reference.pixels) };
  }
  function frameDiff(a, b) {
    let union = 0,
      changed = 0;
    for (let i = 0; i < N; i++) {
      if (a[i] || b[i]) union++;
      if (a[i] !== b[i]) changed++;
    }
    return {
      changed,
      union,
      percent: union ? Math.round((100 * changed) / union) : 0,
    };
  }
  function frameSignature(p, k) {
    let [direction, action, f] = k.split("/");
    let r = render(p, { direction, action, frame: +f });
    return hash({
      standard: STAMP,
      source: SOURCE_HASH,
      profile: profile(p),
      pixels: r.pixels,
      rig: r.rig,
      loadout: p.loadout,
      assets: ORDER.map((s) => {
        let a = p.assets.find((a) => a.id === p.loadout[s]);
        if (!a) return [s, null];
        let fs = frameSource(a, k),
          g = a.gear;
        return [
          s,
          hash({
            source: fs.source,
            exact: fs.exact,
            pixels: fs.pixels,
            material: a.material,
            gear: g
              ? {
                  anchor: g.anchor,
                  reach: g.reach,
                  mode: g.mode,
                  targets: g.targets,
                  mask: maskSource(a, k),
                }
              : null,
          }),
        ];
      }),
      missing: r.missing,
      fallback: r.fallback,
      contact: p.contacts[k] || null,
    });
  }
  function approved(p, k) {
    return (
      typeof p.reviews[k] === "string" &&
      p.reviews[k] === frameSignature(p, k) &&
      frameReview(p, k).ok
    );
  }
  function frameReview(p, k) {
    let [direction, action, f] = k.split("/"),
      frame = +f,
      pr = profile(p),
      r = render(p, { direction, action, frame }),
      other = render(p, {
        direction: direction === "se" ? "sw" : "ne",
        action,
        frame,
      }),
      errors = [],
      warnings = [],
      motion = [],
      metrics = {};
    (pr.strictGear ? errors : warnings).push(...r.gearWarnings);
    if (r.missing.length) errors.push("누락 파츠: " + r.missing.join(", "));
    if (r.fallback.length) errors.push("재사용 초안: " + r.fallback.join(", "));
    if (r.clipped || other.clipped || r.maskClipped || other.maskClipped)
      errors.push("작업 프레임 경계 이탈");
    if (r.cropClipped || other.cropClipped)
      errors.push("종족 출력 프레임 경계 이탈 · 프레임 크기를 늘려 주세요.");
    if (action === "idle" && frame === 0) {
      let b = bounds(
        render(p, { direction, action, frame, loadout: bareLoadout(p) }).pixels,
      );
      if (
        !b ||
        Math.abs(b.h - pr.height) > pr.tolH ||
        Math.abs(b.w - pr.width) > pr.tolW ||
        Math.abs(b.bottom - GROUND[1]) > 2
      )
        errors.push(
          "종족 기준 신체/발 위치 불일치 (목표 " +
            pr.width +
            "×" +
            pr.height +
            "px, 허용 ±" +
            pr.tolW +
            "/" +
            pr.tolH +
            ")",
        );
      metrics.body = b;
      let hb = bounds(
          render(p, {
            direction,
            action,
            frame,
            only: "head",
            loadout: bareLoadout(p),
            unmasked: true,
          }).pixels,
        ),
        g = pr.guide[direction];
      metrics.head = hb;
      if (
        hb &&
        (Math.abs(hb.w - g.headW) > g.tol || Math.abs(hb.h - g.headH) > g.tol)
      )
        warnings.push(
          "머리 실루엣 기준 " +
            g.headW +
            "×" +
            g.headH +
            "px 대비 차이 · 시각 검수",
        );
    }
    const rule = pr.motion[action],
      pose = p.poses[k] || {};
    for (let [b, d] of Object.entries(pose))
      if (d.some((v) => Math.abs(v) > rule.offset))
        motion.push(b + " 포즈 오프셋 제한 초과");
    let prev =
      frame > 0
        ? frame - 1
        : action === "walk" || action === "run"
          ? ACTIONS[action].n - 1
          : null;
    if (prev !== null) {
      let q = render(p, { direction, action, frame: prev });
      if (!q.missing.length && !r.missing.length) {
        let d = frameDiff(q.pixels, r.pixels);
        metrics.diff = d.percent;
        if (d.percent > rule.diff)
          motion.push(
            "이전 프레임 픽셀 변화 " + d.percent + "% > " + rule.diff + "%",
          );
        let max = Math.max(
          ...BONES.map((b) =>
            Math.max(...r.rig[b].map((x, i) => Math.abs(x - q.rig[b][i]))),
          ),
        );
        metrics.step = max;
        if (max > rule.step)
          motion.push("본 프레임 이동 " + max + "px > " + rule.step + "px");
      }
    }
    let contact = p.contacts[k] || rule.contact;
    let foot = {},
      feetShape = {};
    function footShape(side, f) {
      let px = render(p, {
          direction,
          action,
          frame: f,
          only: side + "Leg",
          loadout: bareLoadout(p),
          unmasked: true,
        }).pixels,
        b = bounds(px);
      if (!b) return null;
      let xs = [];
      for (let i = 0; i < N; i++)
        if (px[i] && ((i / W) | 0) >= b.bottom - 1) xs.push(i % W);
      return {
        bottom: b.bottom,
        x: xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0,
        contact: Math.abs(b.bottom - pr.feet[direction][side]) <= 2,
      };
    }
    for (let side of ["near", "far"]) {
      let b = footShape(side, frame);
      feetShape[side] = b;
      foot[side] = !!b?.contact;
    }
    metrics.contact = { expected: contact, ...foot };
    if (contact !== "off" && !r.missing.length) {
      let ok =
        contact === "either"
          ? foot.near || foot.far
          : contact === "both"
            ? foot.near && foot.far
            : contact === "air"
              ? !foot.near && !foot.far
              : foot[contact];
      if (!ok) motion.push("발 접지 조건 불일치: " + contact);
      if (prev !== null) {
        let drifts = [];
        for (let side of ["near", "far"]) {
          let q = footShape(side, prev),
            b = feetShape[side];
          if (q?.contact && b?.contact) {
            let drift = Math.round(Math.abs(q.x - b.x) * 10) / 10;
            drifts.push(drift);
            if (drift > rule.slide)
              motion.push(
                side +
                  " 접지 발 수평 변화 " +
                  drift +
                  "px > " +
                  rule.slide +
                  "px",
              );
          }
        }
        metrics.slide = drifts.length ? Math.max(...drifts) : null;
      }
    }
    for (let a of p.assets.filter(
      (a) => ORDER.some((s) => p.loadout[s] === a.id) && a.material !== "mixed",
    )) {
      let allowed = new Set(MATERIALS[a.material].colors),
        pix = frameSource(a, k).pixels,
        n = pix.filter((v) => v && !allowed.has(v)).length;
      if (n)
        (pr.strictMaterials ? errors : warnings).push(
          a.name + " : 재질 팔레트 밖 " + n + "px",
        );
    }
    if (pr.strictMotion) errors.push(...motion);
    else warnings.push(...motion);
    if (!r.missing.length) {
      const test = ForgeStandard.inspect(r.pixels, W, PALETTE);
      metrics.style = test.metrics;
      errors.push(...test.errors);
      warnings.push(...test.warnings);
      const reverse = render(p, {
        direction: direction === "se" ? "nw" : "se",
        action,
        frame,
      });
      if (
        !reverse.missing.length &&
        frameDiff(r.pixels, reverse.pixels).changed === 0
      )
        errors.push("SE와 NW 원화 중복 · 뒷모습을 구분하세요");
      if (action !== "idle" && frame > 0 && metrics.diff === 0)
        errors.push("동작 변화 없음 · 직전 프레임과 동일");
      if (
        action === "idle" &&
        frame === ACTIONS.idle.n - 1 &&
        Array.from({ length: frame }, (_, f) =>
          render(p, { direction, action, frame: f }),
        ).every(
          (x) =>
            !x.missing.length &&
            !x.fallback.length &&
            frameDiff(x.pixels, r.pixels).changed === 0,
        )
      )
        errors.push("대기 동작 전체가 동일합니다");
    }
    return {
      errors: [...new Set(errors)],
      warnings: [...new Set(warnings)],
      metrics,
      ok: errors.length === 0,
      render: r,
    };
  }
  function approve(p, k) {
    if (!validKey(k)) throw Error("잘못된 프레임");
    let r = frameReview(p, k);
    if (!r.ok) throw Error(r.errors.join(" / "));
    p.reviews[k] = frameSignature(p, k);
  }
  function baselineKey(p, k) {
    return k + "|" + hash(p.loadout);
  }
  function regressions(p) {
    let changed = [],
      matching = [],
      unmatched = [],
      details = [];
    for (let [id, b] of Object.entries(p.baselines)) {
      if (id !== baselineKey(p, b.key)) {
        unmatched.push(id);
        continue;
      }
      if (b.hash === frameSignature(p, b.key)) matching.push(b.key);
      else {
        changed.push(b.key);
        let [direction, action, f] = b.key.split("/"),
          r = render(p, { direction, action, frame: +f }),
          d = frameDiff(unpack(b.pixels), r.pixels);
        details.push({
          key: b.key,
          changedPixels: d.changed,
          percent: d.percent,
          rigChanged: hash(b.rig) !== hash(r.rig),
        });
      }
    }
    return { changed, matching, unmatched, details };
  }
  function captureBaseline(p, k) {
    if (!approved(p, k)) throw Error("프레임을 먼저 승인해 주세요.");
    let [direction, action, f] = k.split("/"),
      r = render(p, { direction, action, frame: +f }),
      pixels = packed(r.pixels);
    p.baselines[baselineKey(p, k)] = {
      key: k,
      hash: frameSignature(p, k),
      at: new Date().toISOString(),
      loadout: copy(p.loadout),
      pixels,
      pixelHash: hash(pixels),
      rig: copy(r.rig),
    };
  }
  function removeBaseline(p, k) {
    delete p.baselines[baselineKey(p, k)];
  }
  function snapshot(p, name) {
    if (!name?.trim()) throw Error("버전 이름 필요");
    let data = copy(p);
    delete data.versions;
    let v = {
      id:
        Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8),
      name: name.trim(),
      at: new Date().toISOString(),
      hash: hash(data),
      data,
    };
    p.versions.push(v);
    if (p.versions.length > 10) p.versions.shift();
    return v;
  }
  function restoreVersion(p, id) {
    let v = p.versions.find((x) => x.id === id);
    if (!v || hash(v.data) !== v.hash) throw Error("버전 데이터 손상");
    let all = copy(p.versions),
      q = copy(v.data);
    q.versions = all;
    let r = check(q);
    if (!r.valid) throw Error(r.errors.join(" / "));
    return q;
  }
  function familyLoadout(p, id, design) {
    let q = view(p, id),
      loadout = bareLoadout(q);
    if (!design) return q.loadout;
    for (let s of GEAR) {
      let a = p.assets.find(
        (a) => a.raceId === id && a.slot === s && a.gear?.design === design,
      );
      if (a) loadout[s] = a.id;
    }
    return loadout;
  }
  const WORLD = { tile: [64, 32], prop: [128, 128], building: [256, 256] };
  function worldCheck(a) {
    let errors = [],
      warnings = [];
    if (!a || !Object.hasOwn(WORLD, a.kind))
      return { errors: ["지형 유형 오류"], warnings, ok: false };
    let [w, h] = WORLD[a.kind];
    if (
      !idOK(a.id) ||
      typeof a.name !== "string" ||
      !point(a.pivot, 0, Math.max(w, h) - 1) ||
      a.pivot[0] >= w ||
      a.pivot[1] >= h ||
      !Array.isArray(a.footprint) ||
      a.footprint.length !== 2 ||
      !a.footprint.every((v) => int(v, 1, 8)) ||
      !validPacked(a.pixels, w * h)
    )
      errors.push("지형 규격/픽셀/피벗 오류");
    if (a.kind === "tile" && a.footprint?.join() !== "1,1")
      errors.push("기본 타일의 점유 영역은 1×1");
    if (!errors.length) {
      let pix = unpack(a.pixels, w * h);
      if (!pix.some(Boolean)) errors.push("빈 이미지");
      if (new Set(pix.filter(Boolean)).size < 3)
        errors.push("환경 명암 3단계 미만");
      if (a.kind === "tile") {
        let out = 0;
        for (let i = 0; i < pix.length; i++)
          if (
            pix[i] &&
            Math.abs((i % w) + 0.5 - w / 2) / (w / 2) +
              Math.abs(((i / w) | 0) + 0.5 - h / 2) / (h / 2) >
              1.06
          )
            out++;
        if (out) errors.push("2:1 마름모 외부 " + out + "px · 투영 확인");
      }
      if (a.kind !== "tile") {
        if (a.pivot[1] < Math.floor(h / 2))
          warnings.push("발/바닥 피벗 위치를 확인해 주세요.");
        if (
          (a.footprint[0] + a.footprint[1]) * 32 > w ||
          (a.footprint[0] + a.footprint[1]) * 16 > h
        )
          warnings.push(
            "점유 타일 투영 폭/높이가 프레임을 초과 · 실제 게임 배치 검토",
          );
      }
    }
    return { errors, warnings, ok: errors.length === 0 };
  }
  function worldExport(a) {
    let v = worldCheck(a);
    if (!v.ok) throw Error(v.errors.join(" / "));
    let [w, h] = WORLD[a.kind];
    return {
      w,
      h,
      pixels: unpack(a.pixels, w * h),
      metadata: {
        standard: STANDARD,
        kind: a.kind,
        name: a.name,
        id: a.id,
        frameSize: [w, h],
        pivot: a.pivot,
        footprint: a.footprint,
        iso: ISO,
        palette: PALETTE,
        hash: hash(a.pixels),
        warnings: v.warnings,
      },
    };
  }
  function validProfile(pr, id) {
    if (
      !record(pr) ||
      pr.id !== id ||
      typeof pr.name !== "string" ||
      !int(pr.height, 24, 96) ||
      !int(pr.width, 12, 88) ||
      !int(pr.tolH, 0, 12) ||
      !int(pr.tolW, 0, 16) ||
      ![96, 112, 128].includes(pr.frame) ||
      typeof pr.strictMotion !== "boolean" ||
      typeof pr.strictGear !== "boolean" ||
      typeof pr.strictMaterials !== "boolean" ||
      !record(pr.guide) ||
      !record(pr.rig) ||
      !record(pr.feet) ||
      !record(pr.order) ||
      !record(pr.motion)
    )
      return false;
    if (id === "human") {
      let h = copy(pr);
      h.frame = HUMAN.frame;
      h.order = HUMAN.order;
      h.motion = HUMAN.motion;
      h.strictMotion = HUMAN.strictMotion;
      h.feet = HUMAN.feet;
      h.rig.nw = HUMAN.rig.nw;
      h.guide.nw = HUMAN.guide.nw;
      h.strictGear = HUMAN.strictGear;
      h.strictMaterials = HUMAN.strictMaterials;
      if (hash(h) !== hash(HUMAN)) return false;
    }
    for (let v of VIEWS) {
      let g = pr.guide[v];
      if (
        !record(g) ||
        !int(g.headW, 4, 96) ||
        !int(g.headH, 4, 96) ||
        !int(g.eyeY, 0, 127) ||
        !int(g.shoulderY, 0, 127) ||
        !int(g.hipY, 0, 127) ||
        !int(g.tol, 0, 16)
      )
        return false;
      if (
        !record(pr.rig[v]) ||
        !BONES.every((b) => point(pr.rig[v][b])) ||
        !Array.isArray(pr.order[v]) ||
        pr.order[v].length !== ORDER.length ||
        new Set(pr.order[v]).size !== ORDER.length ||
        !ORDER.every((s) => pr.order[v].includes(s)) ||
        !record(pr.feet[v]) ||
        !["near", "far"].every((x) => int(pr.feet[v][x], 0, 127))
      )
        return false;
    }
    return Object.keys(ACTIONS).every((a) => {
      let r = pr.motion[a];
      return (
        record(r) &&
        int(r.step, 1, 48) &&
        int(r.diff, 0, 100) &&
        int(r.offset, 0, POSE_LIMIT) &&
        int(r.slide, 0, 48) &&
        CONTACT.includes(r.contact)
      );
    });
  }
  function validGear(g, slot) {
    return (
      record(g) &&
      typeof g.design === "string" &&
      g.design.length <= 100 &&
      record(g.anchor) &&
      VIEWS.every((v) => point(g.anchor[v])) &&
      point(g.reach, 1, 127) &&
      ["none", "opaque", "mask", "full"].includes(g.mode) &&
      Array.isArray(g.targets) &&
      g.targets.every((s) => BODY.includes(s)) &&
      new Set(g.targets).size === g.targets.length &&
      record(g.masks) &&
      Object.entries(g.masks).every(
        ([k, v]) => validKey(k) && validPacked(v, N, true),
      )
    );
  }
  function check(p) {
    let errors = [],
      warnings = [],
      approvedCount = 0;
    let fail = (m) => ({
      valid: false,
      errors: [m],
      warnings,
      approved: 0,
      total: 44,
    });
    if (
      !p ||
      p.standard !== STANDARD ||
      p.schema !== 3 ||
      p.sourceHash !== SOURCE_HASH ||
      p.standardHash !== STAMP
    )
      return fail(
        "C64 v3 표준 불일치 · v1 JSON은 무손실 이관을 통해 불러오세요.",
      );
    if (
      typeof p.name !== "string" ||
      !record(p.profiles) ||
      !Object.keys(p.profiles).length ||
      !record(p.characters) ||
      !Array.isArray(p.assets) ||
      !Array.isArray(p.versions) ||
      !Array.isArray(p.worldAssets) ||
      !Object.hasOwn(p.profiles, p.activeRace) ||
      Object.hasOwn(p.characters, p.activeRace)
    )
      return fail("프로젝트 구조 오류");
    if (!p.profiles.human) return fail("인간 기준 종족 누락");
    for (let [id, pr] of Object.entries(p.profiles))
      if (!idOK(id) || !validProfile(pr, id))
        errors.push(id + " 종족 프로필 규격 위반");
    let ids = new Set();
    for (let a of p.assets) {
      if (
        !record(a) ||
        !idOK(a.id) ||
        ids.has(a.id) ||
        !SLOTS[a.slot] ||
        !Object.hasOwn(p.profiles, a.raceId) ||
        typeof a.name !== "string" ||
        !record(a.frames) ||
        !Object.hasOwn(MATERIALS, a.material)
      ) {
        errors.push("파츠 구조/ID 오류");
        continue;
      }
      ids.add(a.id);
      if (GEAR.includes(a.slot) ? !validGear(a.gear, a.slot) : !!a.gear)
        errors.push(a.name + " 장비 설정 오류");
      if (a.locked && a.lockHash !== assetHash(a))
        errors.push(a.name + " 잠금 해시 불일치");
      for (let [k, v] of Object.entries(a.frames))
        if (!validKey(k) || !validPacked(v))
          errors.push(a.name + " 픽셀/프레임 규격 위반");
    }
    for (let m of masterAssets()) {
      let a = p.assets.find((a) => a?.id === m.id);
      if (
        !a ||
        !a.master ||
        !a.locked ||
        assetHash(a) !== assetHash(m) ||
        JSON.stringify(a.frames) !== JSON.stringify(m.frames)
      )
        errors.push(m.name + " 원본 변경/누락");
    }
    for (let id of Object.keys(p.characters))
      if (!Object.hasOwn(p.profiles, id)) errors.push("미등록 캐릭터 " + id);
    for (let id of Object.keys(p.profiles)) {
      let q;
      try {
        q = view(p, id);
      } catch (e) {
        errors.push(id + " 조립 데이터 누락");
        continue;
      }
      if (
        !record(q.loadout) ||
        !record(q.poses) ||
        !record(q.reviews) ||
        !record(q.contacts) ||
        !record(q.baselines) ||
        !record(q.references)
      ) {
        errors.push(id + " 조립 구조 오류");
        continue;
      }
      for (let s of ORDER) {
        let a = p.assets.find((a) => a?.id === q.loadout[s]);
        if (q.loadout[s] && (a?.raceId !== id || a?.slot !== s))
          errors.push(id + " " + s + " 장착 불일치");
      }
      for (let [k, ps] of Object.entries(q.poses))
        if (
          !validKey(k) ||
          !record(ps) ||
          Object.entries(ps).some(
            ([b, d]) =>
              !BONES.includes(b) || !point(d, -POSE_LIMIT, POSE_LIMIT),
          )
        )
          errors.push(id + " 포즈 오류 " + k);
      for (let [k, v] of Object.entries(q.contacts))
        if (!validKey(k) || !CONTACT.includes(v))
          errors.push(id + " 접지 설정 오류");
      for (let [k, v] of Object.entries(q.reviews))
        if (!validKey(k) || typeof v !== "string")
          errors.push(id + " 승인 기록 오류");
      for (let [d, v] of Object.entries(q.references))
        if (
          !VIEWS.includes(d) ||
          !record(v) ||
          !validPacked(v.pixels) ||
          hash(v.pixels) !== v.hash ||
          (id === "human" && d === "se")
        )
          errors.push(id + " 종족 reference 오류");
      for (let [k, b] of Object.entries(q.baselines))
        if (
          !record(b) ||
          !validKey(b.key) ||
          typeof b.hash !== "string" ||
          !record(b.loadout) ||
          !validPacked(b.pixels) ||
          hash(b.pixels) !== b.pixelHash ||
          !record(b.rig) ||
          k !== b.key + "|" + hash(b.loadout)
        )
          errors.push(id + " 회귀 기준 오류");
    }
    let worldIds = new Set();
    for (let a of p.worldAssets) {
      if (
        !a ||
        !Object.hasOwn(WORLD, a.kind) ||
        !idOK(a.id) ||
        !validPacked(a.pixels, WORLD[a.kind][0] * WORLD[a.kind][1]) ||
        !Array.isArray(a.pivot) ||
        !Array.isArray(a.footprint) ||
        worldIds.has(a?.id)
      )
        errors.push("지형/오브젝트 데이터 오류 또는 ID 중복");
      worldIds.add(a?.id);
    }
    if (
      p.versions.length > 10 ||
      p.versions.some(
        (v) =>
          !record(v) ||
          !record(v.data) ||
          typeof v.name !== "string" ||
          hash(v.data) !== v.hash,
      )
    )
      errors.push("버전 스냅샷 해시 오류");
    if (!errors.length) {
      for (let k of keys()) if (approved(p, k)) approvedCount++;
      let r = regressions(p);
      if (r.changed.length)
        warnings.push(
          "회귀 변경 " + r.changed.join(", ") + " · 정식 출력 차단",
        );
      let f = frameReview(p, SE0);
      warnings.push(...f.errors, ...f.warnings);
    }
    return {
      valid: !errors.length,
      errors: [...new Set(errors)],
      warnings: [...new Set(warnings)],
      approved: approvedCount,
      total: 44,
    };
  }
  function batchReview(p) {
    let checkResult = check(p);
    if (!checkResult.valid) throw Error(checkResult.errors.join(" / "));
    return {
      standard: STANDARD,
      races: Object.keys(p.profiles).map((id) => {
        let q = view(p, id);
        return {
          id,
          name: profile(q).name,
          profile: copy(profile(q)),
          regressions: regressions(q),
          frames: keys().map((k) => {
            let f = frameReview(q, k);
            return {
              key: k,
              approved: approved(q, k),
              errors: f.errors,
              warnings: f.warnings,
              metrics: f.metrics,
            };
          }),
        };
      }),
    };
  }
  function atlas(p, { draft = false, parts = false } = {}) {
    let v = check(p);
    if (!v.valid) throw Error(v.errors.join(" / "));
    let pr = profile(p),
      items = [],
      size = pr.frame,
      r = frameRect(pr);
    if (parts) {
      size = W;
      for (let a of p.assets.filter((a) => a.raceId === p.activeRace))
        for (let k of Object.keys(a.frames))
          if (a.frames[k].length)
            items.push({
              id: a.id,
              raceId: a.raceId,
              slot: a.slot,
              key: k,
              pixels: unpack(a.frames[k]),
              pivot: a.gear
                ? a.gear.anchor[k.split("/")[0]]
                : pr.rig[k.split("/")[0]][SLOTS[a.slot].bone],
              hash: assetHash(a),
              gear: a.gear ? copy(a.gear) : null,
              material: a.material,
            });
    } else {
      if (!draft && regressions(p).changed.length)
        throw Error("회귀 기준 변경: 승인 후 기준 갱신 또는 제거 필요");
      for (let dir of DIRECTIONS)
        for (let [act, o] of Object.entries(ACTIONS))
          for (let f = 0; f < o.n; f++) {
            let k = key(dir, act, f),
              ok = approved(p, k);
            if (!draft && (!ok || !frameReview(p, k).ok)) continue;
            let res = render(p, { direction: dir, action: act, frame: f });
            if (!res.pixels.some(Boolean)) continue;
            let pp = crop(res.pixels, pr);
            items.push({
              id: dir + "-" + act + "-" + f,
              direction: dir,
              action: act,
              index: f,
              pixels: pp.pixels,
              pivot: pp.pivot,
              rig: Object.fromEntries(
                BONES.map((b) => [
                  b,
                  [res.rig[b][0] - r.x, res.rig[b][1] - r.y],
                ]),
              ),
              durationMs: o.ms,
              approved: ok,
              missing: res.missing,
              fallback: res.fallback,
              cropClipped: res.cropClipped,
            });
          }
    }
    if (!items.length)
      throw Error("내보낼 프레임 없음. 실제 원화 작성 및 승인 필요.");
    let cols = Math.min(8, items.length),
      w = size * cols,
      h = size * Math.ceil(items.length / cols),
      pixels = Array(w * h).fill(0),
      frames = [];
    items.forEach((a, i) => {
      let x = (i % cols) * size,
        y = Math.floor(i / cols) * size;
      for (let j = 0; j < size; j++)
        for (let k = 0; k < size; k++)
          pixels[(y + j) * w + x + k] = a.pixels[j * size + k];
      let { pixels: _, ...m } = a;
      frames.push({ ...m, rect: [x, y, size, size] });
    });
    return {
      w,
      h,
      pixels,
      metadata: {
        standard: STANDARD,
        sourceHash: SOURCE_HASH,
        standardHash: STAMP,
        masterPixelHash: MASTER_PIXEL_HASH,
        masterPngSha256: M.pngSHA256,
        raceId: p.activeRace,
        kind: parts
          ? "parts"
          : draft
            ? "draft-character"
            : "approved-character",
        palette: PALETTE,
        frameSize: [size, size],
        workspace: [W, H],
        characterHeight: pr.height,
        characterWidth: pr.width,
        ground: parts ? GROUND : r.pivot,
        iso: ISO,
        profile: copy(pr),
        rigCoordinates: "workspace unless per-frame crop rig",
        cropOrigin: parts ? [0, 0] : [r.x, r.y],
        frames,
        loadout: copy(p.loadout),
        poses: copy(p.poses),
      },
    };
  }
  return {
    W,
    H,
    N,
    GROUND,
    HEIGHT,
    STANDARD,
    POSE_LIMIT,
    PALETTE,
    ISO,
    RIG,
    BONES,
    SLOTS,
    ORDER,
    BODY,
    GEAR,
    VIEWS,
    DIRECTIONS,
    ACTIONS,
    SE0,
    MASTER_PIXEL_HASH,
    SOURCE_HASH,
    STANDARD_HASH: STAMP,
    M,
    MATERIALS,
    TEMPLATES,
    CONTACT,
    WORLD,
    PRESETS,
    blank,
    copy,
    hash,
    clamp,
    key,
    keys,
    validKey,
    canonical,
    mirror,
    colorIndex,
    packed,
    unpack,
    validPacked,
    pad96,
    partition,
    profile,
    newProfile,
    view,
    switchRace,
    addRace,
    initial,
    migrate,
    newAsset,
    duplicate,
    assetHash,
    masterRender,
    referenceRender,
    captureReference,
    compareMaster,
    offset,
    bones,
    draftPose,
    frameSource,
    maskSource,
    placement,
    targetPixel,
    sourcePoint,
    render,
    bounds,
    frameRect,
    crop,
    frameDiff,
    frameReview,
    frameSignature,
    approved,
    approve,
    check,
    batchReview,
    atlas,
    regressions,
    captureBaseline,
    removeBaseline,
    snapshot,
    restoreVersion,
    familyLoadout,
    worldCheck,
    worldExport,
    bareLoadout,
    gearSettings,
  };
});
