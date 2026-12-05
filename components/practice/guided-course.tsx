"use client";
import { useEffect, useRef, useState } from "react";
import { CommandExample, TerminalEditor } from "../editor/terminal-editor";
import { ExecutionEffectView, hasVisualEffect } from "./execution-effect";
import { useExecutionLab } from "./execution-lab";
import type { Exercise } from "../../lib/content/practice/exercises";
import { emptyGuidedProgress, type GuidedProgress } from "../../lib/learning/guided-progress";

export function GuidedPracticeCourse({ lessons }: { lessons: Exercise[] }) {
  const ids = lessons.map((lesson) => lesson.id);
  const [progress, setProgress] = useState<GuidedProgress>(() => emptyGuidedProgress(ids));
  const progressRef = useRef(progress);
  const [showSteps, setShowSteps] = useState(false);
  const [submitted, setSubmitted] = useState("");
  const current = lessons.find((lesson) => lesson.id === progress.current) ?? lessons[0];
  const index = lessons.indexOf(current);
  function updateProgress(next: GuidedProgress) {
    progressRef.current = next;
    setProgress(next);
  }
  const lab = useExecutionLab(current, async () => {
    const active = progressRef.current;
    updateProgress({ ...active, completed: [...new Set([...active.completed, current.id])] });
  });
  useEffect(() => {
    lab.setSource(progressRef.current.drafts[current.id] ?? "");
    setSubmitted("");
  }, [current.id]);
  const running = lab.phase === "running";
  const passed = !!lab.result?.correct && lab.source === submitted && !lab.error;
  function edit(value: string) {
    lab.setSource(value);
    updateProgress({
      ...progressRef.current,
      drafts: { ...progressRef.current.drafts, [current.id]: value },
    });
  }
  function execute() {
    setSubmitted(lab.source);
    lab.execute();
  }
  function move(next: number) {
    if (running || next < 0 || next >= lessons.length) return;
    updateProgress({ ...progressRef.current, current: lessons[next].id });
    setShowSteps(false);
    requestAnimationFrame(() =>
      document.getElementById("basics-input")?.focus({ preventScroll: true }),
    );
  }
  return (
    <section
      className="beginner-course"
      aria-label={`${current.engine === "linux" ? "리눅스" : "SQL"} 따라 배우기`}
    >
      <div className="beginner-topbar">
        <button disabled={running || index === 0} onClick={() => move(index - 1)}>
          ← 이전
        </button>
        <span>
          {index + 1} / {lessons.length}
        </span>
        <button
          aria-expanded={showSteps}
          aria-controls="basics-steps"
          onClick={() => setShowSteps(!showSteps)}
        >
          목차 {showSteps ? "−" : "+"}
        </button>
      </div>
      {showSteps && (
        <nav id="basics-steps" className="beginner-steps" aria-label="기초 학습 목차">
          {lessons.map((lesson, i) => (
            <button
              key={lesson.id}
              aria-current={i === index ? "step" : undefined}
              disabled={running}
              onClick={() => move(i)}
            >
              <span>{progress.completed.includes(lesson.id) ? "✓" : i + 1}</span>
              {lesson.title}
            </button>
          ))}
        </nav>
      )}
      <div className="beginner-grid">
        <section className="beginner-input">
          <h2>{current.title}</h2>
          <p className="beginner-concept">{current.theory ?? current.explanation[0]}</p>
          <CommandExample
            source={current.solution}
            language={current.engine === "linux" ? "shell" : "sql"}
          />
          <label className="beginner-entry-label" htmlFor="basics-input">
            직접 입력
          </label>
          <TerminalEditor
            id="basics-input"
            label={current.engine === "linux" ? "명령어 입력" : "SQL 입력"}
            language={current.engine === "linux" ? "shell" : "sql"}
            value={lab.source}
            onChange={edit}
            onExecute={execute}
            disabled={running}
          />
          <div className="beginner-actions">
            <span>{current.engine === "linux" ? "Enter로 실행" : "⌘ / Ctrl + Enter로 실행"}</span>
            {running ? (
              <button className="secondary" onClick={lab.cancel}>
                중지
              </button>
            ) : (
              <button
                className="primary"
                disabled={lab.phase !== "ready" || !lab.source.trim()}
                onClick={execute}
              >
                {lab.phase === "loading" ? "준비 중…" : "실행"}
              </button>
            )}
          </div>
          <section className="beginner-output beginner-inline-output" aria-label="실행 결과와 설명">
            <h3>실행 결과</h3>
            {lab.phase === "loading" && (
              <p className="beginner-empty" role="status">
                실습을 준비하고 있어요.
              </p>
            )}
            {lab.phase === "ready" && !lab.result && !lab.error && (
              <p className="beginner-empty">위에서 입력하고 실행해보세요.</p>
            )}
            {running && <p role="status">실행 중…</p>}
            {lab.error && (
              <div role="alert" className="beginner-error">
                <p>{lab.error}</p>
                <button className="secondary" disabled={running} onClick={lab.resetKeepingSource}>
                  다시 준비
                </button>
              </div>
            )}
            {lab.result && (
              <div className="beginner-result" aria-live="polite">
                {hasVisualEffect(current, lab.result) && (
                  <ExecutionEffectView lesson={current} result={lab.result} />
                )}
                {lab.result.stdout && !hasVisualEffect(current, lab.result) && (
                  <pre>{lab.result.stdout}</pre>
                )}
                {!hasVisualEffect(current, lab.result) &&
                  lab.result.tables.map((table, n) => (
                    <div className="beginner-table" key={n}>
                      <table>
                        <thead>
                          <tr>
                            {table.columns.map((column, i) => (
                              <th key={i}>{column}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {table.values.map((row, i) => (
                            <tr key={i}>
                              {row.map((cell, j) => (
                                <td key={j}>{cell === null ? "NULL" : String(cell)}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))}
                {lab.result.stderr && <pre className="beginner-error">{lab.result.stderr}</pre>}
                {!lab.result.stdout &&
                  !lab.result.stderr &&
                  !lab.result.tables.length &&
                  !hasVisualEffect(current, lab.result) && (
                    <p className="beginner-note">이 명령어는 화면에 글자를 출력하지 않습니다.</p>
                  )}
                {hasVisualEffect(current, lab.result) &&
                  lab.result.stdout &&
                  current.engine === "linux" && (
                    <details className="beginner-tools">
                      <summary>터미널 출력 보기</summary>
                      <pre>{lab.result.stdout}</pre>
                    </details>
                  )}
                {passed ? (
                  <>
                    <p className="beginner-success">✓ 잘 실행했어요</p>
                    <p>{current.explanation[0]}</p>
                  </>
                ) : lab.source !== submitted ? (
                  <p>입력한 내용이 바뀌었어요. 다시 실행해보세요.</p>
                ) : (
                  <p>
                    {current.engine === "linux"
                      ? "예시의 명령어와 띄어쓰기, 파일 이름을 확인해보세요."
                      : "예시와 비교해 SQL 문법과 표 이름을 확인해보세요."}
                  </p>
                )}
              </div>
            )}
            {passed && (
              <div className="beginner-next">
                {index < lessons.length - 1 ? (
                  <button className="primary" onClick={() => move(index + 1)}>
                    다음 · {lessons[index + 1].title} →
                  </button>
                ) : progress.completed.length === lessons.length ? (
                  <>
                    <strong>기초 학습을 모두 따라 해봤어요.</strong>
                    <p>위의 문제 풀기에서 혼자 연습해보세요.</p>
                  </>
                ) : (
                  <>
                    <strong>이 단계를 마쳤어요.</strong>
                    <button
                      className="primary"
                      onClick={() =>
                        move(lessons.findIndex((lesson) => !progress.completed.includes(lesson.id)))
                      }
                    >
                      남은 학습 이어하기 →
                    </button>
                  </>
                )}
              </div>
            )}
          </section>
        </section>
        <aside className="beginner-reset-pane" aria-label="다시 연습하기">
          <details className="beginner-tools" open>
            <summary>다시 연습하기</summary>
            <p>이 단계의 파일과 DB를 처음 상태로 돌립니다.</p>
            <button
              className="secondary"
              disabled={running}
              onClick={() => {
                lab.resetKeepingSource();
                setSubmitted("");
              }}
            >
              실습 환경 다시 준비
            </button>
          </details>
        </aside>
      </div>
      <p className="beginner-note">
        {progress.completed.length} / {lessons.length} 완료 · 새로고침하면 처음부터 시작합니다.
      </p>
    </section>
  );
}
