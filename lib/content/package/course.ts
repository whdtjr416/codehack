export type PackageFiles = { html: string; css: string; schema: string; server: string };
export type PackageFile = keyof PackageFiles;
export const packageFiles: {
  key: PackageFile;
  name: string;
  language: "html" | "css" | "sql" | "javascript";
}[] = [
  { key: "html", name: "index.html", language: "html" },
  { key: "css", name: "style.css", language: "css" },
  { key: "schema", name: "schema.sql", language: "sql" },
  { key: "server", name: "server.js", language: "javascript" },
];
export const packageStages = [
  {
    id: "package-vault-ui",
    title: "사이트 화면",
    file: "html",
    goal: "로그인 폼, 문서 작성 폼, 문서 목록을 만드세요.",
    theory:
      "폼의 name은 전송할 데이터의 이름입니다. 제공된 연결 코드는 login-form, document-form, documents, status를 찾아 작성한 API에 요청합니다. HTML과 CSS는 직접 바꾸고 연결 코드는 실습 도구가 제공합니다.",
    checks: [
      "login-form에 username·password 입력과 제출 버튼",
      "document-form에 title·content 입력과 제출 버튼",
      "documents 목록과 status 메시지 영역",
    ],
  },
  {
    id: "package-vault-db",
    title: "DB 설계",
    file: "schema",
    goal: "users와 documents 테이블을 만들고 문서 소유자를 외래키로 연결하세요.",
    theory:
      "users(id, username, password_hash), documents(id, owner_id, title, content)가 API의 데이터 계약입니다. id는 기본키, username은 고유값, owner_id는 users.id의 외래키로 설계합니다. 테이블을 만든 뒤 alice·bob 계정과 두 문서는 실행기가 채웁니다.",
    checks: [
      "두 테이블과 필수 열",
      "기본키·username UNIQUE·owner_id 외래키",
      "가상 계정과 문서 초기 데이터",
    ],
  },
  {
    id: "package-vault-auth",
    title: "로그인·세션",
    file: "server",
    goal: "로그인, 현재 사용자 조회, 로그아웃 API를 작성하세요.",
    theory:
      "handle(req, db, auth)는 { status, body, session? }을 반환합니다. db.get/all/run은 SQL과 매개변수 배열을 받습니다. auth.verifyPassword로 해시를 비교하고 auth.issue로 세션을 발급합니다. auth.user(req.session), auth.revoke(req.session)으로 확인·무효화합니다.",
    checks: [
      "POST /api/login 정상·오류 처리",
      "GET /api/me에서 인증 사용자 확인",
      "POST /api/logout 이후 기존 세션 거부",
    ],
  },
  {
    id: "package-vault-api",
    title: "문서 API",
    file: "server",
    goal: "문서 목록·상세·작성 API를 만들어 미리보기에서 사용하세요.",
    theory:
      "GET /api/documents?search=검색어, GET /api/documents/:id, POST /api/documents를 구현합니다. URL은 new URL(req.path, 'https://vault.test')로 분석할 수 있습니다. 작성자 ID는 입력값이 아니라 인증된 세션에서 가져옵니다.",
    checks: ["문서 목록과 제목 검색", "본인 문서 상세 조회", "새 문서 저장·다시 조회"],
  },
  {
    id: "package-vault-find",
    title: "취약점 재현",
    file: "server",
    goal: "취약 비교본에서 타인 문서 접근과 검색 SQL 삽입을 직접 재현하세요.",
    theory:
      "취약 비교본은 별도 교육용 코드입니다. 내 파일은 바뀌지 않습니다. alice로 로그인한 상태에서 bob의 문서 2를 요청하고, search에 ' OR 1=1 -- 를 전달해 반환된 owner_id를 확인하세요. 설정을 켜는 방식이 아니라 다음 단계에서 서버 코드를 수정합니다.",
    checks: [
      "취약 비교본에서 alice → 문서 2 조회",
      "취약 비교본의 검색 입력으로 타인 문서 노출",
      "요청·응답 증거 보관",
    ],
  },
  {
    id: "package-vault-fix",
    title: "취약점 수정",
    file: "server",
    goal: "내 코드에서 소유권 검사와 매개변수 바인딩을 적용하세요.",
    theory:
      "문서 조회에는 id와 owner_id를 함께 검사합니다. 검색은 LIKE ?에 값을 바인딩하고 owner_id 조건을 유지합니다. 클라이언트가 보낸 owner_id를 신뢰하지 않습니다. 비로그인 요청을 차단해도 소유자의 정상 조회·작성은 유지되어야 합니다.",
    checks: [
      "타인 문서 접근 차단",
      "SQL 입력을 데이터로 처리",
      "비로그인 차단·작성자 위조 방지·정상 기능 유지",
    ],
  },
  {
    id: "package-vault-final",
    title: "종합 검증·결과물",
    file: "server",
    goal: "전체 기능과 보안을 다시 검사하고 원인·수정·재검증 내용을 기록하세요.",
    theory:
      "전체 검사는 새 DB에서 실행하므로 미리보기 데이터에 영향을 주지 않습니다. 소스 내보내기는 작성한 네 파일·진도·취약 재현 증거·보고서를 JSON으로 묶으며 다시 가져올 수 있습니다. 보고서는 Markdown으로도 내려받습니다. 실제 HTTP 서버 운영이나 서비스 배포를 대신하지 않습니다.",
    checks: ["UI·DB·인증·API·보안 전체 통과", "두 취약점 재현 증거", "원인·수정·재검증 보고서"],
  },
  {
    id: "package-vault-local-setup",
    title: "사이트 열기",
    file: "server",
    goal: "내 컴퓨터에서 Node.js HTTP 서버와 SQLite 파일 DB를 실행하세요.",
    theory:
      "코드핵 안에서 실습 서버를 시작합니다. 내부에서 실제 HTTP 서버를 실행하고 DB를 파일에 저장합니다.",
    checks: ["Node.js 버전 확인", "로컬 서버 실행·health 응답 확인"],
  },
  {
    id: "package-vault-local-http",
    title: "로그인·문서 저장",
    file: "server",
    goal: "실제 로그인 쿠키, HTTP 요청, 서버 재시작 후 DB 보존을 확인하세요.",
    theory:
      "브라우저의 HTTP 요청을 Node.js 서버가 처리합니다. 세션은 쿠키로 전달하며 문서는 .data/vault.sqlite에 저장합니다.",
    checks: ["폼 로그인·문서 작성", "HTTP 요청·쿠키 확인", "재시작 후 문서 보존"],
  },
  {
    id: "package-vault-local-audit",
    title: "문제 찾기",
    file: "server",
    goal: "내 서버에서 접근 제어와 검색 입력을 검사하고 응답 증거를 남기세요.",
    theory:
      "실습 시작 코드에는 접근 제어·검색 입력 과제가 있습니다. 진단 실행으로 실제 HTTP 요청·응답을 검사하고 결과를 보관합니다.",
    checks: ["직접 HTTP 요청 비교", "audit.json 가져오기"],
  },
  {
    id: "package-vault-local-fix",
    title: "코드 고치기",
    file: "server",
    goal: "API 코드를 수정하고 서버를 재시작해 정상·차단 동작을 모두 검증하세요.",
    theory:
      "서버 코드 탭에서 app/handler.mjs를 편집하고 저장 · 서버 재시작합니다. 재검증 결과와 수정 이유를 함께 보관합니다.",
    checks: ["실제 서버 코드 수정", "verify.json 전체 통과", "원인·수정·재검증 기록"],
  },
] as const;

