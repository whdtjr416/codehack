export type GuidedProgress = {
  version: 1;
  current: string;
  completed: string[];
  drafts: Record<string, string>;
};
export const guidedStorageKey = (viewer: string, track: string) =>
  `codehack:basics:${viewer}:${track}:v1`;
export function emptyGuidedProgress(ids: string[]): GuidedProgress {
  return { version: 1, current: ids[0] ?? "", completed: [], drafts: {} };
}
export function parseGuidedProgress(raw: string | null, ids: string[]): GuidedProgress {
  if (raw === null) return emptyGuidedProgress(ids);
  const value = JSON.parse(raw);
  if (
    !value ||
    value.version !== 1 ||
    !ids.includes(value.current) ||
    !Array.isArray(value.completed) ||
    value.completed.some((id: unknown) => typeof id !== "string" || !ids.includes(id)) ||
    !value.drafts ||
    typeof value.drafts !== "object" ||
    Array.isArray(value.drafts) ||
    Object.entries(value.drafts).some(
      ([id, source]) => !ids.includes(id) || typeof source !== "string" || source.length > 12000,
    )
  )
    throw Error("저장된 학습을 읽지 못했습니다. 기존 기록은 보존했습니다.");
  return {
    version: 1,
    current: value.current,
    completed: [...new Set<string>(value.completed)],
    drafts: { ...value.drafts },
  };
}
