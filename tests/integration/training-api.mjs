// Local-only: grading must work without authentication or writing learning records.
import assert from "node:assert/strict";
const base = process.env.CODEHACK_TEST_URL || "http://127.0.0.1:5188";
assert.ok(["127.0.0.1", "localhost", "[::1]"].includes(new URL(base).hostname));
async function get() {
  const r = await fetch(base + "/api/training");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  return r.json();
}
async function post(body, origin = base) {
  return fetch(base + "/api/training", {
    method: "POST",
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
const empty = { solved: [], notes: {}, weeks: [], completed: [], quiz: {} };
assert.deepEqual(await get(), empty);
assert.equal(
  (await post({ action: "quiz", id: "q-perm", choice: 0 }, "https://untrusted.invalid")).status,
  403,
);
for (const body of [null, [], { action: "quiz", id: "q-perm", choice: 99 }])
  assert.equal((await post(body)).status, 400);
assert.equal((await post({ value: "x".repeat(20001) })).status, 413);
for (const choice of [1, 0, 2]) {
  const r = await post({ action: "quiz", id: "q-perm", choice });
  assert.equal(r.status, 200);
  const graded = await r.json();
  assert.equal(graded.correct, choice === 0);
  assert.equal(graded.answer, 0);
  assert.equal(graded.attempts, 1, "채점 요청 사이에 시도 횟수를 저장하지 않는다");
  assert.ok(graded.explanation);
}
for (const body of [
  { action: "note", id: "pentest-scope", body: "Do not save this note" },
  { action: "complete", id: "lesson-sys-perm", completed: true },
  { action: "week", week: 1, completed: true },
])
  assert.equal((await post(body)).status, 410, "저장 기능은 비활성화되어 있다");
const flags = {
  permissions: "flag{640}",
  signature: "flag{png}",
  rot13: "flag{rot13_is_not_encryption}",
  subnet: "flag{192.0.2.0}",
  branches: "flag{42}",
  audit: "flag{103}",
};
for (const [id, flag] of Object.entries(flags)) {
  const wrong = await post({ action: "submit", id, flag: "flag{wrong}" });
  assert.equal(wrong.status, 200);
  assert.equal((await wrong.json()).correct, false);
  const solved = await (await post({ action: "submit", id, flag })).json();
  assert.equal(solved.correct, true);
  assert.equal(solved.solution.answer, flag);
  assert.ok(solved.solution.explanation.length);
}
const revealed = await (await post({ action: "solution", id: "encoding" })).json();
assert.equal(revealed.solution.answer, "flag{first_step_ctf}");
assert.deepEqual(await get(), empty, "채점 후에도 풀이·노트·완료 기록은 저장되지 않는다");
const vulnerable = await (
  await fetch(base + "/api/lab?mode=vulnerable&user=alice&document=2")
).json();
const fixed = await (await fetch(base + "/api/lab?mode=fixed&user=alice&document=2")).json();
assert.equal(vulnerable.status, 200);
assert.equal(fixed.status, 403);
assert.equal(fixed.content, undefined);
console.log(
  "PASS: anonymous CTF/quiz grading, origin/input checks, disabled record writes, lab comparison.",
);
