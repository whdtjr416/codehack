import { vulnerableFiles } from "../../lib/content/package/course.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, cp, rm, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";
import { createServer } from "node:http";
import { createVaultController } from "../../scripts/local-vault/controller.mjs";
import { createLocalVaultMiddleware } from "../../scripts/vite/local-vault-plugin.mjs";
const root = resolve(new URL("../..", import.meta.url).pathname);
async function fixture(t) {
  const directory = await mkdtemp(join(tmpdir(), "codehack-workspace-"));
  await cp(join(root, "examples/node/vault"), directory, {
    recursive: true,
    filter: (path) =>
      !path.includes("/.data") && !path.includes("/.backups") && !path.includes("/reports"),
  });
  await writeFile(
    join(directory, "app/handler.mjs"),
    vulnerableFiles.server + "\nexport { handle };\n",
  );
  const controller = createVaultController({ root, directory });
  let server;
  const middleware = createLocalVaultMiddleware(controller, () => server.address().port);
  server = createServer(
    (req, res) =>
      void middleware(req, res, () => {
        res.writeHead(404);
        res.end();
      }),
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = "http://127.0.0.1:" + server.address().port;
  t.after(async () => {
    await controller.stop();
    await new Promise((resolve) => {
      server.close(resolve);
      server.closeAllConnections();
    });
    await rm(directory, { recursive: true, force: true });
  });
  const context = await (await fetch(base + "/__codehack_vault/context")).json();
  const post = (path, body = {}) =>
    fetch(base + "/__codehack_vault/" + path, {
      method: "POST",
      headers: {
        Origin: base,
        "Content-Type": "application/json",
        "X-Codehack-Vault": context.token,
      },
      body: JSON.stringify(body),
    });
  return { directory, controller, base, context, post };
}
test("한 화면 제어로 실제 서버를 시작·진단·코드 저장·재검증하고 DB를 유지한다", async (t) => {
  const { controller, base, context, post, directory } = await fixture(t);
  const started = await (await post("start")).json();
  assert.equal(started.running, true);
  const page = await fetch(started.url);
  assert.ok(page.headers.get("content-security-policy").includes("frame-ancestors " + base + ";"));
  assert.equal(page.status, 200);
  const audit = await (await post("audit")).json();
  assert.ok(audit.report.checks.every((check) => check.passed));
  const solution = await readFile(join(directory, "solutions/handler.mjs"), "utf8");
  assert.equal(
    (await post("save", { code: "function {", expectedCode: context.code })).status,
    400,
  );
  assert.equal(controller.status().running, true);
  assert.equal((await post("save", { code: solution, expectedCode: "old" })).status, 400);
  const saved = await post("save", { code: solution, expectedCode: context.code });
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).running, true);
  const verified = await (await post("verify")).json();
  assert.deepEqual(
    verified.report.checks.filter((check) => !check.passed),
    [],
  );
  const login = await fetch(verified.url + "/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "alice", password: "alice-pass" }),
  });
  const cookie = login.headers.get("set-cookie").split(";")[0];
  const docs = await (
    await fetch(verified.url + "/api/documents", { headers: { Cookie: cookie } })
  ).json();
  assert.ok(docs.length >= 2);
  const restarted = await (await post("restart")).json();
  const relogin = await fetch(restarted.url + "/api/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ username: "alice", password: "alice-pass" }),
  });
  const newCookie = relogin.headers.get("set-cookie").split(";")[0];
  const after = await (
    await fetch(restarted.url + "/api/documents", { headers: { Cookie: newCookie } })
  ).json();
  assert.deepEqual(after, docs);
  await post("stop");
  assert.equal(controller.status().running, false);
});
test("로컬 제어는 다른 출처·토큰 누락·임의 작업을 거부한다", async (t) => {
  const { base, post } = await fixture(t);
  assert.equal(
    (
      await fetch(base + "/__codehack_vault/context", {
        headers: { Origin: "https://elsewhere.invalid" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(base + "/__codehack_vault/context", {
        headers: { "Sec-Fetch-Site": "same-site" },
      })
    ).status,
    403,
  );
  assert.equal(
    (
      await fetch(base + "/__codehack_vault/start", {
        method: "POST",
        headers: { Origin: base, "Content-Type": "application/json" },
        body: "{}",
      })
    ).status,
    403,
  );
  assert.equal((await post("exec", { command: "unused" })).status, 404);
  assert.equal((await post("save", { code: "x".repeat(25000) })).status, 400);
});
