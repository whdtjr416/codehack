import { test } from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { linuxBasics, sqlBasics, guidedExercises } from "../../lib/content/practice/basics.ts";
import { exercises } from "../../lib/content/practice/exercises.ts";
import { createLinuxRuntime } from "../../lib/runtime/linux.ts";
import { createSqlRuntime } from "../../lib/runtime/sql.ts";

const SQL = await initSqlJs();

test("입문 단계는 기존 Linux·SQL 각 100문제와 별도로 작은 예제를 제공한다", () => {
  assert.equal(linuxBasics.length, 23);
  assert.equal(sqlBasics.length, 22);
  assert.equal(exercises.filter((exercise) => exercise.engine === "linux").length, 100);
  assert.equal(exercises.filter((exercise) => exercise.engine === "sql").length, 100);
  assert.deepEqual(
    linuxBasics.slice(0, 4).map((exercise) => exercise.solution),
    ["ls", "pwd", "cd notes", "mkdir practice"],
  );
  assert.deepEqual(
    sqlBasics.slice(0, 3).map((exercise) => exercise.solution),
    ["SELECT 1;", "SELECT * FROM users;", "SELECT name FROM users;"],
  );
  const ids = [...exercises, ...guidedExercises].map((exercise) => exercise.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const exercise of guidedExercises) {
    assert.ok(exercise.id.startsWith(`basic-${exercise.engine}-`));
    assert.ok(exercise.theory && exercise.theory.length <= 130, exercise.id);
    assert.equal(exercise.explanation.length, 1, exercise.id);
    assert.equal(exercise.solution.includes("\n"), false, exercise.id);
    assert.equal(
      exercises.some((advanced) => advanced.id === exercise.id),
      false,
    );
  }
});

test("Linux 입문 예제는 실제 출력·경로·파일 상태로 통과하고 빈 실행과 오류는 통과하지 않는다", async () => {
  for (const exercise of linuxBasics) {
    const runtime = await createLinuxRuntime();
    await assert.rejects(runtime.run(" \n ", exercise.id), /입력하세요/);
    assert.equal((await runtime.run(":", exercise.id)).correct, false, exercise.id);
    const result = await runtime.run(exercise.solution, exercise.id);
    assert.equal(result.exitCode, 0, exercise.id);
    assert.equal(result.stderr, "", exercise.id);
    assert.equal(result.correct, true, exercise.id);
    if (exercise.grade.stdout !== undefined)
      assert.equal(result.stdout.trim(), exercise.grade.stdout.trim(), exercise.id);
    if (exercise.grade.cwd) assert.ok(result.snapshot.includes(exercise.grade.cwd));
    for (const file of exercise.grade.files ?? []) assert.ok(result.snapshot.includes(file.path));
    const invalid = await runtime.run("not_a_real_command", exercise.id);
    assert.notEqual(invalid.exitCode, 0, exercise.id);
    assert.equal(invalid.correct, false, exercise.id);
    assert.equal((await runtime.run("# comment only", exercise.id)).correct, false, exercise.id);
  }
});

test("Linux 파일 단계는 성공 문구 대신 실제 파일 종류·내용·보존 범위를 검사한다", async () => {
  const folder = await createLinuxRuntime();
  assert.equal((await folder.run("echo 'practice: 폴더'", "basic-linux-mkdir")).correct, false);
  assert.equal((await folder.run("touch practice", "basic-linux-mkdir")).correct, false);
  const create = await createLinuxRuntime();
  const made = await create.run("mkdir practice", "basic-linux-mkdir");
  assert.equal(made.correct, true);
  assert.match(made.snapshot, /practice: 폴더/);
  const file = await createLinuxRuntime();
  assert.equal((await file.run("mkdir memo.txt", "basic-linux-touch")).correct, false);
  const copy = await createLinuxRuntime();
  assert.equal(
    (await copy.run("mv notes/draft.txt notes/copy.txt", "basic-linux-cp")).correct,
    false,
  );
  const remove = await createLinuxRuntime();
  assert.equal(
    (await remove.run("rm archive/delete.tmp archive/old.log", "basic-linux-rm")).correct,
    false,
  );
  const append = await createLinuxRuntime();
  assert.equal(
    (await append.run("echo done > notes/draft.txt", "basic-linux-append")).correct,
    false,
  );
  const hiddenError = await createLinuxRuntime();
  const attempt = await hiddenError.run(
    "mkdir practice; cat missing-file; echo done",
    "basic-linux-mkdir",
  );
  assert.equal(attempt.exitCode, 0);
  assert.notEqual(attempt.stderr, "");
  assert.equal(attempt.correct, false);
});

