import {
  emptyLocalProgress,
  parseLocalProgress,
  type LocalPackageProgress,
} from "./local-progress.ts";
import { packageStages, starterFiles, type PackageFiles } from "../content/package/course.ts";
export type PackageProgress = {
  version: 1;
  local: LocalPackageProgress;
  files: PackageFiles;
  stage: number;
  passed: string[];
  evidence: { kind: "idor" | "sqli"; request: string; response: string }[];
  report: string;
};
export const packageStorageKey = (viewer: string) => `codehack:package-vault:${viewer}:v1`;
export function emptyPackageProgress(): PackageProgress {
  return {
    version: 1,
    local: emptyLocalProgress(),
    files: { ...starterFiles },
    stage: 0,
    passed: [],
    evidence: [],
    report: "## 원인\n\n## 수정 내용\n\n## 차단·정상 기능 재검증\n\n## 실습 범위와 남은 과제\n",
  };
}
export function parsePackageProgress(raw: string | null): PackageProgress {
  if (!raw) return emptyPackageProgress();
  const data = JSON.parse(raw);
  if (
    data.version !== 1 ||
    !data.files ||
    Object.keys(starterFiles).some(
      (key) => typeof data.files[key] !== "string" || data.files[key].length > 12000,
    ) ||
    !Number.isInteger(data.stage) ||
    data.stage < 0 ||
    data.stage >= packageStages.length ||
    !Array.isArray(data.passed) ||
    !Array.isArray(data.evidence) ||
    typeof data.report !== "string" ||
    data.report.length > 8000
  )
    throw new Error("저장된 패키지 형식이 올바르지 않습니다.");
  return {
    version: 1,
    local: parseLocalProgress(data.local),
    files: {
      html: data.files.html,
      css: data.files.css,
      schema: data.files.schema,
      server: data.files.server,
    },
    stage: data.stage,
    passed: [
      ...new Set<string>(
        data.passed.filter((id: string) => packageStages.some((stage) => stage.id === id)),
      ),
    ],
    evidence: data.evidence
      .filter(
        (entry: { kind: string; request: string; response: string }) =>
          entry &&
          ["idor", "sqli"].includes(entry.kind) &&
          typeof entry.request === "string" &&
          entry.request.length < 8000 &&
          typeof entry.response === "string" &&
          entry.response.length < 16000,
      )
      .slice(-10),
    report: data.report,
  };
}
