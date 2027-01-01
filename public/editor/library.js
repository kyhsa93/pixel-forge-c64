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
    human: { y: [40, 67, 87, 104], width: [31, 31, 31] },
    dwarf: { y: [50, 74, 92, 104], width: [30, 43, 39] },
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
    apply(p, px);
    if (id === "elf" && back)
      for (let i = 0; i < p.length; i++)
        p[i] = { 5: 10, 8: 16, 16: 25, 23: 31, 29: 35 }[p[i]] || p[i];
  }
  const faces = { human: [67, 60], elf: [66, 54], dwarf: [68, 65] };
  // Read the face straight from the locked master. No second set of features.
  function masterFace(target, id) {
    const [x, y] = faces[id];
    for (let j = 57; j <= 65; j++) {
      for (let i = 64; i <= 75; i++) {
        const c = originals.head[j * 128 + i];
        if (c) target[(y + j - 60) * 128 + x + i - 67] = c;
      }
    }
  }
  function basePart(slot, id, back) {
    const px = originals[slot].slice();
    if (back && slot === "torso") {
      // Shoulder blades, spine and the back panel of the shorts.
      for (let i = 0; i < px.length; i++) {
        if (!px[i]) continue;
        const x = i % 128,
          y = i >> 7;
        if (y < 81) {
          px[i] =
            !px[i - 1] || !px[i + 1]
              ? 13
              : y < 69
                ? 31
                : x === 65
                  ? 33
                  : x < 65
                    ? 39
                    : x < 70
                      ? 35
                      : 31;
          if (y === 73 - Math.floor(Math.abs(x - 65) / 3)) px[i] = 33;
        } else
          px[i] =
            !px[i - 1] || !px[i + 1] || y === 86
              ? 10
              : y === 81
                ? 60
                : y === 82
                  ? 63
                  : x === 65
                    ? 60
                    : x < 65
                      ? 63
                      : 62;
      }
    }
    if (back && slot.endsWith("Leg")) {
      for (let i = 0; i < px.length; i++)
        if (px[i] && i >> 7 >= (slot === "nearLeg" ? 100 : 97)) {
          const x = i % 128;
          const heel = slot === "nearLeg" ? 61 : 72;
          if (x > heel) px[i] = 0;
          else if (x === heel) px[i] = 6;
          else if (x === heel - 1) px[i] = 25;
        }
    }
    const result = mapBody(id, px);
    if (id === "dwarf" && slot !== "torso") {
      // Give the short limbs a broader silhouette without scaling the face.
      for (let y = 74; y <= 103; y++) {
        const row = result.slice(y * 128, (y + 1) * 128),
          a = row.findIndex(Boolean),
          b = row.findLastIndex(Boolean);
        if (a < 0) continue;
        if (b - a < 8) {
          const k = y * 128;
          result[k + a - 1] = 6;
          result[k + a] = slot.startsWith("near") ? 35 : 31;
          result[k + b + 1] = 5;
          result[k + b] = 27;
          if (slot.endsWith("Arm"))
            for (let x = a + 1; x < b; x++)
              if (result[k + x] < 8) result[k + x] = 31;
        }
      }
    }
    return result;
  }
  function body(slot, id, back) {
    let target;
    if (slot !== "head") target = basePart(slot, id, back);
    else {
      if (id === "dwarf") {
        target = dwarfHead(back);
        const hair = mapBody(id, originals.head);
        for (let i = 0; i < hair.length; i++)
          if (i >> 7 < 61 && hair[i] && i % 128 > 51) target[i] = hair[i];
      } else {
        const px = originals.head.slice();
        headStyle(px, id, back);
        target = mapBody(id, px);
        if (!back && id === "elf") {
          // Clear the full region containing the source eyes before placing the master.
          for (let j = 51; j <= 59; j++)
            for (let i = 63; i <= 74; i++) {
              const k = j * 128 + i;
              if (target[k]) target[k] = 35;
            }
        }
      }
      if (id === "elf") {
        const ear = surface(128, 128);
        ear.poly(3, 50, 49, 61, 53, 61, 57, 57, 56);
        ear.poly(33, 52, 50, 60, 53, 60, 56, 57, 55);
        ear.line(52, 50, 60, 53, 39);
        ear.line(56, 53, 59, 54, 25);
        ear.dot(59, 56, 38);
        apply(target, ear.px);
      }
      if (!back && id !== "human") masterFace(target, id);
    }
    if (!back) return target;
    const flip = blank();
    target.forEach((v, i) => {
      if (v) flip[(i >> 7) * 128 + 128 - (i % 128)] = v;
    });
    return flip;
  }
  function dwarfHead(back) {
    const { px, poly, line, dot } = surface(128, 128);
    {
      // Rounded temple, exposed brow, copper hair and a split beard.
      poly(
        2,
        51,
        64,
        53,
        57,
        58,
        53,
        62,
        53,
        64,
        50,
        69,
        52,
        73,
        52,
        79,
        57,
        80,
        64,
        77,
        70,
        73,
        74,
        60,
        75,
        53,
        71,
      );
      poly(
        10,
        52,
        65,
        54,
        58,
        60,
        54,
        65,
        52,
        74,
        54,
        78,
        59,
        78,
        66,
        74,
        72,
        61,
        74,
        54,
        70,
      );
      for (const [x, y] of [
        [54, 60],
        [57, 56],
        [62, 55],
        [65, 53],
        [70, 54],
        [74, 56],
      ]) {
        poly(16, x - 1, y + 5, x, y, x + 3, y - 1, x + 5, y + 3, x + 2, y + 2);
        line(x, y + 2, x + 2, y, 25);
        dot(x + 1, y + 1, 31);
      }
      for (let x = 54; x < (back ? 77 : 61); x += 4) {
        let y = 62 + Math.round((x - 54) / 6);
        poly(5, x - 1, y, x + 3, y - 2, x + 4, y + 7, x + 1, y + 10);
        line(x, y, x + 1, y + 6, 18);
        line(x + 1, y, x + 2, y + 3, 25);
      }
      line(53, 62, 77, 57, 2);
      line(53, 61, 77, 56, 11);
      line(54, 61, 72, 57, 27);
      if (back) {
        poly(6, 59, 70, 67, 71, 73, 69, 70, 75, 64, 77);
        line(63, 72, 69, 72, 31);
        line(65, 74, 67, 75, 20);
      } else {
        poly(27, 61, 62, 75, 59, 78, 62, 77, 68, 72, 72, 61, 69);
        poly(35, 63, 62, 75, 60, 77, 63, 76, 68, 68, 69, 63, 66);
        poly(39, 65, 62, 74, 61, 75, 67, 68, 68, 65, 65);
        poly(4, 57, 64, 60, 64, 62, 68, 58, 68);
        line(58, 65, 60, 67, 35);
        poly(
          2,
          59,
          67,
          66,
          70,
          70,
          68,
          75,
          68,
          78,
          67,
          77,
          75,
          74,
          81,
          70,
          84,
          67,
          82,
          65,
          83,
          61,
          78,
        );
        poly(
          13,
          60,
          69,
          67,
          71,
          71,
          69,
          77,
          69,
          76,
          74,
          73,
          80,
          70,
          82,
          63,
          78,
        );
        for (const [x, y] of [
          [62, 71],
          [65, 74],
          [69, 75],
          [73, 73],
        ]) {
          line(x, y, x + 1, y + 5, 20);
          line(x + 1, y, x + 2, y + 3, 27);
          dot(x + 1, y, 31);
        }
        line(68, 72, 74, 72, 3);
        line(65, 72, 70, 69, 25);
        line(66, 71, 69, 69, 33);
        line(73, 69, 76, 71, 25);
        line(70, 68, 74, 68, 31);
        line(71, 67, 73, 67, 39);
        dot(72, 66, 38);
        line(68, 80, 72, 80, 31);
        dot(69, 80, 38);
      }
    }
    return px;
  }
  function armor(id, back) {
    const torso = body("torso", id, back),
      { px, line, dot, poly } = surface(128, 128);
    const { x, y, w, h } = C.bounds(torso),
      right = x + w - 1,
      belt = proportions[id].y[2] - (id === "dwarf" ? 6 : 7);
    for (let row = y + 1; row < belt; row++) {
      const mid = x + Math.floor(w * 0.55);
      line(x, row, right, row, 10);
      line(x + 2, row, right - 2, row, 16);
      line(x + 3, row, mid, row, 23);
      if (row < y + 7) line(x + 4, row, mid - 1, row, 27);
      if (row > y + 7) dot(mid, row, 18);
    }
    const a = back ? x + 2 : right - 2,
      b = back ? right - 3 : x + 3;
    for (let i = 0; i < 4; i++)
      line(a, y + 1 + i, b, belt - 3 + i, [3, 29, 20, 6][i]);
    for (const t of [0.25, 0.75])
      dot(
        Math.round(a + (b - a) * t),
        Math.round(y + 2 + (belt - y - 4) * t),
        35,
      );
    line(x + 2, belt - 1, right - 2, belt - 1, 6);
    line(x + 2, belt - 3, right - 2, belt - 3, 10);
    line(x + 2, belt - 2, right - 2, belt - 2, 18);
    line(
      x + Math.floor(w * 0.5),
      belt - 2,
      x + Math.floor(w * 0.5) + 2,
      belt - 2,
      35,
    );
    // The fitted vest stops at the waistband.
    return px.map((v, i) => {
      const u = i % 128,
        j = i >> 7;
      if (!torso[i] || j >= belt) return 0;
      if (v && (!torso[i - 1] || !torso[i + 1])) return 3;
      if (!back && j < y + 6 - Math.abs(u - (right - 5))) return 0;
      return v;
    });
  }
  function blade(back) {
    const { line, dot, px } = surface(128, 128);
    // Local grip (54,86). The point follows the horizontal facing vector.
    const dx = back ? -1 : 1,
      slope = back ? 0.54 : 0.29;
    for (let i = 6; i <= 44; i++) {
      const x = 54 + dx * i,
        y = 86 - Math.round(i * slope),
        r = i > 42 ? 0 : i > 39 ? 1 : 2;
      for (let d = -r; d <= r; d++)
        dot(x, y + d, Math.abs(d) === r ? 71 : [76, 75, 73][d + 1]);
    }
    for (let i = -1; i <= 1; i++)
      line(
        54 - 5 * dx,
        88 + i,
        54 + 7 * dx,
        86 - Math.round(7 * slope) + i,
        i === 0 ? 74 : 71,
      );
    const x = 54 + 7 * dx,
      y = 86 - Math.round(7 * slope),
      z = back ? 3 : 2;
    for (let i = -1; i <= 1; i++)
      line(x - z * dx + i, y - 5, x + z * dx + i, y + 5, i === 0 ? 75 : 71);
    dot(x, y, 76);
    dot(54 - 5 * dx, 88, 75);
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
      if (race === "dwarf") Object.assign(pr, { height: 54, width: 38 });
      pr.order.nw = ["weapon", ...pr.order.nw.filter((s) => s !== "weapon")];
      pr.strictMotion = pr.strictMaterials = pr.strictGear = true;
      for (const v of C.VIEWS) {
        const back = v === "nw",
          rig = pr.rig[v];
        if (race !== "human") {
          for (const [b, [x, y]] of Object.entries(C.RIG)) {
            const band = y < 67 ? 0 : y < 87 ? 1 : 2;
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
        if (race === "dwarf")
          Object.assign(rig, {
            head: [66, 73],
            nearArm: [55, 76],
            farArm: [78, 75],
            mainHand: [51, 91],
            offHand: [79, 89],
            nearLeg: [59, 92],
            farLeg: [74, 92],
          });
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
          let pixels = slot === "chest" ? armor(race, back) : blade(back);
          if (slot === "weapon") {
            const [hx, hy] = pr.rig[dir].mainHand;
            let shifted = blank();
            pixels.forEach((v, i) => {
              if (v)
                shifted[(hy + (i >> 7) - 86) * 128 + hx + ((i % 128) - 54)] = v;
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
            eyeY: faces[race][1],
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
  // Upgrade only untouched starter rigs. Respect edited pixels, custom rigs and references.
  function refreshStarter(p, latest) {
    const old = {
      human: ["f487c0a0", "f335962b", "d7b1a572"],
      dwarf: ["031656f9", "8285e165", "5619607d"],
      elf: ["02be53a0", "946c26b6", "4339bbdf"],
    };
    const overpainted = {
      human: ["d92c50d2", "2df21732", "981fc9ce"],
      dwarf: ["51a31e25", "1402e03e", "92bfd0ff"],
      elf: ["3ea2d898", "708e407f", "46f29a92"],
    };
    const restored = {
      human: ["d92c50d2", "2df21732", "26282edd"],
      dwarf: ["9c76c5d1", "ab81e7bf", "c856269d"],
      elf: ["3ea2d898", "91fd6b29", "57aca399"],
    };
    const previous = {
      human: ["d92c50d2", "3e0e1191", "515e630f"],
      dwarf: ["aac788ae", "dc802d52", "1e5b9ea7"],
      elf: ["e762e3d2", "66b5d9ef", "7e7ba07f"],
    };
    const result = C.copy(p);
    for (const id of races) {
      const state = result.activeRace === id ? result : result.characters[id];
      const assets = result.assets.filter((a) =>
        a.id.startsWith("grove-" + id + "-"),
      );
      if (
        !state ||
        !result.profiles[id] ||
        !state.references ||
        Object.keys(state.poses).length ||
        Object.keys(state.reviews).length ||
        Object.keys(state.baselines).length
      )
        continue;
      const fingerprint = [result.profiles[id], state.references, assets].map(
        (x) => C.hash(x),
      );
      if (
        ![old[id], previous[id], overpainted[id], restored[id]].some((row) =>
          fingerprint.every((value, i) => value === row[i]),
        )
      )
        continue;
      if (fingerprint[2] === restored[id][2] && p.templates) {
        for (const [custom, t] of Object.entries(p.templates)) {
          if (t?.source !== id || !p.profiles[custom]) continue;
          const state =
            custom === result.activeRace ? result : result.characters[custom];
          if (
            !state ||
            [state.poses, state.reviews, state.baselines].some(
              (v) => Object.keys(v).length,
            )
          )
            continue;
          const name = p.profiles[custom].name;
          try {
            const before = ForgeVariants.build(
              latest,
              id,
              name,
              custom,
              t.shape,
              p,
            );
            const assets = (v) => v.assets.filter((a) => a.raceId === custom);
            if (
              C.hash(assets(before)) !== C.hash(assets(p)) ||
              C.hash(before.profiles[custom]) !== C.hash(p.profiles[custom]) ||
              C.hash(before.references) !== C.hash(state.references)
            )
              continue;
            const next = ForgeVariants.build(latest, id, name, custom, t.shape);
            result.profiles[custom] = next.profiles[custom];
            state.references = next.references;
            for (const a of assets(next))
              result.assets[result.assets.findIndex((b) => b.id === a.id)] = a;
          } catch {
            continue;
          }
        }
      }
      const q = C.view(latest, id);
      result.profiles[id] = C.copy(q.profiles[id]);
      state.references = C.copy(q.references);
      for (const a of assets)
        result.assets[result.assets.indexOf(a)] = C.copy(
          q.assets.find((b) => b.id === a.id),
        );
    }
    return C.check(result).valid ? result : p;
  }
  return {
    faces,
    project,
    proportions,
    races,
    environment,
    refreshStarter,
  };
})();
