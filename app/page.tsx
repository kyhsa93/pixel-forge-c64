"use client";
import {
  useEffect,
  useState,
  useRef,
  useMemo,
  useCallback,
  createContext,
  useContext,
} from "react";
import {
  Modal,
  Slider,
  TextInput,
  SegmentedControl,
  Checkbox,
} from "@mantine/core";
import {
  Trees,
  UsersRound,
  PencilRuler,
  Palette,
  ClipboardCheck,
  Archive,
  Download,
  Grid2x2,
  ArrowUpRight,
  ChevronRight,
  Check,
  RotateCcw,
  Plus,
  FolderOpen,
  Layers3,
  FileJson,
  ShieldCheck,
  Box,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  change,
  useStudio,
  base,
  archives,
  schema,
  paint,
  json,
  png,
  save,
  standard,
  bundle,
  type Bridge,
  type Shape,
  type Scene,
  type Project,
  type Figure,
  type Tab,
  type Raster,
  type Report,
  type Motion,
} from "./forge";
const tabs = [
  ["heroic", "128px 아트", UsersRound],
  ["world", "64px 월드", Trees],
  ["reference", "64px 원화", UsersRound],
  ["editor", "64px 편집", PencilRuler],
  ["standard", "64px 표준", Palette],
  ["review", "64px 검수", ClipboardCheck],
  ["archive", "64px 프로젝트", Archive],
] as const;
type Workspace = {
  api: Bridge;
  project: Project;
  scene: Scene;
  notify: (message: string) => void;
  edit: (section?: string) => void;
};
const Context = createContext<Workspace | null>(null);
function useWorkspace() {
  return useContext(Context)!;
}
const modes = [
  { value: "body", label: "기본형" },
  { value: "armor", label: "가죽 조끼" },
  { value: "armed", label: "조끼 + 검" },
  { value: "current", label: "편집 조합" },
];
function Controls() {
  const { mode, dir } = useStudio();
  return (
    <div className="controls">
      <SegmentedControl
        aria-label="장착 구성"
        value={mode}
        onChange={(mode) => change({ mode })}
        data={modes}
      />
      <SegmentedControl
        aria-label="방향"
        data={["se", "sw", "nw", "ne"].map((value) => ({
          value,
          label: value.toUpperCase(),
        }))}
        value={dir}
        onChange={(dir) => change({ dir })}
      />
    </div>
  );
}
function Canvas({
  img,
  alt,
  view,
  draw,
}: {
  img: Raster;
  alt: string;
  view?: number[];
  draw?: (c: CanvasRenderingContext2D) => void;
}) {
  const { api } = useWorkspace();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    paint(cv, img, api.C64.PALETTE);
    const ctx = cv.getContext("2d")!;
    draw?.(ctx);
    if (view) {
      const [x, y, w, h] = view;
      const data = ctx.getImageData(x, y, w, h);
      cv.width = w;
      cv.height = h;
      ctx.putImageData(data, 0, 0);
    }
  }, [api, img, view, draw]);
  return (
    <canvas
      aria-label={alt}
      ref={ref}
      width={view?.[2] ?? img.w}
      height={view?.[3] ?? img.h}
    />
  );
}
const frame = (pixels: number[]) => ({ w: 128, h: 128, pixels });
function Races() {
  const { scene } = useWorkspace(),
    { race } = useStudio();
  return (
    <div className="races">
      {scene.cast.map((f) => (
        <button
          key={f.id}
          aria-pressed={race === f.id}
          onClick={() => change({ race: f.id })}
        >
          <Canvas img={frame(f.pixels)} alt={f.name} view={[38, 32, 52, 78]} />
          <div>
            <strong>{f.name}</strong>
            <small>
              {f.width} × {f.height} px
            </small>
          </div>
          <ChevronRight size={15} />
        </button>
      ))}
    </div>
  );
}
function Profile({ f }: { f: Figure }) {
  const { edit } = useWorkspace();
  return (
    <section className="panel profile">
      <div className="row">
        <h2>{f.name}</h2>
        <span className="badge">{f.frame} px 출력</span>
      </div>
      <dl>
        {[
          ["목표 너비 × 신장", f.width + " × " + f.height + " px"],
          ["머리 폭 × 높이", f.guide.headW + " × " + f.guide.headH + " px"],
          [
            "어깨 / 골반 높이",
            103 - f.guide.shoulderY + " / " + (103 - f.guide.hipY) + " px",
          ],
          ["주무기 장착점", f.rig.mainHand.join(", ")],
          [
            "색상 / 명암 구간",
            f.style.colors + "색 · " + f.style.tones + "단계",
          ],
        ].map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <button className="wide" onClick={() => edit("profiles")}>
        신체 비율 · 본 편집
        <ArrowUpRight size={16} />
      </button>
      <VariantButton key={f.id} id={f.id} />
    </section>
  );
}
function World() {
  const { scene, edit, api } = useWorkspace(),
    { race, grid, mode } = useStudio();
  const [zoom, setZoom] = useState(1);
  const f = scene.cast.find((t) => t.id === race) ?? scene.cast[0];
  if (!f)
    return (
      <p>프로젝트에 기준 종족이 없습니다. 프로젝트 탭에서 샘플을 불러오세요.</p>
    );
  return (
    <>
      <div className="heading">
        <div>
          <span className="kicker">WORLD PREVIEW</span>
          <h1>잎새 마을</h1>
        </div>
        <Controls />
      </div>
      <div className="workspace">
        <div>
          <section className="panel map">
            <div className="row">
              <span className="caption">
                <Layers3 size={15} /> 2:1 아이소메트릭　·　64 × 32 px
              </span>
              <div className="tools">
                <button
                  aria-pressed={grid}
                  onClick={() => change({ grid: !grid })}
                >
                  <Grid2x2 size={16} /> 격자
                </button>
                <button
                  title="배율 전환"
                  onClick={() => setZoom(zoom === 1 ? 2 : 1)}
                >
                  {zoom === 1 ? <ZoomIn size={16} /> : <ZoomOut size={16} />}{" "}
                  {zoom}×
                </button>
                <button
                  aria-label="월드 PNG 저장"
                  title="월드 PNG 저장"
                  onClick={async () =>
                    save("grove.png", await png(scene.map, api))
                  }
                >
                  <Download size={16} />
                </button>
              </div>
            </div>
            <div className="viewport">
              <div style={{ width: zoom * 100 + "%" }}>
                <Canvas img={scene.map} alt="잎새 마을 세 종족과 주변 환경" />
              </div>
            </div>
            <div className="row strip">
              <span>동일 배율 · 발 기준 정렬</span>
              <span>
                좌 → 우　
                {scene.map.items
                  .map((item) => scene.cast.find((c) => c.id === item.id)?.name)
                  .filter(Boolean)
                  .join("　/　")}
              </span>
            </div>
          </section>
          <section className="panel terrain">
            <div className="row">
              <h2>환경 에셋</h2>
              <button className="link" onClick={() => edit("world")}>
                환경 관리 <ArrowUpRight size={15} />
              </button>
            </div>
            <div className="objects">
              {scene.world.map((a) => (
                <button
                  key={a.id}
                  onClick={async () => save(a.id + ".png", await png(a, api))}
                >
                  <div>
                    <Canvas img={a} alt={a.name ?? a.id} />
                  </div>
                  <b>{a.name}</b>
                  <small>
                    {a.w} × {a.h} <Download size={12} />
                  </small>
                </button>
              ))}
            </div>
          </section>
        </div>
        <aside>
          <section className="panel">
            <div className="row">
              <h2>종족 프로필</h2>
              <span className="badge">{scene.cast.length}종</span>
            </div>
            <Races />
          </section>
          <Profile f={f} />
          <section className="panel brief">
            <strong>
              {mode === "current" ? "편집기 장착 상태" : "미리보기 조합"}
            </strong>
            <p>
              장비와 방향을 바꿔 비교하세요. 편집한 파츠는 ‘편집 조합’에서
              확인할 수 있습니다.
            </p>
            <button
              className="link"
              onClick={() => change({ tab: "reference" })}
            >
              기준 원화 대조 <ChevronRight size={15} />
            </button>
          </section>
        </aside>
      </div>
    </>
  );
}
function Reference() {
  const { scene, api, edit } = useWorkspace(),
    { race, dir } = useStudio();
  const [overlay, setOverlay] = useState("diff");
  const f = scene.cast.find((x) => x.id === race) ?? scene.cast[0];
  if (!f) return null;
  const comparison =
    overlay === "diff"
      ? f.pixels.map((v, i) => (v === f.ref[i] ? v : 102))
      : f.pixels;
  return (
    <>
      <div className="heading">
        <div>
          <span className="kicker">REFERENCE LIBRARY</span>
          <h1>기준 원화 대조</h1>
        </div>
        <Controls />
      </div>
      <div className="workspace">
        <section className="panel reference">
          <div className="row">
            <h2>
              {f.name} · {dir.toUpperCase()}
            </h2>
            <SegmentedControl
              data={[
                { value: "diff", label: "차이" },
                { value: "onion", label: "겹치기" },
                { value: "bone", label: "본 위치" },
              ]}
              value={overlay}
              onChange={setOverlay}
            />
          </div>
          <div className="plates">
            {[
              f.id === "human" && dir.startsWith("s")
                ? "잠금 원본 · 인간"
                : "고정 기준 · 기본형",
              "현재 조합",
              overlay === "diff"
                ? "변경 픽셀 · 붉은색"
                : overlay === "onion"
                  ? "기준 50% 중첩"
                  : "장착점 · 8개",
            ].map((label, i) => (
              <div key={label}>
                <Canvas
                  alt={label}
                  img={frame([f.ref, f.pixels, comparison][i])}
                  view={[12, 16, 104, 104]}
                  draw={(ctx) => {
                    ctx.fillStyle = "#3a482d66";
                    ctx.fillRect(0, 104, 128, 1);
                    if (i !== 2) return;
                    if (overlay === "bone") {
                      for (const [x, y] of Object.values(f.rig)) {
                        ctx.fillStyle = "#1c231e";
                        ctx.fillRect(x - 1, y - 1, 3, 3);
                        ctx.fillStyle = "#d6ff57";
                        ctx.fillRect(x, y, 1, 1);
                      }
                    }
                    if (overlay === "onion") {
                      const ref = document.createElement("canvas");
                      paint(ref, frame(f.ref), api.C64.PALETTE);
                      ctx.globalAlpha = 0.5;
                      ctx.drawImage(ref, 0, 0);
                      ctx.globalAlpha = 1;
                    }
                  }}
                />
                <small>{label}</small>
              </div>
            ))}
          </div>
          <div className="row">
            <strong>
              {f.diff.changed.toLocaleString("ko-KR")} px 차이 ·{" "}
              {f.diff.percent}%
            </strong>
            <button className="primary" onClick={() => edit()}>
              파츠 편집 <PencilRuler size={15} />
            </button>
          </div>
          <div className="metrics">
            {[
              ["불투명 픽셀", f.style.pixels],
              ["고립 픽셀", f.style.isolated],
              ["어두운 외곽선", f.style.edgeDark + "%"],
              ["좌우 밝기 차", f.style.lightBalance],
            ].map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <b>{v}</b>
              </div>
            ))}
          </div>
          <p>
            인간 앞모습은 새 기본형의 잠금 원화입니다. 차이에는 파츠 편집과 장비
            변경도 포함됩니다. 밝기 차는 왼쪽 평균 밝기에서 오른쪽을 뺀 참고
            값입니다.
          </p>
          <Issues errors={f.errors} warnings={f.warnings} />
        </section>
        <aside>
          <section className="panel">
            <h2>비교 종족</h2>
            <Races />
          </section>
          <Profile f={f} />
        </aside>
      </div>
    </>
  );
}
function Issues({
  errors,
  warnings,
}: {
  errors: string[];
  warnings: string[];
}) {
  return (
    <div className="issues">
      {!errors.length && !warnings.length && (
        <span className="ok">
          <Check size={16} /> 자동 검사 통과 · 시각 검수 필요
        </span>
      )}
      {errors.map((v) => (
        <p className="bad" key={v}>
          오류　{v}
        </p>
      ))}
      {warnings.map((v) => (
        <p key={v}>검토　{v}</p>
      ))}
    </div>
  );
}
function Standard() {
  const { api, notify, edit } = useWorkspace(),
    c = api.C64,
    r = { ...api.ForgeStandard.rules, ...api.ForgeStandard.starter };
  const [selection, set] = useState("leaf");
  const ramp = c.MATERIALS[selection];
  return (
    <>
      <div className="heading">
        <div>
          <span className="kicker">ORIGINAL C　/　{c.STANDARD_HASH}</span>
          <h1>아트 표준</h1>
        </div>
        <button onClick={() => json("art-standard.json", standard(api))}>
          <Download size={16} /> 규격 JSON
        </button>
      </div>
      <div className="workspace">
        <section className="panel">
          <div className="row">
            <h2>통합 팔레트</h2>
            <span className="badge">{c.PALETTE.length - 1}색 + 투명</span>
          </div>
          <p>
            1–40번은 인간 마스터 색상입니다. 이후 색상은 재질별로 어두운
            외곽부터 하이라이트까지 정렬했습니다.
          </p>
          <div className="ramps">
            {Object.entries(c.MATERIALS).map(([k, m]) => (
              <button
                key={k}
                aria-pressed={selection === k}
                onClick={() => set(k)}
              >
                {m.name}
                <span>
                  {m.colors.map((idx) => (
                    <i key={idx} style={{ background: c.PALETTE[idx]! }} />
                  ))}
                </span>
              </button>
            ))}
          </div>
          <h3>{ramp.name} · 색상 코드 복사</h3>
          <div className="chips">
            {ramp.colors.map((i) => (
              <button
                key={i}
                onClick={() =>
                  navigator.clipboard
                    .writeText(c.PALETTE[i]!)
                    .then(() => notify("색상 코드 복사 완료"))
                    .catch(() => notify(c.PALETTE[i]!))
                }
              >
                <i style={{ background: c.PALETTE[i]! }} />
                {i} {c.PALETTE[i]}
              </button>
            ))}
          </div>
        </section>
        <aside>
          <section className="panel">
            <h2>공통 제작 기준</h2>
            {[
              ["기본형", r.base],
              ["얼굴", r.face],
              ["광원", r.light],
              ["외곽", r.outline],
              ["명암", r.detail],
              ["그림자", r.shadow],
              ["샘플링", r.sampling],
              ["월드", "64 × 32 px · 높이 한 단계 16 px"],
              ["신체", "종족별 신장과 폭을 따로 설정 · 발 기준점 (64, 103)"],
            ].map(([t, v]) => (
              <p key={String(t)}>
                <b>{String(t)}</b>
                <br />
                {String(v)}
              </p>
            ))}
            <button className="wide" onClick={() => edit("spec")}>
              인간 마스터 확인 <ArrowUpRight size={16} />
            </button>
          </section>
        </aside>
      </div>
    </>
  );
}
const checklist = [
  "종족별 앞·뒷모습과 체형을 확인했습니다.",
  "장비의 관통과 손 장착점, 가죽과 금속의 명암을 확인했습니다.",
  "월드에서 크기, 타일 연결, 광원과 그림자를 확인했습니다.",
];
function Review() {
  const { api, project, notify, edit } = useWorkspace();
  const [report, setReport] = useState<Report>(),
    [motion, setMotion] = useState<Motion>(),
    [checks, setChecks] = useState<boolean[]>([]),
    [signed, setSigned] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const worker = new Worker(base + "/editor/review-worker.js");
    worker.onerror = () => setError("검사 모듈을 불러오지 못했습니다.");
    worker.onmessage = (e) => {
      if (e.data.error) {
        setError(e.data.error);
        return;
      }
      if (e.data.sprites) {
        setReport(e.data);
        worker.postMessage({ project, action: "motion" });
      } else setMotion(e.data);
    };
    worker.postMessage({ project, action: "batch" });
    return () => worker.terminate();
  }, [project]);
  async function output(approved: boolean) {
    if (!report || (approved && !signed)) return;
    setBusy(true);
    try {
      await bundle(api, project, report, approved);
      notify("ZIP 생성 완료");
    } catch (e) {
      notify(String(e));
    } finally {
      setBusy(false);
    }
  }
  async function full() {
    if (!motion || motion.errors.length) return;
    const v = api.C64.atlas(project);
    if (!v.metadata) return;
    save("motion.png", await png(v, api));
    json("motion.json", v.metadata);
  }
  return (
    <>
      <div className="heading">
        <div>
          <span className="kicker">QUALITY CONTROL</span>
          <h1>검수 · 출력</h1>
        </div>
        <button
          onClick={() =>
            json("validation.json", { ...report, sprites: undefined, motion })
          }
          disabled={!motion}
        >
          검사 보고서 <FileJson size={16} />
        </button>
      </div>
      {error && <p className="bad">{error}</p>}
      <div className="workspace">
        <div>
          <section className="panel">
            <div className="row">
              <h2>정적 원화 세트</h2>
              <span className="badge">
                {report
                  ? report.sprites.length + "장 · " + report.hash
                  : "검사 중"}
              </span>
            </div>
            <p>
              인간·드워프·엘프와 체형 도구로 만든 종족의 첫 대기 자세를 기본형,
              가죽 조끼, 조끼와 검 조합으로 각각 4방향 출력합니다. 등록한 환경
              에셋도 포함합니다. 전체 동작은 별도 검사합니다.
            </p>
            {report && (
              <>
                <Issues errors={report.issues} warnings={report.advice} />
                <div className="sheet">
                  {report.sprites.map((a) => (
                    <div key={a.id} title={a.id}>
                      <Canvas img={a} alt={a.id} />
                    </div>
                  ))}
                </div>
                <button
                  onClick={() => output(false)}
                  disabled={!!report.issues.length || busy}
                >
                  <Download size={15} /> 검토용 ZIP
                </button>
              </>
            )}
          </section>
          <section className="panel">
            <div className="row">
              <h2>
                전체 애니메이션 · {project.profiles[project.activeRace].name}
              </h2>
              <span className="badge">
                {motion
                  ? motion.frames.filter((f) => f.approved && f.ok).length +
                    " / 44"
                  : "검사 중"}
              </span>
            </div>
            <p>
              편집기에 장착한 조합 기준입니다. 기본 세트는 정지 원화입니다.
              대기·걷기·달리기·공격의 SE와 NW 원화를 모두 작성하고 직접 승인해야
              전체 88프레임을 출력할 수 있습니다.
            </p>
            {motion && (
              <>
                <Issues
                  errors={motion.errors}
                  warnings={motion.frames
                    .flatMap((f) => f.warnings.map((w) => f.key + " " + w))
                    .slice(0, 4)}
                />
                <details>
                  <summary>프레임별 검사 결과</summary>
                  {motion.frames.map((f) => (
                    <p key={f.key}>
                      <b>{f.key}</b>　
                      {f.errors.join(" · ") || (f.approved ? "승인" : "미승인")}{" "}
                      {f.warnings.join(" · ")}
                    </p>
                  ))}
                </details>
              </>
            )}
            <div className="tools">
              <button onClick={() => edit()}>원화 편집</button>
              <button
                disabled={!motion || !!motion.errors.length}
                onClick={full}
              >
                전체 동작 PNG + JSON
              </button>
            </div>
          </section>
        </div>
        <aside>
          <section className="panel sign">
            <ShieldCheck size={26} />
            <h2>정적 세트 시각 검수</h2>
            {checklist.map((label, i) => (
              <Checkbox
                key={label}
                label={label}
                checked={!!checks[i]}
                onChange={(e) => {
                  const copy = checks.slice();
                  copy[i] = e.currentTarget.checked;
                  setChecks(copy);
                  setSigned(false);
                }}
              />
            ))}
            <button
              className="wide"
              disabled={
                !report ||
                !!report.issues.length ||
                !checklist.every((_, i) => checks[i]) ||
                signed
              }
              onClick={() => setSigned(true)}
            >
              {signed ? "이번 세트 승인됨" : "이 세트 승인"}
            </button>
            <button
              className="primary wide"
              disabled={!signed || busy}
              onClick={() => output(true)}
            >
              승인 ZIP <Download size={16} />
            </button>
            <p>
              승인은 이번 검수 화면에서만 유지됩니다. ZIP에는 PNG, 좌표·피벗
              JSON, 미리보기와 편집 프로젝트가 포함됩니다.
            </p>
          </section>
        </aside>
      </div>
    </>
  );
}
async function backup(project: Project, title: string) {
  await archives().put({ when: Date.now(), title, data: project });
}
function ArchiveView() {
  const { api, project, notify } = useWorkspace();
  const [list, setList] = useState<
    { when: number; title: string; data: Project }[]
  >([]);
  const refresh = useCallback(
    () =>
      archives()
        .orderBy("when")
        .reverse()
        .toArray()
        .then(setList)
        .catch(() =>
          notify("브라우저 보관함을 사용할 수 없습니다. JSON으로 저장하세요."),
        ),
    [notify],
  );
  useEffect(() => {
    void refresh();
  }, [refresh]);
  async function swap(raw: unknown) {
    try {
      const q = api.C64.migrate(schema.parse(raw)),
        v = api.C64.check(q);
      if (!v.valid) throw Error(v.errors.join(" · "));
      if (
        !confirm("현재 작업을 보관함에 백업하고 선택한 프로젝트로 전환할까요?")
      )
        return;
      await backup(project, "자동 백업 · " + project.name);
      api.__C64Studio.replace(q);
      change({ tab: "world", race: q.activeRace, mode: "body" });
      notify("프로젝트 전환 완료");
    } catch (e) {
      notify("전환 실패 · " + String(e).slice(0, 140));
    }
  }
  return (
    <>
      <div className="heading">
        <div>
          <span className="kicker">LOCAL WORKSPACE</span>
          <h1>프로젝트</h1>
        </div>
        <button
          className="primary"
          onClick={() => json("forge-project.json", project)}
        >
          JSON 저장 <Download size={16} />
        </button>
      </div>
      <div className="workspace">
        <section className="panel">
          <h2>{project.name}</h2>
          <p>
            {project.assets.length}개 파츠 · {project.worldAssets.length}개 환경
            에셋 · {project.standard}
          </p>
          <div className="tools">
            <button
              onClick={async () => {
                try {
                  await backup(project, project.name);
                  await refresh();
                  notify("이 브라우저에 보관했습니다.");
                } catch {
                  notify("저장 실패 · JSON을 내려받으세요.");
                }
              }}
            >
              <Plus size={16} /> 버전 보관
            </button>
            <label className="upload">
              <FolderOpen size={16} /> JSON 열기
              <input
                type="file"
                accept=".json"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file)
                    try {
                      if (file.size > 25000000) throw Error();
                      await swap(JSON.parse(await file.text()));
                    } catch {
                      notify("25MB 이하의 프로젝트 JSON을 선택하세요.");
                    }
                }}
              />
            </label>
            <button onClick={() => swap(api.ForgeLibrary.project())}>
              <RotateCcw size={16} /> 잎새 마을 샘플 열기
            </button>
          </div>
          <h3>보관한 버전</h3>
          {!list.length && <p>아직 보관한 버전이 없습니다.</p>}
          {list.map((v) => (
            <div key={v.when} className="row archive">
              <div>
                {v.title}
                <small>{new Date(v.when).toLocaleString("ko-KR")}</small>
              </div>
              <div className="tools">
                <button onClick={() => swap(v.data)}>복원</button>
                <button
                  onClick={() => json("backup-" + v.when + ".json", v.data)}
                >
                  JSON
                </button>
                <button
                  onClick={async () => {
                    if (confirm("보관한 버전을 삭제할까요?")) {
                      await archives().delete(v.when);
                      await refresh();
                    }
                  }}
                >
                  삭제
                </button>
              </div>
            </div>
          ))}
        </section>
        <aside className="panel">
          <h2>저장 안내</h2>
          <p>
            편집 변경은 이 브라우저에 저장합니다. 브라우저 데이터 삭제 전에는
            반드시 JSON을 내려받으세요.
          </p>
          <p>
            기존 v2 작업은 별도의 저장 키로 읽어 옵니다. 기존 파일의 픽셀과
            파츠는 유지하고, 바뀐 검수 규칙에 따라 승인은 다시 받습니다.
            수정하지 않은 기본 종족만 최신 원화로 갱신됩니다.
          </p>
        </aside>
      </div>
    </>
  );
}
export default function Home() {
  const { tab, race, mode, dir, grid } = useStudio();
  const [api, setApi] = useState<Bridge>(),
    [project, setProject] = useState<Project>(),
    [message, setMessage] = useState(""),
    [failed, fail] = useState(false);
  const ref = useRef<HTMLIFrameElement>(null);
  const heroicRef = useRef<HTMLIFrameElement>(null);
  const notify = useCallback((v: string) => setMessage(v), []);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 4200);
    return () => clearTimeout(t);
  }, [message]);
  const connect = useCallback(() => {
    const win = ref.current?.contentWindow as Bridge;
    if (win?.__C64Studio) {
      setApi(win);
      setProject(win.__C64Studio.getProject());
      fail(false);
    } else if (
      win?.document.readyState === "complete" &&
      win?.location.href !== "about:blank"
    )
      fail(true);
  }, []);
  useEffect(() => {
    connect();
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      void navigator.serviceWorker
        .register(base + "/sw.js")
        .catch(console.warn);
  }, [connect]);
  useEffect(() => {
    if (!api) return;
    const refresh = () => setProject(api.__C64Studio.getProject());
    api.addEventListener("forge-change", refresh);
    return () => api.removeEventListener("forge-change", refresh);
  }, [api]);
  const scene = useMemo(
    () =>
      api && project && tab !== "editor" && tab !== "heroic"
        ? api.ForgePipeline.describe(project, mode, dir, grid, race)
        : undefined,
    [api, project, mode, dir, grid, tab, race],
  );
  function edit(section = "studio") {
    if (!api || !project) return;
    api.__C64Studio.open(
      project.profiles[race] ? race : project.activeRace,
      section,
      dir,
    );
    change({ tab: "editor" });
  }
  function go(t: Tab) {
    if (t === "editor") edit();
    else {
      if (tab === "editor" && api) {
        const p = api.__C64Studio.getProject();
        setProject(p);
        change({ race: p.activeRace, mode: "current" });
      }
      change({ tab: t });
    }
    window.scrollTo(0, 0);
  }
  return (
    <>
      <header>
        <div className="top">
          <button className="logo" onClick={() => go("heroic")}>
            <Box size={27} /> Pixel Forge <em>128 / C64</em>
          </button>
          <nav>
            {tabs.map(([key, name, Icon]) => (
              <button
                data-testid={key}
                key={key}
                aria-current={tab === key ? "page" : undefined}
                onClick={() => go(key)}
              >
                <Icon size={16} />
                {name}
              </button>
            ))}
          </nav>
          <button className="primary" onClick={() => {
            if (tab === "heroic") heroicRef.current?.contentWindow?.postMessage({ type: "heroic-export" }, window.location.origin);
            else go("review");
          }}>
            <Download size={16} />
            내보내기
          </button>
        </div>
      </header>
      <iframe
        ref={heroicRef}
        title="Heroic 128 아트 제작실"
        src={base + "/heroic/index.html"}
        className={tab === "heroic" ? "editor" : "editor hidden"}
      />
      <iframe
        ref={ref}
        onLoad={connect}
        title="C64 픽셀 편집기"
        src={base + "/editor/"}
        className={tab === "editor" ? "editor" : "editor hidden"}
      />
      {tab !== "editor" && tab !== "heroic" && (
        <main>
          {api && project && scene ? (
            <Context.Provider value={{ api, project, scene, notify, edit }}>
              {tab === "world" ? (
                <World />
              ) : tab === "reference" ? (
                <Reference />
              ) : tab === "standard" ? (
                <Standard />
              ) : tab === "review" ? (
                <Review />
              ) : (
                <ArchiveView />
              )}
              <footer>
                <span>Pixel Forge · C64-ISO.3</span>
                <span>{project.name}　/　로컬 작업</span>
              </footer>
            </Context.Provider>
          ) : (
            <div className="loading">
              {failed
                ? "편집기 로딩 실패 · 새로고침해 주세요."
                : "원화와 팔레트를 준비하고 있습니다."}
            </div>
          )}
        </main>
      )}
      {message && (
        <div role="status" className="toast">
          {message}
        </div>
      )}
    </>
  );
}

