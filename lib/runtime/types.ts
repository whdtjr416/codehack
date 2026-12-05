export type ResultTable = { columns: string[]; values: (string | number | null)[][] };
export type DirectorySnapshot = {
  cwd: string;
  entries: { name: string; directory: boolean }[];
};
export type ExecutionEffect =
  | {
      kind: "files";
      before: DirectorySnapshot;
      after: DirectorySnapshot;
      // null means absent; directories use "(폴더)" and file text is capped at 500 characters.
      files?: { path: string; before: string | null; after: string | null }[];
    }
  | { kind: "table"; before: ResultTable; after: ResultTable; tableName: string };
export type ExecutionResult = {
  stdout: string;
  stderr: string;
  exitCode: number;
  tables: ResultTable[];
  correct: boolean;
  detail: string;
  snapshot?: string;
  effect?: ExecutionEffect;
  truncated?: boolean;
  elapsedMs?: number;
};
