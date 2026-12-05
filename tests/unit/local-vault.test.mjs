import { request as httpRequest } from "node:http";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, cp, rm, readFile, writeFile, copyFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { startVault } from "../../examples/node/vault/server.mjs";
import { inspectVault } from "../../examples/node/vault/check.mjs";
import { importSource } from "../../examples/node/vault/import-source.mjs";
import {
  parseLocalLabReport,
  parseLocalProgress,
  emptyLocalProgress,
  localStageReady,
} from "../../lib/package/local-progress.ts";
import { exampleFiles, vulnerableFiles } from "../../lib/content/package/course.ts";
import { parsePackageProgress, emptyPackageProgress } from "../../lib/package/storage.ts";
async function fixture(t) {
  const folder = await mkdtemp(join(tmpdir(), "codehack-vault-"));
  await cp(new URL("../../examples/node/vault/", import.meta.url), folder, {
    recursive: true,
    filter: (path) =>
      !path.includes("/.data") && !path.includes("/.backups") && !path.includes("/reports"),
  });
  await writeFile(
    join(folder, "app/handler.mjs"),
    vulnerableFiles.server + "\nexport { handle };\n",
  );
  t.after(() => rm(folder, { recursive: true, force: true }));
  return folder;
}
test("로컬 HTTP에서 취약 동작을 확인하고 수정 후 정상·차단 검사를 모두 통과한다", async (t) => {
  const directory = await fixture(t);
  let app = await startVault({ directory, port: 0 });
  t.after(async () => {
    if (app) await app.close();
  });
  assert.equal(app.server.address().address, "127.0.0.1");
  const audit = await inspectVault(app.url, "audit");
  assert.ok(audit.checks.every((c) => c.passed));
  assert.deepEqual(parseLocalLabReport(JSON.stringify(audit)), audit);
  const before = await inspectVault(app.url, "verify");
  assert.equal(before.checks.find((c) => c.id === "idor").passed, false);
  assert.equal(before.checks.find((c) => c.id === "sqli").passed, false);
  const count = app.store.db.get("SELECT count(*) AS total FROM documents").total;
  await app.close();
  app = null;
  await copyFile(join(directory, "solutions/handler.mjs"), join(directory, "app/handler.mjs"));
  app = await startVault({ directory, port: 0 });
  assert.equal(app.store.fresh, false);
  assert.equal(app.store.db.get("SELECT count(*) AS total FROM documents").total, count);
  const verify = await inspectVault(app.url, "verify");
  assert.deepEqual(
    verify.checks.filter((c) => !c.passed),
    [],
  );
  assert.deepEqual(parseLocalLabReport(JSON.stringify(verify)), verify);
  const local = {
    ...emptyLocalProgress(),
    reports: [audit, verify],
    notes: "원인과 수정 그리고 재검증을 직접 기록합니다. ".repeat(5),
  };
  assert.equal(localStageReady(10, local), true);
  assert.equal(localStageReady(10, { ...local, reports: [before] }), false);
});
test("로컬 서버는 다른 출처·잘못된 입력·임의 파일 제공을 거부한다", async (t) => {
  const directory = await fixture(t);
  const app = await startVault({ directory, port: 0 });
  t.after(() => app.close());
  const wrongHostStatus = await new Promise((resolve, reject) => {
    const request = httpRequest(
      app.url + "/health",
      { headers: { Host: "attacker.invalid" } },
      (response) => {
        response.resume();
        resolve(response.statusCode);
      },
    );
    request.on("error", reject);
    request.end();
  });
  assert.equal(wrongHostStatus, 403);
  assert.equal(
    (
      await fetch(app.url + "/api/login", {
        method: "POST",
        headers: { Origin: "https://untrusted.invalid", "Content-Type": "application/json" },
        body: "{}",
      })
    ).status,
    403,
  );
  assert.equal((await fetch(app.url + "/api/login", { method: "POST", body: "{}" })).status, 415);
  assert.equal(
    (
      await fetch(app.url + "/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "invalid",
      })
    ).status,
    400,
  );
  assert.equal((await fetch(app.url + "/.data/vault.sqlite")).status, 404);
  assert.equal((await fetch(app.url + "/app/handler.mjs")).status, 404);
  await assert.rejects(() => inspectVault("https://example.com", "audit"));
});
test("브라우저 소스 가져오기는 네 파일을 백업하고 기존 DB를 보존한다", async (t) => {
  const directory = await fixture(t);
  const app = await startVault({ directory, port: 0 });
  app.store.db.run("INSERT INTO documents(owner_id,title,content) VALUES (1,?,?)", [
    "유지할 문서",
    "persist",
  ]);
  await app.close();
  const original = await readFile(join(directory, "app/handler.mjs"), "utf8");
  const file = join(directory, "package.json.export");
  await writeFile(file, JSON.stringify({ ...emptyPackageProgress(), files: exampleFiles }));
  const backup = await importSource(file, directory);
  assert.equal(await readFile(join(backup, "app/handler.mjs"), "utf8"), original);
  const restarted = await startVault({ directory, port: 0 });
  t.after(() => restarted.close());
  assert.equal(
    restarted.store.db.get("SELECT content FROM documents WHERE title=?", ["유지할 문서"]).content,
    "persist",
  );
  assert.ok((await inspectVault(restarted.url, "verify")).checks.every((c) => c.passed));
  await writeFile(
    file,
    JSON.stringify({ version: 1, files: { ...exampleFiles, server: "function {" } }),
  );
  await assert.rejects(() => importSource(file, directory));
});
test("로컬 진도는 기존 7단계 저장과 호환되고 불완전한 검사 결과를 완료로 처리하지 않는다", () => {
  const old = emptyPackageProgress();
  delete old.local;
  assert.deepEqual(parsePackageProgress(JSON.stringify(old)).local, emptyLocalProgress());
  assert.throws(() =>
    parseLocalLabReport(
      JSON.stringify({
        version: 1,
        kind: "codehack-local-vault",
        mode: "verify",
        generatedAt: new Date().toISOString(),
        checks: [],
      }),
    ),
  );
  assert.throws(() => parseLocalProgress({ checklist: [], reports: [null], notes: "" }));
  assert.equal(
    localStageReady(7, { ...emptyLocalProgress(), checklist: ["node", "server"] }),
    true,
  );
  assert.equal(localStageReady(8, emptyLocalProgress()), false);
});
