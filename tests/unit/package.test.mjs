import { test } from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { createVaultEngine, checkVault } from "../../lib/package/runtime.ts";
import {
  exampleFiles,
  starterFiles,
  vulnerableFiles,
  packageStages,
} from "../../lib/content/package/course.ts";
import {
  emptyPackageProgress,
  parsePackageProgress,
  packageStorageKey,
} from "../../lib/package/storage.ts";
import { completionIds } from "../../lib/content/catalog.ts";
const SQL = await initSqlJs();

test("패키지의 예시 코드는 실제 SQLite·로그인·API·보안 검사를 통과한다", async () => {
  for (const stage of [1, 2, 3, 5, 6]) {
    const engine = await createVaultEngine(SQL, exampleFiles);
    try {
      const checks = await checkVault(engine, stage);
      assert.ok(checks.length);
      assert.deepEqual(
        checks.filter((check) => !check.passed),
        [],
        `stage ${stage}`,
      );
    } finally {
      engine.close();
    }
  }
  assert.equal(packageStages.length, 11);
  for (const stage of packageStages) assert.ok(completionIds.includes(stage.id));
});
test("취약 비교본은 IDOR·SQL 삽입이 재현되고 수정본은 같은 요청을 차단한다", async () => {
  for (const [files, vulnerable] of [
    [vulnerableFiles, true],
    [exampleFiles, false],
  ]) {
    const engine = await createVaultEngine(SQL, files);
    try {
      const login = await engine.request({
        method: "POST",
        path: "/api/login",
        body: { username: "alice", password: "alice-pass" },
      });
      assert.ok(login.session);
      const idor = await engine.request({
        method: "GET",
        path: "/api/documents/2",
        session: login.session,
      });
      assert.equal(idor.status, vulnerable ? 200 : 404);
      const injection = await engine.request({
        method: "GET",
        path: "/api/documents?search=" + encodeURIComponent("' OR 1=1 --"),
        session: login.session,
      });
      assert.equal(injection.status, 200);
      assert.equal(
        injection.body.some((row) => row.owner_id === 2),
        vulnerable,
      );
      const checks = await checkVault(engine, 5);
      assert.equal(checks.find((c) => c.label === "타인 문서 차단").passed, !vulnerable);
      assert.equal(checks.find((c) => c.label === "검색 SQL 삽입 차단").passed, !vulnerable);
    } finally {
      engine.close();
    }
  }
});
test("기능을 모두 거부하거나 응답만 위조해도 종합 검사에 통과할 수 없다", async () => {
  for (const server of [
    "async function handle(){return {status:403,body:{}}}",
    "async function handle(){return {status:200,body:[]}}",
    starterFiles.server,
  ]) {
    const engine = await createVaultEngine(SQL, { ...exampleFiles, server });
    try {
      assert.ok((await checkVault(engine, 6)).some((check) => !check.passed));
    } finally {
      engine.close();
    }
  }
});
test("DB 데이터와 세션은 환경마다 독립적이고 비밀번호를 원문으로 저장하지 않는다", async () => {
  const first = await createVaultEngine(SQL, exampleFiles),
    second = await createVaultEngine(SQL, exampleFiles);
  try {
    const login = await first.request({
      method: "POST",
      path: "/api/login",
      body: { username: "alice", password: "alice-pass" },
    });
    const hash = first.db.get("SELECT password_hash FROM users WHERE id=1").password_hash;
    assert.notEqual(hash, "alice-pass");
    assert.match(hash, /^[a-f0-9]{32}:[a-f0-9]{64}$/);
    assert.equal(
      (await second.request({ method: "GET", path: "/api/me", session: login.session })).status,
      401,
    );
    await first.request({
      method: "POST",
      path: "/api/documents",
      session: login.session,
      body: { title: "mine", content: "saved" },
    });
    assert.equal(first.db.all("SELECT * FROM documents").length, 3);
    assert.equal(second.db.all("SELECT * FROM documents").length, 2);
  } finally {
    first.close();
    second.close();
  }
});
test("잘못된 SQL·JavaScript·응답과 DB 제약 누락을 검출한다", async () => {
  await assert.rejects(() => createVaultEngine(SQL, { ...exampleFiles, schema: "CREAT table x" }));
  await assert.rejects(() => createVaultEngine(SQL, { ...exampleFiles, server: "function {" }));
  const engine = await createVaultEngine(SQL, {
    ...exampleFiles,
    schema: exampleFiles.schema.replace(" UNIQUE", "").replace(" REFERENCES users(id)", ""),
  });
  try {
    assert.equal(
      (await checkVault(engine, 1)).find((c) => c.label === "기본키·고유값·외래키").passed,
      false,
    );
  } finally {
    engine.close();
  }
  const bad = await createVaultEngine(SQL, {
    ...exampleFiles,
    server: "function handle(){return 'ok'}",
  });
  try {
    await assert.rejects(() => bad.request({ method: "GET", path: "/api/me" }));
  } finally {
    bad.close();
  }
});
test("패키지 파일·단계·증거를 계정별로 보관하고 손상된 자료를 덮어쓰지 않는다", () => {
  const progress = emptyPackageProgress();
  progress.files = { ...exampleFiles };
  progress.stage = 5;
  progress.passed = [packageStages[0].id];
  progress.evidence = [{ kind: "idor", request: "GET /api/documents/2", response: "200 bob" }];
  progress.report = "수정 보고서";
  assert.deepEqual(parsePackageProgress(JSON.stringify(progress)), progress);
  assert.notEqual(packageStorageKey("alice"), packageStorageKey("bob"));
  assert.throws(() => parsePackageProgress("not json"));
  assert.throws(() => parsePackageProgress(JSON.stringify({ ...progress, stage: 99 })));
  assert.throws(() =>
    parsePackageProgress(JSON.stringify({ ...progress, files: { ...progress.files, server: 44 } })),
  );
  assert.deepEqual(parsePackageProgress(null), emptyPackageProgress());
});
