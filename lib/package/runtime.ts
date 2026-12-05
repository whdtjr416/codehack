import type { SqlJsStatic } from "sql.js";
import type { PackageFiles } from "../content/package/course.ts";
export type VaultResponse = { status: number; body: unknown; session?: string };
export type VaultRequest = { method: string; path: string; body?: unknown; session?: string };
export type PackageCheck = { label: string; passed: boolean; detail: string };

// Serialized into an opaque-origin worker. Never execute learner code in the app origin.
export async function createVaultEngine(
  SQL: SqlJsStatic,
  files: PackageFiles,
  derivePassword?: (password: string, salt: Uint8Array) => Promise<string>,
) {
  const database = new SQL.Database();
  database.run("PRAGMA foreign_keys=ON; PRAGMA max_page_count=256;");
  try {
    database.run(files.schema);
  } catch (error) {
    database.close();
    throw error;
  }
  function all(sql: string, params: (string | number | null)[] = []) {
    if (typeof sql !== "string" || sql.length > 12000) throw new Error("SQL 길이 제한 초과");
    const statement = database.prepare(sql);
    const rows: Record<string, string | number | null>[] = [];
    try {
      statement.bind(params);
      while (statement.step()) {
        if (rows.length >= 200) throw new Error("조회는 최대 200행입니다.");
        rows.push(statement.getAsObject() as Record<string, string | number | null>);
      }
      return rows;
    } finally {
      statement.free();
    }
  }
  const db = {
    all,
    get: (sql: string, params: (string | number | null)[] = []) => all(sql, params)[0] ?? null,
    run: (sql: string, params: (string | number | null)[] = []) => {
      all(sql, params);
      return { changes: database.getRowsModified() };
    },
  };
  async function derive(password: string, salt: Uint8Array) {
    if (derivePassword) return derivePassword(password, salt);
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode(password),
      "PBKDF2",
      false,
      ["deriveBits"],
    );
    const value = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: salt as Uint8Array<ArrayBuffer>,
        iterations: 100000,
        hash: "SHA-256",
      },
      key,
      256,
    );
    return Array.from(new Uint8Array(value), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  const sessions = new Map<string, number>();
  const auth = {
    async verifyPassword(password: string, stored: string) {
      if (typeof password !== "string" || password.length > 200 || typeof stored !== "string")
        return false;
      const [salt, expected] = stored.split(":");
      if (!/^[a-f0-9]{32}$/.test(salt) || !/^[a-f0-9]{64}$/.test(expected)) return false;
      return (
        (await derive(password, new Uint8Array(salt.match(/../g)!.map((s) => parseInt(s, 16))))) ===
        expected
      );
    },
    issue(userId: number) {
      const token = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) =>
        byte.toString(16).padStart(2, "0"),
      ).join("");
      sessions.set(token, userId);
      return token;
    },
    user(token?: string) {
      return token ? (sessions.get(token) ?? null) : null;
    },
    revoke(token?: string) {
      if (token) sessions.delete(token);
    },
  };
  let seedError = "";
  try {
    for (const [id, username] of [
      [1, "alice"],
      [2, "bob"],
    ] as const) {
      const salt = crypto.getRandomValues(new Uint8Array(16));
      const hash =
        Array.from(salt, (b) => b.toString(16).padStart(2, "0")).join("") +
        ":" +
        (await derive(`${username}-pass`, salt));
      db.run("INSERT INTO users (id,username,password_hash) VALUES (?,?,?)", [id, username, hash]);
    }
    db.run(
      "INSERT INTO documents (id,owner_id,title,content) VALUES (1,1,'Alice note','ALICE_PRIVATE'),(2,2,'Bob note','BOB_PRIVATE')",
    );
  } catch (error) {
    seedError = (error as Error).message;
  }
  let handler: (req: VaultRequest, db: unknown, auth: unknown) => Promise<VaultResponse>;
  try {
    handler = new Function(
      `"use strict"; ${files.server}\n; if(typeof handle !== 'function') throw Error('handle 함수를 작성하세요.'); return handle;`,
    )();
  } catch (error) {
    database.close();
    throw error;
  }
  return {
    db,
    seedError,
    async request(request: VaultRequest): Promise<VaultResponse> {
      if (
        !request.path.startsWith("/api/") ||
        request.path.length > 2000 ||
        !["GET", "POST"].includes(request.method)
      )
        throw new Error("이 프로젝트의 GET·POST /api/ 경로만 요청할 수 있습니다.");
      const response = await handler(request, db, auth);
      if (
        !response ||
        !Number.isInteger(response.status) ||
        response.status < 100 ||
        response.status > 599 ||
        (response.session !== undefined && typeof response.session !== "string")
      )
        throw new Error("handle은 { status, body, session? }을 반환해야 합니다.");
      const serialized = JSON.stringify(response);
      if (serialized.length > 64000) throw new Error("응답은 최대 64KB입니다.");
      return JSON.parse(serialized) as VaultResponse;
    },
    close() {
      sessions.clear();
      database.close();
    },
  };
}