test("SQL 입문 예제는 SQLite의 실제 결과와 데이터 변경으로 통과한다", () => {
  for (const exercise of sqlBasics) {
    const runtime = createSqlRuntime(SQL);
    try {
      assert.throws(() => runtime.run(" \n ", exercise.id), /입력하세요/);
      assert.equal(runtime.run("SELECT 0;", exercise.id).correct, false, exercise.id);
      const result = runtime.run(exercise.solution, exercise.id);
      assert.equal(result.exitCode, 0, exercise.id);
      assert.equal(result.correct, true, exercise.id);
      assert.ok(result.tables.length > 0, exercise.id);
      if (exercise.sqlGrade === "state") {
        assert.equal(result.snapshot, "실행 후 users 표의 실제 데이터");
        assert.deepEqual(result.tables.at(-1).columns, ["id", "name", "role", "active"]);
      }
      const invalid = runtime.run("SELEC 1;", exercise.id);
      assert.equal(invalid.correct, false, exercise.id);
      assert.equal(invalid.exitCode, 1, exercise.id);
      assert.equal(runtime.run("-- comment only", exercise.id).correct, false, exercise.id);
    } finally {
      runtime.close();
    }
  }
});

test("SQL 입문 쓰기는 출력 모방·잘못된 변경 범위·미완료 트랜잭션을 통과시키지 않는다", () => {
  const runtime = createSqlRuntime(SQL);
  try {
    assert.equal(runtime.run("SELECT 2, 'bob', 'admin', 0;", "basic-sql-update").correct, false);
    const wrong = runtime.run("UPDATE users SET active = 0;", "basic-sql-update");
    assert.equal(wrong.correct, false);
    assert.ok(wrong.tables.at(-1).values.every((row) => row[3] === 0));
    assert.equal(runtime.run("SELECT 1;", "basic-sql-select-one").correct, false);
  } finally {
    runtime.close();
  }
  const transaction = createSqlRuntime(SQL);
  try {
    assert.equal(
      transaction.run("BEGIN; UPDATE users SET active = 0 WHERE id = 2;", "basic-sql-update")
        .correct,
      false,
    );
    assert.equal(transaction.run("COMMIT;", "basic-sql-update").correct, true);
  } finally {
    transaction.close();
  }
});

test("새 입문 단계의 런타임은 파일과 SQL 데이터를 처음 상태로 시작한다", async () => {
  const firstShell = await createLinuxRuntime();
  await firstShell.run("cd notes", "basic-linux-cd");
  const nextShell = await createLinuxRuntime();
  assert.equal((await nextShell.run("pwd", "basic-linux-pwd")).correct, true);
  const firstSql = createSqlRuntime(SQL);
  firstSql.run("DELETE FROM users WHERE id = 3;", "basic-sql-delete");
  firstSql.close();
  const nextSql = createSqlRuntime(SQL);
  try {
    const result = nextSql.run("SELECT COUNT(*) FROM users;", "basic-sql-count");
    assert.equal(result.correct, true);
    assert.deepEqual(result.tables[0].values, [[4]]);
  } finally {
    nextSql.close();
  }
});

test("Linux 시각화는 실제 폴더 목록과 이동·생성 전후 상태를 보여준다", async () => {
  const runtime = await createLinuxRuntime();
  const listing = await runtime.run("ls", "basic-linux-ls");
  assert.equal(listing.effect.kind, "files");
  assert.deepEqual(listing.effect.before, listing.effect.after);
  assert.equal(listing.effect.before.entries.length, 6);
  assert.deepEqual(
    listing.effect.before.entries.find((entry) => entry.name === "notes"),
    {
      name: "notes",
      directory: true,
    },
  );
  const create = await runtime.run("mkdir practice", "basic-linux-mkdir");
  assert.equal(
    create.effect.before.entries.some((entry) => entry.name === "practice"),
    false,
  );
  assert.deepEqual(
    create.effect.after.entries.find((entry) => entry.name === "practice"),
    {
      name: "practice",
      directory: true,
    },
  );
  assert.deepEqual(create.effect.files, [{ path: "practice", before: null, after: "(폴더)" }]);
  const move = await runtime.run("cd notes", "basic-linux-cd");
  assert.equal(move.effect.before.cwd, "/home/student");
  assert.equal(move.effect.after.cwd, "/home/student/notes");
  assert.deepEqual(
    move.effect.after.entries.map((entry) => entry.name),
    ["draft.txt", "private.txt", "space name.txt", "todo.txt"],
  );
});

