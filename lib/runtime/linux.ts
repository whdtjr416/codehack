import { Bash } from "just-bash/browser";
import { trainingLs } from "./ls.ts";
import type { DirectorySnapshot, ExecutionEffect, ExecutionResult } from "./types.ts";
import { linuxFiles, linuxBank } from "../content/practice/linux-bank.ts";
import { linuxBasics } from "../content/practice/basics.ts";
export const ROOT = "/home/student";
export const CONFIG = "APP_ENV=training\nLOG_LEVEL=info\n";
export const APP_LOG =
  "09:00 INFO started\n09:02 ERROR database timeout\n09:03 WARN retrying\n09:04 ERROR login rejected\n09:05 INFO recovered\n";
export const AUTH_LOG =
  "user=alice result=failed\nuser=bob result=success\nuser=alice result=failed\nuser=bob result=failed\nuser=alice result=success\n";
export const shellCommands = [
  "ls",
  "cat",
  "pwd",
  "cd",
  "chmod",
  "stat",
  "grep",
  "wc",
  "head",
  "tail",
  "sort",
  "uniq",
  "cut",
  "echo",
  "printf",
  "mkdir",
  "cp",
  "mv",
  "rm",
  "touch",
  "find",
  "sed",
  "awk",
  "tee",
  "whoami",
  "help",
];
export async function createLinuxRuntime() {
  const shell = new Bash({
    cwd: ROOT,
    env: { HOME: ROOT, USER: "student" },
    files: {
      [`${ROOT}/config.env`]: CONFIG,
      [`${ROOT}/logs/app.log`]: APP_LOG,
      [`${ROOT}/logs/auth.log`]: AUTH_LOG,
      ...Object.fromEntries(
        Object.entries(linuxFiles).map(([path, content]) => [`${ROOT}/${path}`, content]),
      ),
    },
    customCommands: [trainingLs],
    commands: [
      "pwd",
      "cat",
      "chmod",
      "stat",
      "grep",
      "wc",
      "head",
      "tail",
      "sort",
      "uniq",
      "cut",
      "echo",
      "printf",
      "mkdir",
      "cp",
      "mv",
      "rm",
      "touch",
      "find",
      "sed",
      "awk",
      "tee",
      "whoami",
      "help",
    ],
    executionLimits: {
      maxExecutionTimeMs: 2000,
      maxCommandCount: 500,
      maxLoopIterations: 1000,
      maxAwkIterations: 1000,
      maxSedIterations: 1000,
      maxSourceBytes: 12000,
      maxOutputSize: 32000,
      maxFileSystemBytes: 2 * 1024 * 1024,
      maxLiveBytes: 8 * 1024 * 1024,
      maxStringLength: 65536,
      maxArrayElements: 10000,
    },
  });
  await shell.fs.chmod(`${ROOT}/config.env`, 0o666);
  let cwd = ROOT;
  let env: Record<string, string> = { HOME: ROOT, USER: "student" };
  async function directorySnapshot(includeHidden: boolean): Promise<DirectorySnapshot> {
    const entries: DirectorySnapshot["entries"] = [];
    try {
      const names = (await shell.fs.readdir(cwd))
        .filter((name) => includeHidden || !name.startsWith("."))
        .sort()
        .slice(0, 200);
      for (const name of names) {
        const stat = await shell.fs.stat(shell.fs.resolvePath(cwd, name));
        entries.push({ name, directory: stat.isDirectory });
      }
    } catch {
      // The learner may have removed the working directory. Never invent its contents.
    }
    return { cwd, entries };
  }
  async function fileSnapshot(path: string): Promise<string | null> {
    const absolute = `${ROOT}/${path}`;
    if (!(await shell.fs.exists(absolute))) return null;
    const stat = await shell.fs.stat(absolute);
    return stat.isDirectory ? "(폴더)" : (await shell.fs.readFile(absolute)).slice(0, 500);
  }
  return {
    async run(source: string, id: string): Promise<ExecutionResult> {
      if (!source.trim() || source.length > 12000)
        throw new Error("명령어는 1~12,000자로 입력하세요.");
      const guidedExercise = linuxBasics.find((exercise) => exercise.id === id);
      const includeHidden = id === "basic-linux-ls-all";
      const before = guidedExercise ? await directorySnapshot(includeHidden) : undefined;
      const filesBefore = guidedExercise
        ? await Promise.all(
            (guidedExercise.grade?.files ?? []).slice(0, 20).map(async (file) => ({
              path: file.path,
              before: await fileSnapshot(file.path),
            })),
          )
        : [];
      const result = await shell.exec(source, { cwd, env });
      cwd = result.env.PWD || cwd;
      env = result.env;
      const effect: ExecutionEffect | undefined = before
        ? {
            kind: "files",
            before,
            after: await directorySnapshot(includeHidden),
            files: await Promise.all(
              filesBefore.map(async (file) => ({
                ...file,
                after: await fileSnapshot(file.path),
              })),
            ),
          }
        : undefined;
      let correct = false,
        snapshot = `현재 경로: ${cwd}`;
      try {
        const stat = await shell.fs.stat(`${ROOT}/config.env`);
        const content = await shell.fs.readFile(`${ROOT}/config.env`);
        if (!guidedExercise) snapshot += `\nconfig.env 권한: ${(stat.mode & 0o777).toString(8)}`;
        if (id === "linux-permissions")
          correct = (stat.mode & 0o777) === 0o640 && content === CONFIG;
        if (id === "linux-backup")
          correct =
            content === CONFIG && (await shell.fs.readFile(`${ROOT}/backup/config.env`)) === CONFIG;
      } catch {
        snapshot += "\n파일 상태를 다시 확인하세요.";
      }
      if (id === "linux-errors")
        correct =
          result.stdout.trim() ===
          APP_LOG.split("\n")
            .filter((l) => l.includes("ERROR"))
            .join("\n");
      if (id === "linux-count") correct = result.stdout.trim() === "3";
      const grade = (guidedExercise ?? linuxBank.find((e) => e.id === id))?.grade;
      if (grade) {
        try {
          correct = grade.stdout === undefined || result.stdout.trim() === grade.stdout.trim();
          if (grade.cwd) correct = correct && cwd === grade.cwd;
          for (const file of grade.files ?? []) {
            const path = `${ROOT}/${file.path}`;
            const exists = await shell.fs.exists(path);
            if (guidedExercise) {
              if (!exists) {
                snapshot += `\n${file.path}: 없음`;
              } else {
                const actual = await shell.fs.stat(path);
                snapshot += `\n${file.path}: ${actual.isDirectory ? "폴더" : "파일"}`;
                if (!actual.isDirectory) {
                  const content = await shell.fs.readFile(path);
                  snapshot += ` · 권한 ${(actual.mode & 0o777).toString(8)}\n내용: ${content.slice(0, 500).trimEnd() || "(빈 파일)"}${content.length > 500 ? "…" : ""}`;
                }
              }
            }
            if (file.exists === false) {
              correct = correct && !exists;
              continue;
            }
            if (!exists) {
              correct = false;
              continue;
            }
            const stat = await shell.fs.stat(path);
            if (file.directory) correct = correct && stat.isDirectory;
            if (file.content !== undefined)
              correct = correct && (await shell.fs.readFile(path)) === file.content;
            if (file.mode !== undefined) correct = correct && (stat.mode & 0o777) === file.mode;
          }
          if (grade.files || guidedExercise) {
            const originals = {
              ...linuxFiles,
              "config.env": CONFIG,
              "logs/app.log": APP_LOG,
              "logs/auth.log": AUTH_LOG,
            };
            for (const [path, content] of Object.entries(originals)) {
              if (!grade.files?.some((file) => file.path === path))
                correct = correct && (await shell.fs.readFile(`${ROOT}/${path}`)) === content;
            }
          }
        } catch {
          correct = false;
        }
      }
      correct = correct && result.exitCode === 0;
      if (guidedExercise) {
        correct =
          correct &&
          !result.stderr.trim() &&
          source.split("\n").some((line) => line.trim() && !line.trim().startsWith("#"));
      }
      return {
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
        tables: [],
        correct,
        snapshot,
        effect,
        detail: correct
          ? "실행 결과가 조건과 일치합니다."
          : result.exitCode !== 0 || result.stderr.trim()
            ? "명령어 오류를 확인하고 다시 입력해 보세요."
            : "출력과 파일 상태가 문제 조건에 맞는지 확인하세요.",
      };
    },
  };
}
