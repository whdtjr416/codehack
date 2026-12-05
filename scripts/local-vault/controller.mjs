import { fork, spawn } from "node:child_process";
import { readFile, mkdir, writeFile, copyFile, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { inspectVault } from "../../examples/node/vault/check.mjs";
export function createVaultController({ root, directory = join(root, "examples/node/vault") }) {
  let child,
    address = "",
    parentOrigin = "",
    queue = Promise.resolve();
  let log = "";
  const status = () => ({ running: !!child && !!address, url: address, log: log.slice(-4000) });
  async function stop() {
    const current = child;
    child = undefined;
    address = "";
    if (!current) return;
    await new Promise((resolve) => {
      const timeout = setTimeout(() => {
        current.kill("SIGKILL");
        resolve();
      }, 2000);
      current.once("exit", () => {
        clearTimeout(timeout);
        resolve();
      });
      current.kill("SIGTERM");
    });
  }
  async function start(origin) {
    if (child && address && parentOrigin === origin) return status();
    await stop();
    parentOrigin = origin;
    log = "";
    const process = fork(join(root, "scripts/local-vault/child.mjs"), [directory, origin], {
      execArgv: [],
      stdio: ["ignore", "pipe", "pipe", "ipc"],
    });
    child = process;
    for (const stream of [process.stdout, process.stderr])
      stream.on("data", (data) => {
        log = (log + String(data)).slice(-4000);
      });
    process.once("exit", () => {
      if (child === process) {
        child = undefined;
        address = "";
      }
    });
    try {
      await new Promise((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(Error("서버 시작 시간이 초과되었습니다. 코드를 확인하세요.")),
          8000,
        );
        const finish = (error) => {
          clearTimeout(timeout);
          process.off("error", fail);
          process.off("exit", fail);
          error ? reject(error) : resolve();
        };
        const fail = () => finish(Error(log || "실습 서버를 시작하지 못했습니다."));
        process.once("error", fail);
        process.once("exit", fail);
        process.on("message", (message) => {
          if (message.type === "ready") {
            const url = new URL(message.url);
            url.hostname = new URL(origin).hostname;
            address = url.origin;
            finish();
          } else if (message.type === "failed") finish(Error(message.error));
        });
      });
      return status();
    } catch (error) {
      await stop();
      throw error;
    }
  }
  async function source() {
    return readFile(join(directory, "app/handler.mjs"), "utf8");
  }
  async function save(code, origin) {
    if (typeof code !== "string" || code.length > 24000)
      throw Error("서버 코드는 최대 24,000자입니다.");
    const temporary = join(directory, ".edit-" + randomUUID() + ".mjs");
    try {
      await writeFile(temporary, code);
      await new Promise((resolve, reject) => {
        const check = spawn(process.execPath, ["--check", temporary], {
          stdio: ["ignore", "ignore", "pipe"],
        });
        let error = "";
        check.stderr.on("data", (chunk) => {
          error = (error + chunk).slice(-4000);
        });
        check.once("error", reject);
        check.once("exit", (exit) =>
          exit === 0 ? resolve() : reject(Error(error || "JavaScript 문법 오류")),
        );
      });
      const backup = join(
        directory,
        ".backups",
        "editor-" + Date.now() + "-" + randomUUID().slice(0, 8),
      );
      await mkdir(backup, { recursive: true });
      await copyFile(join(directory, "app/handler.mjs"), join(backup, "handler.mjs"));
      await stop();
      await rename(temporary, join(directory, "app/handler.mjs"));
      return await start(origin);
    } finally {
      await rm(temporary, { force: true });
    }
  }
  async function run(action, origin, body = {}) {
    if (action === "start") return start(origin);
    if (action === "restart") {
      await stop();
      return start(origin);
    }
    if (action === "stop") {
      await stop();
      return status();
    }
    if (action === "save") {
      if (body.expectedCode !== (await source()))
        throw Error("원본 파일이 변경되었습니다. 파일 다시 읽기 후 수정하세요.");
      return save(body.code, origin);
    }
    if (action === "audit" || action === "verify") {
      await start(origin);
      const target = new URL(address);
      target.hostname = "127.0.0.1";
      const report = await inspectVault(target.origin, action);
      await mkdir(join(directory, "reports"), { recursive: true });
      await writeFile(
        join(directory, "reports", action + ".json"),
        JSON.stringify(report, null, 2) + "\n",
      );
      return { report, ...status() };
    }
    throw Error("지원하지 않는 작업입니다.");
  }
  return {
    status,
    source,
    stop,
    run(action, origin, body) {
      const result = queue.then(() => run(action, origin, body));
      queue = result.catch(() => {});
      return result;
    },
  };
}