export const exampleFiles: PackageFiles = {
  html: `<main>
  <h1>내 문서 보관함</h1>
  <p id="status" role="status">로그인해 문서를 관리하세요.</p>
  <form id="login-form">
    <label>아이디 <input name="username" autocomplete="username" required></label>
    <label>비밀번호 <input name="password" type="password" autocomplete="current-password" required></label>
    <button type="submit">로그인</button>
  </form>
  <button id="logout" type="button">로그아웃</button>
  <h2>내 문서</h2>
  <button id="refresh" type="button">목록 새로고침</button>
  <ul id="documents"></ul>
  <form id="document-form">
    <label>제목 <input name="title" required></label>
    <label>내용 <textarea name="content" required></textarea></label>
    <button type="submit">문서 저장</button>
  </form>
</main>`,
  css: `body { margin: 0; background: #f5f5f5; color: #202020; font: 16px/1.6 system-ui; }
main { max-width: 640px; margin: auto; padding: 28px; }
form { display: grid; gap: 12px; margin: 18px 0; }
label { display: grid; gap: 4px; }
input, textarea, button { font: inherit; padding: 10px; border: 1px solid #bbb; border-radius: 4px; }
button { cursor: pointer; background: #222; color: white; }
li { padding: 12px 0; border-bottom: 1px solid #ccc; overflow-wrap: anywhere; }
#status { min-height: 26px; color: #444; }`,
  schema: `CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL
);
CREATE TABLE documents (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  content TEXT NOT NULL
);`,
  server: `async function handle(req, db, auth) {
  const url = new URL(req.path, 'https://vault.test');
  const body = req.body || {};
  if (req.method === 'POST' && url.pathname === '/api/login') {
    const user = db.get('SELECT * FROM users WHERE username = ?', [body.username || '']);
    if (!user || !await auth.verifyPassword(body.password || '', user.password_hash)) {
      return { status: 401, body: { error: '로그인 실패' } };
    }
    return { status: 200, body: { id: user.id, username: user.username }, session: auth.issue(user.id) };
  }
  const userId = auth.user(req.session);
  if (!userId) return { status: 401, body: { error: '로그인 필요' } };
  if (req.method === 'POST' && url.pathname === '/api/logout') {
    auth.revoke(req.session);
    return { status: 200, body: { ok: true }, session: '' };
  }
  if (req.method === 'GET' && url.pathname === '/api/me') {
    return { status: 200, body: db.get('SELECT id, username FROM users WHERE id = ?', [userId]) };
  }
  if (req.method === 'GET' && url.pathname === '/api/documents') {
    const search = url.searchParams.get('search') || '';
    return { status: 200, body: db.all(
      'SELECT * FROM documents WHERE owner_id = ? AND title LIKE ? ORDER BY id',
      [userId, '%' + search + '%']
    ) };
  }
  const match = url.pathname.match(/^\\/api\\/documents\\/(\\d+)$/);
  if (req.method === 'GET' && match) {
    const doc = db.get('SELECT * FROM documents WHERE id = ? AND owner_id = ?', [Number(match[1]), userId]);
    return doc ? { status: 200, body: doc } : { status: 404, body: { error: '문서 없음' } };
  }
  if (req.method === 'POST' && url.pathname === '/api/documents') {
    if (typeof body.title !== 'string' || !body.title.trim() || body.title.length > 100 || typeof body.content !== 'string' || !body.content.trim() || body.content.length > 2000) {
      return { status: 400, body: { error: '제목·내용 확인' } };
    }
    db.run('INSERT INTO documents (owner_id, title, content) VALUES (?, ?, ?)', [userId, body.title, body.content]);
    return { status: 201, body: db.get('SELECT * FROM documents WHERE id = last_insert_rowid()') };
  }
  return { status: 404, body: { error: '경로 없음' } };
}`,
};
export const starterFiles: PackageFiles = {
  html: `<main>
  <h1>내 문서 보관함</h1>
  <!-- login-form, document-form, documents, status를 작성하세요. -->
</main>`,
  css: "body { font: 16px/1.6 system-ui; margin: 24px; }\n",
  schema: "-- users와 documents 테이블을 작성하세요.\n-- 초기 계정과 문서는 실행기가 넣습니다.\n",
  server: `async function handle(req, db, auth) {
  // POST /api/login → GET /api/me → POST /api/logout
  // GET /api/documents → GET /api/documents/:id → POST /api/documents
  return { status: 501, body: { error: '아직 구현하지 않았습니다.' } };
}`,
};
// Intentionally vulnerable teaching comparison; never used by the application API.
export const vulnerableFiles: PackageFiles = {
  ...exampleFiles,
  server: exampleFiles.server
    .replace(
      "'SELECT * FROM documents WHERE owner_id = ? AND title LIKE ? ORDER BY id',\n      [userId, '%' + search + '%']",
      `"SELECT * FROM documents WHERE owner_id = " + userId + " AND title LIKE '%" + search + "%' ORDER BY id"`,
    )
    .replace(
      "'SELECT * FROM documents WHERE id = ? AND owner_id = ?', [Number(match[1]), userId]",
      "'SELECT * FROM documents WHERE id = ?', [Number(match[1])]",
    ),
};
