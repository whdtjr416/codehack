import { readFile, mkdir, writeFile, copyFile, rename, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
const root = dirname(fileURLToPath(import.meta.url));
export async function importSource(filename, directory = root) {
  const raw = await readFile(filename, "utf8");
  if (Buffer.byteLength(raw) > 1000000) throw Error("소스 파일은 최대 1MB입니다.");
  const data = JSON.parse(raw),
    files = data.files;
  if (
    data.version !== 1 ||
    !files ||
    ["html", "css", "schema", "server"].some(
      (key) => typeof files[key] !== "string" || files[key].length > 12000,
    )
  )
    throw Error("코드핵 소스 내보내기 JSON이 필요합니다.");
  const handler = files.server + "\nexport { handle };\n";
  const temporary = join(directory, ".import-" + randomUUID() + ".mjs");
  try {
    await writeFile(temporary, handler);
    const syntax = spawnSync(process.execPath, ["--check", temporary], { encoding: "utf8" });
    if (syntax.status !== 0) throw Error("server.js 문법 오류: " + syntax.stderr);
  } finally {
    await rm(temporary, { force: true });
  }
  const backup = join(
    directory,
    ".backups",
    new Date().toISOString().replace(/[:.]/g, "-") + "-" + randomUUID().slice(0, 8),
  );
  await mkdir(backup, { recursive: true });
  const entries = [
    ["app/handler.mjs", handler],
    ["app/schema.sql", files.schema],
    ["public/style.css", files.css],
    [
      "public/index.html",
      '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>내 문서 보관함</title><link rel="stylesheet" href="/style.css"><script src="/client.js" defer></script></head><body>' +
        files.html +
        "</body></html>",
    ],
  ];
  for (const [name] of entries) {
    await mkdir(dirname(join(backup, name)), { recursive: true });
    await copyFile(join(directory, name), join(backup, name));
  }
  const written = [];
  try {
    for (const [name, content] of entries) {
      const target = join(directory, name);
      await writeFile(target + ".tmp", content);
      await rename(target + ".tmp", target);
      written.push(name);
    }
  } catch (error) {
    for (const name of written) await copyFile(join(backup, name), join(directory, name));
    throw error;
  }
  return backup;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  if (!process.argv[2])
    throw Error("사용법: npm run import -- /절대경로/codehack-vault-package.json");
  const backup = await importSource(resolve(process.argv[2]));
  console.log(
    `네 파일을 가져왔습니다. 백업: ${backup}\n서버를 Ctrl+C로 종료한 뒤 npm start로 재시작하세요. 기존 DB는 변경하지 않았습니다. schema.sql은 새 DB를 만들 때만 적용됩니다.`,
  );
}
