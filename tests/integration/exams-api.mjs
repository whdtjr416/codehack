// Local-only: exam grading returns a result without storing an attempt.
import assert from "node:assert/strict";
import { readDataConstant } from "../helpers/data-module.mjs";
import { mockExams } from "../../lib/exams/scoring.ts";
const base = process.env.CODEHACK_TEST_URL || "http://127.0.0.1:5188";
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(base).hostname));
const post = (body, origin = base) =>
  fetch(base + "/api/exams", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
const get = async (path = "/api/exams") => {
  const r = await fetch(base + path);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  return r.json();
};
assert.deepEqual(await get(), { attempts: [] });
const keys = (path, name) => readDataConstant(new URL(path, import.meta.url), name);
const allKeys = {
  ...(await keys("../../lib/server/exams/answers.ts", "quizKeys")),
  ...(await keys("../../lib/server/exams/answer-bank.ts", "extraQuizKeys")),
};
const choices = Object.fromEntries(mockExams[0].questionIds.map((id) => [id, allKeys[id].answer]));
const attemptId = crypto.randomUUID();
const payload = {
  action: "submit",
  examId: "security-01",
  attemptId,
  mode: "exam",
  startedAt: new Date().toISOString(),
  choices,
};
assert.equal((await post(payload, "https://untrusted.invalid")).status, 403);
for (const change of [
  { examId: "missing" },
  { choices: { fake: 0 } },
  { choices: { "q-perm": 4 } },
  { attemptId: "bad-id" },
  { startedAt: "bad-date" },
  { mode: "unknown" },
])
  assert.equal((await post({ ...payload, ...change })).status, 400);
for (const body of [null, []]) assert.equal((await post(body)).status, 400);
assert.equal((await post({ value: "x".repeat(12001) })).status, 413);
const review = await post({
  action: "review",
  examId: "security-01",
  questionId: "q-perm",
  choice: 1,
});
assert.equal(review.status, 200);
const explanation = await review.json();
assert.equal(explanation.correct, false);
assert.equal(explanation.answer, 0);
assert.ok(explanation.explanation);
const r = await post(payload);
assert.equal(r.status, 200);
const result = await r.json();
assert.equal(result.attemptId, attemptId);
assert.equal(result.score, 100);
assert.equal(result.passed, true);
assert.equal(result.answered, 100);
assert.equal(Object.keys(result.review).length, 100);
assert.ok(result.subjects.every((s) => s.correct === 20));
const repeated = await (await post({ ...payload, choices: {} })).json();
assert.equal(repeated.score, 0, "같은 응시 ID여도 저장된 결과 대신 이번 답안을 채점한다");
assert.equal(repeated.answered, 0);
assert.equal((await fetch(base + "/api/exams?attempt=" + attemptId)).status, 404);
assert.deepEqual(await get(), { attempts: [] }, "응시 기록이 남지 않는다");
assert.deepEqual(await get("/api/training"), {
  solved: [],
  notes: {},
  weeks: [],
  completed: [],
  quiz: {},
});
console.log(
  "PASS: anonymous exam review/grading, origin/input checks, 100-answer scoring, no saved attempts.",
);
