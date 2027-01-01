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
    dwarf: { y: [50, 74, 92, 104], width: [30, 38, 30] },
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
  // Draw facial features at native resolution after the head has been sized.
  const faces = { human: [67, 60], elf: [66, 54], dwarf: [67, 64] };
  function face(px, x, y, compact = false, clear = false) {
    const ink = { s: 35, b: 39, w: 40, k: 2, i: 6, h: 18, n: 33, m: 23 };
    const rows = compact
      ? ["     hh ", " hh bkkb", " bb bwib", "bkkbbnbb", "bwibbbbs", "bbbmmsss"]
      : [
          "       ssss ",
          " hhh  bbkkks",
          " sssbbbbwkiw",
          "bkkkbbbbwisb",
          "bwkibbbbnnbb",
          "bwisbbbbsbs",
          "sbbbbbmmbbs ",
          "  sbbbbbs   ",
        ];
    rows.forEach((row, j) =>
      [...row].forEach((v, i) => {
        const k = (y + j - 3) * 128 + x + i - (compact ? 2 : 3);
        if (ink[v] && px[k]) px[k] = clear ? 39 : ink[v];
      }),
    );
    return px;
  }
  function basePart(slot, id, back) {
    const { px, line, dot } = surface(128, 128),
      d = id === "dwarf",
      e = id === "elf";
    const [, shoulder, hip] = proportions[id].y;
    const waist = hip - (d ? 6 : 7),
      left = d ? 54 : e ? 59 : 57,
      right = d ? 77 : e ? 73 : 75;
    // Horizontal slices follow the joint centres, leaving the equipment slots empty.
    function slice(y, l, r, dark = false) {
      line(l, y, r, y, 5);
      line(l + 1, y, r - 1, y, dark ? 25 : 31);
      line(l + 1, y, r - 2, y, dark ? 31 : 35);
      line(l + 2, y, l + Math.floor((r - l) * 0.55), y, dark ? 35 : 39);
    }
    if (slot === "torso") {
      for (let y = shoulder - 1; y < waist; y++) {
        const inset =
          y < shoulder + 1 ? 4 : y < shoulder + 3 ? 1 : y >= waist - 3 ? 2 : 0;
        slice(y, left + inset, right - inset);
      }
      line(left + 4, shoulder + 1, right - 4, shoulder + 1, 31);
      if (back) line(65, shoulder + 3, 65, waist - 3, 33);
      else {
        line(64, shoulder + 4, 67, shoulder + 5, 35);
        line(68, shoulder + 5, 70, shoulder + 4, 33);
      }
      for (let y = waist; y <= hip; y++) {
        const l = left + (y < waist + 2 ? 2 : 1),
          r = right - (y < waist + 2 ? 2 : 1);
        line(l, y, r, y, 2);
        if (y === hip) line(65, y, 67, y, 0);
        if (y === waist || y === hip) continue;
        line(l + 1, y, r - 1, y, y === waist + 1 ? 68 : 65);
        line(l + 2, y, 65, y, y === waist + 1 ? 68 : 66);
        if (y > waist + 2 && y < hip - 1)
          line(l + 2, y, l + Math.max(2, 5 - (y - waist - 3)), y, 67);
        if (y >= hip - 2) dot(66, y, 2);
      }
    } else if (slot.endsWith("Arm")) {
      const near = slot === "nearArm",
        [x, y] = d
          ? near
            ? [52, 90]
            : [80, 88]
          : e
            ? near
              ? [55, 81]
              : [74, 78]
            : near
              ? [54, 86]
              : [75, 83];
      const start = shoulder + (d ? 1 : 2),
        radius = d ? 5 : e ? 3 : 4;
      for (let j = start; j <= y + 2; j++) {
        const cx = x + (near ? 1 : -1) * Math.round((y - j) * 0.18);
        const r =
          j === start || j === y + 2
            ? 2
            : j === y - 2
              ? Math.max(2, radius - 1)
              : j > y - 5 || j === start + 1
                ? radius - 1
                : radius;
        slice(j, cx - r, cx + r, !near);
      }
      line(x - 2, y + 2, x + 2, y + 2, 5);
      line(x - 1, y + 1, x + 1, y + 1, 31);
      dot(x + 1, y, 25);
      dot(x + 2, y - 1, 5);
      line(x - 1, y - 3, x + 1, y - 3, 33);
      dot(x, y - 6, 31);
      if (near) line(x + 2, y - 3, x + 2, y - 1, 27);
    } else {
      const near = slot === "nearLeg",
        x = near ? (d ? 59 : 61) : d ? 72 : 70,
        end = near ? 103 : d ? 100 : 99,
        radius = d ? 4 : e ? 3 : 4;
      for (let j = hip; j <= end; j++) {
        const offset = near ? -Math.round((j - hip) * 0.14) : 1;
        const r = j >= end - 4 ? radius - 1 : radius;
        const cx = x + offset;
        if (j === end) line(cx - r + 1, j, cx + r + 2, j, 4);
        else
          slice(
            j,
            cx - r,
            cx + r + (j === end - 1 ? 4 : j === end - 2 ? 2 : 0),
            !near,
          );
        if (j === end - 2) line(cx, j, cx + r, j, near ? 38 : 33);
        if (j === hip + 2) dot(cx, j, near ? 37 : 31);
        if (j === hip + Math.floor((end - hip) * 0.48))
          line(cx - 1, j, cx + 1, j, near ? 35 : 31);
      }
    }
    return px;
  }
  function body(slot, id, back) {
    let target;
    if (slot !== "head") target = basePart(slot, id, back);
    else {
      if (id === "dwarf") target = dwarfHead(back);
      else {
        const px = originals.head.slice();
        headStyle(px, id, back);
        target = mapBody(id, px);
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
      if (!back) face(target, ...faces[id]);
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
        for (const x of [67, 75]) {
          line(x, 64, x, 66, 1);
          line(x + 1, 64, x + 1, 65, 3);
          dot(x - 1, 65, 40);
        }
        line(64, 62, 69, 63, 5);
        line(74, 62, 77, 61, 5);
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
        if (race === "dwarf")
          Object.assign(rig, {
            head: [66, 73],
            nearArm: [55, 76],
            farArm: [78, 75],
            mainHand: [52, 90],
            offHand: [80, 88],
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
        ![old[id], previous[id]].some((row) =>
          fingerprint.every((value, i) => value === row[i]),
        )
      )
        continue;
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
    face,
    faces,
    project,
    proportions,
    races,
    environment,
    refreshStarter,
  };
})();
