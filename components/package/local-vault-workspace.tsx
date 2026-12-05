"use client";
import { useEffect, useRef, useState } from "react";
import { CodeEditor } from "../editor/code-editor";
import { parseLocalLabReport, type LocalLabReport } from "../../lib/package/local-progress";
type ServerState = { token: string; running: boolean; url: string; code: string; log?: string };
export function LocalVaultWorkspace({
  stage,
  task,
  onReport,
  onSaved,
  onServerChange,
  onBusyChange,
  onDirtyChange,
}: {
  stage: number;
  task?: string;
  onReport: (report: LocalLabReport) => void;
  onSaved: () => void;
  onServerChange: (running: boolean) => void;
  onBusyChange: (busy: boolean) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [server, setServer] = useState<ServerState | null>(null);
  const [code, setCode] = useState("");
  const [tab, setTab] = useState(stage === 10 ? "코드 수정" : "사이트");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
  const callbacks = useRef({ onServerChange, onBusyChange, onDirtyChange });
  callbacks.current = { onServerChange, onBusyChange, onDirtyChange };
  const dirty = !!server && code !== server.code;
  useEffect(() => {
    callbacks.current.onDirtyChange(dirty);
  }, [dirty]);
  useEffect(() => {
    let active = true;
    void fetch("/__codehack_vault/context", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok || !response.headers.get("content-type")?.includes("application/json"))
          throw Error("프로젝트 폴더에서 npm run dev로 실행한 뒤 새로고침하세요.");
        const state = (await response.json()) as ServerState;
        if (!active) return;
        setServer(state);
        setCode(state.code);
        callbacks.current.onServerChange(state.running);
      })
      .catch((error) => {
        if (active) setError(error.message);
      });
    return () => {
      active = false;
      callbacks.current.onBusyChange(false);
      callbacks.current.onDirtyChange(false);
    };
  }, []);
  function markBusy(value: boolean) {
    busyRef.current = value;
    setBusy(value);
    callbacks.current.onBusyChange(value);
  }
  async function act(action: string) {
    if (!server || busyRef.current) return;
    markBusy(true);
    setError("");
    setNotice("");
    let current = server;
    try {
      // Saving and checking are one user action, but the check only runs after a successful save.
      const actions = action === "save-verify" ? ["save", "verify"] : [action];
      for (const operation of actions) {
        const response = await fetch("/__codehack_vault/" + operation, {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Codehack-Vault": current.token },
          body: JSON.stringify(operation === "save" ? { code, expectedCode: current.code } : {}),
          signal: AbortSignal.timeout(45000),
        });
        const result = (await response.json()) as {
          running: boolean;
          url: string;
          log?: string;
          report?: unknown;
          error?: string;
        };
        if (!response.ok) {
          if (typeof result.running === "boolean") {
            callbacks.current.onServerChange(result.running);
            setServer({
              ...current,
              running: result.running,
              url: result.url || "",
              log: result.log,
            });
          }
          throw Error(result.error || "실행하지 못했습니다. 다시 시도하세요.");
        }
        if (result.url) {
          const url = new URL(result.url);
          if (
            url.protocol !== "http:" ||
            url.hostname !== window.location.hostname ||
            url.port === window.location.port
          )
            throw Error("실습 서버 주소를 확인하지 못했습니다.");
        }
        current = { ...current, ...result, code: operation === "save" ? code : current.code };
        setServer(current);
        callbacks.current.onServerChange(current.running);
        if (operation === "save") onSaved();
        if (result.report) {
          onReport(parseLocalLabReport(JSON.stringify(result.report)));
          setNotice("검사를 마쳤습니다. 오른쪽에서 결과를 확인하세요.");
        } else {
          setReload((value) => value + 1);
          setNotice(
            operation === "stop" ? "서버를 껐습니다. 문서는 그대로 보관됩니다." : "준비되었습니다.",
          );
        }
      }
    } catch (error) {
      setError((error as Error).message);
    } finally {
      markBusy(false);
    }
  }
  async function reloadSource() {
    if (busyRef.current) return;
    if (dirty && !window.confirm("편집 중인 코드를 버리고 저장된 파일을 다시 읽을까요?")) return;
    markBusy(true);
    try {
      const response = await fetch("/__codehack_vault/context", { cache: "no-store" });
      if (!response.ok) throw Error("파일을 읽지 못했습니다. 다시 시도하세요.");
      const next = (await response.json()) as ServerState;
      if (server && next.code !== server.code) onSaved();
      setServer(next);
      setCode(next.code);
      callbacks.current.onServerChange(next.running);
      setError("");
    } catch (error) {
      setError((error as Error).message);
    } finally {
      markBusy(false);
    }
  }
  const primaryAction =
    stage === 10 && dirty
      ? "save-verify"
      : !server?.running
        ? "start"
        : stage === 9
          ? "audit"
          : stage === 10
            ? dirty
              ? "save-verify"
              : "verify"
            : stage === 8 && task === "persist"
              ? "restart"
              : null;
  const primaryLabel =
    stage === 10 && dirty
      ? "저장하고 검사"
      : !server?.running
        ? "실습 시작"
        : stage === 9
          ? "문제 확인"
          : stage === 10
            ? dirty
              ? "저장하고 검사"
              : "수정 내용 검사"
            : "서버 다시 켜기";
  return (
    <section className="local-vault-workspace" aria-label="통합 실제 서버 실습">
      <div className="local-vault-toolbar">
        <span className={server?.running ? "local-server-ready" : ""}>
          <i aria-hidden="true" />
          {server?.running ? "서버 연결됨" : "시작 전"}
        </span>
        {primaryAction && (
          <button
            className="primary"
            disabled={!server || busy || (primaryAction === "audit" && dirty)}
            onClick={() => void act(primaryAction)}
          >
            {busy ? "처리 중…" : primaryLabel}
          </button>
        )}
      </div>
      {(stage >= 9 || tab === "코드 수정") && (
        <div className="package-output-tabs">
          {["사이트", "코드 수정"].map((name) => (
            <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
              {name}
            </button>
          ))}
        </div>
      )}
      <div hidden={tab !== "사이트"}>
        {server?.running ? (
          <iframe
            key={server.url + reload}
            src={server.url}
            title="코드핵 실제 서버 실습"
            sandbox="allow-scripts allow-forms allow-same-origin"
            referrerPolicy="no-referrer"
            className="local-vault-frame"
          />
        ) : (
          <div className="local-vault-placeholder">
            <strong>내 문서 보관함</strong>
            <p>실습 시작을 누르면 이곳에 사이트가 열립니다.</p>
          </div>
        )}
      </div>
      <div hidden={tab !== "코드 수정"}>
        <CodeEditor
          id="local-vault-code"
          label="실제 서버 코드"
          filename="app/handler.mjs"
          language="javascript"
          value={code}
          disabled={busy || !server}
          onChange={setCode}
          onExecute={() => void act(stage === 10 ? "save-verify" : "save")}
        />
        {dirty && (
          <p className="notice">
            아직 저장하지 않았습니다.
            {stage === 10 ? " 위의 저장하고 검사를 누르세요." : " 도구 더 보기에서 저장하세요."}
          </p>
        )}
      </div>
      {error && (
        <div role="alert" className="notice error">
          {error.includes("SyntaxError") ? (
            <>
              <p>코드 문법을 확인하세요. 파일은 저장되지 않았습니다.</p>
              <details>
                <summary>오류 위치 보기</summary>
                <pre>{error}</pre>
              </details>
            </>
          ) : (
            error
          )}
        </div>
      )}
      {notice && <p role="status">{notice}</p>}
      <details className="local-vault-tools">
        <summary>도구 더 보기</summary>
        <div className="local-package-actions">
          <button
            className="secondary"
            disabled={!server || busy}
            onClick={() => void act(server?.running ? "restart" : "start")}
          >
            서버 재시작
          </button>
          <button disabled={!server?.running || busy} onClick={() => void act("stop")}>
            서버 중지
          </button>
          <button disabled={busy} onClick={() => setReload((value) => value + 1)}>
            사이트 새로고침
          </button>
          <button disabled={!server || busy} onClick={() => setTab("코드 수정")}>
            코드 열기
          </button>
          <button disabled={!server || busy || !dirty} onClick={() => void act("save")}>
            코드 저장
          </button>
          <button disabled={!server || busy} onClick={() => void reloadSource()}>
            파일 다시 읽기
          </button>
        </div>
        <p>코드를 저장하면 서버를 다시 켭니다. 이전 코드는 백업하고 DB는 유지합니다.</p>
        <details>
          <summary>서버 로그</summary>
          <pre>{server?.log || "오류 기록이 없습니다."}</pre>
        </details>
      </details>
    </section>
  );
}
