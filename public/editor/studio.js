(function () {
  "use strict";
  const C = window.C64,
    $ = (s) => document.querySelector(s),
    $$ = (s) => Array.from(document.querySelectorAll(s)),
    STORE = "pixel-forge-C64-ISO.3";
  let project = ForgeLibrary.project(),
    storedInvalid = false;
  try {
    let p = JSON.parse(
      localStorage.getItem(STORE) ||
        localStorage.getItem("pixel-forge-C64-ISO.2") ||
        "null",
    );
    if (p) {
      p = C.migrate(p);
      if (C.check(p).valid) project = ForgeLibrary.refreshStarter(p, project);
      else storedInvalid = true;
    }
  } catch (e) {
    storedInvalid = true;
  }
  let sel = "c-master-head",
    filter = "all",
    tab = "studio",
    dir = "se",
    action = "idle",
    frame = 0,
    tool = "brush",
    color = 3,
    preview = "assembly",
    zoom = 2,
    bone = "head",
    playing = false,
    last = 0,
    history = [],
    future = [],
    stroke = null,
    saveTimer = null,
    materialFilter = "mixed",
    comparisonPlaying = false,
    batchResult = null;
  const ownAssets = () =>
      project.assets.filter((a) => a.raceId === project.activeRace),
    $asset = () => ownAssets().find((a) => a.id === sel),
    k = () => C.key(dir, action, frame),
    slot = () => C.SLOTS[$asset()?.slot],
    find = (id) => project.assets.find((a) => a.id === id),
    rgb = C.PALETTE.map((h) =>
      h
        ? [
            parseInt(h.slice(1, 3), 16),
            parseInt(h.slice(3, 5), 16),
            parseInt(h.slice(5, 7), 16),
            255,
          ]
        : [0, 0, 0, 0],
    );
  const el = (t, cl, txt) => {
    let e = document.createElement(t);
    if (cl) e.className = cl;
    if (txt !== undefined) e.textContent = txt;
    return e;
  };
  const opt = (v, txt) => {
    let o = el("option", "", txt);
    o.value = v;
    return o;
  };
  function toast(s, err = false) {
    $("#toast").textContent = s;
    $("#toast").className = err ? "bad" : "";
  }
  function store() {
    window.dispatchEvent(new Event("forge-change"));
    clearTimeout(saveTimer);
    $("#saved").textContent = "변경됨";
    saveTimer = setTimeout(() => {
      try {
        localStorage.setItem(STORE, JSON.stringify(project));
        $("#saved").textContent = "로컬 저장됨";
      } catch (e) {
        $("#saved").textContent = "JSON 백업 필요";
        toast("브라우저 저장소 사용 불가 · JSON으로 백업하세요.", true);
      }
    }, 180);
  }
  function remember() {
    history.push(C.copy(project));
    if (history.length > 20) history.shift();
    future = [];
    buttons();
  }
  function change(fn, msg) {
    remember();
    try {
      fn();
      batchResult = null;
      store();
      renderAll();
      if (msg) toast(msg);
    } catch (e) {
      project = history.pop();
      renderAll();
      toast(e.message, true);
    }
  }
  function undo() {
    if (!history.length) return;
    future.push(C.copy(project));
    project = history.pop();
    store();
    renderAll();
    toast("실행 취소");
  }
  function redo() {
    if (!future.length) return;
    history.push(C.copy(project));
    project = future.pop();
    store();
    renderAll();
    toast("다시 실행");
  }
  function buttons() {
    let a = $asset();
    $("#undo").disabled = !history.length;
    $("#redo").disabled = !future.length;
    $("#equip").disabled = !a;
    for (let id of ["remove", "rename", "lock", "import-png", "clear"])
      $("#" + id).disabled = !a || a.locked;
    $("#duplicate").disabled = !a;
    $("#copy-frame").disabled = !a;
    $("#asset-material").disabled = !a || a.locked;
    $("#asset-reuse").disabled = !a || a.locked;
  }
  function makeId(s) {
    let id;
    do {
      id =
        s +
        "-" +
        Date.now().toString(36) +
        "-" +
        Math.random().toString(36).slice(2, 6);
    } while (find(id));
    return id;
  }
  function editable(a) {
    if (!a) throw Error("파츠를 선택해 주세요.");
    if (a.locked) {
      let b = C.duplicate(a, makeId(a.slot));
      project.assets.push(b);
      if (project.loadout[a.slot] === a.id) project.loadout[a.slot] = b.id;
      sel = b.id;
      return b;
    }
    return a;
  }
  function choose(a) {
    if (sel !== a.id) $("#mask-edit").checked = false;
    sel = a.id;
    renderAll();
  }
  function pixelsTo(canvas, p, w = C.W, h = C.H) {
    canvas.width = w;
    canvas.height = h;
    let x = canvas.getContext("2d"),
      im = x.createImageData(w, h);
    for (let i = 0; i < p.length; i++) im.data.set(rgb[p[i]] || rgb[0], i * 4);
    x.putImageData(im, 0, 0);
    x.imageSmoothingEnabled = false;
  }
  function drawPic(ctx, p, scale, offsetX = 0, offsetY = 0, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    for (let i = 0; i < p.length; i++) {
      let n = p[i];
      if (n) {
        ctx.fillStyle = C.PALETTE[n];
        ctx.fillRect(
          offsetX + (i % C.W) * scale,
          offsetY + Math.floor(i / C.W) * scale,
          scale,
          scale,
        );
      }
    }
    ctx.restore();
  }
  function placeSelected(a) {
    let pl = C.placement(project, a, dir, action, frame),
      pixels = C.blank();
    for (let i = 0; i < C.N; i++)
      if (pl.source.pixels[i]) {
        let j = C.targetPixel(i, pl.d, pl.flip);
        if (j >= 0) pixels[j] = pl.source.pixels[i];
      }
    return pixels;
  }
  function drawEditor() {
    let a = $asset(),
      canvas = $("#editor-canvas"),
      s = 8,
      ctx = canvas.getContext("2d");
    canvas.width = canvas.height = C.W * s;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#22372b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    for (let y = 0; y < C.H; y += 4)
      for (let x = 0; x < C.W; x += 4) {
        ctx.fillStyle = ((x + y) / 4) % 2 ? "#294032" : "#25392d";
        ctx.fillRect(x * s, y * s, 4 * s, 4 * s);
      }
    if ($("#onion").checked && frame > 0) {
      let r = C.render(project, { direction: dir, action, frame: frame - 1 });
      drawPic(ctx, r.pixels, s, 0, 0, 0.22);
    }
    if ($("#master-guide").checked) {
      const m = C.referenceRender(project, dir);
      if (m.available) drawPic(ctx, m.pixels, s, 0, 0, 0.28);
    }
    if ($("#context").checked) {
      let r = C.render(project, { direction: dir, action, frame });
      drawPic(ctx, r.pixels, s, 0, 0, 0.34);
    }
    if (a) drawPic(ctx, placeSelected(a), s);
    if (a?.gear && $("#mask-edit").checked) {
      let pl = C.placement(project, a, dir, action, frame),
        mask = C.maskSource(a, k());
      ctx.fillStyle = "#f0a34faa";
      for (let i = 0; i < C.N; i++)
        if (mask[i]) {
          let j = C.targetPixel(i, pl.d, pl.flip);
          if (j >= 0) ctx.fillRect((j % C.W) * s, ((j / C.W) | 0) * s, s, s);
        }
    }
    if ($("#grid").checked) {
      ctx.strokeStyle = "#a2b8a01c";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i <= C.W; i++) {
        ctx.moveTo(i * s + 0.5, 0);
        ctx.lineTo(i * s + 0.5, canvas.height);
        ctx.moveTo(0, i * s + 0.5);
        ctx.lineTo(canvas.width, i * s + 0.5);
      }
      ctx.stroke();
    }
    // Exact ground and 64px standing silhouette guide; never written into art.
    ctx.strokeStyle = "#d7b97d88";
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(0, (C.GROUND[1] + 1) * s + 0.5);
    ctx.lineTo(canvas.width, (C.GROUND[1] + 1) * s + 0.5);
    ctx.moveTo(0, (C.GROUND[1] - C.profile(project).height + 1) * s + 0.5);
    ctx.lineTo(
      canvas.width,
      (C.GROUND[1] - C.profile(project).height + 1) * s + 0.5,
    );
    ctx.stroke();
    ctx.setLineDash([]);
    const fr = C.frameRect(C.profile(project));
    ctx.strokeStyle = "#88bdbb99";
    ctx.strokeRect(fr.x * s, fr.y * s, fr.w * s, fr.h * s);
    let pr = C.profile(project);
    ctx.strokeStyle = "#d7b97d44";
    ctx.strokeRect(
      (C.GROUND[0] - Math.floor(pr.width / 2)) * s,
      (C.GROUND[1] - pr.height + 1) * s,
      pr.width * s,
      pr.height * s,
    );
    if ($("#proportion-guide").checked) {
      let pr = C.profile(project),
        g = pr.guide[C.canonical(dir)],
        b = pr.rig[C.canonical(dir)].head[0],
        x = C.mirror(dir) ? 2 * C.GROUND[0] - b : b;
      ctx.strokeStyle = "#d9b07880";
      ctx.setLineDash([4, 5]);
      for (let y of [g.eyeY, g.shoulderY, g.hipY]) {
        ctx.beginPath();
        ctx.moveTo((C.GROUND[0] - pr.width / 2 - 4) * s, y * s);
        ctx.lineTo((C.GROUND[0] + pr.width / 2 + 4) * s, y * s);
        ctx.stroke();
      }
      ctx.strokeRect(
        (x - g.headW / 2) * s,
        (C.GROUND[1] - pr.height + 1) * s,
        g.headW * s,
        g.headH * s,
      );
      ctx.setLineDash([]);
    }
    if (a?.gear) {
      let g = a.gear,
        pl = C.placement(project, a, dir, action, frame),
        v = C.canonical(dir),
        point = g.anchor[v],
        x = point[0] + pl.d[0],
        y = point[1] + pl.d[1];
      if (pl.flip) x = 2 * C.GROUND[0] - x;
      ctx.strokeStyle = "#86c9cd88";
      ctx.strokeRect(
        (x - g.reach[0]) * s,
        (y - g.reach[1]) * s,
        2 * g.reach[0] * s,
        2 * g.reach[1] * s,
      );
      ctx.fillStyle = "#86c9cd";
      ctx.fillRect(x * s, y * s, s, s);
    }
    if ($("#bones").checked) {
      let b = C.bones(project, dir, action, frame);
      ctx.strokeStyle = "#e9d5a4aa";
      ctx.lineWidth = 2;
      for (let k of Object.keys(b)) {
        if (k === "torso") continue;
        let par =
          k === "mainHand" ? "nearArm" : k === "offHand" ? "farArm" : "torso";
        ctx.beginPath();
        ctx.moveTo((b[par][0] + 0.5) * s, (b[par][1] + 0.5) * s);
        ctx.lineTo((b[k][0] + 0.5) * s, (b[k][1] + 0.5) * s);
        ctx.stroke();
      }
      for (let [k, [x, y]] of Object.entries(b)) {
        ctx.fillStyle = k === bone ? "#f6d68b" : "#97d8b9";
        ctx.fillRect(x * s + 1, y * s + 1, s - 2, s - 2);
      }
    }
  }
  function renderLibrary() {
    let q = $("#search").value.toLowerCase().trim(),
      list = ownAssets().filter(
        (a) =>
          (filter === "all" || C.SLOTS[a.slot].kind === filter) &&
          (!q ||
            (a.name + " " + C.SLOTS[a.slot].name).toLowerCase().includes(q)),
      );
    if (!$asset()) sel = list[0]?.id || ownAssets()[0]?.id || null;
    let box = $("#assets");
    box.replaceChildren(
      ...list.map((a) => {
        let b = el("button", "asset" + (a.id === sel ? " active" : "")),
          c = el("canvas");
        let p = C.frameSource(a, k()).pixels;
        pixelsTo(c, p);
        let t = el("span");
        t.append(
          el("strong", "", a.name),
          el(
            "small",
            "",
            (a.locked ? "잠금 · " : "") +
              (project.loadout[a.slot] === a.id ? "장착" : "미장착") +
              " · " +
              C.SLOTS[a.slot].name,
          ),
        );
        b.dataset.id = a.id;
        b.append(c, t);
        b.onclick = () => choose(a);
        return b;
      }),
    );
    let a = $asset();
    $("#asset-details").textContent = a
      ? C.SLOTS[a.slot].name +
        " · " +
        C.SLOTS[a.slot].bone +
        " 본 · " +
        Object.keys(a.frames).length +
        " 작성 프레임"
      : "";
  }
  function renderEditor() {
    let a = $asset(),
      s = C.frameSource(a, k());
    $("#asset-name").textContent = a?.name || "파츠 선택";
    $("#lock-tag").textContent = a?.master
      ? "C MASTER"
      : a?.locked
        ? "LOCKED"
        : "EDITABLE";
    $("#lock-tag").style.opacity = a?.locked ? "1" : ".65";
    $("#editor-meta").textContent =
      (slot()?.name || "새 파츠 생성 필요") +
      " · " +
      k() +
      " · " +
      (s.exact ? "등록 원화" : s.source ? "재사용 초안" : "원화 없음");
    $("#editor-tip").textContent = a?.locked
      ? "원본은 픽셀 편집을 잠갔어. 복제하거나 현재 프레임 복제를 눌러 편집해."
      : "선택한 레이어만 수정돼. 현재 본 위치와 다른 장착 파츠를 확인하면서 그려.";
    $$("[data-tool]").forEach((e) =>
      e.classList.toggle("active", e.dataset.tool === tool),
    );
    buttons();
    renderGear();
    drawEditor();
  }
  function renderPalette() {
    let box = $("#palette"),
      indices = [0, ...C.MATERIALS[materialFilter].colors];
    box.replaceChildren(
      ...indices.map((i) => {
        let h = C.PALETTE[i],
          b = el(
            "button",
            "swatch" +
              (i === 0 ? " transparent" : "") +
              (i === color ? " active" : ""),
          );
        b.dataset.color = i;
        b.title = h || "투명";
        b.setAttribute("aria-label", h || "투명");
        if (h) b.style.background = h;
        b.onclick = () => {
          color = i;
          renderPalette();
        };
        return b;
      }),
    );
    $("#color-label").textContent = C.PALETTE[color] || "투명";
    let a = $asset();
    $("#asset-material").value = a?.material || "mixed";
    $("#asset-reuse").checked = !!a?.reuse;
    $("#material-filter").value = materialFilter;
    $("#material-note").textContent = a
      ? "원화 재질: " + C.MATERIALS[a.material].name
      : "";
  }
  function isoStage(r) {
    let canvas = $("#preview-canvas"),
      w = 320,
      h = 256;
    canvas.width = w;
    canvas.height = h;
    canvas.style.width = "320px";
    canvas.style.height = "auto";
    let ctx = canvas.getContext("2d"),
      [tw, th] = C.ISO.tile,
      hw = tw / 2,
      hh = th / 2;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#1a2b23";
    ctx.fillRect(0, 0, w, h);
    const top = (x, y, z) => [
      w / 2 + (x - y) * hw,
      88 + (x + y) * hh - z * C.ISO.level,
    ];
    function poly(a, col) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(...a[0]);
      for (let p of a.slice(1)) ctx.lineTo(...p);
      ctx.closePath();
      ctx.fill();
    }
    for (let v = 0; v < 7; v++)
      for (let x = 0; x < 4; x++) {
        let y = v - x;
        if (y < 0 || y >= 4) continue;
        let [sx, sy] = top(x, y, 0);
        poly(
          [
            [sx, sy - hh],
            [sx + hw, sy],
            [sx, sy + hh],
            [sx - hw, sy],
          ],
          (x + y) % 2 ? "#506e44" : "#59764a",
        );
        if (x === 3)
          poly(
            [
              [sx + hw, sy],
              [sx, sy + hh],
              [sx, sy + hh + C.ISO.level],
              [sx + hw, sy + C.ISO.level],
            ],
            "#374b35",
          );
        if (y === 3)
          poly(
            [
              [sx - hw, sy],
              [sx, sy + hh],
              [sx, sy + hh + C.ISO.level],
              [sx - hw, sy + C.ISO.level],
            ],
            "#445c3a",
          );
      }
    let [x, y] = top(1, 1, 0);
    ctx.fillStyle = "#364a32";
    ctx.beginPath();
    ctx.ellipse(x, y, 16, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    drawPic(ctx, r.pixels, 1, x - C.GROUND[0], y - C.GROUND[1]);
    ctx.fillStyle = "#d4d5b4";
    ctx.font = "12px sans-serif";
    ctx.fillText("64 × 32 TILE · 64px CHARACTER", 8, 15);
  }
  function comparisonStage(r) {
    let canvas = $("#preview-canvas"),
      m = C.referenceRender(project, dir);
    canvas.width = 272;
    canvas.height = 153;
    canvas.style.width = "272px";
    canvas.style.height = "auto";
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#20342a";
    ctx.fillRect(0, 0, 272, 153);
    ctx.fillStyle = "#b2c7ac";
    ctx.font = "10px sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("MASTER", 68, 13);
    ctx.fillText("CURRENT", 204, 13);
    ctx.fillStyle = "#3c5044";
    ctx.fillRect(135, 20, 1, 128);
    if (m.available) drawPic(ctx, m.pixels, 1, 4, 22);
    else {
      ctx.fillStyle = "#b7c6b2";
      ctx.fillText("미등록", 68, 86);
    }
    drawPic(ctx, r.pixels, 1, 140, 22);
  }
  function renderPreview() {
    let r = C.render(project, { direction: dir, action, frame }),
      canvas = $("#preview-canvas");
    $("#preview-zoom").disabled = preview !== "assembly";
    if (preview === "iso") isoStage(r);
    else if (preview === "compare") comparisonStage(r);
    else {
      pixelsTo(canvas, r.pixels);
      canvas.style.width = C.W * zoom + "px";
      canvas.style.height = "auto";
    }
    pixelsTo($("#native-canvas"), r.pixels);
    pixelsTo($("#double-canvas"), r.pixels);
    $("#preview-info").textContent =
      preview === "compare"
        ? "잠금 원화 ↔ 현재 조립 · 동일 픽셀 배율"
        : preview === "iso"
          ? "고정 2:1 투영 · 크기 검증용"
          : "현재 조립 프레임 · " + k() + " · " + zoom + "×";
    let comparison = C.compareMaster(project, dir),
      m = $("#master-status");
    m.textContent = comparison
      ? comparison.exact
        ? "기준 대기 원화와 픽셀 일치"
        : "기준 대기 원화 대비 차이 " + comparison.changed + "px · 시각 확인용"
      : "현재 종족/방향 기준 원화 미등록";
    m.className = "status-card " + (comparison?.exact ? "good" : "warn");
    let b = C.bounds(r.pixels),
      status = $("#render-status");
    status.textContent =
      (b ? "신체/장비 영역 " + b.w + " × " + b.h + "px" : "원화 없음") +
      " · " +
      (r.clipped ? "경계 이탈 " + r.clipped : "경계 정상") +
      "\n" +
      (r.missing.length
        ? "누락: " + r.missing.map((s) => C.SLOTS[s]?.name || s).join(", ")
        : "장착 파츠 정상") +
      (r.fallback.length
        ? "\n초안 재사용: " + r.fallback.map((s) => C.SLOTS[s].name).join(", ")
        : "");
    status.className =
      "status-card " +
      (r.clipped || r.missing.length
        ? "bad"
        : r.fallback.length
          ? "warn"
          : "good");
    let fr = C.frameReview(project, k());
    $("#frame-review").textContent =
      [...fr.errors, ...fr.warnings].join("\n") || "프레임 검사 정상";
    $("#frame-review").className =
      "status-card " +
      (fr.errors.length ? "bad" : fr.warnings.length ? "warn" : "good");
    $("#contact-frame").value = project.contacts[k()] || "";
    let p = project.poses[k()]?.[bone] || [0, 0];
    $("#bone-select").value = bone;
    $("#pose-x").value = p[0];
    $("#pose-y").value = p[1];
  }
  function renderLoadout() {
    let box = $("#loadout");
    box.replaceChildren(
      ...C.ORDER.map((s) => {
        let lab = el("label", "", C.SLOTS[s].name),
          sl = el("select");
        sl.setAttribute("aria-label", C.SLOTS[s].name);
        sl.dataset.slot = s;
        sl.append(opt("", C.BODY.includes(s) ? "미작성" : "없음"));
        for (let a of ownAssets().filter((a) => a.slot === s))
          sl.append(opt(a.id, a.name));
        sl.value = project.loadout[s] || "";
        sl.onchange = () =>
          change(() => {
            project.loadout[s] = sl.value || null;
          }, "장착 파츠 변경");
        lab.append(sl);
        return lab;
      }),
    );
  }
  function renderTimeline() {
    let box = $("#frames");
    box.replaceChildren(
      ...Array.from({ length: C.ACTIONS[action].n }, (_, i) => {
        let r = C.render(project, { direction: dir, action, frame: i }),
          b = el("button", "frame" + (i === frame ? " active" : "")),
          c = el("canvas");
        pixelsTo(c, r.pixels);
        let ok = C.approved(project, C.key(dir, action, i)),
          label = el("span");
        label.append(
          el("strong", "", String(i + 1).padStart(2, "0")),
          el(
            "small",
            ok ? "good" : r.missing.length ? "bad" : "warn",
            ok ? "승인" : r.missing.length ? "누락" : "초안",
          ),
        );
        b.dataset.frame = i;
        b.append(c, label);
        b.onclick = () => {
          frame = i;
          playing = false;
          preview = "assembly";
          renderAll();
        };
        return b;
      }),
    );
    $$("[data-dir]").forEach((b) =>
      b.classList.toggle("active", b.dataset.dir === dir),
    );
    $$("[data-action]").forEach((b) =>
      b.classList.toggle("active", b.dataset.action === action),
    );
    $("#play").textContent = playing ? "■ 정지" : "▶ 재생";
    $("#frame-status").textContent = C.approved(project, k())
      ? "승인됨 · 변경 시 자동 무효화"
      : "검토 전 · 초안";
    $("#progress").textContent = C.check(project).approved + " / 44 원화 승인";
  }
  function renderSpec() {
    let r = C.check(project);
    $("#validation").className = r.valid ? "good" : "bad";
    $("#validation").textContent =
      (r.valid ? "구조 · 원본 잠금 · 픽셀 규격 통과" : "검증 실패") +
      "\n" +
      r.approved +
      "/44 원화 승인\n" +
      r.errors.concat(r.warnings).join("\n");
    $("#source-hash").textContent = C.SOURCE_HASH;
    $("#master-hash").textContent = C.MASTER_PIXEL_HASH;
    pixelsTo($("#spec-master"), C.masterRender().pixels);
    $("#palette-count").textContent = C.PALETTE.length - 1 + "색 + 투명";
  }
  function renderAll() {
    if (!$asset()) sel = ownAssets()[0]?.id || null;
    $("#project-name").value = project.name;
    $("#race-select").replaceChildren(
      ...Object.values(project.profiles).map((p) =>
        opt(p.id, p.name + " · " + p.height + "px"),
      ),
    );
    $("#race-select").value = project.activeRace;
    $$("[data-preview]").forEach((e) =>
      e.classList.toggle("active", e.dataset.preview === preview),
    );
    if (tab === "spec") {
      renderSpec();
      return;
    }
    if (tab === "profiles") {
      renderProfiles();
      return;
    }
    if (tab === "compare") {
      renderComparison();
      return;
    }
    if (tab === "versions") {
      renderVersions();
      return;
    }
    if (tab === "world") {
      renderWorld();
      return;
    }
    renderLibrary();
    renderEditor();
    renderPreview();
    renderLoadout();
    renderTimeline();
    renderPalette();
  }
  function pointer(e) {
    let rc = $("#editor-canvas").getBoundingClientRect();
    return [
      Math.floor(((e.clientX - rc.left) * C.W) / rc.width),
      Math.floor(((e.clientY - rc.top) * C.H) / rc.height),
    ];
  }
  function strokePoint(e, a) {
    let [x, y] = pointer(e),
      pl = C.placement(project, a, dir, action, frame);
    return C.sourcePoint(x, y, pl.d, pl.flip);
  }
  function brush(p, x, y, v) {
    if (x >= 0 && x < C.W && y >= 0 && y < C.H) p[y * C.W + x] = v;
  }
  function line(p, a, b, v) {
    let [x, y] = a,
      [u, w] = b,
      dx = Math.abs(u - x),
      sx = x < u ? 1 : -1,
      dy = -Math.abs(w - y),
      sy = y < w ? 1 : -1,
      z = dx + dy;
    while (true) {
      brush(p, x, y, v);
      if (x === u && y === w) break;
      let q = 2 * z;
      if (q >= dy) {
        z += dy;
        x += sx;
      }
      if (q <= dx) {
        z += dx;
        y += sy;
      }
    }
  }
  function fill(p, x, y, v) {
    let from = p[y * C.W + x];
    if (from === v) return;
    let todo = [[x, y]];
    while (todo.length) {
      let [a, b] = todo.pop(),
        i = b * C.W + a;
      if (a < 0 || b < 0 || a >= C.W || b >= C.H || p[i] !== from) continue;
      p[i] = v;
      todo.push([a - 1, b], [a + 1, b], [a, b - 1], [a, b + 1]);
    }
  }
  let ec = $("#editor-canvas");
  ec.onpointerdown = (e) => {
    if (e.button !== 0) return;
    let a = $asset();
    if (!a) return;
    let pos = strokePoint(e, a);
    if (!pos) return;
    let [x, y] = pos,
      mask = !!(a.gear && $("#mask-edit").checked),
      src = mask ? C.maskSource(a, k()) : C.frameSource(a, k()).pixels;
    if (tool === "pick" && !mask) {
      color = src[y * C.W + x];
      renderPalette();
      return;
    }
    if (a.locked) {
      toast("잠긴 원본은 수정할 수 없어. 복제 · 편집을 선택해.", true);
      return;
    }
    playing = false;
    remember();
    stroke = { pid: e.pointerId, a, px: src, last: pos, key: k(), mask };
    ec.setPointerCapture(e.pointerId);
    let v = tool === "erase" ? 0 : mask ? 1 : color;
    if (tool === "fill") fill(stroke.px, x, y, v);
    else brush(stroke.px, x, y, v);
    if (mask) {
      a.gear.mode = "mask";
      a.gear.masks[stroke.key] = C.packed(stroke.px);
    } else a.frames[stroke.key] = C.packed(stroke.px);
    drawEditor();
    renderPreview();
  };
  ec.onpointermove = (e) => {
    let [x, y] = pointer(e);
    $("#cursor").textContent = "x " + x + " · y " + y;
    if (!stroke || stroke.pid !== e.pointerId) return;
    let p = strokePoint(e, stroke.a);
    if (!p) return;
    line(
      stroke.px,
      stroke.last,
      p,
      tool === "erase" ? 0 : stroke.mask ? 1 : color,
    );
    stroke.last = p;
    if (stroke.mask) stroke.a.gear.masks[stroke.key] = C.packed(stroke.px);
    else stroke.a.frames[stroke.key] = C.packed(stroke.px);
    drawEditor();
  };
  function endStroke() {
    if (!stroke) return;
    stroke = null;
    store();
    renderAll();
    toast("원화 변경 · 승인 상태 자동 검증");
  }
  ec.onpointerup = ec.onpointercancel = ec.onlostpointercapture = endStroke;
  function download(data, name, type) {
    let b = data instanceof Blob ? data : new Blob([data], { type }),
      u = URL.createObjectURL(b),
      a = el("a");
    a.href = u;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  }
  function json(p, name) {
    download(JSON.stringify(p, null, 2), name, "application/json");
  }
  function png(p, w, h, name) {
    let c = el("canvas");
    pixelsTo(c, p, w, h);
    c.toBlob((b) => download(b, name, "image/png"), "image/png");
  }
  function copyCurrent(a) {
    let src = C.frameSource(a, k()),
      m = a?.gear ? C.maskSource(a, k()) : null;
    a = editable(a);
    a.frames[k()] = C.packed(src.pixels);
    if (m && m.some(Boolean)) a.gear.masks[k()] = C.packed(m);
    return a;
  }
  function materialize() {
    change(() => {
      for (let s of C.ORDER) {
        let a = find(project.loadout[s]);
        if (!a) continue;
        let f = C.frameSource(a, k());
        if (!f.exact) {
          a = editable(a);
          a.frames[k()] = C.packed(f.pixels);
        }
      }
    }, "현재 조립 파츠의 프레임을 명시적으로 생성했어. 원화와 경계를 직접 검토해 줘.");
  }
  function showDialog(id) {
    $("#" + id).showModal();
  }
  $$("[data-tab]").forEach(
    (b) =>
      (b.onclick = () => {
        tab = b.dataset.tab;
        playing = false;
        comparisonPlaying = false;
        for (let t of [
          "studio",
          "spec",
          "profiles",
          "compare",
          "versions",
          "world",
        ])
          $("#" + t).hidden = tab !== t;
        $$("[data-tab]").forEach((x) => x.classList.toggle("active", x === b));
        renderAll();
      }),
  );
  $$("[data-filter]").forEach(
    (b) =>
      (b.onclick = () => {
        filter = b.dataset.filter;
        $$("[data-filter]").forEach((x) =>
          x.classList.toggle("active", x === b),
        );
        renderLibrary();
      }),
  );
  $("#search").oninput = renderLibrary;
  $("#new-slot").replaceChildren(
    ...C.ORDER.map((s) => opt(s, C.SLOTS[s].name)),
  );
  $("#new").onclick = () => {
    $("#new-slot").value = $asset()?.slot || "head";
    $("#new-name").value = "";
    showDialog("new-dialog");
  };
  $("#new-form").onsubmit = (e) => {
    e.preventDefault();
    let s = $("#new-slot").value,
      n = $("#new-name").value.trim();
    if (!n) return;
    change(() => {
      let base =
          ownAssets().find((a) => a.slot === s && a.master) ||
          ownAssets().find((a) => a.slot === s),
        a =
          $("#new-mode").value === "template" && base
            ? C.duplicate(base, makeId(s))
            : C.newAsset(s, n, makeId(s), project);
      a.name = n;
      project.assets.push(a);
      sel = a.id;
      if (!project.loadout[s] && C.BODY.includes(s)) project.loadout[s] = a.id;
    }, "새 파츠 추가");
    $("#new-dialog").close();
  };
  $("#duplicate").onclick = () =>
    change(() => {
      let a = C.duplicate($asset(), makeId($asset().slot));
      project.assets.push(a);
      sel = a.id;
    }, "원본 보존 · 편집 복제 생성");
  $("#equip").onclick = () =>
    change(() => (project.loadout[$asset().slot] = sel), "장착 완료");
  $("#rename").onclick = () => {
    let n = prompt("파츠 이름", $asset().name)?.trim();
    if (n) change(() => ($asset().name = n), "이름 수정");
  };
  $("#remove").onclick = () => {
    let a = $asset();
    if (a.locked || project.loadout[a.slot] === a.id) {
      toast("잠겼거나 장착 중인 파츠는 삭제할 수 없어.", true);
      return;
    }
    if (confirm("파츠를 삭제할까요?"))
      change(() => {
        project.assets = project.assets.filter((b) => b.id !== a.id);
        sel = ownAssets()[0]?.id || null;
      }, "삭제 완료");
  };
  $("#lock").onclick = () => {
    if (confirm("이 파츠 원화를 잠글까요? 이후에는 복제로 수정합니다."))
      change(() => {
        let a = $asset();
        a.locked = true;
        a.lockHash = C.assetHash(a);
      }, "원화 잠금");
  };
  $("#copy-frame").onclick = () =>
    change(
      () => copyCurrent($asset()),
      "현재 프레임 원화 복제 · 마스터는 유지",
    );
  $("#clear").onclick = () => {
    if (confirm("선택 프레임을 지울까요?"))
      change(() => ($asset().frames[k()] = []), "프레임 비우기");
  };
  $("#undo").onclick = undo;
  $("#redo").onclick = redo;
  $$("[data-tool]").forEach(
    (b) =>
      (b.onclick = () => {
        tool = b.dataset.tool;
        renderEditor();
      }),
  );
  for (let s of [
    "grid",
    "bones",
    "context",
    "proportion-guide",
    "master-guide",
    "onion",
  ])
    $("#" + s).onchange = drawEditor;
  $("#preview-zoom").onchange = (e) => {
    zoom = C.clamp(Number(e.target.value) || 2, 1, 3);
    renderPreview();
  };
  $("#ref-toggle").onclick = () => {
    $("#reference-box").hidden = !$("#reference-box").hidden;
    $("#ref-toggle").textContent = $("#reference-box").hidden
      ? "원본 보기"
      : "원본 닫기";
  };
  $$("[data-preview]").forEach(
    (b) =>
      (b.onclick = () => {
        preview = b.dataset.preview;
        $$("[data-preview]").forEach((x) =>
          x.classList.toggle("active", x === b),
        );
        renderPreview();
      }),
  );
  $$("[data-dir]").forEach(
    (b) =>
      (b.onclick = () => {
        dir = b.dataset.dir;
        frame = 0;
        playing = false;
        preview = "assembly";
        renderAll();
      }),
  );
  $("#actions").replaceChildren(
    ...Object.entries(C.ACTIONS).map(([a, o]) => {
      let b = el("button", "", o.name);
      b.dataset.action = a;
      b.onclick = () => {
        action = a;
        frame = 0;
        playing = false;
        preview = "assembly";
        renderAll();
      };
      return b;
    }),
  );
  $("#play").onclick = () => {
    playing = !playing;
    last = 0;
    renderTimeline();
  };
  $("#draft").onclick = () => {
    if (
      confirm(
        "현재 방향/동작의 공통 본 이동 초안을 생성할까요? 기존 본 설정은 대체되고 해당 프레임 승인은 자동으로 다시 검사됩니다.",
      )
    )
      change(() => {
        for (let i = 0; i < C.ACTIONS[action].n; i++)
          project.poses[C.key(dir, action, i)] = C.draftPose(
            action,
            i,
            project,
          );
      }, "포즈 초안 생성 · 실제 원화 완성 필요");
  };
  $("#materialize").onclick = materialize;
  $("#copy-previous").onclick = () => {
    if (frame === 0) {
      toast("첫 프레임에는 이전 프레임이 없어.", true);
      return;
    }
    change(() => {
      let a = $asset(),
        f = C.frameSource(a, C.key(dir, action, frame - 1));
      let m = a.gear ? C.maskSource(a, C.key(dir, action, frame - 1)) : null;
      a = editable(a);
      a.frames[k()] = C.packed(f.pixels);
      if (m && m.some(Boolean)) a.gear.masks[k()] = C.packed(m);
    }, "선택 파츠 이전 프레임 복사");
  };
  $("#approve").onclick = () => {
    if (
      confirm(
        "현재 조립 원화를 직접 확인했나요? 원화와 본 위치가 바뀌면 승인이 자동 무효화됩니다.",
      )
    )
      change(() => C.approve(project, k()), "프레임 승인 완료");
  };
  $("#bone-select").replaceChildren(
    ...Object.keys(C.RIG).map((b) => opt(b, b)),
  );
  $("#bone-select").onchange = (e) => {
    bone = e.target.value;
    renderPreview();
    drawEditor();
  };
  for (let s of ["pose-x", "pose-y"])
    $("#" + s).onchange = () =>
      change(() => {
        project.poses[k()] ??= {};
        project.poses[k()][bone] = ["pose-x", "pose-y"].map((i) =>
          C.clamp(
            Math.round(Number($("#" + i).value) || 0),
            -C.POSE_LIMIT,
            C.POSE_LIMIT,
          ),
        );
      }, "공통 관절 위치 변경");
  $("#pose-reset").onclick = () =>
    change(() => {
      if (project.poses[k()]) delete project.poses[k()][bone];
    }, "선택 본 위치 복원");
  $("#strip").onclick = () =>
    change(() => {
      for (let s of C.GEAR) project.loadout[s] = null;
    }, "장비 해제");
  $("#load").onclick = () => $("#file").click();
  $("#file").onchange = async (e) => {
    let f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const raw = JSON.parse(await f.text()),
        p = raw.standard === C.STANDARD ? raw : C.migrate(raw),
        v = C.check(p);
      if (!v.valid) throw Error(v.errors.join(" / "));
      if (
        confirm(
          "현재 프로젝트를 불러온 JSON으로 바꿀까요? 이전 v1·v2 규격은 승인을 초기화하고 원화를 이관합니다.",
        )
      )
        change(() => {
          project = p;
          sel = ownAssets()[0]?.id || null;
        }, "프로젝트 불러오기");
    } catch (e) {
      toast(e.message, true);
    }
  };
  $("#save").onclick = $("#export-project").onclick = () =>
    json(project, "c64-v2-project.json");
  $("#project-name").onchange = (e) =>
    change(
      () => (project.name = e.target.value.trim() || "Original C · Multi-race"),
      "프로젝트 이름 변경",
    );
  async function decodePNG(f, w, h, strict = false) {
    let im = await createImageBitmap(f);
    try {
      if (im.width !== w || im.height !== h)
        throw Error(w + "×" + h + " PNG 규격 불일치");
      let c = el("canvas");
      c.width = w;
      c.height = h;
      let ctx = c.getContext("2d");
      ctx.drawImage(im, 0, 0);
      let d = ctx.getImageData(0, 0, w, h).data,
        p = Array(w * h).fill(0),
        changed = 0;
      for (let i = 0; i < p.length; i++) {
        let x = i * 4;
        if (d[x + 3] === 0) continue;
        let idx = rgb.findIndex(
          (v) =>
            v[3] === 255 &&
            v[0] === d[x] &&
            v[1] === d[x + 1] &&
            v[2] === d[x + 2] &&
            d[x + 3] === 255,
        );
        if (idx < 0) {
          changed++;
          if (d[x + 3] >= 128) p[i] = C.colorIndex([d[x], d[x + 1], d[x + 2]]);
        } else p[i] = idx;
      }
      if (
        changed &&
        (strict ||
          !confirm(
            "팔레트/알파 범위 밖 " + changed + "px를 C 팔레트로 변환할까요?",
          ))
      )
        throw Error("고정 팔레트/알파에 맞는 PNG 필요");
      return p;
    } finally {
      im.close();
    }
  }
  $("#import-png").onclick = () => $("#png-file").click();
  $("#png-file").onchange = async (e) => {
    let f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    let a = $asset(),
      key = k(),
      before = project;
    if (!a || a.locked) return;
    try {
      let im = await createImageBitmap(f),
        w = im.width,
        h = im.height;
      im.close();
      let fr = C.frameRect(C.profile(project)),
        p;
      if (w === C.W && h === C.H) p = await decodePNG(f, C.W, C.H);
      else if (w === fr.w && h === fr.h) {
        let q = await decodePNG(f, w, h);
        p = C.blank();
        for (let y = 0; y < h; y++)
          for (let x = 0; x < w; x++)
            p[(y + fr.y) * C.W + x + fr.x] = q[y * w + x];
      } else
        throw Error(
          "128×128 작업 또는 " +
            fr.w +
            "×" +
            fr.h +
            " 종족 출력 프레임 PNG 필요",
        );
      if (project !== before || !project.assets.includes(a) || a.locked)
        throw Error("작업 변경됨. 다시 가져오세요.");
      change(() => (a.frames[key] = C.packed(p)), "PNG 무손실 좌표 가져오기");
    } catch (e) {
      toast(e.message, true);
    }
  };
  $("#exports").onclick = () => {
    let r = C.check(project);
    $("#export-summary").textContent = r.valid
      ? "구조 검증 통과 · " +
        r.approved +
        "/44 승인\n승인 PNG에는 승인된 프레임만 포함돼."
      : "검증 실패: " + r.errors.join(" / ");
    $$("[data-export]").forEach(
      (b) =>
        (b.disabled =
          !r.valid ||
          (b.dataset.export.startsWith("approved") &&
            (!r.approved || C.regressions(project).changed.length > 0))),
    );
    showDialog("export-dialog");
  };
  $$("[data-export]").forEach(
    (b) =>
      (b.onclick = () => {
        let [kind, format] = b.dataset.export.split("-");
        try {
          let a = C.atlas(project, {
              draft: kind === "draft",
              parts: kind === "parts",
            }),
            n = "c64-" + project.activeRace + "-" + kind + "-atlas";
          if (format === "png") png(a.pixels, a.w, a.h, n + ".png");
          else json(a.metadata, n + ".json");
          toast("내보내기 완료");
        } catch (e) {
          toast(e.message, true);
        }
      }),
  );
  $$("[data-close]").forEach(
    (b) => (b.onclick = () => $("#" + b.dataset.close).close()),
  );
  $("#reset").onclick = () => {
    if (
      confirm("현재 프로젝트를 초기화할까요? 먼저 JSON을 저장하는 것을 권장해.")
    )
      change(() => {
        project = ForgeLibrary.project();
        sel = "c-master-head";
        dir = "se";
        frame = 0;
        action = "idle";
      }, "초기 프로젝트 복원");
  };
  $("#master-download").onclick = () => {
    let a = el("a");
    a.href = "./C64MasterPNG.png";
    a.download = "c64-human-master.png";
    a.click();
  };
  $("#restore-master").onclick = () => {
    if (
      confirm(
        "현재 장착 조합과 SE 기본 대기 포즈만 마스터로 되돌릴까요? 만든 파츠와 다른 프레임은 유지됩니다.",
      )
    )
      change(() => {
        C.switchRace(project, "human");
        project.loadout = C.initial().loadout;
        delete project.poses[C.SE0];
        sel = "c-master-head";
        dir = "se";
        action = "idle";
        frame = 0;
        preview = "assembly";
      }, "기준 조합 복원 · 작성 파츠 보존");
  };
  $("#validate").onclick = () => {
    renderSpec();
    toast(C.check(project).valid ? "규격 검사 통과" : "규격 검사 실패");
  };
  document.addEventListener("keydown", (e) => {
    if (
      ["INPUT", "SELECT", "TEXTAREA"].includes(
        document.activeElement?.tagName,
      ) ||
      document.querySelector("dialog[open]")
    )
      return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
      e.preventDefault();
      e.shiftKey ? redo() : undo();
      return;
    }
    let t = { b: "brush", e: "erase", f: "fill", i: "pick" }[
      e.key.toLowerCase()
    ];
    if (t) {
      tool = t;
      renderEditor();
    }
  });
  function tick(now) {
    if (playing && tab === "studio") {
      if (!last) last = now;
      if (now - last >= C.ACTIONS[action].ms) {
        frame = (frame + 1) % C.ACTIONS[action].n;
        last = now;
        drawEditor();
        renderPreview();
        $$("[data-frame]").forEach((b) =>
          b.classList.toggle("active", +b.dataset.frame === frame),
        );
        $("#frame-status").textContent = C.approved(project, k())
          ? "승인됨"
          : "초안";
      }
    }
    if (comparisonPlaying && tab === "compare") {
      if (!last) last = now;
      let a = $("#compare-action").value || "idle";
      if (now - last >= C.ACTIONS[a].ms) {
        $("#compare-frame").value = String(
          (Number($("#compare-frame").value) + 1) % C.ACTIONS[a].n,
        );
        last = now;
        renderComparison(false);
      }
    }
    requestAnimationFrame(tick);
  }
  /* v2 race, material, mask, comparison, version, and world controls. */
  function inputNum(id) {
    let raw = $("#" + id).value;
    if (raw === "" || !Number.isInteger(Number(raw)))
      throw Error("정수 입력 필요: " + id);
    return Number(raw);
  }
  function ensureValid() {
    let v = C.check(project);
    if (!v.valid) throw Error(v.errors.join(" / "));
  }
  const contactNames = {
    off: "검사 안 함",
    either: "한쪽 이상",
    near: "가까운 발",
    far: "먼 발",
    both: "양발",
    air: "공중",
  };
  const fillSelect = (id, opts) =>
    $("#" + id).replaceChildren(...opts.map(([v, n]) => opt(v, n)));
  fillSelect("contact-frame", [
    ["", "종족 동작 기본값"],
    ...C.CONTACT.map((x) => [x, contactNames[x]]),
  ]);
  for (let id of ["material-filter", "asset-material"])
    fillSelect(
      id,
      Object.entries(C.MATERIALS).map(([k, m]) => [k, m.name]),
    );
  $("#material-filter").onchange = (e) => {
    materialFilter = e.target.value || "mixed";
    if (!C.MATERIALS[materialFilter].colors.includes(color))
      color = C.MATERIALS[materialFilter].colors[0];
    renderPalette();
  };
  $("#asset-reuse").onchange = (e) => {
    let a = $asset();
    if (a && !a.locked)
      change(() => (a.reuse = e.target.checked), "방향별 원화 재사용 설정");
  };
  $("#asset-material").onchange = (e) => {
    let a = $asset();
    if (a && !a.locked)
      change(() => (a.material = e.target.value), "재질 가이드 지정");
  };
  $("#race-select").onchange = (e) =>
    change(() => {
      C.switchRace(project, e.target.value);
      sel = ownAssets()[0]?.id || null;
      dir = "se";
      action = "idle";
      frame = 0;
      playing = false;
      $("#mask-edit").checked = false;
    }, "종족 전환");
  $("#seed-body").onclick = () =>
    change(() => {
      for (let s of C.BODY) {
        if (project.loadout[s]) continue;
        let a = ownAssets().find((a) => a.slot === s);
        if (!a) {
          a = C.newAsset(
            s,
            C.profile(project).name + " · " + C.SLOTS[s].name,
            makeId(s),
            project,
          );
          project.assets.push(a);
        }
        project.loadout[s] = a.id;
      }
      sel = project.loadout.head;
    }, "빈 신체 슬롯 생성 · 원화를 직접 작성하세요");
  $("#contact-frame").onchange = (e) =>
    change(() => {
      if (e.target.value) project.contacts[k()] = e.target.value;
      else delete project.contacts[k()];
    }, "프레임 접지 조건 설정");
  function renderGear() {
    let a = $asset(),
      g = a?.gear,
      elPanel = $("#gear-panel");
    elPanel.hidden = !g;
    if (!g) {
      $("#mask-edit").checked = false;
      return;
    }
    let v = C.canonical(dir);
    $("#gear-design").value = g.design;
    $("#gear-mode").value = g.mode;
    $("#anchor-x").value = g.anchor[v][0];
    $("#anchor-y").value = g.anchor[v][1];
    $("#reach-x").value = g.reach[0];
    $("#reach-y").value = g.reach[1];
    $("#gear-targets").replaceChildren(
      ...C.BODY.map((s) => {
        let lab = el("label"),
          cb = el("input");
        cb.setAttribute("type", "checkbox");
        cb.id = "target-" + s;
        cb.checked = g.targets.includes(s);
        cb.disabled = a.locked;
        lab.append(cb, el("span", "", C.SLOTS[s].name));
        return lab;
      }),
    );
    for (let id of [
      "gear-design",
      "gear-mode",
      "anchor-x",
      "anchor-y",
      "reach-x",
      "reach-y",
      "gear-apply",
      "mask-edit",
      "mask-clear",
    ])
      $("#" + id).disabled = a.locked;
    if (a.locked) $("#mask-edit").checked = false;
  }
  $("#gear-apply").onclick = () =>
    change(() => {
      let a = $asset();
      if (!a?.gear || a.locked) throw Error("편집 가능한 장비 선택");
      let g = a.gear;
      g.design = $("#gear-design").value.trim();
      g.mode = $("#gear-mode").value;
      g.anchor[C.canonical(dir)] = [inputNum("anchor-x"), inputNum("anchor-y")];
      g.reach = [inputNum("reach-x"), inputNum("reach-y")];
      g.targets = C.BODY.filter((s) => $("#target-" + s).checked);
      ensureValid();
    }, "장비 장착점·영역·마스크 설정");
  $("#mask-edit").onchange = () => {
    if ($("#mask-edit").checked && (!$asset()?.gear || $asset().locked))
      $("#mask-edit").checked = false;
    drawEditor();
  };
  $("#mask-clear").onclick = () =>
    change(() => {
      let a = $asset();
      if (!a?.gear || a.locked) throw Error("편집 가능한 장비 선택");
      a.gear.masks[k()] = [];
    }, "현재 마스크 비우기");
  const showGuide = (
    canvas,
    q,
    d = "se",
    act = "idle",
    f = 0,
    loadout = q.loadout,
    scale = 1,
  ) => {
    canvas.width = C.W;
    canvas.height = C.H;
    canvas.style.width = C.W * scale + "px";
    const ctx = canvas.getContext("2d"),
      pr = C.profile(q),
      r = C.render(q, { direction: d, action: act, frame: f, loadout });
    ctx.fillStyle = "#192b22";
    ctx.fillRect(0, 0, C.W, C.H);
    ctx.strokeStyle = "#7b927e";
    ctx.beginPath();
    ctx.moveTo(0, C.GROUND[1] + 0.5);
    ctx.lineTo(C.W, C.GROUND[1] + 0.5);
    ctx.stroke();
    ctx.strokeStyle = "#bdc29b80";
    ctx.strokeRect(
      C.GROUND[0] - Math.floor(pr.width / 2),
      C.GROUND[1] - pr.height + 1,
      pr.width,
      pr.height,
    );
    drawPic(ctx, r.pixels, 1);
    if (!r.pixels.some(Boolean)) {
      let bn = r.rig;
      ctx.strokeStyle = "#8cab9488";
      ctx.beginPath();
      for (let b of C.BONES) {
        if (b === "torso") continue;
        let par =
          b === "mainHand" ? "nearArm" : b === "offHand" ? "farArm" : "torso";
        ctx.moveTo(...bn[par]);
        ctx.lineTo(...bn[b]);
      }
      ctx.stroke();
      ctx.fillStyle = "#d4d8ba";
      ctx.font = "10px sans-serif";
      ctx.fillText("GUIDE ONLY", 33, 12);
    }
    return r;
  };
  function ramps(target) {
    $("#" + target).replaceChildren(
      ...Object.entries(C.MATERIALS)
        .filter(([k]) => k !== "mixed")
        .map(([k, m]) => {
          let row = el("div", "ramp-row"),
            sw = el("div", "ramp-colors");
          for (let i of m.colors) {
            let s = el("span");
            s.style.background = C.PALETTE[i];
            s.title = C.PALETTE[i];
            sw.append(s);
          }
          row.append(el("span", "", m.name), sw);
          return row;
        }),
    );
  }
  fillSelect(
    "motion-action",
    Object.entries(C.ACTIONS).map(([k, a]) => [k, a.name]),
  );
  fillSelect(
    "motion-contact",
    C.CONTACT.map((k) => [k, contactNames[k]]),
  );
  function renderProfiles() {
    let pr = C.profile(project),
      v = $("#profile-view").value || "se",
      a = $("#motion-action").value || "idle",
      m = pr.motion[a];
    for (let [id, val] of Object.entries({
      "race-name": pr.name,
      "race-height": pr.height,
      "race-width": pr.width,
      "race-tolh": pr.tolH,
      "race-tolw": pr.tolW,
      "race-frame": pr.frame,
      "foot-near": pr.feet[v].near,
      "foot-far": pr.feet[v].far,
      "layer-order": pr.order[v].join("\n"),
      "motion-step": m.step,
      "motion-diff": m.diff,
      "motion-offset": m.offset,
      "motion-contact": m.contact,
      "motion-slide": m.slide,
      "head-w": pr.guide[v].headW,
      "head-h": pr.guide[v].headH,
      "eye-y": pr.guide[v].eyeY,
      "shoulder-y": pr.guide[v].shoulderY,
      "hip-y": pr.guide[v].hipY,
      "head-tol": pr.guide[v].tol,
    }))
      $("#" + id).value = val;
    for (let id of [
      "race-name",
      "race-height",
      "race-width",
      "race-tolh",
      "race-tolw",
    ])
      $("#" + id).disabled = pr.locked;
    $("#profile-rig-reset").disabled = pr.locked && v === "se";
    $("#motion-strict").checked = pr.strictMotion;
    $("#gear-strict").checked = pr.strictGear;
    $("#material-strict").checked = pr.strictMaterials;
    for (let id of [
      "head-w",
      "head-h",
      "eye-y",
      "shoulder-y",
      "hip-y",
      "head-tol",
    ])
      $("#" + id).disabled = pr.locked && v === "se";
    $("#rig-table").replaceChildren(
      ...C.BONES.map((b) => {
        let row = el("div", "rig-row"),
          x = el("input"),
          y = el("input");
        for (let [e, axis, i] of [
          [x, "x", 0],
          [y, "y", 1],
        ]) {
          e.id = "rig-" + b + "-" + axis;
          e.setAttribute("type", "number");
          e.setAttribute("min", "0");
          e.setAttribute("max", "127");
          e.setAttribute("aria-label", b + " " + axis);
          e.value = pr.rig[v][b][i];
          e.disabled = pr.locked && v === "se";
        }
        row.append(el("span", "", b), x, y);
        return row;
      }),
    );
    let r = showGuide(
        $("#profile-canvas"),
        project,
        v,
        "idle",
        0,
        C.bareLoadout(project),
        2,
      ),
      b = C.bounds(r.pixels);
    $("#profile-info").textContent =
      pr.name +
      " · 목표 " +
      pr.width +
      "×" +
      pr.height +
      "px · " +
      (b ? "현재 " + b.w + "×" + b.h + "px" : "신체 원화 미작성") +
      " · 출력 " +
      pr.frame +
      "px. 크기를 바꿔도 기존 픽셀은 변경되지 않아.";
    ramps("material-ramps");
  }
  $("#profile-view").onchange = renderProfiles;
  $("#motion-action").onchange = renderProfiles;
  $("#profile-apply").onclick = () =>
    change(() => {
      let p = C.profile(project);
      if (!p.locked) {
        p.name = $("#race-name").value.trim();
        if (!p.name) throw Error("종족 이름 필요");
        p.height = inputNum("race-height");
        p.width = inputNum("race-width");
        p.tolH = inputNum("race-tolh");
        p.tolW = inputNum("race-tolw");
      }
      p.frame = inputNum("race-frame");
      ensureValid();
    }, "종족 규격 저장 · 원화 미변경");
  $("#profile-rig-reset").onclick = () => {
    if (
      confirm(
        "현재 규격에서 계산한 본 초안으로 선택 방향을 바꿀까요? 기존 픽셀은 그대로 유지합니다.",
      )
    )
      change(() => {
        let p = C.profile(project),
          v = $("#profile-view").value || "se";
        if (p.locked && v === "se") throw Error("인간 SE 본 잠금");
        let g = C.newProfile("draft", "draft", p.height, p.width);
        p.rig[v] = g.rig[v];
        p.guide[v] = g.guide[v];
        ensureValid();
      }, "본 초안 갱신");
  };
  $("#rig-apply").onclick = () =>
    change(() => {
      let pr = C.profile(project),
        v = $("#profile-view").value || "se";
      if (!(pr.locked && v === "se"))
        pr.rig[v] = Object.fromEntries(
          C.BONES.map((b) => [
            b,
            [inputNum("rig-" + b + "-x"), inputNum("rig-" + b + "-y")],
          ]),
        );
      if (!(pr.locked && v === "se"))
        pr.guide[v] = {
          headW: inputNum("head-w"),
          headH: inputNum("head-h"),
          eyeY: inputNum("eye-y"),
          shoulderY: inputNum("shoulder-y"),
          hipY: inputNum("hip-y"),
          tol: inputNum("head-tol"),
        };
      pr.feet[v] = { near: inputNum("foot-near"), far: inputNum("foot-far") };
      pr.order[v] = $("#layer-order").value.trim().split(/\s+/);
      ensureValid();
    }, "본 · 접지 · 레이어 순서 저장");
  $("#rig-order-default").onclick = () => {
    $("#layer-order").value = C.ORDER.join("\n");
  };
  $("#motion-apply").onclick = () =>
    change(() => {
      let pr = C.profile(project),
        a = $("#motion-action").value;
      pr.motion[a] = {
        step: inputNum("motion-step"),
        diff: inputNum("motion-diff"),
        offset: inputNum("motion-offset"),
        slide: inputNum("motion-slide"),
        contact: $("#motion-contact").value,
      };
      pr.strictMotion = $("#motion-strict").checked;
      pr.strictGear = $("#gear-strict").checked;
      pr.strictMaterials = $("#material-strict").checked;
      ensureValid();
    }, "동작 검증 규칙 저장");
  $("#add-race").onclick = () => {
    let name = prompt("새 종족 이름");
    if (!name?.trim()) return;
    let h = prompt("기준 신장 px (24~96)", "60"),
      w = prompt("기준 폭 px (12~88)", "30");
    if (h === null || w === null) return;
    change(() => {
      let id = makeId("race");
      C.addRace(project, id, name.trim(), Number(h), Number(w));
      C.switchRace(project, id);
      sel = null;
    }, "빈 종족 프로필 생성");
  };
  fillSelect(
    "compare-dir",
    C.DIRECTIONS.map((k) => [k, k.toUpperCase()]),
  );
  fillSelect(
    "compare-action",
    Object.entries(C.ACTIONS).map(([k, v]) => [k, v.name]),
  );
  function compareFrames() {
    let act = $("#compare-action").value || "idle";
    fillSelect(
      "compare-frame",
      Array.from({ length: C.ACTIONS[act].n }, (_, i) => [
        String(i),
        String(i + 1),
      ]),
    );
    $("#compare-frame").value = "0";
  }
  compareFrames();
  function renderComparison(refresh = true) {
    let design = $("#compare-family").value,
      ds = [
        ...new Set(project.assets.map((a) => a.gear?.design).filter(Boolean)),
      ];
    if (refresh) {
      fillSelect("compare-family", [
        ["", "각 종족의 현재 장착"],
        ...ds.map((x) => [x, x]),
      ]);
      $("#compare-family").value = ds.includes(design) ? design : "";
    }
    design = $("#compare-family").value;
    let d = $("#compare-dir").value || "se",
      a = $("#compare-action").value || "idle",
      f = Number($("#compare-frame").value) || 0,
      zoom = Number($("#compare-zoom").value) || 1;
    $("#comparison-grid").replaceChildren(
      ...Object.keys(project.profiles).map((id) => {
        let q = C.view(project, id),
          pr = C.profile(q),
          loadout = C.familyLoadout(project, id, design),
          card = el("article", "panel comparison-card"),
          title = el("h3"),
          c = el("canvas"),
          r = showGuide(c, q, d, a, f, loadout, zoom),
          b = C.bounds(r.pixels);
        title.append(
          el("span", "", pr.name),
          el("small", "", pr.height + "px 목표"),
        );
        let variants = design ? C.GEAR.filter((s) => loadout[s]).length : null;
        card.append(
          title,
          c,
          el(
            "p",
            r.missing.length ? "warn" : "good",
            (!b
              ? "원화 미작성 · 가이드"
              : r.missing.length
                ? "부분 원화 · 미완성"
                : b.w + "×" + b.h + "px") +
              (design ? "\n장비 변형 " + variants + "개" : "") +
              (r.cropClipped ? "\n출력 프레임 이탈" : "") +
              (r.fallback.length ? "\n재사용 초안" : ""),
          ),
        );
        let open = el("button", "", "이 종족 편집");
        open.onclick = () => {
          change(() => {
            C.switchRace(project, id);
            sel = ownAssets()[0]?.id || null;
            dir = d;
            action = a;
            frame = f;
          }, "종족 열기");
          $('[data-tab="studio"]').click();
        };
        card.append(open);
        return card;
      }),
    );
    $("#compare-play").textContent = comparisonPlaying
      ? "■ 정지"
      : "▶ 동시 재생";
  }
  $("#compare-action").onchange = () => {
    compareFrames();
    renderComparison();
  };
  for (let id of [
    "compare-dir",
    "compare-frame",
    "compare-family",
    "compare-zoom",
  ])
    $("#" + id).onchange = () => renderComparison();
  $("#compare-play").onclick = () => {
    comparisonPlaying = !comparisonPlaying;
    last = 0;
    renderComparison(false);
  };
  $("#family-variant").onclick = () =>
    change(() => {
      let design = $("#compare-family").value;
      if (!design) throw Error("비교할 장비 디자인을 먼저 선택");
      let templates = project.assets.filter((a) => a.gear?.design === design),
        created = 0;
      for (let s of C.GEAR) {
        let src = templates.find((a) => a.slot === s);
        if (
          !src ||
          ownAssets().some((a) => a.slot === s && a.gear?.design === design)
        )
          continue;
        let a = C.newAsset(
          s,
          design + " · " + C.profile(project).name + " · " + C.SLOTS[s].name,
          makeId(s),
          project,
        );
        a.gear.design = design;
        a.gear.targets = [...src.gear.targets];
        a.material = src.material;
        project.assets.push(a);
        created++;
      }
      if (!created) throw Error("이미 현재 종족 변형이 있어.");
    }, "빈 디자인 변형 생성 · 픽셀은 종족별 직접 작성");
  function renderVersions() {
    let reg = C.regressions(project);
    $("#baseline-info").textContent =
      C.profile(project).name +
      " · " +
      k() +
      " · " +
      (C.approved(project, k()) ? "승인됨" : "미승인");
    $("#regression-list").textContent =
      "일치 " +
      reg.matching.length +
      " / 회귀 변경 " +
      reg.changed.length +
      " / 다른 조합 " +
      reg.unmatched.length +
      (reg.changed.length
        ? "\n" +
          reg.details
            .map(
              (d) =>
                d.key +
                " · " +
                d.changedPixels +
                "px" +
                (d.rigChanged ? " · 본 위치 변경" : ""),
            )
            .join("\n") +
          " · 정식 출력 차단"
        : "");
    $("#regression-list").className =
      "status-card " + (reg.changed.length ? "warn" : "good");
    let chosen = $("#version-select").value;
    fillSelect("version-select", [
      ["", "버전 선택"],
      ...project.versions.map((v) => [
        v.id,
        v.name + " · " + v.at.slice(0, 16),
      ]),
    ]);
    $("#version-select").value = project.versions.some((v) => v.id === chosen)
      ? chosen
      : "";
    versionDiff();
    if (!batchResult) {
      $("#batch-summary").textContent = "검사 실행 전";
      $("#batch-export").disabled = true;
    }
  }
  function versionDiff() {
    let v = project.versions.find((v) => v.id === $("#version-select").value);
    if (!v) {
      $("#version-diff").textContent = "저장된 버전을 선택";
      return;
    }
    let old = new Map(v.data.assets.map((a) => [a.id, C.assetHash(a)])),
      now = new Map(project.assets.map((a) => [a.id, C.assetHash(a)]));
    let add = [...now.keys()].filter((k) => !old.has(k)).length,
      remove = [...old.keys()].filter((k) => !now.has(k)).length,
      edited = [...now.keys()].filter(
        (k) => old.has(k) && old.get(k) !== now.get(k),
      ).length;
    $("#version-diff").textContent =
      "추가 " +
      add +
      " · 삭제 " +
      remove +
      " · 변경 " +
      edited +
      " 파츠\n프로필 " +
      (C.hash(v.data.profiles) === C.hash(project.profiles) ? "일치" : "변경") +
      " · 스냅샷 " +
      v.hash;
  }
  $("#version-select").onchange = versionDiff;
  $("#version-save").onclick = () =>
    change(
      () => C.snapshot(project, $("#version-name").value),
      "프로젝트 버전 저장",
    );
  $("#version-restore").onclick = () => {
    if (
      confirm(
        "선택 버전을 복원할까요? 작성 데이터가 바뀌며 저장된 버전 목록은 유지됩니다.",
      )
    )
      change(() => {
        project = C.restoreVersion(project, $("#version-select").value);
        sel = ownAssets()[0]?.id || null;
      }, "버전 복원");
  };
  $("#version-delete").onclick = () => {
    if ($("#version-select").value && confirm("선택한 버전만 삭제할까요?"))
      change(
        () =>
          (project.versions = project.versions.filter(
            (v) => v.id !== $("#version-select").value,
          )),
        "버전 삭제",
      );
  };
  $("#version-export").onclick = () => {
    let v = project.versions.find((v) => v.id === $("#version-select").value);
    if (v)
      json(
        { ...C.copy(v.data), versions: [] },
        "c64-version-" + v.id + ".json",
      );
    else toast("버전 선택 필요", true);
  };
  $("#baseline-save").onclick = () => {
    if (confirm("현재 승인 원화를 회귀 검증 기준으로 등록하거나 갱신할까요?"))
      change(() => C.captureBaseline(project, k()), "회귀 기준 저장");
  };
  $("#baseline-remove").onclick = () => {
    if (confirm("현재 장착 조합의 회귀 기준을 제거할까요?"))
      change(() => C.removeBaseline(project, k()), "회귀 기준 제거");
  };
  $("#race-ref-save").onclick = () => {
    if (
      confirm(
        "현재 종족 방향의 승인된 무장 해제 기본 대기 원화를 기준으로 저장할까요?",
      )
    )
      change(
        () => C.captureReference(project, dir),
        "종족 기본 원화 기준 저장",
      );
  };
  $("#batch-all").onclick = () => {
    try {
      batchResult = C.batchReview(project);
      $("#batch-summary").textContent = batchResult.races
        .map(
          (r) =>
            r.name +
            " · " +
            r.frames.filter((f) => f.approved).length +
            "/44 승인 · 오류 " +
            r.frames.filter((f) => f.errors.length).length +
            " 프레임 · 경고 " +
            r.frames.filter((f) => f.warnings.length).length +
            " · 회귀 " +
            r.regressions.changed.length,
        )
        .join("\n");
      $("#batch-export").disabled = false;
      toast("전체 종족 검사 완료");
    } catch (e) {
      toast(e.message, true);
    }
  };
  $("#batch-export").onclick = () => {
    if (batchResult) json(batchResult, "c64-validation-report.json");
  };
  function worldSelected() {
    return project.worldAssets.find((a) => a.id === $("#world-select").value);
  }
  function renderWorld() {
    let chosen = $("#world-select").value;
    fillSelect("world-select", [
      ["", "오브젝트 선택"],
      ...project.worldAssets.map((a) => [a.id, a.name + " · " + a.kind]),
    ]);
    $("#world-select").value = project.worldAssets.some((a) => a.id === chosen)
      ? chosen
      : "";
    showWorld();
    ramps("world-ramps");
  }
  function showWorld() {
    let a = worldSelected(),
      c = $("#world-canvas");
    if (!a) {
      c.width = 64;
      c.height = 32;
      c.getContext("2d").clearRect(0, 0, 64, 32);
      $("#world-status").textContent = "등록된 오브젝트 선택";
      return;
    }
    let v = C.worldCheck(a),
      r = C.worldExport(a);
    pixelsTo(c, r.pixels, r.w, r.h);
    for (let [id, val] of Object.entries({
      "world-kind": a.kind,
      "world-name": a.name,
      "world-x": a.pivot[0],
      "world-y": a.pivot[1],
      "world-fw": a.footprint[0],
      "world-fh": a.footprint[1],
    }))
      $("#" + id).value = val;
    $("#world-status").textContent =
      r.w +
      "×" +
      r.h +
      " · 피벗 " +
      a.pivot.join(", ") +
      " · 점유 " +
      a.footprint.join("×") +
      "\n" +
      (v.warnings.join("\n") || "규격 통과");
    $("#world-status").className =
      "status-card " + (v.warnings.length ? "warn" : "good");
  }
  $("#world-select").onchange = showWorld;
  $("#world-kind").onchange = (e) => {
    let [w, h] = C.WORLD[e.target.value];
    $("#world-x").value = w / 2;
    $("#world-y").value = e.target.value === "tile" ? h / 2 : h - 16;
    $("#world-fw").value = 1;
    $("#world-fh").value = 1;
  };
  $("#world-import").onclick = () => $("#world-file").click();
  $("#world-file").onchange = async (e) => {
    let f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      let kind = $("#world-kind").value,
        [w, h] = C.WORLD[kind],
        p = await decodePNG(f, w, h, true),
        pa = [];
      for (let i = 0; i < p.length; i++) if (p[i]) pa.push(i, p[i]);
      let a = {
        id: makeId("world"),
        kind,
        name: $("#world-name").value.trim() || f.name,
        pivot: [inputNum("world-x"), inputNum("world-y")],
        footprint: [inputNum("world-fw"), inputNum("world-fh")],
        pixels: pa,
      };
      let v = C.worldCheck(a);
      if (!v.ok) throw Error(v.errors.join(" / "));
      change(() => project.worldAssets.push(a), "환경 PNG 등록");
      $("#world-select").value = a.id;
      showWorld();
    } catch (e) {
      toast(e.message, true);
    }
  };
  $("#world-update").onclick = () =>
    change(() => {
      let a = worldSelected();
      if (!a) throw Error("환경 에셋 선택");
      a.name = $("#world-name").value.trim() || a.name;
      a.pivot = [inputNum("world-x"), inputNum("world-y")];
      a.footprint = [inputNum("world-fw"), inputNum("world-fh")];
      let v = C.worldCheck(a);
      if (!v.ok) throw Error(v.errors.join(" / "));
    }, "피벗·점유 수정");
  $("#world-remove").onclick = () => {
    let a = worldSelected();
    if (a && confirm("등록한 환경 에셋을 삭제할까요?"))
      change(
        () =>
          (project.worldAssets = project.worldAssets.filter(
            (x) => x.id !== a.id,
          )),
        "환경 에셋 제거",
      );
  };
  $("#world-export-png").onclick = () => {
    let a = worldSelected();
    if (a) {
      let r = C.worldExport(a);
      png(r.pixels, r.w, r.h, a.id + ".png");
    }
  };
  $("#world-export-json").onclick = () => {
    let a = worldSelected();
    if (a) json(C.worldExport(a).metadata, a.id + ".json");
  };
  $("#reference").src = $("#spec-reference").src = "./C64Reference.png";
  renderAll();
  if (storedInvalid)
    toast("기존 로컬 프로젝트 규격 불일치 · 원본 JSON을 확인해 줘.", true);
  requestAnimationFrame(tick);
  window.__C64Studio = {
    replace(next) {
      const p = C.migrate(C.copy(next)),
        v = C.check(p);
      if (!v.valid) throw Error(v.errors.join(" / "));
      change(() => {
        project = p;
        playing = false;
        dir = "se";
        frame = 0;
        action = "idle";
        sel = p.loadout.head || ownAssets()[0]?.id || null;
      }, "프로젝트 전환");
    },
    open(race, section = "studio", direction = "se") {
      if (race && race !== project.activeRace) {
        C.switchRace(project, race);
        sel = project.loadout.head || ownAssets()[0]?.id || null;
        store();
      }
      dir = direction;
      frame = 0;
      action = "idle";
      playing = false;
      preview = "assembly";
      document.querySelector('[data-tab="' + section + '"]').click();
    },
    getProject: () => C.copy(project),
    getState: () => ({ sel, dir, action, frame, preview, zoom, tool, playing }),
    render: () => C.render(project, { direction: dir, action, frame }),
  };
})();
