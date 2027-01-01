// Indexed primitives share the same coordinates as the part editor.
globalThis.ForgeLibrary = (() => {
  const C = C64,
    S = ForgeStandard;
  const { copy, packed, unpack, blank } = C;
  function surface(w, h) {
    const px = Array(w * h).fill(0);
    function dot(x, y, c) {
      if (x >= 0 && y >= 0 && x < w && y < h) px[y * w + x] = c;
    }
    function line(x, y, X, Y, c) {
      const n = Math.max(Math.abs(X - x), Math.abs(Y - y), 1);
      for (let i = 0; i <= n; i++)
        dot(
          Math.round(x + ((X - x) * i) / n),
          Math.round(y + ((Y - y) * i) / n),
          c,
        );
    }
    function poly(c, ...v) {
      const ys = v.filter((_, i) => i % 2);
      for (let y = Math.min(...ys); y <= Math.max(...ys); y++) {
        let xs = [];
        for (let i = 0; i < v.length; i += 2) {
          let j = (i + 2) % v.length;
          if (v[i + 1] > y !== v[j + 1] > y)
            xs.push(
              Math.round(
                v[i] + ((y - v[i + 1]) * (v[j] - v[i])) / (v[j + 1] - v[i + 1]),
              ),
            );
        }
        xs.sort((a, b) => a - b);
        for (let i = 0; i < xs.length; i += 2)
          for (let x = xs[i]; x <= xs[i + 1]; x++) dot(x, y, c);
      }
      for (let i = 0; i < v.length; i += 2) {
        let j = (i + 2) % v.length;
        line(v[i], v[i + 1], v[j], v[j + 1], c);
      }
    }
    return { dot, px, line, poly };
  }
  const races = ["human", "dwarf", "elf"];
  // Breakpoints: crown, shoulder, hip, sole. Each region has its own scale.
  const proportions = {
    human: { y: [40, 66, 88, 104], width: [31, 31, 31] },
    dwarf: { y: [56, 78, 93, 104], width: [34, 39, 36] },
    elf: { y: [34, 60, 83, 104], width: [26, 27, 27] },
  };
  const originals = C.partition();
  function interpolate(n, a, b, c, d) {
    return c + ((n - a) * (d - c)) / (b - a);
  }
  function mapBody(id, source) {
    const result = blank(),
      target = proportions[id],
      src = proportions.human.y;
    for (let y = target.y[0]; y < 104; y++) {
      const band = y < target.y[1] ? 0 : y < target.y[2] ? 1 : 2;
      const sy = Math.floor(
        interpolate(
          y + 0.5,
          target.y[band],
          target.y[band + 1],
          src[band],
          src[band + 1],
        ),
      );
      for (let x = 36; x < 96; x++) {
        const sx = Math.round(64 + ((x - 64) * 31) / target.width[band]);
        result[y * 128 + x] = source[sy * 128 + sx];
      }
    }
    return result;
  }
  function apply(p, layer) {
    layer.forEach((c, i) => {
      if (c) p[i] = c;
    });
  }
  function headStyle(p, id, back) {
    const { px, poly, line, dot } = surface(128, 128);
    if (back) {
      // Paint the nape and overlapping locks instead of reusing the face.
      poly(
        2,
        52,
        52,
        76,
        50,
        77,
        57,
        74,
        62,
        70,
        66,
        65,
        65,
        62,
        67,
        56,
        63,
        52,
        60,
      );
      poly(11, 53, 52, 76, 52, 74, 58, 70, 63, 67, 61, 64, 65, 58, 61, 55, 59);
      for (let i = 0; i < 6; i++) {
        const x = 54 + i * 4,
          y = 50 + (i % 3),
          h = [6, 10, 12, 10, 9, 7][i];
        poly(8, x, y, x + 5, y - 1, x + 3, y + h - 2, x, y + h);
        poly(16, x, y, x + 4, y - 1, x + 2, y + h - 3, x, y + h - 2);
        line(x + 1, y, x + 1, y + 3, 23);
        dot(x + 2, y + 1, 29);
      }
    }
    if (id === "elf") {
      if (!back) {
        poly(3, 51, 55, 58, 58, 60, 62, 56, 61);
        line(53, 57, 58, 59, 38);
        line(55, 59, 58, 60, 33);
        dot(57, 62, 37);
      } else {
        line(68, 56, 72, 65, 4);
        line(69, 56, 73, 64, 25);
      }
      for (let i = 0; i < p.length; i++) {
        const y = i >> 7,
          x = i % 128;
        if (p[i] && (back || y <= 54 || x < 60))
          p[i] =
            {
              6: 14,
              8: 18,
              10: 20,
              11: 21,
              13: 23,
              15: 25,
              16: 27,
              18: 29,
              20: 31,
              23: 33,
              25: 35,
              27: 37,
              29: 37,
              31: 38,
              33: 39,
            }[p[i]] || p[i];
      }
    }
    if (id === "dwarf" && !back) {
      poly(1, 59, 60, 64, 63, 69, 64, 74, 62, 75, 68, 71, 75, 66, 73, 61, 69);
      poly(10, 60, 61, 65, 65, 71, 65, 74, 63, 73, 68, 70, 73, 63, 69);
      poly(18, 61, 62, 66, 65, 72, 65, 70, 71, 65, 69);
      line(63, 64, 65, 67, 27);
      line(67, 66, 69, 71, 23);
      line(70, 66, 71, 68, 29);
      line(66, 64, 70, 63, 5);
      line(70, 63, 73, 65, 5);
      dot(70, 64, 37);
      line(67, 71, 71, 72, 31);
      dot(68, 71, 38);
    }
    if (id === "dwarf") {
      line(55, 53, 75, 49, 5);
      line(55, 54, 75, 50, 22);
      line(56, 55, 75, 51, 17);
      dot(71, 51, 37);
    }
    apply(p, px);
  }
  function body(slot, id, back) {
    const px = originals[slot].slice();
    if (slot === "head") headStyle(px, id, back);
    if (slot === "torso" && back) {
      const s = surface(128, 128);
      s.poly(12, 60, 69, 72, 67, 72, 79, 60, 78);
      s.poly(30, 61, 69, 71, 68, 70, 77, 61, 76);
      s.line(65, 69, 66, 76, 24);
      s.line(62, 70, 63, 74, 36);
      apply(px, s.px);
    }
    if (id === "elf" && slot === "torso")
      for (let i = 0; i < px.length; i++)
        if (px[i] > 6) px[i] = 95 + Math.min(5, Math.floor(px[i] / 7));
    const target = mapBody(id, px);
    if (!back && slot === "head" && id === "elf") {
      // Preserve paired eyes at the narrow profile's pixel grid.
      for (const [x, y, v] of [
        [71, 52, 2],
        [72, 52, 2],
        [71, 53, 3],
        [72, 53, 40],
        [71, 54, 6],
        [72, 54, 40],
        [67, 54, 3],
        [67, 55, 4],
        [68, 55, 8],
        [68, 54, 6],
        [66, 55, 40],
        [59, 55, 37],
        [58, 54, 35],
        [57, 53, 37],
        [56, 53, 37],
        [56, 52, 35],
        [55, 52, 37],
        [54, 51, 33],
        [53, 51, 2],
        [52, 50, 2],
        [51, 49, 2],
        [50, 49, 3],
        [51, 50, 38],
        [52, 51, 33],
        [53, 52, 31],
        [54, 53, 29],
        [55, 54, 23],
        [56, 55, 13],
      ])
        target[y * 128 + x] = v;
    }
    if (!back) return target;
    const flip = blank();
    target.forEach((v, i) => {
      if (v) flip[(i >> 7) * 128 + 128 - (i % 128)] = v;
    });
    return flip;
  }
  function armor(id, back) {
    const { line, poly, dot, px } = surface(128, 128);
    poly(
      2,
      58,
      68,
      63,
      66,
      69,
      69,
      72,
      67,
      75,
      69,
      73,
      78,
      74,
      84,
      68,
      87,
      58,
      85,
      59,
      78,
    );
    poly(
      10,
      59,
      69,
      63,
      67,
      69,
      71,
      72,
      68,
      74,
      69,
      72,
      78,
      73,
      83,
      68,
      85,
      59,
      84,
      60,
      78,
    );
    poly(18, 60, 69, 63, 68, 67, 71, 67, 78, 60, 77);
    poly(23, 61, 69, 65, 71, 62, 74, 60, 74);
    line(60, 77, 72, 79, 3);
    line(60, 78, 72, 80, 25);
    line(61, 80, 72, 82, 3);
    line(59, 82, 68, 84, 16);
    line(67, 72, 67, 77, 13);
    if (back) {
      line(60, 70, 71, 78, 3);
      line(60, 69, 71, 77, 27);
    } else {
      line(62, 77, 72, 68, 3);
      line(61, 77, 71, 68, 27);
      line(61, 76, 70, 68, 31);
    }
    for (const x of [61, 66, 71]) dot(x, x === 61 ? 78 : 79, 35);
    line(66, 79, 69, 79, 35);
    line(66, 80, 69, 80, 15);
    dot(66, 79, 31);
    const target = mapBody(id, px);
    return back
      ? target.map((_, i) =>
          i % 128 ? target[(i >> 7) * 128 + 128 - (i % 128)] : 0,
        )
      : target;
  }
  function blade() {
    const { poly, line, dot, px } = surface(128, 128);
    poly(71, 22, 55, 29, 58, 47, 77, 44, 80, 25, 62);
    line(24, 57, 45, 78, 76);
    line(27, 59, 46, 78, 75);
    line(27, 61, 44, 78, 73);
    line(28, 60, 32, 64, 76);
    line(36, 68, 40, 72, 76);
    for (let i = -1; i <= 1; i++) line(45 + i, 78, 57 + i, 90, 72);
    line(46, 78, 57, 89, 74);
    for (let i = -1; i <= 1; i++) line(41, 83 + i, 51, 73 + i, 71);
    line(41, 83, 51, 73, 75);
    dot(46, 78, 76);
    line(55, 91, 58, 88, 74);
    return px;
  }
  function rng(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function tile(grass) {
    const a = surface(64, 32),
      r = rng(grass ? 879 : 312),
      base = grass ? 53 : 59;
    for (let y = 0; y < 32; y++)
      for (let x = 0; x < 64; x++) {
        const dist = Math.abs(x - 31.5) + 2 * Math.abs(y - 15.5);
        if (dist > 32) continue;
        a.dot(x, y, base + (dist > 28 ? 2 : Math.floor(r() * 2) + 2));
      }
    for (let i = 0; i < 46; i++) {
      const x = Math.floor(r() * 64),
        y = Math.floor(r() * 32);
      if (Math.abs(x - 31.5) + 2 * Math.abs(y - 15.5) > 24) continue;
      a.line(x - 1, y, x + 2, y, base + 1);
      a.dot(x, y - 1, base + 4);
      if (grass) {
        a.dot(x + 1, y - 2, base + 4);
        a.dot(x + 1, y - 1, base + 3);
      }
    }
    return a.px;
  }
  function rock() {
    const { px, poly, line, dot } = surface(128, 128);
    poly(
      65,
      41,
      99,
      45,
      86,
      55,
      76,
      71,
      74,
      84,
      83,
      89,
      98,
      80,
      105,
      61,
      108,
      47,
      104,
    );
    poly(
      66,
      43,
      98,
      48,
      86,
      58,
      78,
      71,
      75,
      82,
      84,
      87,
      97,
      79,
      103,
      60,
      106,
      48,
      102,
    );
    poly(67, 44, 97, 48, 86, 60, 79, 74, 81, 69, 94, 58, 104, 49, 101);
    poly(68, 47, 93, 49, 85, 57, 78, 70, 76, 79, 83, 67, 89, 53, 88);
    poly(69, 50, 86, 57, 78, 69, 76, 72, 79, 63, 84);
    poly(67, 72, 91, 80, 84, 85, 96, 77, 101);
    line(52, 84, 57, 79, 70);
    line(58, 79, 65, 78, 70);
    line(63, 103, 69, 95, 66);
    line(53, 89, 59, 88, 69);
    line(67, 89, 71, 86, 69);
    for (const [x, y] of [
      [48, 101],
      [60, 105],
      [78, 102],
      [46, 95],
      [82, 99],
    ]) {
      line(x, y, x + 4, y, 42);
      line(x + 1, y - 1, x + 3, y - 1, 44);
      dot(x + 2, y - 2, 45);
    }
    return px;
  }
  function tree() {
    const { px, poly, line, dot } = surface(128, 128),
      r = rng(933);
    poly(
      2,
      41,
      108,
      54,
      100,
      58,
      83,
      56,
      70,
      36,
      55,
      40,
      48,
      61,
      62,
      74,
      41,
      83,
      50,
      70,
      72,
      71,
      95,
      84,
      106,
      71,
      104,
      64,
      111,
      60,
      105,
    );
    poly(
      10,
      47,
      106,
      57,
      98,
      60,
      77,
      47,
      60,
      59,
      66,
      66,
      62,
      73,
      59,
      66,
      76,
      70,
      98,
      78,
      104,
      69,
      102,
      64,
      108,
      60,
      103,
    );
    poly(18, 51, 104, 58, 97, 61, 79, 63, 92, 60, 101);
    line(58, 95, 61, 80, 25);
    line(61, 97, 64, 106, 23);
    line(67, 86, 68, 98, 13);
    line(59, 94, 56, 101, 29);
    function puff(cx, cy, rx, ry, tone) {
      const lump = Array.from({ length: 17 }, () => r() * 3);
      for (let y = -ry - 3; y <= ry + 3; y++)
        for (let x = -rx - 3; x <= rx + 3; x++) {
          const d = Math.hypot(x / rx, y / ry),
            angle = ((Math.atan2(y, x) + Math.PI) * 8) / Math.PI;
          const edge = (d - 1) * ry - lump[Math.floor(angle)];
          if (edge > 0) continue;
          const light =
            -x / rx -
            (1.8 * y) / ry +
            0.24 * Math.sin(x * 1.8 + y * 0.9) +
            0.22 * Math.cos(x * 0.7 - y * 1.2);
          const v =
            edge > -1
              ? 41
              : Math.max(42, Math.min(46, tone + Math.floor(light)));
          dot(cx + x, cy + y, v);
        }
      for (let i = 0; i < 24; i++) {
        const x = Math.round((r() - 0.55) * rx * 1.45),
          y = Math.round((r() - 0.68) * ry * 1.25);
        if (Math.hypot(x / rx, y / ry) > 0.84) continue;
        const col = Math.min(46, Math.max(43, tone + Math.round(-y / ry) + 1));
        line(cx + x, cy + y, cx + x + 2, cy + y - 1, col);
        dot(cx + x + 1, cy + y + 1, col - 1);
      }
    }
    for (const args of [
      [65, 50, 40, 26, 43],
      [34, 49, 20, 15, 43],
      [90, 50, 19, 18, 43],
      [45, 62, 17, 12, 44],
      [71, 62, 19, 14, 43],
      [91, 33, 17, 14, 43],
      [37, 35, 19, 15, 44],
      [61, 28, 24, 18, 45],
      [58, 47, 18, 14, 44],
      [79, 42, 13, 12, 44],
      [26, 53, 10, 8, 44],
      [48, 26, 12, 10, 45],
    ])
      puff(...args);
    return px;
  }
  function environment() {
    return [
      ["grass", "풀밭", "tile", tile(true)],
      ["soil", "흙길", "tile", tile(false)],
      ["oak", "참나무", "prop", tree()],
      ["rock", "이끼 바위", "prop", rock()],
    ].map(([id, name, kind, px]) => {
      let pixels = [];
      px.forEach((v, i) => {
        if (v) pixels.push(i, v);
      });
      return {
        id: "grove-" + id,
        name,
        kind,
        pixels,
        pivot: kind === "tile" ? [32, 16] : [64, 103],
        footprint: [1, 1],
      };
    });
  }
  function project() {
    const p = C.initial();
    p.name = "잎새 마을 · 원화 세트";
    for (const race of races) {
      C.switchRace(p, race);
      const pr = C.profile(p),
        bands = proportions[race].y;
      pr.strictMotion = pr.strictMaterials = pr.strictGear = true;
      for (const v of C.VIEWS) {
        const back = v === "nw",
          rig = pr.rig[v];
        if (race !== "human") {
          for (const [b, [x, y]] of Object.entries(C.RIG)) {
            const band = y < 66 ? 0 : y < 88 ? 1 : 2;
            rig[b] = [
              64 + Math.round(((x - 64) * proportions[race].width[band]) / 31),
              Math.round(
                interpolate(
                  y,
                  proportions.human.y[band],
                  proportions.human.y[band + 1],
                  bands[band],
                  bands[band + 1],
                ),
              ),
            ];
          }
        }
        if (back)
          for (let point of Object.values(rig)) point[0] = 128 - point[0];
      }
      for (const slot of C.BODY) {
        const a = C.newAsset(
          slot,
          pr.name + " · " + C.SLOTS[slot].name,
          "grove-" + race + "-" + slot,
          p,
        );
        for (const dir of C.VIEWS)
          a.frames[dir + "/idle/0"] = packed(body(slot, race, dir === "nw"));
        p.assets.push(a);
        p.loadout[slot] = a.id;
      }
      for (const [slot, name, design] of [
        ["chest", "가죽 조끼", "oak-leather"],
        ["weapon", "철제 검", "iron-sword"],
      ]) {
        const a = C.newAsset(
          slot,
          pr.name + " · " + name,
          "grove-" + race + "-" + slot,
          p,
        );
        a.gear.design = design;
        a.material = slot === "chest" ? "leather" : "steel";
        for (const dir of C.VIEWS) {
          const back = dir === "nw";
          let pixels = slot === "chest" ? armor(race, back) : blade();
          if (slot === "weapon") {
            const [hx, hy] = pr.rig[dir].mainHand;
            let shifted = blank();
            pixels.forEach((v, i) => {
              if (v)
                shifted[
                  (hy + (i >> 7) - 86) * 128 +
                    hx +
                    (back ? -1 : 1) * ((i % 128) - 54)
                ] = v;
            });
            pixels = shifted;
          }
          a.frames[dir + "/idle/0"] = packed(pixels);
        }
        p.assets.push(a);
      }
      for (const dir of C.VIEWS) {
        const raw = C.render(p, { direction: dir }),
          head = C.bounds(C.render(p, { direction: dir, only: "head" }).pixels);
        if (!pr.locked || dir === "nw")
          Object.assign(pr.guide[dir], {
            headW: head.w,
            headH: head.h,
            eyeY: bands[1] - 6,
            shoulderY: pr.rig[dir].nearArm[1],
            hipY: bands[2],
          });
        if (race !== "human" || dir !== "se") {
          const pixels = packed(raw.pixels);
          p.references[dir] = { pixels, hash: C.hash(pixels) };
        }
      }
    }
    C.switchRace(p, "human");
    p.worldAssets = environment();
    return p;
  }
  return { project, proportions, races, environment };
})();
