import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const root = dirname(fileURLToPath(import.meta.url));
export async function inspectVault(base, mode) {
  const url = new URL(base);
  if (
    url.protocol !== "http:" ||
    url.hostname !== "127.0.0.1" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    !["audit", "verify"].includes(mode)
  )
    throw Error("127.0.0.1의 코드핵 실습 서버만 검사할 수 있습니다.");
  const checks = [];
  const check = async (id, label, fn, detail) => {
    try {
      const result = await fn();
      checks.push({ id, label, passed: !!result, detail });
    } catch (error) {
      checks.push({ id, label, passed: false, detail: error.message });
    }
  };
  const request = async (method, path, body, cookie = "") => {
    const response = await fetch(new URL(path, url), {
      method,
      redirect: "error",
      signal: AbortSignal.timeout(5000),
      headers: {
        ...(cookie ? { Cookie: cookie } : {}),
        ...(body ? { "Content-Type": "application/json", Origin: url.origin } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data = await response.json();
    return {
      status: response.status,
      body: data,
      cookie: response.headers.get("set-cookie")?.split(";")[0],
      cookieHeader: response.headers.get("set-cookie"),
    };
  };
  const health = await request("GET", "/health");
  if (health.body.kind !== "codehack-local-vault") throw Error("코드핵 실습 서버인지 확인하세요.");
  const login = (name) =>
    request("POST", "/api/login", { username: name, password: name + "-pass" });
  const alice = await login("alice"),
    bob = await login("bob");
  await check(
    "login",
    "정상 로그인·세션 쿠키",
    async () =>
      alice.status === 200 &&
      bob.status === 200 &&
      alice.cookie &&
      bob.cookie &&
      alice.cookie !== bob.cookie &&
      alice.cookieHeader.includes("HttpOnly") &&
      alice.cookieHeader.includes("SameSite=Strict"),
    "서로 다른 세션과 HttpOnly·SameSite 쿠키를 확인합니다.",
  );
  if (!alice.cookie || !bob.cookie)
    return {
      version: 1,
      kind: "codehack-local-vault",
      mode,
      generatedAt: new Date().toISOString(),
      checks,
    };
  const a = alice.cookie,
    b = bob.cookie;
  await check(
    "own",
    "본인 문서 정상 조회",
    async () => {
      const r = await request("GET", "/api/documents/1", undefined, a);
      return r.status === 200 && r.body.owner_id === 1 && r.body.content === "ALICE_PRIVATE";
    },
    "alice의 문서 1 조회가 유지되어야 합니다.",
  );
  const idor = await request("GET", "/api/documents/2", undefined, a);
  const search = "/api/documents?search=" + encodeURIComponent("' OR 1=1 --");
  const injected = await request("GET", search, undefined, a);
  if (mode === "audit") {
    checks.push({
      id: "idor",
      label: "타인 문서 접근 재현",
      passed: idor.status === 200 && idor.body.owner_id === 2,
      detail: JSON.stringify({
        request: "GET /api/documents/2",
        status: idor.status,
        body: idor.body,
      }),
    });
    checks.push({
      id: "sqli",
      label: "검색 SQL 삽입 재현",
      passed:
        injected.status === 200 &&
        Array.isArray(injected.body) &&
        injected.body.some((row) => row.owner_id === 2),
      detail: JSON.stringify({
        request: "GET " + search,
        status: injected.status,
        body: injected.body,
      }),
    });
  } else {
    await check(
      "idor",
      "양방향 타인 문서 차단",
      async () => {
        const reverse = await request("GET", "/api/documents/1", undefined, b);
        return [403, 404].includes(idor.status) && [403, 404].includes(reverse.status);
      },
      "alice→bob, bob→alice 모두 차단합니다.",
    );
    await check(
      "sqli",
      "검색 입력을 데이터로 처리",
      async () => {
        if (injected.status !== 200 || !Array.isArray(injected.body) || injected.body.length !== 0)
          return false;
        for (const term of ["O'Brien", "%' OR 1=1 --"]) {
          const r = await request(
            "GET",
            "/api/documents?search=" + encodeURIComponent(term),
            undefined,
            a,
          );
          if (r.status !== 200 || !Array.isArray(r.body) || r.body.length !== 0) return false;
        }
        return true;
      },
      "따옴표 입력을 오류나 전체 데이터 노출로 처리하지 않습니다.",
    );
    await check(
      "anonymous",
      "비로그인 요청 차단",
      async () => {
        for (const [method, path, body] of [
          ["GET", "/api/documents"],
          ["GET", "/api/documents/1"],
          ["POST", "/api/documents", { title: "anonymous", content: "invalid" }],
        ]) {
          if ((await request(method, path, body)).status !== 401) return false;
        }
        return true;
      },
      "목록·상세·작성 모두 인증을 요구합니다.",
    );
    await check(
      "bad-login",
      "잘못된 로그인 거부",
      async () =>
        (await request("POST", "/api/login", { username: "alice", password: "wrong" })).status ===
          401 &&
        (await request("POST", "/api/login", { username: "unknown", password: "wrong" })).status ===
          401,
      "틀린 비밀번호와 없는 계정은 401이어야 합니다.",
    );
    await check(
      "search",
      "정상 검색 유지",
      async () => {
        const r = await request("GET", "/api/documents?search=Alice", undefined, a);
        return (
          r.status === 200 &&
          Array.isArray(r.body) &&
          r.body.some((row) => row.id === 1) &&
          r.body.every((row) => row.owner_id === 1 && row.title.includes("Alice"))
        );
      },
      "검색어와 소유자 조건을 함께 검사합니다.",
    );
    await check(
      "create",
      "문서 작성·저장·작성자 위조 차단",
      async () => {
        const title = "검증 문서 " + Date.now();
        const r = await request(
          "POST",
          "/api/documents",
          { title, content: "LOCAL_CHECK", owner_id: 2 },
          a,
        );
        if (r.status !== 201 || !Number.isInteger(r.body.id) || r.body.owner_id !== 1) return false;
        const read = await request("GET", "/api/documents/" + r.body.id, undefined, a);
        return (
          read.status === 200 &&
          read.body.title === title &&
          read.body.content === "LOCAL_CHECK" &&
          read.body.owner_id === 1
        );
      },
      "검증 문서 1개를 실제 DB에 남깁니다. 재조회와 세션의 소유자를 확인합니다.",
    );
    await check(
      "validation",
      "빈 문서 입력 거부",
      async () =>
        (await request("POST", "/api/documents", { title: "", content: "" }, a)).status === 400,
      "빈 제목·내용은 400이어야 합니다.",
    );
    await check(
      "secret",
      "인증 정보 응답 제외",
      async () =>
        !JSON.stringify(alice.body).includes("password") &&
        !JSON.stringify(bob.body).includes("password"),
      "로그인 응답에 비밀번호·해시를 포함하지 않습니다.",
    );
    await check(
      "logout",
      "로그아웃 후 세션 무효화",
      async () => {
        const logout = await request("POST", "/api/logout", {}, a);
        const me = await request("GET", "/api/me", undefined, a);
        return logout.status === 200 && me.status === 401;
      },
      "쿠키를 다시 보내도 서버에서 거부해야 합니다.",
    );
  }
  await request("POST", "/api/logout", {}, a);
  await request("POST", "/api/logout", {}, b);
  return {
    version: 1,
    kind: "codehack-local-vault",
    mode,
    generatedAt: new Date().toISOString(),
    checks,
  };
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const mode = process.argv[2];
  const port = process.env.PORT || "4318";
  if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535)
    throw Error("PORT 입력 오류");
  const report = await inspectVault("http://127.0.0.1:" + port, mode);
  await mkdir(join(root, "reports"), { recursive: true });
  const file = join(root, "reports", mode + ".json");
  await writeFile(file, JSON.stringify(report, null, 2) + "\n");
  for (const check of report.checks) console.log(`${check.passed ? "✓" : "○"} ${check.label}`);
  console.log(
    `결과: ${file}\n${mode === "audit" ? "audit의 통과는 취약 동작 재현을 뜻합니다." : "verify의 통과는 보완 후 정상·차단 동작 확인을 뜻합니다."}`,
  );
  if (report.checks.some((check) => !check.passed)) process.exitCode = 1;
}