// Uses a fresh engine supplied by the worker; tests never modify the live preview DB.
export async function checkVault(
  engine: Awaited<ReturnType<typeof createVaultEngine>>,
  stage: number,
): Promise<PackageCheck[]> {
  const randomId = () =>
    Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, "0"),
    ).join("");
  const checks: PackageCheck[] = [];
  const check = async (label: string, test: () => boolean | Promise<boolean>, detail: string) => {
    try {
      checks.push({ label, passed: !!(await test()), detail });
    } catch (error) {
      checks.push({ label, passed: false, detail: (error as Error).message });
    }
  };
  const request = engine.request;
  const login = (name: string, password = `${name}-pass`) =>
    request({ method: "POST", path: "/api/login", body: { username: name, password } });
  const object = (body: unknown) =>
    body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  if (stage === 1 || stage === 6) {
    await check(
      "테이블·초기 데이터",
      () =>
        !engine.seedError &&
        engine.db.all("SELECT id, username, password_hash FROM users").length === 2 &&
        engine.db.all("SELECT id, owner_id, title, content FROM documents").length === 2,
      "users 2명, documents 2개와 필수 열을 확인합니다.",
    );
    await check(
      "기본키·고유값·외래키",
      () => {
        const pk = ["users", "documents"].every((table) =>
          engine.db
            .all(`PRAGMA table_info(${table})`)
            .some((column) => column.name === "id" && Number(column.pk) > 0),
        );
        const unique = engine.db.all("PRAGMA index_list(users)").some(
          (index) =>
            Number(index.unique) === 1 &&
            engine.db
              .all(`PRAGMA index_info('${String(index.name).replaceAll("'", "''")}')`)
              .map((row) => row.name)
              .join() === "username",
        );
        const foreign = engine.db
          .all("PRAGMA foreign_key_list(documents)")
          .some((key) => key.from === "owner_id" && key.table === "users" && key.to === "id");
        return pk && unique && foreign;
      },
      "users.id, documents.id 기본키 · username UNIQUE · owner_id → users.id",
    );
  }
  if ([2, 3, 5, 6].includes(stage)) {
    const alice = await login("alice"),
      bob = await login("bob");
    const a = alice.session,
      b = bob.session;
    if (stage === 2 || stage === 6) {
      await check(
        "정상 로그인·현재 사용자",
        async () => {
          const me = await request({ method: "GET", path: "/api/me", session: a });
          return (
            alice.status === 200 &&
            bob.status === 200 &&
            !!a &&
            !!b &&
            a !== b &&
            me.status === 200 &&
            object(me.body).username === "alice"
          );
        },
        "서로 다른 세션을 발급하고 /api/me가 alice를 반환해야 합니다.",
      );
      await check(
        "틀린 비밀번호·없는 계정",
        async () =>
          (await login("alice", "wrong")).status === 401 && (await login("nobody")).status === 401,
        "잘못된 인증은 401이어야 합니다.",
      );
      await check(
        "로그아웃 후 토큰 무효화",
        async () => {
          const temporary = await login("alice");
          const out = await request({
            method: "POST",
            path: "/api/logout",
            session: temporary.session,
          });
          return (
            out.status === 200 &&
            (await request({ method: "GET", path: "/api/me", session: temporary.session }))
              .status === 401
          );
        },
        "로그아웃 후 기존 세션으로 /api/me를 호출하면 401이어야 합니다.",
      );
    }
    if ([3, 5, 6].includes(stage)) {
      await check(
        "본인 문서 상세",
        async () => {
          const response = await request({ method: "GET", path: "/api/documents/1", session: a });
          return (
            !!a && response.status === 200 && object(response.body).content === "ALICE_PRIVATE"
          );
        },
        "alice의 문서 1 본문을 반환해야 합니다.",
      );
      await check(
        "목록·제목 검색",
        async () => {
          const list = await request({ method: "GET", path: "/api/documents", session: a });
          const search = await request({
            method: "GET",
            path: "/api/documents?search=Alice",
            session: a,
          });
          const missing = await request({
            method: "GET",
            path: "/api/documents?search=not-found-unique",
            session: a,
          });
          return (
            [list, search, missing].every((r) => r.status === 200 && Array.isArray(r.body)) &&
            (search.body as Record<string, unknown>[]).some((row) => row.id === 1) &&
            (missing.body as unknown[]).length === 0
          );
        },
        "목록과 검색이 200 배열을 반환하고 검색 조건이 적용되어야 합니다.",
      );
      await check(
        "작성·DB 저장·조회",
        async () => {
          const title = "QA-" + randomId();
          const created = await request({
            method: "POST",
            path: "/api/documents",
            session: a,
            body: { title, content: "persist-check" },
          });
          const stored = engine.db.get("SELECT * FROM documents WHERE title = ?", [title]);
          if (!stored) return false;
          const read = await request({
            method: "GET",
            path: `/api/documents/${stored.id}`,
            session: a,
          });
          return (
            created.status === 201 &&
            stored.owner_id === 1 &&
            read.status === 200 &&
            object(read.body).content === "persist-check"
          );
        },
        "201 응답뿐 아니라 SQLite 저장 내용과 재조회도 확인합니다.",
      );
    }
    if ([5, 6].includes(stage)) {
      await check(
        "타인 문서 차단",
        async () => {
          const deniedA = await request({ method: "GET", path: "/api/documents/2", session: a });
          const deniedB = await request({ method: "GET", path: "/api/documents/1", session: b });
          return (
            !!a &&
            !!b &&
            [deniedA, deniedB].every(
              (r) => [403, 404].includes(r.status) && !JSON.stringify(r.body).includes("PRIVATE"),
            )
          );
        },
        "alice↔bob의 교차 접근을 모두 차단해야 합니다.",
      );
      await check(
        "검색 SQL 삽입 차단",
        async () => {
          for (const input of ["' OR 1=1 --", "%' OR '1'='1' --", "O'Brien"]) {
            const result = await request({
              method: "GET",
              path: "/api/documents?search=" + encodeURIComponent(input),
              session: a,
            });
            if (result.status !== 200 || !Array.isArray(result.body) || result.body.length !== 0)
              return false;
          }
          return !!a;
        },
        "따옴표·OR 조건을 검색 데이터로 처리해야 합니다. 예외나 전체 노출로 처리하면 실패합니다.",
      );
      await check(
        "비로그인 요청 차단",
        async () => {
          for (const [method, path] of [
            ["GET", "/api/documents"],
            ["GET", "/api/documents/1"],
            ["POST", "/api/documents"],
          ]) {
            if (
              (await request({ method, path, body: { title: "anonymous", content: "blocked" } }))
                .status !== 401
            )
              return false;
          }
          return true;
        },
        "목록·상세·작성 모두 인증을 요구해야 합니다.",
      );
      await check(
        "작성자 위조·빈 입력 차단",
        async () => {
          const title = "owner-" + randomId();
          const forged = await request({
            method: "POST",
            path: "/api/documents",
            session: a,
            body: { title, content: "owner-check", owner_id: 2 },
          });
          const row = engine.db.get("SELECT owner_id FROM documents WHERE title = ?", [title]);
          const invalid = await request({
            method: "POST",
            path: "/api/documents",
            session: a,
            body: { title: "", content: "" },
          });
          return forged.status === 201 && row?.owner_id === 1 && invalid.status === 400;
        },
        "작성자는 세션에서 결정하고 빈 제목·내용은 400으로 거부해야 합니다.",
      );
      await check(
        "인증 정보 응답 제외",
        () =>
          !JSON.stringify(alice.body).includes("password_hash") &&
          !JSON.stringify(bob.body).includes("password_hash"),
        "로그인 응답에 비밀번호 해시를 포함하지 않습니다.",
      );
    }
  }
  return checks;
}
