import { test } from "node:test";
import assert from "node:assert/strict";
import { codingTasks } from "../../lib/content/coding/tasks.ts";
import { codingGuide } from "../../lib/content/coding/guided.ts";

const guideFor = (id) => codingGuide(codingTasks.find((task) => task.id === id));

test("이메일 링크 단계의 표시 예제는 기존 HTTPS 링크도 포함한다", () => {
  const [first, second] = guideFor("coding-html-links");
  assert.match(first.example, /<a\b[^>]*href="https:\/\/[^"]+"/);
  assert.match(second.example, /<a\b[^>]*href="https:\/\/[^"]+"/);
  assert.match(second.example, /<a\b[^>]*href="mailto:[^"]+@[^"]+"/);
  assert.equal(second.checks.length, 2);
});

test("이메일 폼의 표시 예제는 입력란을 유지하며 이름표와 버튼을 더한다", () => {
  const steps = guideFor("coding-html-email");
  for (const [index, step] of steps.entries()) {
    const form = step.example.match(/<form\b[^>]*>([\s\S]*)<\/form>/)?.[1];
    assert.ok(form, `단계 ${index + 1}: form 안에서 작업한다`);
    const input = form.match(/<input\b[^>]*>/)?.[0];
    assert.ok(input);
    assert.match(input, /\bid="email"/);
    assert.match(input, /\btype="email"/);
    assert.match(input, /\brequired(?:\s|>|=)/);
    if (index >= 1) assert.match(form, /<label\b[^>]*for="email"[^>]*>[^<]+<\/label>/);
    if (index >= 2) assert.match(form, /<button\b[^>]*type="submit"[^>]*>[^<]+<\/button>/);
  }
});

test("표·제목 단계의 예제 조각 때문에 이전 검사 대상이 사라지지 않는다", () => {
  const tableSteps = guideFor("coding-html-table");
  for (const [index, step] of tableSteps.entries()) {
    assert.match(step.example, /<table>[\s\S]*<caption>[^<]+<\/caption>[\s\S]*<\/table>/);
    if (index >= 1) assert.equal((step.example.match(/<th>/g) ?? []).length, 2);
    if (index >= 2) assert.equal((step.example.match(/<td>/g) ?? []).length, 2);
  }
  const heading = guideFor("coding-html-heading").at(-1).example;
  assert.match(heading, /<h1>[^<]+<\/h1>/);
  assert.match(heading, /<p>[^<]+<\/p>/);
  const sections = guideFor("coding-html-sections").at(-1).example;
  assert.equal((sections.match(/<h2>/g) ?? []).length, 2);
  assert.equal((sections.match(/<p>/g) ?? []).length, 2);
});

test("모든 작은 단계는 앞선 검사 대상을 유지하고 마지막에 과제 전체를 검사한다", () => {
  for (const task of codingTasks) {
    const steps = codingGuide(task);
    let previous = [];
    for (const step of steps) {
      assert.ok(step.title && step.explanation && step.example && step.checks.length, task.id);
      for (const check of previous) assert.ok(step.checks.includes(check), task.id);
      for (const check of step.checks) assert.ok(task.checks.includes(check), task.id);
      previous = step.checks;
    }
    assert.deepEqual(steps.at(-1).checks, task.checks, task.id);
  }
});
