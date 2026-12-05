import { FileText, Folder } from "lucide-react";
import type { ExecutionResult, ResultTable } from "../../lib/runtime/types";
import type { Exercise } from "../../lib/content/practice/exercises";

function DataTable({ table, previous }: { table: ResultTable; previous?: ResultTable }) {
  const idColumn = table.columns.indexOf("id");
  return (
    <div className="beginner-table">
      <table>
        <thead>
          <tr>
            {table.columns.map((column, i) => (
              <th key={i}>{column}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.values.map((row, i) => {
            const old =
              previous && idColumn >= 0
                ? previous.values.find(
                    (candidate) => candidate[previous.columns.indexOf("id")] === row[idColumn],
                  )
                : undefined;
            return (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td
                    key={j}
                    className={
                      previous && (!old || old[previous.columns.indexOf(table.columns[j])] !== cell)
                        ? "beginner-cell-changed"
                        : undefined
                    }
                  >
                    {cell === null ? "NULL" : String(cell)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {!table.values.length && <p className="beginner-note">조건에 맞는 행이 없습니다.</p>}
    </div>
  );
}
export function hasVisualEffect(lesson: Exercise, result: ExecutionResult) {
  return (
    !!result.effect &&
    (result.effect.kind === "table" ||
      lesson.id === "basic-linux-ls" ||
      !!lesson.grade?.cwd ||
      !!lesson.grade?.files)
  );
}
export function ExecutionEffectView({
  lesson,
  result,
}: {
  lesson: Exercise;
  result: ExecutionResult;
}) {
  const effect = result.effect;
  if (!effect) return null;
  if (effect.kind === "table") {
    const changed = JSON.stringify(effect.before) !== JSON.stringify(effect.after);
    const query = result.tables.at(-1);
    const failed = result.exitCode !== 0;
    if (!query && !changed && failed) return null;
    const output = changed ? effect.after : (query ?? effect.after);
    const filtered = !changed && query && JSON.stringify(effect.before) !== JSON.stringify(query);
    return (
      <div className="beginner-data-effect">
        {(changed || filtered) && (
          <>
            <span className="beginner-stage-label">
              {changed ? "실행 전" : `${effect.tableName} · 원본 데이터`}
            </span>
            <DataTable table={effect.before} />
          </>
        )}
        <span className="beginner-stage-label">
          {changed
            ? failed
              ? "오류 전까지 적용된 변경"
              : "실행 후 · 바뀐 값 표시"
            : failed
              ? "오류 전 실행 결과"
              : query
                ? "조회 결과"
                : "현재 DB 상태"}
        </span>
        <DataTable table={output} previous={changed ? effect.before : undefined} />
        {changed && (
          <p className="beginner-change">
            {effect.before.values.length}행 → {effect.after.values.length}행 · 실제 DB 상태
          </p>
        )}
      </div>
    );
  }
  const moved = effect.before.cwd !== effect.after.cwd;
  const beforeNames = new Set(effect.before.entries.map((entry) => entry.name));
  const afterNames = new Set(effect.after.entries.map((entry) => entry.name));
  const removed = !moved
    ? effect.before.entries.filter((entry) => !afterNames.has(entry.name))
    : [];
  const files = effect.files ?? [];
  const showDirectory =
    lesson.id === "basic-linux-ls" ||
    !!lesson.grade?.cwd ||
    files.some((file) => !file.path.includes("/"));
  return (
    <div className="beginner-file-effect">
      <span className="beginner-stage-label">현재 위치</span>
      {moved && (
        <div className="beginner-old-path">
          {effect.before.cwd} <span>→</span>
        </div>
      )}
      <code className={`beginner-path${moved ? " beginner-change" : ""}`}>{effect.after.cwd}</code>
      {showDirectory && (
        <div className="beginner-file-browser">
          <ul>
            {effect.after.entries.map((entry) => {
              const added = !moved && !beforeNames.has(entry.name);
              const Icon = entry.directory ? Folder : FileText;
              return (
                <li key={entry.name} className={added ? "beginner-file-added" : undefined}>
                  <Icon size={17} aria-hidden="true" />
                  <span>{entry.name}</span>
                  {added && <small>새로 생김</small>}
                </li>
              );
            })}
            {removed.map((entry) => (
              <li key={entry.name} className="beginner-file-removed">
                <FileText size={17} aria-hidden="true" />
                <span>{entry.name}</span>
                <small>삭제됨</small>
              </li>
            ))}
          </ul>
          {!effect.after.entries.length && <p>비어 있는 폴더입니다.</p>}
        </div>
      )}
      {!moved && showDirectory && effect.before.entries.length !== effect.after.entries.length && (
        <p className="beginner-change">
          폴더 안의 항목 {effect.before.entries.length}개 → {effect.after.entries.length}개
        </p>
      )}
      {files
        .filter(
          (file) =>
            file.before !== file.after && file.before !== "(폴더)" && file.after !== "(폴더)",
        )
        .map((file) => (
          <div className="beginner-file-change" key={file.path}>
            <strong>{file.path}</strong>
            <div className="beginner-comparison">
              <div>
                <span>실행 전</span>
                <pre>{file.before === "" ? "(빈 파일)" : (file.before ?? "없음")}</pre>
              </div>
              <div className="beginner-change">
                <span>실행 후</span>
                <pre>{file.after === "" ? "(빈 파일)" : (file.after ?? "없음")}</pre>
              </div>
            </div>
          </div>
        ))}
      {lesson.grade?.files?.some((file) => file.mode !== undefined) && result.snapshot && (
        <pre>{result.snapshot}</pre>
      )}
    </div>
  );
}