function VariantButton({ id }: { id: string }) {
  const { api } = useWorkspace();
  const [open, setOpen] = useState(false);
  if (!api.ForgeLibrary.proportions[id])
    return <small>이 체형은 파츠 편집에서 직접 다듬을 수 있어요.</small>;
  return (
    <>
      <button className="link variant" onClick={() => setOpen(true)}>
        <Plus size={16} />이 종족에서 새 체형 만들기
      </button>
      <Modal
        opened={open}
        onClose={() => setOpen(false)}
        title="종족 템플릿 만들기"
        size="lg"
        centered
      >
        {open && <Variant source={id} close={() => setOpen(false)} />}
      </Modal>
    </>
  );
}
function Variant({ source, close }: { source: string; close: () => void }) {
  const { api, project, notify } = useWorkspace();
  const { width, y } = api.ForgeLibrary.proportions[source];
  const [shape, set] = useState<Shape>({
    head: y[1] - y[0],
    chest: y[2] - y[1],
    legs: y[3] - y[2],
    headWidth: width[0],
    torsoWidth: width[1],
    legWidth: width[2],
  });
  const [name, rename] = useState(project.profiles[source].name + " 변형");
  const [id] = useState(() => "variant-" + Date.now().toString(36));
  const [busy, pending] = useState(false);
  const demo = useMemo(() => {
    const data = api.ForgeVariants.build(
      project,
      source,
      name.trim() || "새 종족",
      id,
      shape,
    );
    return {
      data,
      view: api.ForgePipeline.describe(data, "armed", "se", false).cast.find(
        (f) => f.id === id,
      )!,
    };
  }, [api, project, source, id, shape, name]);
  const options: [keyof Shape, string, number, number][] = [
    ["head", "머리 높이", 14, 34],
    ["chest", "몸통 길이", 12, 32],
    ["legs", "다리 길이", 9, 30],
    ["headWidth", "머리 폭", 16, 48],
    ["torsoWidth", "몸통 폭", 16, 50],
    ["legWidth", "다리 폭", 14, 46],
  ];
  async function commit() {
    pending(true);
    try {
      await backup(project, "체형 생성 전 · " + project.name);
      api.__C64Studio.replace(demo.data);
      close();
      change({ race: id, mode: "armed", tab: "reference" });
      notify("체형 초안 생성 완료 · 세부 픽셀과 발 위치를 검수하세요.");
    } catch (e) {
      notify(String(e));
    } finally {
      pending(false);
    }
  }
  return (
    <>
      <TextInput
        label="새 종족 이름"
        maxLength={32}
        value={name}
        onChange={(e) => rename(e.currentTarget.value)}
      />
      <div className="variant-body">
        <div>
          <Canvas img={frame(demo.view.pixels)} alt="체형 초안" />
          <b>
            {demo.view.width} × {demo.view.height} px
          </b>
        </div>
        <div>
          {options.map(([k, label, min, max]) => (
            <div key={k}>
              <div className="row">
                {label}
                <b>{shape[k]} px</b>
              </div>
              <Slider
                aria-label={label}
                min={min}
                max={max}
                value={shape[k]}
                color="lime"
                onChange={(v) => set({ ...shape, [k]: v })}
              />
            </div>
          ))}
        </div>
      </div>
      <p>
        고정 템플릿에서 부위별 폭과 길이를 조정합니다. 실제 외곽 폭은 입력한
        기준 폭과 다를 수 있습니다. 장비와 양방향 기본 원화가 복제되며 원본은
        유지됩니다.
      </p>
      <Issues errors={demo.view.errors} warnings={demo.view.warnings} />
      <button
        className="wide primary"
        disabled={busy || !name.trim()}
        onClick={commit}
      >
        새 프로필과 원화 추가
        <Plus size={16} />
      </button>
    </>
  );
}
