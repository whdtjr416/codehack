import { createServer as createHttpServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, dirname, join } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { openDatabase } from "./database.mjs";
const root = dirname(fileURLToPath(import.meta.url));
const routes = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/style.css": ["style.css", "text/css; charset=utf-8"],
  "/client.js": ["client.js", "text/javascript; charset=utf-8"],
};
export async function startVault({ directory = root, port = 4318, frameOrigin = "" } = {}) {
  if (frameOrigin) {
    const allowed = new URL(frameOrigin);
    if (
      allowed.protocol !== "http:" ||
      !["localhost", "127.0.0.1", "[::1]"].includes(allowed.hostname) ||
      allowed.origin !== frameOrigin
    )
      throw Error("코드핵 로컬 출처만 허용합니다.");
  }
  if (!Number.isInteger(port) || port < 0 || port > 65535)
    throw Error("PORT는 0~65535의 정수여야 합니다.");
  directory = resolve(directory);
  const { handle } = await import(
    pathToFileURL(join(directory, "app/handler.mjs")).href + "?load=" + randomUUID()
  );
  if (typeof handle !== "function") throw Error("app/handler.mjs에서 handle 함수를 export하세요.");
  const store = openDatabase(directory);
  const server = createHttpServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(body));
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; base-uri 'none'; frame-ancestors ${frameOrigin || "'none'"}; form-action 'self'`,
    );
    const actualPort = server.address().port;
    const hosts = [`127.0.0.1:${actualPort}`, `localhost:${actualPort}`];
    if (!hosts.includes(req.headers.host)) return send(403, { error: "로컬 Host만 허용합니다." });
    if (req.headers.origin && !hosts.map((host) => "http://" + host).includes(req.headers.origin))
      return send(403, { error: "다른 출처의 요청을 허용하지 않습니다." });
    if (req.headers["sec-fetch-site"] === "cross-site")
      return send(403, { error: "다른 사이트의 요청을 허용하지 않습니다." });
    try {
      const url = new URL(req.url, `http://${req.headers.host}`);
      if (req.method === "GET" && url.pathname === "/health")
        return send(200, { kind: "codehack-local-vault", database: "SQLite file", ready: true });
      if (req.method === "GET" && routes[url.pathname]) {
        const [file, type] = routes[url.pathname];
        const body = await readFile(join(directory, "public", file));
        res.writeHead(200, { "Content-Type": type });
        return res.end(body);
      }
      if (!url.pathname.startsWith("/api/") || !["GET", "POST"].includes(req.method))
        return send(404, { error: "경로 없음" });
      if (req.url.length > 2000) return send(414, { error: "요청 경로 길이 초과" });
      let body;
      if (req.method === "POST") {
        if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
          return send(415, { error: "JSON 본문이 필요합니다." });
        let size = 0;
        const chunks = [];
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 8192) {
            send(413, { error: "요청은 최대 8KB입니다." });
            req.resume();
            return;
          }
          chunks.push(chunk);
        }
        try {
          body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
        } catch {
          return send(400, { error: "올바른 JSON이 필요합니다." });
        }
        if (!body || typeof body !== "object" || Array.isArray(body))
          return send(400, { error: "JSON 객체가 필요합니다." });
      }
      const session = /(?:^|;\s*)vault_session=([a-f0-9]{64})(?:;|$)/.exec(
        req.headers.cookie || "",
      )?.[1];
      const result = await handle(
        { method: req.method, path: url.pathname + url.search, body, session },
        store.db,
        store.auth,
      );
      if (!result || !Number.isInteger(result.status) || result.status < 200 || result.status > 599)
        throw Error("API 반환값 오류");
      if (result.session !== undefined) {
        if (result.session !== "" && !/^[a-f0-9]{64}$/.test(result.session))
          throw Error("세션 반환값 오류");
        res.setHeader(
          "Set-Cookie",
          `vault_session=${result.session}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${result.session ? 3600 : 0}`,
        );
      }
      const response = JSON.stringify(result.body ?? null);
      if (Buffer.byteLength(response) > 64000) throw Error("응답 크기 제한");
      res.writeHead(result.status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(response);
    } catch (error) {
      console.error("요청 처리 오류:", error.message);
      if (!res.headersSent)
        send(500, { error: "처리 오류: 터미널과 작성한 API 코드를 확인하세요." });
      else res.end();
    }
  });
  server.requestTimeout = 10000;
  server.headersTimeout = 10000;
  try {
    await new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "127.0.0.1", resolve);
    });
  } catch (error) {
    store.close();
    throw error;
  }
  return {
    server,
    store,
    url: `http://127.0.0.1:${server.address().port}`,
    async close() {
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      });
      store.close();
    },
  };
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const text = process.env.PORT || "4318";
  if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > 65535)
    throw Error("PORT는 1~65535의 정수여야 합니다.");
  const lab = await startVault({ port: Number(text) });
  console.log(
    `코드핵 로컬 실습: ${lab.url}\nDB: ${lab.store.filename}\n학습용 앱입니다. 종료: Ctrl+C · 코드 변경 후 서버를 재시작하세요.`,
  );
  let closing = false;
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, async () => {
      if (closing) return;
      closing = true;
      await lab.close();
    });
}
