"use client";

import { useEffect, useRef, useState } from "react";
import {
  Terminal,
  Database,
  Flag,
  Crosshair,
  ShieldCheck,
  Code2,
  Package as PackageIcon,
} from "lucide-react";
import { GuidedPracticeCourse } from "../practice/guided-course";
import { linuxBasics, sqlBasics } from "../../lib/content/practice/basics";
import { PentestBasicsCourse } from "../pentest/basics-course";
import { MockExam } from "../exams/mock-exam";
import { CodingCourse } from "../coding/coding-course";
import { PackageCourse } from "../package/package-course";
import { packageStages } from "../../lib/content/package/course";
import { PentestTerminalCourse } from "../pentest/terminal-course";
import { terminalLabs } from "../../lib/content/pentest/terminal-labs";
import { QuestionList } from "./question-list";
import { CodeText } from "../editor/code-editor";
import { challenges } from "../../lib/content/ctf/challenges";
import { exercises, exerciseFor } from "../../lib/content/practice/exercises";
import { writtenSolutions } from "../../lib/content/written-solutions";
import { ExecutionEditor, ExecutionOutput, useExecutionLab } from "../practice/execution-lab";
import { practiceDifficulty, pentestDifficulty } from "../../lib/content/difficulty";
import { topics } from "../../lib/content/topics";
import {
  subjects,
  lessons,
  quizzes,
  practices,
  pentests,
  studyItems,
  examSource,
} from "../../lib/content/catalog";

type QuizResult = { choice: number; correct: boolean; attempts: number };
type TrainingState = {
  solved: string[];
  completed: string[];
  quiz: Record<string, QuizResult>;
};
type ActionResult = {
  error?: string;
  correct?: boolean;
  message?: string;
  answer?: number;
  explanation?: string;
  attempts?: number;
  solution?: { answer: string; explanation: string[]; code?: string };
};
const empty: TrainingState = { solved: [], completed: [], quiz: {} };
const navigation = [
  {
    label: "기초 학습",
    items: ["리눅스 명령어", "DB · SQL", "코드 짜기", "모의해킹"],
  },
  { label: "도전", items: ["CTF", "패키지 학습", "정보보안기사"] },
];
const navigationIcons = {
  "패키지 학습": PackageIcon,
  "리눅스 명령어": Terminal,
  "DB · SQL": Database,
  "코드 짜기": Code2,
  CTF: Flag,
  모의해킹: Crosshair,
  정보보안기사: ShieldCheck,
};
const catalog = [
  ...challenges.map((c) => ({ id: c.id, title: c.title, group: "CTF" })),
  ...studyItems.map((c) => ({ id: c.id, title: c.title, group: c.group })),
];
const analysisTemplate =
  "## 관찰과 가설\n\n## 재현 절차와 증거\n\n## 원인과 영향\n\n## 수정 방법\n\n## 재검증\n- 비정상 동작 차단:\n- 정상 기능 유지:\n\n## 남은 의문\n";
const reportTemplate =
  "## 작업 범위와 승인\n\n## 발견사항 요약\n\n## 재현 조건과 증거\n\n## 원인과 영향 (사실 / 추정 구분)\n\n## 수정안\n\n## 재검증 결과\n- 비정상 요청:\n- 정상 기능:\n\n## 잔여 위험과 한계\n";