test("Linux 시각화는 실패한 명령의 변화를 만들지 않고 파일 내용을 제한한다", async () => {
  const runtime = await createLinuxRuntime();
  const failed = await runtime.run("mkkdir practice", "basic-linux-mkdir");
  assert.equal(failed.correct, false);
  assert.deepEqual(failed.effect.before, failed.effect.after);
  assert.deepEqual(failed.effect.files, [{ path: "practice", before: null, after: null }]);
  const remove = await runtime.run("rm archive/delete.tmp", "basic-linux-rm");
  assert.deepEqual(remove.effect.files, [
    { path: "archive/delete.tmp", before: "temporary\n", after: null },
  ]);
  const long = await runtime.run(
    `echo '${"x".repeat(700)}' > greeting.txt`,
    "basic-linux-redirect",
  );
  assert.equal(long.correct, false);
  assert.equal(long.effect.files[0].before, null);
  assert.equal(long.effect.files[0].after, "x".repeat(500));
  const many = await runtime.run(
    `mkdir ${Array.from({ length: 220 }, (_, index) => `folder-${index}`).join(" ")}`,
    "basic-linux-mkdir",
  );
  assert.equal(many.effect.after.entries.length, 200);
  const advanced = await runtime.run("pwd", "linux-pwd");
  assert.equal(advanced.effect, undefined);
});

test("SQL 시각화는 users 원본과 실제 조회·변경 결과를 구분한다", () => {
  const runtime = createSqlRuntime(SQL);
  try {
    assert.equal(runtime.run("SELECT 1;", "basic-sql-select-one").effect, undefined);
    const selected = runtime.run("SELECT name FROM users WHERE id = 1;", "basic-sql-where-id");
    assert.equal(selected.effect.kind, "table");
    assert.equal(selected.effect.tableName, "users");
    assert.equal(selected.effect.before.values.length, 4);
    assert.deepEqual(selected.effect.before, selected.effect.after);
    assert.deepEqual(selected.tables[0].values, [["alice"]]);
    const updated = runtime.run("UPDATE users SET active = 0 WHERE id = 2;", "basic-sql-update");
    assert.deepEqual(updated.effect.before.values[1], [2, "bob", "admin", 1]);
    assert.deepEqual(updated.effect.after.values[1], [2, "bob", "admin", 0]);
    assert.deepEqual(updated.effect.before.values[0], updated.effect.after.values[0]);
    const failed = runtime.run("UPDTE users SET active = 1;", "basic-sql-update");
    assert.equal(failed.correct, false);
    assert.deepEqual(failed.effect.before, failed.effect.after);
    const advanced = runtime.run("SELECT name FROM users;", "sql-filter");
    assert.equal(advanced.effect, undefined);
  } finally {
    runtime.close();
  }
});

test("시각화는 실제 삭제 결과와 출력 한도를 유지한다", () => {
  const runtime = createSqlRuntime(SQL);
  try {
    const deleted = runtime.run("DELETE FROM users WHERE id = 3;", "basic-sql-delete");
    assert.equal(deleted.effect.before.values.length, 4);
    assert.equal(deleted.effect.after.values.length, 3);
    const long = runtime.run(
      `UPDATE users SET name = '${"x".repeat(700)}' WHERE id = 2;`,
      "basic-sql-update",
    );
    assert.equal(long.effect.after.values[1][1], "x".repeat(500));
    const many = runtime.run(
      "WITH RECURSIVE n(id) AS (SELECT 10 UNION ALL SELECT id + 1 FROM n WHERE id < 220) INSERT INTO users SELECT id, 'new', 'analyst', 1 FROM n;",
      "basic-sql-insert",
    );
    assert.equal(many.correct, false);
    assert.equal(many.effect.after.values.length, 200);
    assert.equal(many.tables.at(-1).values.length, 200);
  } finally {
    runtime.close();
  }
});
