"use client";
import { useRef, useState } from "react";
import { LocalVaultWorkspace } from "./local-vault-workspace";
import { packageStages } from "../../lib/content/package/course";
import {
  localStageIds,
  localStageReady,
  parseLocalLabReport,
  type LocalPackageProgress,
} from "../../lib/package/local-progress";
const instructions = [
  { title: "사이트 열기", text: "실습 시작을 눌러 내 컴퓨터에서 사이트를 켜세요." },
  { title: "로그인하고 문서 만들기", text: "오른쪽 안내를 하나씩 따라 해보세요." },
  { title: "문제 찾기", text: "문제 확인을 누르면 두 가지 취약점을 검사합니다." },
  { title: "코드 고치기", text: "코드를 수정한 뒤 저장하고 검사를 누르세요." },
];
const tasks = [
  {
    key: "login",
    title: "로그인하고 문서 하나 만들기",
    text: "왼쪽 사이트에 아래 계정으로 로그인하세요. 원하는 제목과 내용을 적고 문서를 저장하세요.",
    done: "문서를 만들었어요",
  },
  {
    key: "persist",
    title: "다시 켜도 문서가 남는지 확인하기",
    text: "왼쪽의 서버 다시 켜기를 누르세요. 다시 로그인해 방금 만든 문서가 그대로 있는지 확인하세요.",
    done: "문서가 그대로 있어요",
  },
  {
    key: "http",
    title: "사이트가 주고받는 요청 보기",
    text: "왼쪽 사이트의 목록 새로고침을 누르세요. 사이트 아래의 HTTP 요청 기록에서 GET /api/documents → 200을 찾아보세요.",
    done: "요청 기록을 확인했어요",
  },
];
export function LocalPackageCourse({
  stage,
  progress,
  completed,
  onChange,
  onComplete,
  onNext,
  onExport,
  onBusyChange,
  onDirtyChange,
}: {
  stage: number;
  progress: LocalPackageProgress;
  completed: boolean;
  onChange: (next: LocalPackageProgress) => void;
  onComplete: (id: string) => Promise<string>;
  onNext: () => void;
  onExport: () => void;
  onBusyChange: (busy: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const info = instructions[stage - 7];
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [serverRunning, setServerRunning] = useState(false);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const file = useRef<HTMLInputElement>(null);
  if (!info) return null;
  const task =
    stage === 8 ? tasks.find((item) => !progress.checklist.includes(item.key)) : undefined;
  const mode = stage === 9 ? "audit" : "verify";
  const report = stage >= 9 ? progress.reports.find((item) => item.mode === mode) : undefined;
  const auditPassed = progress.reports.some(
    (item) => item.mode === "audit" && item.checks.every((check) => check.passed),
  );
  const ready = localStageReady(stage, progress) && !dirty && (stage !== 7 || serverRunning);
  function update(change: (current: LocalPackageProgress) => LocalPackageProgress) {
    const next = change(progressRef.current);
    progressRef.current = next;
    onChange(next);
  }
  function markTask(key: string) {
    update((current) => ({ ...current, checklist: [...new Set([...current.checklist, key])] }));
  }
  async function importReport(input: HTMLInputElement) {
    try {
      const selected = input.files?.[0];
      if (!selected) return;
      if (selected.size > 200000) throw Error("검사 결과는 최대 200KB입니다.");
      const report = parseLocalLabReport(await selected.text());
      update((current) => ({
        ...current,
        reports: [...current.reports.filter((r) => r.mode !== report.mode), report],
      }));
      setNotice("검사 결과를 가져왔습니다.");
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      input.value = "";
    }
  }
  async function complete() {
    if (busy || working || !ready) return;
    setBusy(true);
    onBusyChange(true);
    try {
      const message = completed ? "완료한 단계입니다." : await onComplete(localStageIds[stage - 7]);
      if (stage < 10) onNext();
      else setNotice(message);
    } catch {
      setNotice("단계를 완료하지 못했습니다. 다시 시도하세요.");
    } finally {
      setBusy(false);
      onBusyChange(false);
    }
  }
  return (
    <div className="local-package-grid">
      <section className="local-package-instructions">
        <h2>{info.title}</h2>
        <p>
          {stage === 7 && serverRunning
            ? "사이트가 준비되었습니다. 다음 단계에서 사용해보세요."
            : info.text}
        </p>
        <LocalVaultWorkspace
          stage={stage}
          task={task?.key}
          onBusyChange={(value) => {
            setWorking(value);
            onBusyChange(value);
          }}
          onDirtyChange={(value) => {
            setDirty(value);
            onDirtyChange(value);
          }}
          onServerChange={(running) => {
            setServerRunning(running);
            if (
              running &&
              !["node", "server"].every((key) => progressRef.current.checklist.includes(key))
            )
              update((current) => ({
                ...current,
                checklist: [...new Set([...current.checklist, "node", "server"])],
              }));
          }}
          onSaved={() =>
            update((current) => ({
              ...current,
              reports: current.reports.filter((entry) => entry.mode !== "verify"),
            }))
          }
          onReport={(report) =>
            update((current) => ({
              ...current,
              reports: [...current.reports.filter((entry) => entry.mode !== report.mode), report],
            }))
          }
        />
        <details className="local-vault-manual">
          <summary>터미널에서 직접 실행하기</summary>
          <div className="local-package-actions">
            <a className="secondary" href="/labs/vault-local.zip" download>
              실습 파일 다운로드
            </a>
            <button className="secondary" onClick={onExport}>
              내 코드 내보내기
            </button>
            <button
              className="secondary"
              disabled={working || busy}
              onClick={() => file.current?.click()}
            >
              검사 결과 가져오기
            </button>
            <input
              ref={file}
              type="file"
              accept=".json,application/json"
              aria-label="로컬 검사 결과 파일"
              className="sr-only"
              onChange={(event) => void importReport(event.target)}
            />
          </div>
          <pre>
            {
              "cd vault-local\nnpm start\n\n# 다른 터미널에서 검사\nnpm run test:audit\nnpm run test:verify"
            }
          </pre>
          <p>
            Node.js 22.13 이상이 필요합니다. 파일 구성과 가져오기 명령은 다운로드한 폴더의
            README.md에서 확인하세요.
          </p>
        </details>
      </section>
      <aside className="local-package-results" aria-label="학습 안내와 결과">
        <span className="local-guide-label">지금 할 일</span>
        {stage === 7 && (
          <>
            <h3>{ready ? "준비가 끝났어요" : "사이트를 켜보세요"}</h3>
            <p>
              {ready
                ? "왼쪽에 문서 보관함이 열렸습니다. 다음 단계에서 로그인하고 문서를 만들어봅니다."
                : "왼쪽의 실습 시작을 누르세요. 서버와 DB가 자동으로 준비됩니다."}
            </p>
          </>
        )}
        {stage === 8 &&
          (task ? (
            <>
              <span className="local-task-count">{tasks.indexOf(task) + 1} / 3</span>
              <h3>{task.title}</h3>
              <p>{task.text}</p>
              {task.key !== "http" ? (
                <dl className="local-account">
                  <dt>아이디</dt>
                  <dd>
                    <code>alice</code>
                  </dd>
                  <dt>비밀번호</dt>
                  <dd>
                    <code>alice-pass</code>
                  </dd>
                </dl>
              ) : (
                <details className="local-help">
                  <summary>더 알아보기 · API와 로그인 쿠키</summary>
                  <ol>
                    <li>사이트에서 우클릭 → 검사, Network 탭을 엽니다.</li>
                    <li>
                      문서를 다시 조회하고 <code>/api/documents</code> 요청을 선택합니다.
                    </li>
                    <li>Headers에서 요청 주소와 응답 코드 200을 확인합니다.</li>
                    <li>
                      다시 로그인한 뒤 <code>/api/login</code> 응답의 Set-Cookie에서 HttpOnly를
                      확인합니다.
                    </li>
                  </ol>
                  <p>
                    API는 사이트와 서버가 대화하는 주소입니다. HttpOnly는 자바스크립트가 로그인
                    쿠키를 읽지 못하게 합니다.
                  </p>
                </details>
              )}
              <button
                className="primary local-task-confirm"
                disabled={working || busy}
                onClick={() => markTask(task.key)}
              >
                {task.done}
              </button>
              <p className="local-guide-caption">직접 해본 뒤 눌러주세요.</p>
            </>
          ) : (
            <>
              <h3>문서 저장을 확인했어요</h3>
              <p>다음 단계에서 이 사이트의 보안 문제를 찾아봅니다.</p>
            </>
          ))}
        {stage === 9 && (
          <>
            <h3>다른 사람의 문서가 보일까요?</h3>
            <p>
              왼쪽의 문제 확인을 누르세요. 타인 문서 접근과 검색어 처리에 문제가 있는지 실제
              요청으로 확인합니다.
            </p>
          </>
        )}
        {stage === 10 && (
          <>
            <h3>두 군데를 고쳐보세요</h3>
            <ol className="local-fix-list">
              <li>문서를 조회할 때 로그인한 사용자의 문서인지 확인합니다.</li>
              <li>검색어를 SQL 문자열에 직접 붙이지 않고 매개변수로 전달합니다.</li>
            </ol>
            <p>코드를 바꾸면 왼쪽 위에 저장하고 검사 버튼이 나타납니다.</p>
            {!auditPassed && <p className="notice">먼저 이전 단계의 문제 확인을 마쳐주세요.</p>}
          </>
        )}
        {report && (
          <section className="local-package-report" aria-live="polite">
            <h4>
              {report.mode === "audit" ? "문제 확인 결과" : "수정 확인 결과"} ·{" "}
              {report.checks.filter((check) => check.passed).length}/{report.checks.length}
            </h4>
            <p>
              {report.checks.every((check) => check.passed)
                ? report.mode === "audit"
                  ? "실습용 취약점을 재현했습니다. 다음 단계에서 고쳐봅니다."
                  : "정상 기능과 취약점 차단을 모두 확인했습니다."
                : "아래 상세 결과에서 확인이 필요한 항목을 살펴보세요."}
            </p>
            <details open={!report.checks.every((check) => check.passed)}>
              <summary>상세 결과</summary>
              <ul>
                {report.checks.map((check) => (
                  <li key={check.id}>
                    <strong className={check.passed ? "coding-done" : "coding-fail"}>
                      {check.passed ? "✓" : "○"} {check.label}
                    </strong>
                    <details>
                      <summary>응답 보기</summary>
                      <pre>{check.detail}</pre>
                    </details>
                  </li>
                ))}
              </ul>
              <time>{new Date(report.generatedAt).toLocaleString("ko-KR")}</time>
            </details>
          </section>
        )}
        {stage === 10 && (
          <div className="local-notes">
            <label htmlFor="local-package-notes">어떻게 고쳤나요?</label>
            <textarea
              id="local-package-notes"
              rows={5}
              maxLength={8000}
              value={progress.notes}
              onChange={(event) => update((current) => ({ ...current, notes: event.target.value }))}
              placeholder="문제의 원인 → 수정한 코드 → 검사 결과를 적어보세요."
            />
            <p>{progress.notes.trim().length} / 최소 80자</p>
          </div>
        )}
        {!(stage === 8 && task) && (
          <div className="local-next">
            <button
              className="primary"
              disabled={busy || working || !ready || (stage === 10 && completed)}
              onClick={() => void complete()}
            >
              {busy
                ? "처리 중…"
                : stage === 10
                  ? completed
                    ? "학습 완료 ✓"
                    : "학습 완료"
                  : "다음 단계 →"}
            </button>
            {!ready && (
              <p>
                {dirty
                  ? "수정한 코드를 저장하고 검사하세요."
                  : stage === 7
                    ? "사이트가 열리면 다음으로 갈 수 있어요."
                    : stage === 8
                      ? "오른쪽 안내를 모두 따라 해주세요."
                      : stage === 9
                        ? "문제 확인 검사를 마쳐주세요."
                        : "검사를 통과하고 수정 내용을 기록하세요."}
              </p>
            )}
          </div>
        )}
        {notice && <p role="status">{notice}</p>}
        <details className="local-help">
          <summary>이 단계의 개념과 기준</summary>
          <p>{packageStages[stage].theory}</p>
          <ul>
            {packageStages[stage].checks.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
        </details>
      </aside>
    </div>
  );
}
