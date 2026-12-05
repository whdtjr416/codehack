async function handle(req, db, auth) {
  const url = new URL(req.path, "https://vault.test");
  const body = req.body || {};
  if (req.method === "POST" && url.pathname === "/api/login") {
    const user = db.get("SELECT * FROM users WHERE username = ?", [body.username || ""]);
    if (!user || !(await auth.verifyPassword(body.password || "", user.password_hash))) {
      return { status: 401, body: { error: "로그인 실패" } };
    }
    return {
      status: 200,
      body: { id: user.id, username: user.username },
      session: auth.issue(user.id),
    };
  }
  const userId = auth.user(req.session);
  if (!userId) return { status: 401, body: { error: "로그인 필요" } };
  if (req.method === "POST" && url.pathname === "/api/logout") {
    auth.revoke(req.session);
    return { status: 200, body: { ok: true }, session: "" };
  }
  if (req.method === "GET" && url.pathname === "/api/me") {
    return { status: 200, body: db.get("SELECT id, username FROM users WHERE id = ?", [userId]) };
  }
  if (req.method === "GET" && url.pathname === "/api/documents") {
    const search = url.searchParams.get("search") || "";
    return {
      status: 200,
      body: db.all("SELECT * FROM documents WHERE owner_id = ? AND title LIKE ? ORDER BY id", [
        userId,
        "%" + search + "%",
      ]),
    };
  }
  const match = url.pathname.match(/^\/api\/documents\/(\d+)$/);
  if (req.method === "GET" && match) {
    const doc = db.get("SELECT * FROM documents WHERE id = ? AND owner_id = ?", [
      Number(match[1]),
      userId,
    ]);
    return doc ? { status: 200, body: doc } : { status: 404, body: { error: "문서 없음" } };
  }
  if (req.method === "POST" && url.pathname === "/api/documents") {
    if (
      typeof body.title !== "string" ||
      !body.title.trim() ||
      body.title.length > 100 ||
      typeof body.content !== "string" ||
      !body.content.trim() ||
      body.content.length > 2000
    ) {
      return { status: 400, body: { error: "제목·내용 확인" } };
    }
    db.run("INSERT INTO documents (owner_id, title, content) VALUES (?, ?, ?)", [
      userId,
      body.title,
      body.content,
    ]);
    return { status: 201, body: db.get("SELECT * FROM documents WHERE id = last_insert_rowid()") };
  }
  return { status: 404, body: { error: "경로 없음" } };
}
export { handle };