export default function Dashboard() {
  const [tab, setTab] = useState("리눅스 명령어");
  const [practiceMode, setPracticeMode] = useState("따라 배우기");
  const [state, setState] = useState<TrainingState>(empty);
  const [examMode, setExamMode] = useState("모의고사");
  const [pentestMode, setPentestMode] = useState("따라 배우기");
  const [terminalSelected, setTerminalSelected] = useState<string | null>(null);
  const [subject, setSubject] = useState("전체 과목");
  const [selected, setSelected] = useState<string | null>(null);
  const [flag, setFlag] = useState("");
  const [choice, setChoice] = useState<number | null>(null);
  const [ctfFeedback, setCtfFeedback] = useState<ActionResult | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [progressMessage, setProgressMessage] = useState("");
  const resultPane = useRef<HTMLElement | null>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const [quizFeedback, setQuizFeedback] = useState<ActionResult | null>(null);
  const [message, setMessage] = useState("");
  const [correct, setCorrect] = useState(false);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState(0);
  const [note, setNote] = useState("");
  const [labMode, setLabMode] = useState("vulnerable");
  const [labUser, setLabUser] = useState("alice");
  const [labDocument, setLabDocument] = useState("2");
  const [labResult, setLabResult] = useState("");
  const exercise = exerciseFor(selected);
  const lab = useExecutionLab(exercise, recordExercise);
  const active = catalog.find((c) => c.id === selected);
  const challenge = challenges.find((c) => c.id === selected);
  const lesson = lessons.find((c) => c.id === selected);
  const quiz = quizzes.find((c) => c.id === selected);
  const practice = practices.find((c) => c.id === selected);
  const pentest = pentests.find((c) => c.id === selected);
  const working = busy || lab.phase === "running";
  const canWrite = !working;
  const wrong = quizzes.filter((q) => state.quiz[q.id] && !state.quiz[q.id].correct);
  const labCompleted = [...pentests, ...terminalLabs].filter((p) =>
    state.completed.includes(p.id),
  ).length;
  const topic = topics.find((t) => t.title === tab);

  useEffect(() => {
    if (!selected) return;
    const keydown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      }
    };
    document.addEventListener("keydown", keydown);
    return () => document.removeEventListener("keydown", keydown);
  }, [selected, note, working]);
  useEffect(() => {
    if (!selected) return;
    document.getElementById("problem-title")?.focus({ preventScroll: true });
    if (window.matchMedia("(max-width: 760px)").matches)
      document.getElementById("content")?.scrollIntoView({ block: "start" });
  }, [selected]);
  useEffect(() => {
    if (
      selected &&
      (ctfFeedback || quizFeedback || reviewed || lab.result || lab.error) &&
      window.matchMedia("(max-width: 760px)").matches
    )
      resultPane.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selected, ctfFeedback, quizFeedback, reviewed, lab.result, lab.error]);

  function close() {
    if (working) return;
    setSelected(null);
    requestAnimationFrame(() => returnFocus.current?.focus());
  }
  function navigate(name: string) {
    if (working) return;
    setSelected(null);
    setPracticeMode("따라 배우기");
    setPentestMode("따라 배우기");
    setTab(name);
  }
  function open(id: string) {
    if (working) return;
    const item = catalog.find((c) => c.id === id);
    if (!item) return;
    if (packageStages.some((stage) => stage.id === id)) {
      setSelected(null);
      setTab("패키지 학습");
      return;
    }
    if (terminalLabs.some((lab) => lab.id === id)) {
      setSelected(null);
      setTab("모의해킹");
      setPentestMode("터미널 실습");
      setTerminalSelected(id);
      return;
    }
    if (!selected) returnFocus.current = document.activeElement as HTMLElement | null;
    const initial = id.startsWith("pentest-")
      ? reportTemplate
      : id.startsWith("practical-")
        ? "## 나의 답안\n\n## 채점 기준과 비교\n\n## 보완할 내용\n"
        : id.startsWith("lesson-")
          ? "## 핵심 개념\n\n## 직접 설명한 내용\n\n## 확인이 필요한 부분\n"
          : analysisTemplate;
    setSelected(id);
    setFlag("");
    setChoice(state.quiz[id]?.choice ?? null);
    setQuizFeedback(null);
    setCtfFeedback(null);
    setReviewed(false);
    setProgressMessage("");
    setHint(0);
    setMessage("");
    setNote(initial);
    setLabResult("");
  }
  async function mutate(payload: unknown): Promise<ActionResult> {
    const r = await fetch("/api/training", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = (await r.json()) as ActionResult;
    if (!r.ok) throw Error(d.error || "채점에 실패했습니다.");
    return d;
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!challenge) return;
    setBusy(true);
    setMessage("");
    try {
      const d = await mutate({ action: "submit", id: challenge.id, flag });
      setMessage(d.message || "");
      setCorrect(!!d.correct);
      setCtfFeedback(d);
      if (d.correct)
        setState((s) => ({ ...s, solved: Array.from(new Set([...s.solved, challenge.id])) }));
    } catch (e) {
      setCorrect(false);
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function answerQuiz() {
    if (!quiz || choice === null) return;
    setBusy(true);
    setMessage("");
    try {
      const d = await mutate({ action: "quiz", id: quiz.id, choice });
      setQuizFeedback(d);
      setState((s) => ({
        ...s,
        quiz: {
          ...s.quiz,
          [quiz.id]: {
            choice,
            correct: !!d.correct,
            attempts: (s.quiz[quiz.id]?.attempts ?? 0) + 1,
          },
        },
      }));
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function toggleComplete(id: string) {
    setState((s) => ({
      ...s,
      completed: s.completed.includes(id)
        ? s.completed.filter((item) => item !== id)
        : [...s.completed, id],
    }));
  }
  async function runLab() {
    setBusy(true);
    try {
      const r = await fetch(
        `/api/lab?mode=${encodeURIComponent(labMode)}&user=${encodeURIComponent(labUser)}&document=${encodeURIComponent(labDocument)}`,
      );
      if (!r.ok) throw Error("실습 응답을 불러오지 못했습니다.");
      setLabResult(JSON.stringify(await r.json(), null, 2));
      setReviewed(true);
    } catch (e) {
      setLabResult((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function recordExercise() {
    const id = selected;
    if (!id || !exercises.some((e) => e.id === id)) return;
    setState((s) => ({ ...s, completed: Array.from(new Set([...s.completed, id])) }));
    setProgressMessage("완료");
  }
  async function recordCoding(id: string, completed = true) {
    setState((s) => ({
      ...s,
      completed: completed
        ? Array.from(new Set([...s.completed, id]))
        : s.completed.filter((item) => item !== id),
    }));
    return completed ? "완료" : "이 단계의 코드를 초기화했습니다.";
  }
  async function recordPentest(id: string) {
    return recordCoding(id);
  }
  async function revealCtf() {
    if (!challenge || !canWrite) return;
    setBusy(true);
    setMessage("");
    try {
      setCtfFeedback(await mutate({ action: "solution", id: challenge.id }));
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const completionButton = (id: string) => (
    <button
      aria-pressed={state.completed.includes(id)}
      disabled={!canWrite}
      className={state.completed.includes(id) ? "track-check checked" : "track-check"}
      onClick={() => void toggleComplete(id)}
    >
      {state.completed.includes(id) ? "✓ 완료" : "완료 표시"}
    </button>
  );

  const filteredSubject = (
    <label className="select-label">
      과목{" "}
      <select value={subject} onChange={(e) => setSubject(e.target.value)}>
        {["전체 과목", ...subjects].map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
    </label>
  );
  const matchesSubject = (x: { subject: string }) =>
    subject === "전체 과목" || x.subject === subject;

  const itemType = (id: string) =>
    exercises.some((e) => e.id === id)
      ? "실행 실습"
      : challenges.some((c) => c.id === id)
        ? "CTF"
        : lessons.some((l) => l.id === id)
          ? "개념"
          : quizzes.some((q) => q.id === id)
            ? "필기"
            : practices.some((p) => p.id === id)
              ? "실기"
              : "코드 리뷰";
  const itemStatus = (id: string) =>
    state.solved.includes(id) || state.completed.includes(id)
      ? "완료"
      : state.quiz[id]
        ? state.quiz[id].correct
          ? "정답"
          : "오답"
        : "미완료";
  const topicList = (ids: string[]) => (
    <div className="study-list">
      {ids.map((id) => {
        const item = catalog.find((c) => c.id === id);
        if (!item) return null;
        return (
          <article key={id}>
            <span className="type-label">{itemType(id)}</span>
            <div>
              <button className="problem-link" onClick={() => open(id)}>
                {item.title}
              </button>
            </div>
            <span
              className={`item-status ${itemStatus(id) === "완료" || itemStatus(id) === "정답" ? "done" : ""}`}
            >
              {itemStatus(id)}
            </span>
            <button className="row-open" aria-label={`${item.title} 열기`} onClick={() => open(id)}>
              →
            </button>
          </article>
        );
      })}
    </div>
  );
  const sequence =
    exercise && exercises.some((e) => e.id === selected)
      ? exercises.filter((e) => e.engine === exercise.engine)
      : challenge
        ? challenges
        : quiz
          ? quizzes
          : practice
            ? practices
            : pentest
              ? pentests
              : lessons;
  const position = sequence.findIndex((item) => item.id === selected);
  const noteEditor = (
    <>
      <label htmlFor="note" className="input-label">
        {practice ? "내 답안" : pentest ? "진단 보고서" : "노트"}
        <span>{note.length}/8,000자</span>
      </label>
      <textarea
        id="note"
        maxLength={8000}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={8}
        disabled={working}
      />
      <div className="note-actions">
        <span>작성 내용은 저장되지 않습니다.</span>
        {(practice || pentest) && (
          <button
            className="primary"
            disabled={!canWrite || !note.trim()}
            onClick={() => setReviewed(true)}
          >
            해설 보기
          </button>
        )}
      </div>
    </>
  );

  return (
    <div className="app">
      <a className="skip-link" href="#content">
        본문으로 이동
      </a>
      <aside className="sidebar">
        <button className="brand" onClick={() => navigate("리눅스 명령어")}>
          코드핵
        </button>
        <nav aria-label="주요 메뉴">
          {navigation.map((group) => (
            <div className="nav-group" key={group.label}>
              <span className="nav-label">{group.label}</span>
              {group.items.map((name) => {
                const Icon = navigationIcons[name as keyof typeof navigationIcons];
                return (
                  <button
                    key={name}
                    disabled={working}
                    aria-current={tab === name ? "page" : undefined}
                    className={tab === name ? "active" : ""}
                    onClick={() => navigate(name)}
                  >
                    <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
                    <span>{name}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>
      <main
        id="content"
        className={
          active
            ? "workspace-main"
            : ["코드 짜기", "패키지 학습"].includes(tab)
              ? "coding-main"
              : undefined
        }
        tabIndex={-1}
      >
        {!active && (
          <>
            {!["코드 짜기", "패키지 학습"].includes(tab) && (
              <div className="page-heading">
                <h1>{tab}</h1>
                {tab === "CTF" ? (
                  <span>
                    {state.solved.length} / {challenges.length} 해결
                  </span>
                ) : tab === "모의해킹" ? (
                  pentestMode !== "따라 배우기" && (
                    <span>
                      {labCompleted} / {pentests.length + terminalLabs.length} 완료
                    </span>
                  )
                ) : tab === "정보보안기사" ? (
                  <a href={examSource.url} target="_blank" rel="noreferrer">
                    시험 안내 ↗
                  </a>
                ) : topic ? (
                  <span>
                    {practiceMode === "따라 배우기" ? "하나씩 입력하며 배우기" : "문제 풀기"}
                  </span>
                ) : null}
              </div>
            )}
            {tab === "코드 짜기" && (
              <CodingCourse completed={state.completed} onComplete={recordCoding} />
            )}
            {tab === "패키지 학습" && <PackageCourse onComplete={recordPentest} />}

            {topic && (
              <>
                <div className="beginner-mode-tabs" aria-label="학습 방식">
                  {["따라 배우기", "문제 풀기"].map((mode) => (
                    <button
                      key={mode}
                      aria-pressed={practiceMode === mode}
                      onClick={() => setPracticeMode(mode)}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
                {practiceMode === "따라 배우기" ? (
                  <GuidedPracticeCourse
                    key={topic.title}
                    lessons={topic.title === "리눅스 명령어" ? linuxBasics : sqlBasics}
                  />
                ) : (
                  <>
                    <div className="section-heading">
                      <h2>실행 실습</h2>
                      <span className="section-note">
                        {topic.title === "리눅스 명령어" ? "가상 Bash" : "SQLite"}
                      </span>
                    </div>
                    <QuestionList
                      key={topic.title}
                      label={topic.title}
                      onOpen={open}
                      items={exercises
                        .filter((e) => topic.items.includes(e.id))
                        .map((e) => ({
                          id: e.id,
                          title: e.title,
                          category: e.topic ?? "기초 실습",
                          level: practiceDifficulty(e.topic),
                          status: itemStatus(e.id),
                        }))}
                    />
                    <div className="section-heading spaced">
                      <h2>개념 · 연습 문제</h2>
                    </div>
                    {topicList(topic.items.filter((id) => !exercises.some((e) => e.id === id)))}
                  </>
                )}
              </>
            )}

            {tab === "CTF" && (
              <QuestionList
                label="CTF"
                onOpen={open}
                items={challenges.map((c) => ({
                  id: c.id,
                  title: c.title,
                  category: c.category,
                  level: c.level,
                  status: state.solved.includes(c.id) ? "해결" : "미완료",
                  detail: `${c.points}점`,
                }))}
              />
            )}

            {tab === "정보보안기사" && (
              <>
                <div className="subnav" aria-label="기사 학습 종류">
                  {["모의고사", "개념 학습", "필기 연습", "실기 연습", "오답 복습"].map((mode) => (
                    <button
                      key={mode}
                      aria-pressed={examMode === mode}
                      className={examMode === mode ? "active" : ""}
                      onClick={() => setExamMode(mode)}
                    >
                      {mode}
                      {mode === "오답 복습" ? ` ${wrong.length}` : ""}
                    </button>
                  ))}
                </div>
                {examMode === "모의고사" && <MockExam />}
                {examMode !== "모의고사" && (
                  <div className="section-heading">
                    {filteredSubject}
                    <span className="section-note">
                      {examMode === "개념 학습"
                        ? ""
                        : examMode === "실기 연습"
                          ? "자체 제작 · 직접 검토"
                          : "자체 제작 · 마지막 제출 기준"}
                    </span>
                  </div>
                )}
                {examMode === "개념 학습" && (
                  <div className="study-list">
                    {lessons.filter(matchesSubject).map((l) => (
                      <article key={l.id}>
                        <div>
                          <small>{l.subject}</small>
                          <button className="problem-link" onClick={() => open(l.id)}>
                            {l.title}
                          </button>
                        </div>
                        <span
                          className={`item-status ${state.completed.includes(l.id) ? "done" : ""}`}
                        >
                          {state.completed.includes(l.id) ? "완료" : "미완료"}
                        </span>
                        <button
                          className="row-open"
                          aria-label={`${l.title} 열기`}
                          onClick={() => open(l.id)}
                        >
                          →
                        </button>
                      </article>
                    ))}
                  </div>
                )}
                {(examMode === "필기 연습" || examMode === "오답 복습") && (
                  <QuestionList
                    key={examMode}
                    label="필기"
                    onOpen={open}
                    items={(examMode === "오답 복습" ? wrong : quizzes)
                      .filter(matchesSubject)
                      .map((q) => ({
                        id: q.id,
                        title: q.title,
                        category: q.subject,
                        status: state.quiz[q.id]
                          ? state.quiz[q.id].correct
                            ? "정답"
                            : "오답"
                          : "미완료",
                      }))}
                  />
                )}
                {examMode === "실기 연습" && (
                  <div className="study-list">
                    {practices.filter(matchesSubject).map((p) => (
                      <article key={p.id}>
                        <div>
                          <small>{p.subject}</small>
                          <button className="problem-link" onClick={() => open(p.id)}>
                            {p.title}
                          </button>
                        </div>
                        <span className="item-status">
                          {state.completed.includes(p.id) ? "검토 완료" : "미완료"}
                        </span>
                        <button
                          className="row-open"
                          aria-label={`${p.title} 열기`}
                          onClick={() => open(p.id)}
                        >
                          →
                        </button>
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}

            {tab === "모의해킹" && (
              <>
                <div className="pentest-mode-tabs" aria-label="모의해킹 학습 방식">
                  {["따라 배우기", "터미널 실습", "진단 · 보고서"].map((mode) => (
                    <button
                      key={mode}
                      aria-pressed={pentestMode === mode}
                      onClick={() => setPentestMode(mode)}
                    >
                      {mode}
                      {mode !== "따라 배우기" && (
                        <span>
                          {mode === "터미널 실습" ? terminalLabs.length : pentests.length}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                {pentestMode === "따라 배우기" ? (
                  <PentestBasicsCourse />
                ) : pentestMode === "터미널 실습" ? (
                  <PentestTerminalCourse
                    completed={state.completed}
                    selected={terminalSelected}
                    onSelect={setTerminalSelected}
                    onComplete={recordPentest}
                  />
                ) : (
                  <>
                    <p className="section-note">코드·설정·로그 분석 · 보고서 작성</p>
                    <QuestionList
                      label="모의해킹"
                      onOpen={open}
                      items={pentests.map((p) => ({
                        id: p.id,
                        title: p.title,
                        category: p.category,
                        level: pentestDifficulty(p.category),
                        status: state.completed.includes(p.id) ? "완료" : "미완료",
                      }))}
                    />
                  </>
                )}
              </>
            )}
          </>
        )}

        {active && (
          <section className="modal problem-workspace" aria-labelledby="problem-title">
            <header className="modal-header">
              <span>
                {active.group}
                {exercise
                  ? ` · ${practiceDifficulty(exercise.topic)}`
                  : pentest
                    ? ` · ${pentestDifficulty(pentest.category)}`
                    : challenge
                      ? ` · ${challenge.level}`
                      : ""}
                {challenge ? ` · ${challenge.points}점` : ""}
              </span>
              <div className="workspace-navigation">
                <button
                  disabled={working || position <= 0}
                  onClick={() => open(sequence[position - 1].id)}
                  aria-label="이전 문제"
                >
                  ← 이전
                </button>
                <span>
                  {position + 1} / {sequence.length}
                </span>
                <button
                  disabled={working || position < 0 || position >= sequence.length - 1}
                  onClick={() => open(sequence[position + 1].id)}
                  aria-label="다음 문제"
                >
                  다음 →
                </button>
                <button
                  disabled={working}
                  className="close"
                  aria-label="학습 항목 닫기"
                  onClick={close}
                >
                  목록
                </button>
              </div>
            </header>
            <div className="modal-body">
              <div className="lesson-pane">
                <span className="pane-label">문제</span>
                <h1 id="problem-title" tabIndex={-1}>
                  {active.title}
                </h1>
                {challenge && (
                  <>
                    <pre className="problem-body">{challenge.body}</pre>
                    <div className="hints">
                      <button
                        className="text-button"
                        disabled={hint >= challenge.hints.length}
                        onClick={() => setHint((h) => h + 1)}
                      >
                        힌트 ({hint}/{challenge.hints.length})
                      </button>
                      {challenge.hints.slice(0, hint).map((h, i) => (
                        <p key={h}>
                          {i + 1}. {h}
                        </p>
                      ))}
                    </div>
                    <form onSubmit={submit}>
                      <label htmlFor="flag" className="input-label">
                        정답<span>{state.solved.includes(challenge.id) ? "해결 완료" : ""}</span>
                      </label>
                      <div className="submit-row">
                        <input
                          id="flag"
                          autoComplete="off"
                          placeholder="flag{...}"
                          maxLength={200}
                          value={flag}
                          onChange={(e) => setFlag(e.target.value)}
                          disabled={!canWrite}
                        />
                        <button className="primary" disabled={!canWrite || !flag.trim()}>
                          제출 · 해설
                        </button>
                      </div>
                    </form>
                  </>
                )}

                {lesson && (
                  <div className="lesson-content">
                    <p className="section-note">{lesson.subject}</p>
                    <h3>자가점검</h3>
                    <ul>
                      {lesson.checks.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                    <div className="related">
                      <button className="text-button" onClick={() => open(lesson.related)}>
                        관련 CTF →
                      </button>
                      {completionButton(lesson.id)}
                    </div>
                  </div>
                )}

                {quiz && (
                  <div className="quiz-content">
                    <p className="section-note">
                      {quiz.subject} · 자체 제작
                      {state.quiz[quiz.id] ? ` · ${state.quiz[quiz.id].attempts}회 제출` : ""}
                    </p>
                    <fieldset disabled={!canWrite}>
                      <legend className="sr-only">정답 선택</legend>
                      {quiz.options.map((o, i) => (
                        <label className="quiz-option" key={o}>
                          <input
                            type="radio"
                            name="answer"
                            checked={choice === i}
                            onChange={() => {
                              setChoice(i);
                              setQuizFeedback(null);
                            }}
                          />
                          <span>
                            {i + 1}. {o}
                          </span>
                        </label>
                      ))}
                    </fieldset>
                    <button
                      className="primary"
                      disabled={!canWrite || choice === null}
                      onClick={() => void answerQuiz()}
                    >
                      제출 · 해설
                    </button>
                    <div className="related">
                      <button className="text-button" onClick={() => open(quiz.lesson)}>
                        관련 개념 →
                      </button>
                    </div>
                  </div>
                )}

                {practice && (
                  <div className="lesson-content">
                    <p className="section-note">
                      {practice.subject} · 서술형은 예시 답안과 직접 비교
                    </p>
                    <pre className="problem-body">{practice.prompt}</pre>
                  </div>
                )}
                {pentest && (
                  <div className="lesson-content">
                    <p className="section-note">{pentest.category} · 가상 실습</p>
                    <details className="environment-details">
                      <summary>실습 범위</summary>
                      <p>{pentest.scope}</p>
                    </details>
                    <div className="section-heading spaced">
                      <h3>진단 자료</h3>
                      <a className="text-button" href={`/labs/${pentest.id}.txt`} download>
                        다운로드
                      </a>
                    </div>
                    <pre className="problem-body">{pentest.evidence}</pre>
                    {pentest.id === "pentest-access" && (
                      <section className="lab-console">
                        <h3>요청 비교</h3>
                        <div className="lab-controls">
                          <label>
                            버전
                            <select
                              aria-label="실습 버전"
                              value={labMode}
                              onChange={(e) => {
                                setLabMode(e.target.value);
                                setLabResult("");
                              }}
                            >
                              <option value="vulnerable">취약 버전</option>
                              <option value="fixed">수정 버전</option>
                            </select>
                          </label>
                          <label>
                            사용자
                            <select
                              aria-label="실습 사용자"
                              value={labUser}
                              onChange={(e) => {
                                setLabUser(e.target.value);
                                setLabResult("");
                              }}
                            >
                              <option>alice</option>
                              <option>bob</option>
                              <option>unknown</option>
                            </select>
                          </label>
                          <label>
                            문서
                            <select
                              aria-label="실습 문서"
                              value={labDocument}
                              onChange={(e) => {
                                setLabDocument(e.target.value);
                                setLabResult("");
                              }}
                            >
                              <option value="1">1 (alice)</option>
                              <option value="2">2 (bob)</option>
                              <option value="99">99 (없음)</option>
                            </select>
                          </label>
                          <button
                            className="primary"
                            disabled={working}
                            onClick={() => void runLab()}
                          >
                            실행 · 해설
                          </button>
                        </div>
                      </section>
                    )}
                    <h3>수행 과제</h3>
                    <ol>
                      {pentest.steps.map((s) => (
                        <li key={s}>{s}</li>
                      ))}
                    </ol>
                  </div>
                )}
                {exercise && <ExecutionEditor exercise={exercise} lab={lab} />}
                {(practice || pentest) && !exercise ? (
                  <section className="answer-editor">{noteEditor}</section>
                ) : (
                  <details className="workspace-notes">
                    <summary>{practice || pentest ? "답안 · 보고서" : "풀이 노트"}</summary>
                    {noteEditor}
                  </details>
                )}
              </div>
              <aside className="result-pane" ref={resultPane} aria-label="결과와 해설">
                <span className="pane-label">이론 · 결과 · 해설</span>
                {exercise && (
                  <>
                    <ExecutionOutput exercise={exercise} lab={lab} />
                    {progressMessage && (
                      <p className="progress-message" role="status">
                        {progressMessage}
                      </p>
                    )}
                  </>
                )}
                {challenge && (
                  <>
                    <h3>핵심 이론</h3>
                    <p className="explanation-text">{challenge.theory ?? challenge.summary}</p>
                    {message && (
                      <p role="status" className={correct ? "feedback success" : "feedback error"}>
                        {message}
                      </p>
                    )}
                    {ctfFeedback?.solution ? (
                      <>
                        <h3 className="spaced">정답</h3>
                        <pre className="solution-code">{ctfFeedback.solution.answer}</pre>
                        <h3>해설</h3>
                        <ul className="explanation-list">
                          {ctfFeedback.solution.explanation.map((text) => (
                            <li key={text}>{text}</li>
                          ))}
                        </ul>
                        {ctfFeedback.solution.code && (
                          <pre className="solution-code">
                            <code>
                              <CodeText source={ctfFeedback.solution.code} />
                            </code>
                          </pre>
                        )}
                        <section className="defense-task">
                          <h3>방어 과제</h3>
                          <p>{challenge.defense}</p>
                        </section>
                      </>
                    ) : (
                      <>
                        <p className="result-placeholder">
                          정답을 제출하면 채점 결과와 풀이가 표시됩니다.
                        </p>
                        <button
                          className="text-button"
                          disabled={!canWrite}
                          onClick={() => void revealCtf()}
                        >
                          정답·해설 먼저 보기
                        </button>
                      </>
                    )}
                  </>
                )}
                {quiz && (
                  <>
                    <h3>핵심 이론</h3>
                    <p className="explanation-text">
                      {quiz.theory ?? lessons.find((l) => l.id === quiz.lesson)?.concept}
                    </p>
                    {quizFeedback ? (
                      <>
                        <div
                          role="status"
                          className={quizFeedback.correct ? "feedback success" : "feedback error"}
                        >
                          <strong>{quizFeedback.correct ? "정답" : "오답"}</strong>
                        </div>
                        <h3 className="spaced">정답</h3>
                        <p className="reference-answer">
                          {(quizFeedback.answer ?? 0) + 1}. {quiz.options[quizFeedback.answer ?? 0]}
                        </p>
                        <h3>해설</h3>
                        <p className="explanation-text">{quizFeedback.explanation}</p>
                      </>
                    ) : (
                      <p className="result-placeholder">
                        왼쪽에서 답을 제출하면 정답과 해설이 표시됩니다.
                      </p>
                    )}
                    {message && (
                      <p role="alert" className="feedback error">
                        {message}
                      </p>
                    )}
                  </>
                )}
                {lesson && (
                  <>
                    <h3>핵심 이론</h3>
                    <p className="explanation-text">{lesson.concept}</p>
                    <h3>적용 사례</h3>
                    <p className="explanation-text">{lesson.example}</p>
                    <h3 className="spaced">확인할 내용</h3>
                    <ul className="explanation-list">
                      {lesson.checks.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ul>
                  </>
                )}
                {(practice || pentest) && (
                  <>
                    <h3>핵심 이론</h3>
                    <p className="explanation-text">
                      {pentest?.concept ?? lessons.find((l) => l.id === practice?.related)?.concept}
                    </p>
                    {labResult && (
                      <>
                        <h3 className="spaced">요청 결과</h3>
                        <pre className="terminal-output">{labResult}</pre>
                      </>
                    )}
                    {reviewed || (exercise && lab.result) ? (
                      <>
                        <h3 className="spaced">
                          예시 답안 <span className="section-note">직접 비교</span>
                        </h3>
                        <p className="reference-answer">{writtenSolutions[active.id]}</p>
                        <h3>검토 기준</h3>
                        <ul className="explanation-list">
                          {(practice?.criteria || pentest?.checks || []).map((c) => (
                            <li key={c}>{c}</li>
                          ))}
                        </ul>
                        {completionButton(active.id)}
                      </>
                    ) : (
                      <>
                        {!exercise && (
                          <p className="result-placeholder">
                            왼쪽에서 답안을 작성하고 해설 보기를 누르세요.
                          </p>
                        )}
                        <button
                          className="text-button review-preview"
                          onClick={() => setReviewed(true)}
                        >
                          예시 답안 먼저 보기
                        </button>
                      </>
                    )}
                  </>
                )}
              </aside>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
