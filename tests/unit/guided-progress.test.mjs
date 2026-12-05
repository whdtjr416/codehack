import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyGuidedProgress,
  guidedStorageKey,
  parseGuidedProgress,
} from "../../lib/learning/guided-progress.ts";
test("기초 학습은 계정·과목별로 작성 내용과 현재 단계를 복원한다", () => {
  const ids = ["one", "two"];
  assert.notEqual(guidedStorageKey("a", "linux"), guidedStorageKey("b", "linux"));
  assert.notEqual(guidedStorageKey("a", "linux"), guidedStorageKey("a", "sql"));
  assert.deepEqual(parseGuidedProgress(null, ids), emptyGuidedProgress(ids));
  const saved = {
    version: 1,
    current: "two",
    completed: ["one", "one"],
    drafts: { one: "ls", two: "pw" },
  };
  assert.deepEqual(parseGuidedProgress(JSON.stringify(saved), ids), {
    ...saved,
    completed: ["one"],
  });
});
test("손상되거나 과목이 다른 기초 기록을 자동으로 덮어쓰지 않는다", () => {
  const ids = ["one"];
  const saved = emptyGuidedProgress(ids);
  for (const value of [
    { ...saved, current: "missing" },
    { ...saved, completed: [null] },
    { ...saved, drafts: [] },
    { ...saved, drafts: { one: 5 } },
    { ...saved, drafts: { one: "x".repeat(12001) } },
  ]) {
    assert.throws(() => parseGuidedProgress(JSON.stringify(value), ids));
  }
  assert.throws(() => parseGuidedProgress("{bad", ids));
});
