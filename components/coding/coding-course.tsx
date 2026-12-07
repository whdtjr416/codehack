"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowRight, Check, Download, Monitor, Smartphone } from "lucide-react";
import { CodeEditor, CodeText } from "../editor/code-editor";
import { codingGroups, codingTasks } from "../../lib/content/coding/tasks";
import type { CodingCheck, CodingSource, CodingTask } from "../../lib/content/coding/types";
import { codingGuide } from "../../lib/content/coding/guided";
import { codingDocument, codingPreview } from "../../lib/coding/preview";
import { isCodingRunShortcut } from "../../lib/coding/keyboard";
import {
  emptyCodingProgress,
  initialCodingSource,
  type CodingProgress,
} from "../../lib/coding/storage";
import type { CodingResult } from "../../lib/coding/grading";

export function CodingCourse({
  completed,
  onComplete,
}: {
  completed: string[];
  onComplete: (id: string, completed?: boolean) => Promise<string>;
}) {
  const [progress, setProgress] = useState<CodingProgress>(emptyCodingProgress);
  const progressRef = useRef(progress);
  const [selected, setSelected] = useState(codingTasks[0].id);
  const [steps, setSteps] = useState<Record<string, number>>({});
  const stepsRef = useRef(steps);
  const lessonList = useRef<HTMLDetailsElement>(null);
  function updateStep(id: string, value: number) {
    const next = { ...stepsRef.current, [id]: value };
    stepsRef.current = next;
    setSteps(next);
  }

  function update(next: CodingProgress) {
    progressRef.current = next;
    setProgress(next);
  }
  function open(task: CodingTask) {
    const current = progressRef.current;
    const source = starterSource(task, current);
    update({
      ...current,
      lastId: task.id,
      drafts: { ...current.drafts, [task.id]: source },
    });
    setSelected(task.id);
    if (lessonList.current) lessonList.current.open = false;
  }
  function edit(id: string, source: CodingSource) {
    const current = progressRef.current;
    update({ ...current, lastId: id, drafts: { ...current.drafts, [id]: source } });
  }
  async function pass(id: string) {
    const current = progressRef.current;
    update({ ...current, completed: Array.from(new Set([...current.completed, id])) });
    return onComplete(id);
  }
  async function resetTask(id: string) {
    const current = progressRef.current;
    const drafts = { ...current.drafts };
    delete drafts[id];
    update({ ...current, drafts, completed: current.completed.filter((item) => item !== id) });
    return onComplete(id, false);
  }
  const task = codingTasks.find((item) => item.id === selected) ?? codingTasks[0];
  const finished = new Set([...completed, ...progress.completed]);
  const initial = starterSource(task, progress);
  return (
    <section className="beginner-coding" aria-label="한 단계씩 코드 짜기">
      <CodingWorkspace
        key={task.id}
        task={task}
        initial={initial}
        initialStep={steps[task.id] ?? 0}
        onStepChange={(value) => updateStep(task.id, value)}
        onEdit={(source) => edit(task.id, source)}
        onPass={() => pass(task.id)}
        onReset={() => {
          updateStep(task.id, 0);
          return resetTask(task.id);
        }}
        onOpen={open}
        allCompleted={codingTasks.every((item) => finished.has(item.id))}
      />
      <details ref={lessonList} className="beginner-more">
        <summary>다른 연습 고르기 · 전체 {codingTasks.length}개</summary>
        <p className="coding-storage-note">
          {codingTasks.filter((item) => finished.has(item.id)).length}개 완료
        </p>
        {codingGroups.map((group) => (
          <details key={group} className="beginner-more">
            <summary>
              {group}
              {group === "웹사이트 만들기" ? " · 응용" : ""}
            </summary>
            <ol className="coding-task-list">
              {codingTasks
                .filter((item) => item.group === group)
                .map((item, index) => (
                  <li key={item.id}>
                    <button
                      onClick={() => open(item)}
                      aria-current={item.id === task.id ? "step" : undefined}
                    >
                      <span className="coding-step">{index + 1}</span>
                      <span className="coding-task-name">{item.title}</span>
                      <span className={finished.has(item.id) ? "coding-done" : "muted"}>
                        {finished.has(item.id)
                          ? "완료"
                          : progress.drafts[item.id]
                            ? "작성 중"
                            : "시작"}
                      </span>
                      <ArrowRight size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
            </ol>
          </details>
        ))}
      </details>
    </section>
  );
}

function starterSource(task: CodingTask, progress: CodingProgress): CodingSource {
  const source = { ...initialCodingSource(task, progress) };
  if (!progress.drafts[task.id] && task.group !== "웹사이트 만들기") {
    if (/^<!--[^]*-->$/.test(source.html)) source.html = "";
    if (/^\/\*[^]*\*\/$/.test(source.css)) source.css = "";
    if (task.id === "coding-css-color") source.html = "<h1>안녕하세요</h1>";
    if (task.id === "coding-css-type")
      source.html = "<h1>안녕하세요</h1>\n<p>웹 개발을 배우고 있습니다.</p>";
  }
  return source;
}

type Run = {
  token: string;
  source: CodingSource;
  preview: string;
  desktop: string;
  mobile: string;
  checks: CodingCheck[];
  finalStep: boolean;
};
function CodingWorkspace({
  task,
  initial,
  initialStep,
  onStepChange,
  onEdit,
  onPass,
  onReset,
  onOpen,
  allCompleted,
}: {
  task: CodingTask;
  initial: CodingSource;
  initialStep: number;
  onStepChange: (step: number) => void;
  onEdit: (source: CodingSource) => void;
  onPass: () => Promise<string>;
  onReset: () => Promise<string>;
  onOpen: (task: CodingTask) => void;
  allCompleted: boolean;
}) {
  const [source, setSource] = useState(initial);
  const [language, setLanguage] = useState<"html" | "css">(
    task.group === "CSS 기초" ? "css" : "html",
  );
  const [stepIndex, setStepIndex] = useState(initialStep);
  const [mobile, setMobile] = useState(false);
  const [run, setRun] = useState<Run | null>(null);
  const [results, setResults] = useState<CodingResult[] | null>(null);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [resetPrompt, setResetPrompt] = useState(false);

  const desktopFrame = useRef<HTMLIFrameElement>(null);
  const mobileFrame = useRef<HTMLIFrameElement>(null);
  const previewFrame = useRef<HTMLIFrameElement>(null);
  const runRef = useRef<Run | null>(null);
  const currentSource = useRef(source);
  const parts = useRef<Record<string, CodingResult[]>>({});
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const alive = useRef(true);
  const performRun = useRef<() => void>(() => {});
  const passRef = useRef(onPass);
  useEffect(() => {
    passRef.current = onPass;
  }, [onPass]);
  const guide = codingGuide(task);
  const activeStep = guide[stepIndex] ?? guide[0];
  const finalStep = stepIndex === guide.length - 1;
  const exampleLanguage =
    task.group === "웹사이트 만들기" ? language : task.group === "CSS 기초" ? "css" : "html";
  const example =
    task.group === "웹사이트 만들기" ? task.solution[exampleLanguage] : activeStep.example;
  const sequence = codingTasks.filter((item) => item.group === task.group);
  const index = sequence.findIndex((item) => item.id === task.id);
  const nextTask =
    sequence[index + 1] ?? codingTasks[codingTasks.findIndex((item) => item.id === task.id) + 1];
  const dirty = !!run && (run.source.html !== source.html || run.source.css !== source.css);
  const success = !!results?.length && results.every((result) => result.passed) && !dirty;

  function execute() {
    clearTimeout(timer.current);
    const token = crypto.randomUUID();
    const code = { ...currentSource.current };
    const inputLanguage = task.group === "CSS 기초" ? "css" : "html";
    if (!code[inputLanguage].replace(/<!--[^]*?-->|\/\*[^]*?\*\//g, "").trim()) {
      runRef.current = null;
      setResults(null);
      setRunning(false);
      setFeedback("위 예시를 직접 입력한 뒤 실행해 보세요.");
      return;
    }
    const snapshot: Run = {
      token,
      source: code,
      checks: activeStep.checks,
      finalStep,
      preview: codingPreview(code, `${token}-preview`, []),
      desktop: codingPreview(
        code,
        `${token}-desktop`,
        activeStep.checks.filter((check) => !check.viewport),
      ),
      mobile: codingPreview(
        code,
        `${token}-mobile`,
        activeStep.checks.filter((check) => check.viewport === "mobile"),
      ),
    };
    runRef.current = snapshot;
    parts.current = {};
    setRun(snapshot);
    setResults(null);
    setFeedback("");
    setRunning(true);
    timer.current = setTimeout(() => {
      runRef.current = null;
      setRunning(false);
      setFeedback("미리보기 응답이 없습니다. 코드를 확인한 뒤 다시 실행하세요.");
    }, 5000);
  }
  useEffect(() => {
    performRun.current = execute;
  });
  useEffect(() => {
    alive.current = true;
    document.getElementById("coding-title")?.focus({ preventScroll: true });
    const keydown = (event: KeyboardEvent) => {
      if (isCodingRunShortcut(event)) {
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) performRun.current();
      }
    };
    const message = (event: MessageEvent) => {
      const current = runRef.current;
      if (!current || event.data?.channel !== "codehack-coding") return;
      const role =
        event.source === desktopFrame.current?.contentWindow
          ? "desktop"
          : event.source === mobileFrame.current?.contentWindow
            ? "mobile"
            : event.source === previewFrame.current?.contentWindow
              ? "preview"
              : null;
      if (!role || event.data.token !== `${current.token}-${role}`) return;
      if (role === "preview") {
        if (event.data.type === "run") performRun.current();
        return;
      }
      if (event.data.type !== "results" || parts.current[role]) return;
      const expected = current.checks.filter((check) =>
        role === "mobile" ? check.viewport === "mobile" : !check.viewport,
      );
      const received = event.data.results;
      if (
        !Array.isArray(received) ||
        received.length !== expected.length ||
        received.some(
          (result, i) => result.label !== expected[i].label || typeof result.passed !== "boolean",
        )
      )
        return;
      parts.current[role] = received;
      if (!parts.current.desktop || !parts.current.mobile) return;
      clearTimeout(timer.current);
      const combined = current.checks.map((check) =>
        (check.viewport ? parts.current.mobile : parts.current.desktop).find(
          (result) => result.label === check.label,
        )!,
      );
      setResults(combined);
      setRunning(false);
      if (
        current.finalStep &&
        combined.every((result) => result.passed) &&
        currentSource.current.html === current.source.html &&
        currentSource.current.css === current.source.css
      ) {
        setSaving(true);
        void passRef
          .current()
          .then((text) => {
            if (alive.current && runRef.current?.token === current.token) setFeedback(text);
          })
          .finally(() => {
            if (alive.current) setSaving(false);
          });
      }
    };
    window.addEventListener("keydown", keydown, true);
    window.addEventListener("message", message);
    return () => {
      alive.current = false;
      clearTimeout(timer.current);
      window.removeEventListener("keydown", keydown, true);
      window.removeEventListener("message", message);
    };
  }, [task]);
  function change(value: string) {
    const next = { ...source, [language]: value };
    currentSource.current = next;
    setSource(next);
    onEdit(next);
  }
  function reset() {
    const next = starterSource(task, emptyCodingProgress());
    setStepIndex(0);
    setSource(next);
    currentSource.current = next;
    void onReset().then((text) => {
      if (alive.current) setFeedback(text);
    });
    clearTimeout(timer.current);
    runRef.current = null;
    setRun(null);
    setResults(null);
    setRunning(false);
    setFeedback("");
    setResetPrompt(false);
  }
  function download() {
    const url = URL.createObjectURL(
      new Blob([codingDocument(source, task.title)], { type: "text/html;charset=utf-8" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download = task.group === "웹사이트 만들기" ? "portfolio.html" : `${task.id}.html`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setFeedback("HTML 파일을 다운로드했습니다.");
  }
  function next() {
    if (!success || saving) return;
    if (finalStep) {
      if (nextTask) onOpen(nextTask);
      return;
    }
    clearTimeout(timer.current);
    runRef.current = null;
    setRun(null);
    setResults(null);
    setFeedback("");
    setStepIndex(stepIndex + 1);
    onStepChange(stepIndex + 1);
    document.getElementById("coding-title")?.focus({ preventScroll: true });
  }
  return (
    <section className="coding-workspace" aria-labelledby="coding-title">
      <header className="coding-workspace-header">
        <span>
          {task.group} · {index + 1} / {sequence.length}
        </span>
        <span className="beginner-stage-label">
          {guide.length > 1
            ? `작은 단계 ${stepIndex + 1} / ${guide.length}`
            : "한 개씩 직접 해보기"}
        </span>
      </header>
      <div className="beginner-concept">
        <h1 id="coding-title" tabIndex={-1}>
          {activeStep.title}
        </h1>
        <p>{activeStep.explanation}</p>
        <div className="beginner-example">
          <span>
            {task.group === "CSS 기초" && stepIndex > 0
              ? "기존 CSS 아래에 추가하세요"
              : task.group === "웹사이트 만들기"
                ? `${exampleLanguage.toUpperCase()} 예시`
                : "현재 단계까지의 코드"}
          </span>
          <pre>
            <code>
              <CodeText source={example} language={exampleLanguage} />
            </code>
          </pre>
        </div>
      </div>
      <div className="coding-columns beginner-work-grid">
        <div className="coding-source-pane">
          <h2 className="beginner-stage-label">1. 직접 입력하기</h2>
          {task.group === "웹사이트 만들기" && (
            <div className="coding-editor-tabs" aria-label="편집할 파일">
              <button aria-pressed={language === "html"} onClick={() => setLanguage("html")}>
                HTML
              </button>
              <button aria-pressed={language === "css"} onClick={() => setLanguage("css")}>
                CSS
              </button>
            </div>
          )}
          <CodeEditor
            key={language}
            id={`coding-${language}`}
            label={`${language.toUpperCase()} 코드 직접 입력`}
            value={source[language]}
            onChange={change}
            onExecute={execute}
            disabled={false}
            language={language}
          />
          <div className="coding-actions">
            <small>⌘ / Ctrl + Enter</small>
            <button
              className="primary"
              onClick={execute}
              aria-keyshortcuts="Meta+Enter Control+Enter"
            >
              {running ? "다시 실행하기" : "실행하기"}
            </button>
          </div>
        </div>
        <div className="coding-result-pane">
          <h2 className="beginner-stage-label">2. 실제 결과 보기</h2>
          <div className={`coding-preview${mobile ? " mobile" : ""}`}>
            {run ? (
              <iframe
                ref={previewFrame}
                key={`${run.token}-preview`}
                title="내 코드 실행 결과"
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                srcDoc={run.preview}
              />
            ) : (
              <div className="coding-preview-empty">
                <Monitor size={28} aria-hidden="true" />
                <p>실행하면 내가 만든 화면이 나와요.</p>
              </div>
            )}
          </div>
          <div className="beginner-feedback" aria-live="polite">
            {running ? (
              <p>화면을 확인하고 있어요…</p>
            ) : dirty ? (
              <p>코드를 바꿨어요. 다시 실행해 보세요.</p>
            ) : success ? (
              <p className="coding-done">
                <Check size={16} aria-hidden="true" /> 잘했어요!{" "}
                {finalStep ? "이 연습을 마쳤어요." : "다음 한 가지를 배워볼까요?"}
              </p>
            ) : results ? (
              <div>
                <p>다음으로 가려면 아래 조건을 확인하세요.</p>
                <ul>
                  {results
                    .filter((result) => !result.passed)
                    .map((result) => (
                      <li key={result.label}>{result.label}</li>
                    ))}
                </ul>
              </div>
            ) : null}
            {feedback && <p className="coding-feedback">{feedback}</p>}
          </div>
          {success && (nextTask || !finalStep) && (
            <button className="primary beginner-next" disabled={saving} onClick={next}>
              {saving ? "확인 중…" : "다음으로"} <ArrowRight size={16} aria-hidden="true" />
            </button>
          )}
          {success && finalStep && !nextTask && allCompleted && (
            <p className="coding-done">모든 코딩 연습을 마쳤어요.</p>
          )}
        </div>
      </div>
      <details className="beginner-more">
        <summary>더 보기 · 설명, 확인 기준, 파일</summary>
        <p>{task.theory}</p>
        <p>{task.hint}</p>
        <details className="coding-requirements">
          <summary>현재 단계 확인 기준</summary>
          <ul>
            {activeStep.checks.map((check) => (
              <li key={check.label}>
                {check.label}
                {results?.find((result) => result.label === check.label)?.passed ? " ✓" : ""}
              </li>
            ))}
          </ul>
        </details>
        <details className="coding-requirements">
          <summary>이 연습의 전체 예시</summary>
          <p>{task.explanation}</p>
          <div className="beginner-example">
            <pre>
              <code>
                <CodeText source={task.solution.html} language="html" />
              </code>
            </pre>
            {task.solution.css && (
              <pre>
                <code>
                  <CodeText source={task.solution.css} language="css" />
                </code>
              </pre>
            )}
          </div>
        </details>
        {task.group !== "웹사이트 만들기" && (
          <div className="coding-editor-tabs" aria-label="편집할 파일 바꾸기">
            <button aria-pressed={language === "html"} onClick={() => setLanguage("html")}>
              HTML 편집
            </button>
            <button aria-pressed={language === "css"} onClick={() => setLanguage("css")}>
              CSS 편집
            </button>
          </div>
        )}
        <div className="coding-result-actions">
          <button className="secondary" aria-pressed={!mobile} onClick={() => setMobile(false)}>
            <Monitor size={16} /> 큰 화면
          </button>
          <button className="secondary" aria-pressed={mobile} onClick={() => setMobile(true)}>
            <Smartphone size={16} /> 작은 화면
          </button>
          <button className="secondary" onClick={download}>
            <Download size={15} /> HTML 다운로드
          </button>
          <button
            className="secondary"
            disabled={running || saving}
            onClick={() => setResetPrompt(true)}
          >
            이 연습 초기화
          </button>
        </div>
        <p className="coding-storage-note">새로고침하면 코드와 진도가 초기화됩니다.</p>
        {resetPrompt && (
          <div className="coding-reset" role="alert">
            <p>이 연습의 코드와 완료 기록을 초기화할까요?</p>
            <button onClick={() => setResetPrompt(false)}>취소</button>
            <button onClick={reset}>초기화</button>
          </div>
        )}
      </details>
      {run && (
        <div aria-hidden="true" className="coding-validation-frames">
          <iframe
            tabIndex={-1}
            ref={desktopFrame}
            key={`${run.token}-desktop`}
            title="데스크톱 배치 검사"
            sandbox="allow-scripts"
            srcDoc={run.desktop}
            width="960"
            height="800"
          />
          <iframe
            tabIndex={-1}
            ref={mobileFrame}
            key={`${run.token}-mobile`}
            title="모바일 배치 검사"
            sandbox="allow-scripts"
            srcDoc={run.mobile}
            width="390"
            height="844"
          />
        </div>
      )}
    </section>
  );
}
