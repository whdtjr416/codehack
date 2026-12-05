"use client";
import { useEffect, useRef, useState } from "react";
import { LocalPackageCourse } from "./local-package-course";
import { CodeEditor, CodeText } from "../editor/code-editor";
import {
  exampleFiles,
  packageFiles,
  packageStages,
  vulnerableFiles,
  type PackageFile,
  type PackageFiles,
} from "../../lib/content/package/course";
import {
  emptyPackageProgress,
  parsePackageProgress,
  type PackageProgress,
} from "../../lib/package/storage";
import {
  loadPackageWasm,
  packageHostDocument,
  packagePreviewDocument,
  packageWorkerSource,
} from "../../lib/package/sandbox";
import type { PackageCheck, VaultRequest, VaultResponse } from "../../lib/package/runtime";

type Run = {
  token: string;
  files: PackageFiles;
  mode: "mine" | "vulnerable";
  host: string;
  preview: string;
};
type Pending = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timer: ReturnType<typeof setTimeout>;
};
export function PackageCourse({ onComplete }: { onComplete: (id: string) => Promise<string> }) {
  const [progress, setProgress] = useState<PackageProgress>(emptyPackageProgress);
  const progressRef = useRef(progress);
  const [showStages, setShowStages] = useState(false);
  const [localBusy, setLocalBusy] = useState(false);
  const localDirty = useRef(false);
  const localBusyRef = useRef(false);
  function setLocalWorking(value: boolean) {
    localBusyRef.current = value;
    setLocalBusy(value);
  }
  const stepHeading = useRef<HTMLDivElement>(null);
  const [file, setFile] = useState<PackageFile>("html");
  const [mode, setMode] = useState<"mine" | "vulnerable">("mine");
  const [run, setRun] = useState<Run | null>(null);
  const runRef = useRef<Run | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [rightTab, setRightTab] = useState("미리보기");
  const [checks, setChecks] = useState<PackageCheck[]>([]);
  const [checkStamp, setCheckStamp] = useState("");
  const [showExample, setShowExample] = useState(false);
  const [resetPrompt, setResetPrompt] = useState(false);
  const [actor, setActor] = useState("alice");
  const [method, setMethod] = useState("GET");
  const [path, setPath] = useState("/api/documents/2");
  const [body, setBody] = useState('{"username":"alice","password":"alice-pass"}');
  const [response, setResponse] = useState("");
  const [trace, setTrace] = useState<string[]>([]);
  const host = useRef<HTMLIFrameElement>(null);
  const preview = useRef<HTMLIFrameElement>(null);
  const pending = useRef(new Map<number, Pending>());
  const sequence = useRef(0);
  const uiChecks = useRef<PackageCheck[]>([]);
  const jars = useRef<Record<string, string>>({});
  const initialized = useRef("");
  const cryptoBusy = useRef(0);
  const stage = packageStages[progress.stage];
  const fileInfo = packageFiles.find((item) => item.key === file)!;
  const dirty =
    !!run &&
    (mode !== run.mode ||
      (run.mode === "mine" && JSON.stringify(run.files) !== JSON.stringify(progress.files)));
  const currentStamp = JSON.stringify([
    progress.stage,
    progress.files,
    progress.evidence,
    progress.report,
  ]);
  function updateProgress(next: PackageProgress) {
    progressRef.current = next;
    setProgress(next);
  }
  function stop(message = "실행을 중지했습니다. 다시 실행하면 DB와 세션을 새로 만듭니다.") {
    host.current?.contentWindow?.postMessage({ token: runRef.current?.token, type: "stop" }, "*");
    for (const item of pending.current.values()) {
      clearTimeout(item.timer);
      item.reject(Error(message));
    }
    pending.current.clear();
    runRef.current = null;
    setRun(null);
    setReady(false);
    setBusy(false);
    busyRef.current = false;
    setError(message);
  }
  function engineCall(message: Record<string, unknown>, timeout = 8000) {
    const current = runRef.current;
    if (!current || !host.current?.contentWindow)
      return Promise.reject(Error("프로젝트를 먼저 실행하세요."));
    const id = ++sequence.current;
    return new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(
        () => stop("실행 제한 시간을 초과했습니다. 반복문과 쿼리를 확인한 뒤 다시 실행하세요."),
        timeout,
      );
      pending.current.set(id, { resolve, reject, timer });
      host.current!.contentWindow!.postMessage({ ...message, id, token: current.token }, "*");
    });
  }
  async function sendRequest(request: VaultRequest, client = "preview"): Promise<VaultResponse> {
    const result = (await engineCall({
      type: "request",
      request: { ...request, session: jars.current[client] },
    })) as VaultResponse;
    if (result.session !== undefined) jars.current[client] = result.session;
    setTrace((items) => [
      ...items.slice(-19),
      `${request.method} ${request.path} → ${result.status}`,
    ]);
    return { status: result.status, body: result.body };
  }
  const requestRef = useRef(sendRequest);
  requestRef.current = sendRequest;
  useEffect(() => {
    const listener = (event: MessageEvent) => {
      const current = runRef.current;
      if (!current || event.data?.token !== current.token) return;
      if (
        event.source === host.current?.contentWindow &&
        event.data.channel === "codehack-package-engine"
      ) {
        if (event.data.type === "derive") {
          const { key, password, salt } = event.data;
          const frame = host.current?.contentWindow;
          const reply = (data: Record<string, unknown>) =>
            frame?.postMessage({ type: "derived", token: current.token, key, ...data }, "*");
          if (
            !Number.isSafeInteger(key) ||
            typeof password !== "string" ||
            password.length > 200 ||
            !Array.isArray(salt) ||
            salt.length !== 16 ||
            salt.some((byte: number) => !Number.isInteger(byte) || byte < 0 || byte > 255) ||
            cryptoBusy.current >= 4
          ) {
            reply({ error: "비밀번호 검증 요청 한도 초과" });
            return;
          }
          cryptoBusy.current++;
          void crypto.subtle
            .importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"])
            .then((key) =>
              crypto.subtle.deriveBits(
                { name: "PBKDF2", salt: new Uint8Array(salt), iterations: 100000, hash: "SHA-256" },
                key,
                256,
              ),
            )
            .then((bits) =>
              reply({
                result: Array.from(new Uint8Array(bits), (byte) =>
                  byte.toString(16).padStart(2, "0"),
                ).join(""),
              }),
            )
            .catch(() => reply({ error: "비밀번호 해시 계산 실패" }))
            .finally(() => cryptoBusy.current--);
          return;
        }
        const item = pending.current.get(event.data.id);
        if (!item) return;
        clearTimeout(item.timer);
        pending.current.delete(event.data.id);
        event.data.error
          ? item.reject(Error(String(event.data.error)))
          : item.resolve(event.data.result);
      }
      if (
        event.source === preview.current?.contentWindow &&
        event.data.channel === "codehack-package-preview"
      ) {
        if (
          event.data.type === "ui-checks" &&
          Array.isArray(event.data.checks) &&
          event.data.checks.length === 3
        )
          uiChecks.current = event.data.checks;
        if (
          event.data.type === "request" &&
          Number.isInteger(event.data.id) &&
          event.data.request
        ) {
          const id = event.data.id,
            frame = preview.current?.contentWindow;
          void requestRef
            .current(event.data.request)
            .then((response) => frame?.postMessage({ token: current.token, id, response }, "*"))
            .catch((error) =>
              frame?.postMessage({ token: current.token, id, error: error.message }, "*"),
            );
        }
      }
    };
    window.addEventListener("message", listener);
    return () => {
      window.removeEventListener("message", listener);
      host.current?.contentWindow?.postMessage({ token: runRef.current?.token, type: "stop" }, "*");
      for (const item of pending.current.values()) {
        clearTimeout(item.timer);
        item.reject(Error("실습 화면을 닫았습니다."));
      }
      pending.current.clear();
      runRef.current = null;
    };
  }, []);
  function execute() {
    if (busyRef.current || progressRef.current.stage >= 7) return;
    if (runRef.current) stop("");
    const files = { ...(mode === "vulnerable" ? vulnerableFiles : progressRef.current.files) };
    const token = crypto.randomUUID();
    const next: Run = {
      token,
      files,
      mode,
      host: packageHostDocument(token),
      preview: packagePreviewDocument(files, token),
    };
    jars.current = {};
    uiChecks.current = [];
    initialized.current = "";
    setReady(false);
    setError("");
    setNotice("");
    setResponse("");
    setTrace([]);
    setChecks([]);
    runRef.current = next;
    setRun(next);
  }
  async function initialize(token: string) {
    if (initialized.current === token || runRef.current?.token !== token) return;
    initialized.current = token;
    try {
      const bytes = await loadPackageWasm();
      if (runRef.current?.token !== token) return;
      const result = (await engineCall(
        { type: "init", files: runRef.current.files, script: packageWorkerSource, wasm: bytes },
        20000,
      )) as { warning: string };
      if (runRef.current?.token !== token) return;
      setReady(true);
      if (result.warning) setError(`DB 초기 데이터: ${result.warning}`);
    } catch (error) {
      if (runRef.current?.token === token) setError((error as Error).message);
    }
  }
  async function grade() {
    if (busyRef.current || !run || dirty || progressRef.current.stage >= 7) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    setRightTab("검사 · 해설");
    const current = progressRef.current;
    try {
      let result: PackageCheck[] = [];
      if (current.stage !== 4 && run.mode !== "mine")
        throw Error("내 코드로 전환하고 실행한 뒤 검사하세요.");
      if (current.stage === 0) {
        if (uiChecks.current.length !== 3)
          throw Error("미리보기 로딩을 기다린 뒤 다시 검사하세요.");
        result = [...uiChecks.current];
      } else if (current.stage !== 4) {
        if (!ready) throw Error("DB·JavaScript 오류를 먼저 수정하고 다시 실행하세요.");
        result = (
          (await engineCall({ type: "grade", stage: current.stage }, 15000)) as {
            checks: PackageCheck[];
          }
        ).checks;
      }
      if (current.stage === 6) {
        if (uiChecks.current.length !== 3)
          throw Error("미리보기 로딩을 기다린 뒤 종합 검사를 다시 실행하세요.");
        result = [...uiChecks.current, ...result];
      }
      if ([4, 6].includes(current.stage))
        result.push(
          ...(["idor", "sqli"] as const).map((kind) => ({
            label: kind === "idor" ? "타인 문서 접근 재현" : "검색 SQL 삽입 재현",
            passed: current.evidence.some((entry) => entry.kind === kind),
            detail: "취약 비교본의 API 요청에서 직접 얻은 응답 증거",
          })),
        );
      if (current.stage === 6)
        result.push({
          label: "원인·수정·재검증 보고서",
          passed: current.report.replace(/^#+.*$/gm, "").trim().length >= 80,
          detail: "제목을 제외한 본문을 80자 이상 작성하세요.",
        });
      setChecks(result);
      setCheckStamp(
        JSON.stringify([current.stage, current.files, current.evidence, current.report]),
      );
      if (result.length && result.every((check) => check.passed)) {
        const id = packageStages[current.stage].id;
        updateProgress({
          ...progressRef.current,
          passed: Array.from(new Set([...progressRef.current.passed, id])),
        });
        try {
          setNotice(await onComplete(id));
        } catch {
          setNotice("단계를 통과했습니다.");
        }
      }
    } catch (error) {
      setError((error as Error).message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  async function requestApi() {
    if (!ready || dirty || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      const request: VaultRequest = {
        method,
        path,
        ...(method === "POST" ? { body: JSON.parse(body) } : {}),
      };
      const client = `tester-${actor}`;
      if (actor !== "anonymous" && !jars.current[client]) {
        const login = await sendRequest(
          {
            method: "POST",
            path: "/api/login",
            body: { username: actor, password: `${actor}-pass` },
          },
          client,
        );
        if (login.status !== 200 || !jars.current[client])
          throw Error(`${actor} 로그인 실패: 로그인 API를 확인하세요.`);
      }
      const result = await sendRequest(request, client);
      const text = `${method} ${path}\n사용자: ${actor}\n${method === "POST" ? body + "\n" : ""}응답 ${result.status}\n${JSON.stringify(result.body, null, 2)}`;
      setResponse(text);
      if (runRef.current?.mode === "vulnerable" && actor === "alice" && result.status === 200) {
        const url = new URL(path, "https://vault.test");
        const value = result.body as Record<string, unknown>;
        const kind =
          url.pathname === "/api/documents/2" && value?.owner_id === 2
            ? "idor"
            : url.pathname === "/api/documents" &&
                url.searchParams.get("search") &&
                Array.isArray(value) &&
                value.some((row) => row.owner_id === 2)
              ? "sqli"
              : null;
        if (kind)
          updateProgress({
            ...progressRef.current,
            evidence: [
              ...progressRef.current.evidence.filter((entry) => entry.kind !== kind),
              { kind, request: `${method} ${path}`, response: text },
            ],
          });
      }
    } catch (error) {
      setError((error as Error).message);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  function download(content: string, filename: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function reportText() {
    return [
      "# 개인 문서 보관함 · 패키지 학습",
      "1~7단계는 브라우저 실습, 8~11단계는 로컬 Node.js·SQLite 실습입니다. 서비스 배포는 포함하지 않습니다.",
      "",
      progress.report,
      "",
      "## 로컬 서버 실습",
      progress.local.notes,
      ...progress.local.reports.flatMap((report) => [
        "",
        `### ${report.mode} · ${report.generatedAt}`,
        ...report.checks.map(
          (check) => `- ${check.passed ? "통과" : "미통과"}: ${check.label} — ${check.detail}`,
        ),
      ]),
      "",
      "## 취약 재현 증거",
      ...progress.evidence.flatMap((item) => [
        "",
        item.kind,
        ...item.response.split("\n").map((line) => `    ${line}`),
      ]),
      "",
      `## 최근 검사${checkStamp !== currentStamp ? " (현재 코드 재검사 필요)" : ""}`,
      ...checks.map(
        (item) => `- ${item.passed ? "통과" : "미통과"}: ${item.label} — ${item.detail}`,
      ),
    ].join("\n");
  }
  async function restore(input: HTMLInputElement) {
    const selected = input.files?.[0];
    if (!selected) return;
    try {
      if (selected.size > 1000000) throw Error("파일은 최대 1MB입니다.");
      const next = parsePackageProgress(await selected.text());
      if (localBusyRef.current || busyRef.current)
        throw Error("진행 중인 작업을 마친 뒤 가져오세요.");
      if (
        !window.confirm(
          (localDirty.current ? "저장하지 않은 서버 코드가 사라질 수 있습니다. " : "") +
            "가져온 패키지로 현재 편집 파일과 학습 기록을 바꿀까요? 기존 파일은 먼저 내보내세요.",
        )
      )
        return;
      stop("");
      updateProgress(next);
      setFile(packageStages[next.stage].file);
      setChecks([]);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      input.value = "";
    }
  }
  function selectStage(index: number) {
    if (index < 0 || index >= packageStages.length || busy) return;
    if (
      localDirty.current &&
      !window.confirm("저장하지 않은 코드가 있습니다. 편집 내용을 버리고 이동할까요?")
    )
      return;
    if (index >= 7 && runRef.current) stop("");
    updateProgress({ ...progressRef.current, stage: index });
    setFile(packageStages[index].file);
    setShowExample(false);
    setShowStages(false);
    setChecks([]);
    setNotice("");
    setMode(index === 4 ? "vulnerable" : "mine");
    setRightTab(index === 4 ? "API 요청" : "검사 · 해설");
    requestAnimationFrame(() => {
      stepHeading.current?.focus({ preventScroll: true });
      stepHeading.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
  }
  return (
    <section className="package-course" aria-label="패키지 학습">
      <header className="package-heading">
        <div>
          <h1>패키지 학습</h1>
          <p>내 문서 보관함 만들기</p>
        </div>
        <span>
          완료 {progress.passed.length} / {packageStages.length}
        </span>
      </header>
      <div className="package-current-step" ref={stepHeading} tabIndex={-1}>
        <button
          disabled={busy || localBusy || progress.stage === 0}
          onClick={() => selectStage(progress.stage - 1)}
          aria-label="이전 단계"
        >
          ← 이전
        </button>
        <div>
          <span>
            {progress.stage + 1} / {packageStages.length} 단계
          </span>
          <strong>{stage.title}</strong>
        </div>
        <button
          aria-expanded={showStages}
          aria-controls="package-stage-list"
          onClick={() => setShowStages(!showStages)}
        >
          전체 단계 보기 {showStages ? "−" : "+"}
        </button>
      </div>
      <nav
        id="package-stage-list"
        className="package-steps"
        aria-label="패키지 단계"
        hidden={!showStages}
      >
        {packageStages.map((item, index) => (
          <button
            key={item.id}
            disabled={busy || localBusy}
            aria-current={progress.stage === index ? "step" : undefined}
            onClick={() => selectStage(index)}
          >
            <span>{progress.passed.includes(item.id) ? "✓" : index + 1}</span>
            {item.title}
          </button>
        ))}
      </nav>
      {progress.stage >= 7 ? (
        <LocalPackageCourse
          key={progress.stage}
          stage={progress.stage}
          progress={progress.local}
          completed={progress.passed.includes(stage.id)}
          onNext={() => selectStage(progress.stage + 1)}
          onBusyChange={setLocalWorking}
          onDirtyChange={(value) => {
            localDirty.current = value;
          }}
          onChange={(local) => updateProgress({ ...progressRef.current, local })}
          onComplete={async (id) => {
            const message = await onComplete(id);
            updateProgress({
              ...progressRef.current,
              passed: Array.from(new Set([...progressRef.current.passed, id])),
            });
            return message;
          }}
          onExport={() =>
            download(
              JSON.stringify({ ...progressRef.current, lastChecks: checks }, null, 2),
              "codehack-vault-package.json",
              "application/json",
            )
          }
        />
      ) : (
        <>
          <div className="package-workspace">
            <div className="package-editor-pane">
              <h2>
                {progress.stage + 1}. {stage.title}
              </h2>
              <p>{stage.goal}</p>
              <div className="package-file-tabs" aria-label="프로젝트 파일">
                {packageFiles.map((item) => (
                  <button
                    key={item.key}
                    aria-pressed={file === item.key}
                    onClick={() => {
                      setFile(item.key);
                      setShowExample(false);
                    }}
                  >
                    {item.name}
                  </button>
                ))}
              </div>
              <CodeEditor
                id="package-source"
                filename={fileInfo.name}
                label={`${fileInfo.name} 코드`}
                language={fileInfo.language}
                value={progress.files[file]}
                disabled={busy}
                onChange={(value) =>
                  updateProgress({
                    ...progressRef.current,
                    files: { ...progressRef.current.files, [file]: value },
                  })
                }
                onExecute={execute}
              />
              <div className="package-run-actions">
                <label>
                  실행 대상
                  <select
                    aria-label="패키지 실행 대상"
                    value={mode}
                    disabled={busy}
                    onChange={(event) => setMode(event.target.value as "mine" | "vulnerable")}
                  >
                    <option value="mine">내 코드</option>
                    <option value="vulnerable">취약 비교본</option>
                  </select>
                </label>
                <button className="secondary" disabled={busy} onClick={execute}>
                  실행
                </button>
                <button
                  className="primary"
                  disabled={busy || !run || dirty}
                  onClick={() => void grade()}
                >
                  {busy ? "처리 중…" : "단계 검사"}
                </button>
                {run && <button onClick={() => stop()}>중지</button>}
              </div>
              <p className="package-save-note">
                실행할 때 실습 DB·세션 초기화 · ⌘ / Ctrl + Enter 실행
              </p>
              {dirty && (
                <p className="notice">파일 또는 실행 대상이 바뀌었습니다. 다시 실행하세요.</p>
              )}
              {error && (
                <p className="notice error" role="alert">
                  {error}
                </p>
              )}
              {notice && (
                <p className="progress-message" role="status">
                  {notice}
                </p>
              )}
              <details className="package-contract">
                <summary>API·DB 연결 방법</summary>
                <p>
                  미리보기의 폼 연결 코드는 제공됩니다. 서버 코드는 handle(req, db, auth)를
                  작성하세요. 요청은 브라우저 내부에서 전달하며 실제 네트워크 서버를 열지 않습니다.
                </p>
                <pre>
                  {
                    "req: { method, path, body, session }\nreturn: { status, body, session? }\ndb.get / db.all / db.run(sql, params = [])\nauth.verifyPassword(password, hash)\nauth.issue(userId) / auth.user(session) / auth.revoke(session)"
                  }
                </pre>
                <p>
                  실습 계정: alice / alice-pass, bob / bob-pass. 비밀번호 해시 생성·검증은 제공된
                  학습용 도우미가 담당합니다.
                </p>
              </details>
              <button className="text-button" onClick={() => setShowExample((value) => !value)}>
                현재 파일 예시 {showExample ? "닫기" : "보기"}
              </button>
              {showExample && (
                <div className="package-example">
                  <p>보완까지 적용된 참고 코드입니다. 자동으로 적용되지 않습니다.</p>
                  <pre>
                    <CodeText
                      source={exampleFiles[file]}
                      language={fileInfo.language === "javascript" ? "generic" : fileInfo.language}
                    />
                  </pre>
                </div>
              )}
            </div>
            <aside className="package-result-pane" aria-label="패키지 실행 결과">
              <div className="package-output-tabs">
                {["미리보기", "API 요청", "검사 · 해설"].map((name) => (
                  <button
                    key={name}
                    aria-pressed={rightTab === name}
                    onClick={() => setRightTab(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
              <p className="package-runtime-label">
                {run
                  ? `${run.mode === "mine" ? "내 코드" : "취약 비교본"} · ${ready ? "실행 중" : "DB·API 준비 전"}`
                  : "실행 전"}
              </p>
              <div hidden={rightTab !== "미리보기"}>
                {run ? (
                  <iframe
                    ref={preview}
                    key={run.token}
                    title="패키지 사이트 미리보기"
                    sandbox="allow-scripts allow-forms"
                    referrerPolicy="no-referrer"
                    srcDoc={run.preview}
                    className="package-preview"
                  />
                ) : (
                  <p className="result-placeholder">왼쪽에서 사이트를 작성하고 실행하세요.</p>
                )}
              </div>
              <div hidden={rightTab !== "API 요청"} className="package-api">
                <p>
                  선택한 계정의 로그인 API를 먼저 호출한 뒤 요청합니다. 미리보기와는 별도
                  세션입니다.
                </p>
                <div className="package-api-selects">
                  <label>
                    사용자
                    <select
                      aria-label="API 요청 사용자"
                      value={actor}
                      onChange={(event) => setActor(event.target.value)}
                    >
                      <option value="anonymous">비로그인</option>
                      <option>alice</option>
                      <option>bob</option>
                    </select>
                  </label>
                  <label>
                    메서드
                    <select
                      aria-label="API 요청 메서드"
                      value={method}
                      onChange={(event) => setMethod(event.target.value)}
                    >
                      <option>GET</option>
                      <option>POST</option>
                    </select>
                  </label>
                </div>
                <label htmlFor="package-path">API 경로</label>
                <input
                  id="package-path"
                  value={path}
                  maxLength={2000}
                  onChange={(event) => setPath(event.target.value)}
                  spellCheck={false}
                />
                {method === "POST" && (
                  <>
                    <label htmlFor="package-body">JSON 본문</label>
                    <textarea
                      id="package-body"
                      value={body}
                      maxLength={5000}
                      rows={5}
                      onChange={(event) => setBody(event.target.value)}
                      spellCheck={false}
                    />
                  </>
                )}
                <button
                  className="primary"
                  disabled={busy || !ready || dirty}
                  onClick={() => void requestApi()}
                >
                  요청 보내기
                </button>
                {response && (
                  <pre className="package-response" aria-label="API 응답">
                    {response}
                  </pre>
                )}
                {trace.length > 0 && (
                  <details>
                    <summary>요청 기록 {trace.length}</summary>
                    <pre>{trace.join("\n")}</pre>
                  </details>
                )}
                {progress.evidence.length > 0 && (
                  <p className="progress-message">
                    취약 재현 증거 {progress.evidence.length} / 2 확인
                  </p>
                )}
              </div>
              <div hidden={rightTab !== "검사 · 해설"} className="package-explanation">
                <h3>현재 단계</h3>
                <ul>
                  {stage.checks.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
                <h3>핵심 내용</h3>
                <p>{stage.theory}</p>
                {checks.length > 0 && (
                  <section aria-live="polite">
                    <h3>
                      검사 결과 · {checks.filter((item) => item.passed).length} / {checks.length}
                    </h3>
                    {checkStamp !== currentStamp && (
                      <p className="notice">
                        코드·보고서가 바뀌었습니다. 현재 내용으로 재검사하세요.
                      </p>
                    )}
                    <ul className="package-checks">
                      {checks.map((item, index) => (
                        <li key={index}>
                          <strong className={item.passed ? "coding-done" : "coding-fail"}>
                            {item.passed ? "✓" : "○"} {item.label}
                          </strong>
                          <p>{item.detail}</p>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {progress.stage === 4 && (
                  <details>
                    <summary>취약 비교본의 API 코드</summary>
                    <pre>
                      <CodeText source={vulnerableFiles.server} language="generic" />
                    </pre>
                  </details>
                )}
              </div>
            </aside>
          </div>
        </>
      )}
      {progress.stage < 7 && progress.passed.includes(stage.id) && (
        <div className="package-advance">
          <button
            className="primary"
            disabled={busy}
            onClick={() => selectStage(progress.stage + 1)}
          >
            다음 단계 →
          </button>
        </div>
      )}
      <details className="package-delivery" open={progress.stage === 6}>
        <summary>학습 자료 관리 · 보고서</summary>
        <details open={progress.stage === 6}>
          <summary>결과 보고서</summary>
          <label className="sr-only" htmlFor="package-report">
            패키지 결과 보고서
          </label>
          <textarea
            id="package-report"
            value={progress.report}
            maxLength={8000}
            rows={10}
            onChange={(event) =>
              updateProgress({ ...progressRef.current, report: event.target.value })
            }
          />
          <p>원인·수정·차단과 정상 기능의 재검증 결과를 본문 80자 이상으로 기록하세요.</p>
        </details>
        <div>
          <button
            className="secondary"
            onClick={() =>
              download(
                JSON.stringify({ ...progress, lastChecks: checks }, null, 2),
                "codehack-vault-package.json",
                "application/json",
              )
            }
          >
            소스 내보내기
          </button>
          <button
            className="secondary"
            onClick={() => download(reportText(), "codehack-vault-report.md", "text/markdown")}
          >
            보고서 다운로드
          </button>
          <label className="package-import">
            소스 가져오기
            <input
              type="file"
              accept="application/json,.json"
              disabled={busy || localBusy}
              onChange={(event) => void restore(event.target)}
            />
          </label>
          <button
            className="text-button"
            disabled={busy || localBusy}
            onClick={() => setResetPrompt(true)}
          >
            패키지 초기화
          </button>
        </div>
        {progress.stage >= 7 && error && (
          <p className="notice error" role="alert">
            {error}
          </p>
        )}
        {resetPrompt && (
          <div className="coding-reset" role="alert">
            <p>현재 작성한 네 파일과 학습 단계를 초기화합니다. 필요한 코드는 먼저 내보내세요.</p>
            <button onClick={() => setResetPrompt(false)}>취소</button>
            <button
              disabled={busy || localBusy}
              onClick={() => {
                if (localBusyRef.current || busyRef.current) return;
                if (
                  localDirty.current &&
                  !window.confirm("저장하지 않은 서버 코드도 버리고 초기화할까요?")
                )
                  return;
                stop("");
                updateProgress(emptyPackageProgress());
                setFile("html");
                setChecks([]);
                setResetPrompt(false);
              }}
            >
              초기화
            </button>
          </div>
        )}
      </details>
      {run && (
        <iframe
          ref={host}
          key={`host-${run.token}`}
          title="패키지 코드 실행기"
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          srcDoc={run.host}
          hidden
          onLoad={() => void initialize(run.token)}
        />
      )}
    </section>
  );
}
