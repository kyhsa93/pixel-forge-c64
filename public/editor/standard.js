globalThis.ForgeStandard = (() => {
  // Ramps run dark to light. Original indices 1..40 are never reordered.
  const ramps = {
    leaf: ["잎 · 이끼", "263025 35452a 506336 718340 9ca94f c5ce76"],
    pine: ["침엽 · 그늘", "1f2c2b 2c4035 395a3e 52794d 70955b 9db876"],
    grass: ["초원", "4c5935 677445 859252 99a75d afbc6e cbd584"],
    soil: ["흙 · 모래", "533427 795139 996848 b38359 cc9e70 e0bb82"],
    stone: ["바위 · 석재", "383239 50474a 716264 92837b b8a997 dacdb0"],
    steel: ["강철", "30292d 493f46 655e64 898588 b8b7af f5e6c6"],
    water: ["물 · 얼음", "203339 2f5258 416f75 5a9798 80c2ba c7eadd"],
    flame: ["불꽃", "562629 8a3630 c3542d e9813a f6b740 ffe4a2"],
    arcane: ["마법", "332638 523951 79516d a66f92 cd96b6 eecada"],
    moss: ["직물 · 비취", "263029 30473c 40604d 5e8363 86a47a b5c68b"],
    ruby: ["직물 · 적갈", "3b1e21 602926 863931 a94d35 cf7452 eda575"],
    violet: ["직물 · 남빛", "2b2631 393448 4c4963 69698a 9894ac d0c3c2"],
  };
  const palette = [...C64Master.palette],
    materials = {};
  for (const [id, [name, hex]] of Object.entries(ramps)) {
    const colors = hex.split(" ").map((h) => palette.push("#" + h) - 1);
    materials[id] = { name, colors };
  }
  const starter = {
    base: "속바지와 맨발 · 의상과 장비는 별도 레이어",
    face: "가까운 눈을 기준으로 먼 눈은 오른쪽 7px, 위 2px · 코 아래에 2px 입 · 반대쪽은 좌우 반전",
    faceGrid: {
      nearEye: [0, 0],
      farEye: [7, -2],
      nose: [5, 1],
      mouth: [3, 3],
      compact: { farEye: [4, -2], nose: [3, 0], mouth: [1, 2] },
    },
  };
  const rules = {
    revision: "3.0.0",
    name: "Original C · Soft Fantasy",
    source: "인간 SE 31×64",
    projection: "2:1",
    tile: [64, 32],
    level: 16,
    pivot: [64, 103],
    light: "좌상단의 따뜻한 빛 · 아래와 오른쪽은 한 단계 어둡게",
    outline: "짙은 갈색 외곽선 1px 중심 · 그늘에서만 두께 증가",
    detail: "명암 덩어리 우선 · 눈과 금속에 작은 강조점",
    shadow: "지면 접촉부에서 오른쪽 아래로 짧게",
    sampling: "정수 좌표 · 최근접 보간 · 알파 0 또는 255",
    thresholds: { minColors: 5, minTones: 3, noise: 3, edgeDark: 0.35 },
    rampOrder: ["외곽", "깊은 그림자", "그림자", "기본색", "빛", "반사광"],
  };
  function inspect(px, w, colors = palette) {
    const used = new Set(),
      tones = new Set(),
      errors = [],
      warnings = [],
      noise = [];
    let edges = 0,
      dark = 0,
      n = 0,
      bright = 0,
      l = 0,
      r = 0,
      ln = 0,
      rn = 0;
    const lum = colors.map((h) =>
      h
        ? 0.2126 * parseInt(h.slice(1, 3), 16) +
          0.7152 * parseInt(h.slice(3, 5), 16) +
          0.0722 * parseInt(h.slice(5), 16)
        : 0,
    );
    for (let i = 0; i < px.length; i++) {
      const v = px[i];
      if (!v) continue;
      used.add(v);
      n++;
      const x = i % w,
        y = Math.floor(i / w),
        a = lum[v];
      tones.add(Math.floor(a / 48));
      if (a > 200) bright++;
      const around = [
        x ? px[i - 1] : 0,
        x < w - 1 ? px[i + 1] : 0,
        px[i - w],
        px[i + w],
      ];
      if (around.some((t) => !t)) {
        edges++;
        if (a < 100) dark++;
      }
      if (
        !around.some(Boolean) &&
        ![i - w - 1, i - w + 1, i + w - 1, i + w + 1].some((j) => px[j])
      )
        noise.push([x, y]);
      if (x < w / 2) {
        l += a;
        ln++;
      } else {
        r += a;
        rn++;
      }
    }
    const t = rules.thresholds;
    if (used.size < t.minColors || tones.size < t.minTones)
      errors.push(
        "단색 또는 명암 부족 · 조립 원화 5색 이상, 밝기 구간 3개 이상 필요",
      );
    if (noise.length > t.noise)
      warnings.push("고립 픽셀 " + noise.length + "개 · 이펙트 여부 확인");
    if (edges && dark / edges < t.edgeDark)
      warnings.push("외곽의 어두운 색 비중이 낮습니다. 윤곽선 확인");
    if (n && bright / n > 0.45) warnings.push("밝은 픽셀 과다 · 광원 확인");
    return {
      errors,
      warnings,
      metrics: {
        colors: used.size,
        tones: tones.size,
        pixels: n,
        isolated: noise.length,
        noise: noise.slice(0, 32),
        edgeDark: Math.round((100 * dark) / (edges || 1)),
        lightBalance: Math.round(l / (ln || 1) - r / (rn || 1)),
      },
    };
  }
  return {
    palette: Object.freeze(palette),
    materials,
    rules,
    starter,
    inspect,
  };
})();
