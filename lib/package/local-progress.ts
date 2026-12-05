export type LocalLabReport = {
  version: 1;
  kind: "codehack-local-vault";
  mode: "audit" | "verify";
  generatedAt: string;
  checks: { id: string; label: string; passed: boolean; detail: string }[];
};
export type LocalPackageProgress = {
  checklist: string[];
  reports: LocalLabReport[];
  notes: string;
};
export const localStageIds = [
  "package-vault-local-setup",
  "package-vault-local-http",
  "package-vault-local-audit",
  "package-vault-local-fix",
];
export const emptyLocalProgress = (): LocalPackageProgress => ({
  checklist: [],
  reports: [],
  notes: "",
});
const auditChecks = ["login", "own", "idor", "sqli"];
const verifyChecks = [
  ...auditChecks,
  "anonymous",
  "bad-login",
  "search",
  "create",
  "validation",
  "secret",
  "logout",
];
export function parseLocalLabReport(raw: string): LocalLabReport {
  if (raw.length > 200000) throw Error("검사 결과는 최대 200KB입니다.");
  const data = JSON.parse(raw);
  if (
    !data ||
    data.version !== 1 ||
    data.kind !== "codehack-local-vault" ||
    !["audit", "verify"].includes(data.mode) ||
    typeof data.generatedAt !== "string" ||
    !Number.isFinite(Date.parse(data.generatedAt)) ||
    !Array.isArray(data.checks)
  )
    throw Error("로컬 실습의 audit.json 또는 verify.json을 선택하세요.");
  const required = data.mode === "audit" ? auditChecks : verifyChecks;
  if (
    data.checks.length !== required.length ||
    new Set(data.checks.map((c: { id?: string } | null) => c?.id)).size !== required.length ||
    data.checks.some(
      (c: LocalLabReport["checks"][number]) =>
        !c ||
        !required.includes(c.id) ||
        typeof c.passed !== "boolean" ||
        typeof c.label !== "string" ||
        c.label.length > 150 ||
        typeof c.detail !== "string" ||
        c.detail.length > 80000,
    )
  )
    throw Error("검사 항목이 누락되었거나 형식이 올바르지 않습니다.");
  return {
    version: 1,
    kind: "codehack-local-vault",
    mode: data.mode,
    generatedAt: data.generatedAt,
    checks: data.checks.map((c: LocalLabReport["checks"][number]) => ({
      id: c.id,
      label: c.label,
      passed: c.passed,
      detail: c.detail,
    })),
  };
}
export function parseLocalProgress(value: unknown): LocalPackageProgress {
  if (value === undefined) return emptyLocalProgress();
  const data = value as LocalPackageProgress;
  if (
    !data ||
    !Array.isArray(data.checklist) ||
    !Array.isArray(data.reports) ||
    data.reports.length > 2 ||
    typeof data.notes !== "string" ||
    data.notes.length > 8000
  )
    throw Error("로컬 학습 기록 형식이 올바르지 않습니다.");
  const reports = data.reports.map((report) => parseLocalLabReport(JSON.stringify(report)));
  if (new Set(reports.map((report) => report.mode)).size !== reports.length)
    throw Error("중복된 검사 기록입니다.");
  return {
    checklist: [
      ...new Set(
        data.checklist.filter((key) =>
          ["node", "server", "login", "persist", "http"].includes(key),
        ),
      ),
    ],
    reports,
    notes: data.notes,
  };
}
export function localStageReady(stage: number, progress: LocalPackageProgress) {
  const has = (keys: string[]) => keys.every((key) => progress.checklist.includes(key));
  const reportPassed = (mode: LocalLabReport["mode"]) =>
    progress.reports.some(
      (report) => report.mode === mode && report.checks.every((check) => check.passed),
    );
  if (stage === 7) return has(["node", "server"]);
  if (stage === 8) return has(["login", "persist", "http"]);
  if (stage === 9) return reportPassed("audit");
  if (stage === 10)
    return reportPassed("audit") && reportPassed("verify") && progress.notes.trim().length >= 80;
  return false;
}
