import { randomBytes } from "node:crypto";
import { createVaultController } from "../local-vault/controller.mjs";
const prefix = "/__codehack_vault/";
export function localVaultRequestAllowed(req, port) {
  if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress)) return false;
  const hosts = [`127.0.0.1:${port}`, `localhost:${port}`, `[::1]:${port}`];
  if (!hosts.includes(req.headers.host)) return false;
  const origin = "http://" + req.headers.host;
  return (
    (!req.headers.origin || req.headers.origin === origin) &&
    !["cross-site", "same-site"].includes(req.headers["sec-fetch-site"])
  );
}
export function createLocalVaultMiddleware(controller, getPort) {
  const token = randomBytes(32).toString("hex");
  return async (req, res, next) => {
    if (!req.url?.startsWith(prefix)) return next();
    const send = (status, body) => {
      res.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      });
      res.end(JSON.stringify(body));
    };
    if (!localVaultRequestAllowed(req, getPort()))
      return send(403, { error: "코드핵의 로컬 화면에서만 사용할 수 있습니다." });
    const path = req.url.slice(prefix.length);
    try {
      if (req.method === "GET" && path === "context")
        return send(200, { token, ...controller.status(), code: await controller.source() });
      if (
        req.method !== "POST" ||
        !["start", "stop", "restart", "save", "audit", "verify"].includes(path)
      )
        return send(404, { error: "경로 없음" });
      if (
        req.headers.origin !== "http://" + req.headers.host ||
        req.headers["x-codehack-vault"] !== token
      )
        return send(403, { error: "연결이 만료되었습니다. 새로고침하세요." });
      if (!/^application\/json(?:;|$)/i.test(req.headers["content-type"] || ""))
        return send(415, { error: "JSON 요청이 필요합니다." });
      let size = 0;
      const chunks = [];
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 100000) return send(413, { error: "요청 크기 초과" });
        chunks.push(chunk);
      }
      let body;
      try {
        body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      } catch {
        return send(400, { error: "JSON 형식 오류" });
      }
      if (!body || typeof body !== "object" || Array.isArray(body))
        return send(400, { error: "JSON 객체가 필요합니다." });
      return send(200, await controller.run(path, "http://" + req.headers.host, body));
    } catch (error) {
      send(400, { error: error.message, ...controller.status() });
    }
  };
}
export function localVault() {
  let root, controller;
  return {
    name: "codehack-local-vault",
    apply: "serve",
    config() {
      return {
        server: {
          watch: { ignored: ["**/examples/node/vault/**"] },
          fs: { deny: ["**/examples/node/vault/**"] },
        },
      };
    },
    configResolved(config) {
      root = config.root;
    },
    configureServer(server) {
      controller = createVaultController({ root });
      server.middlewares.use(
        createLocalVaultMiddleware(controller, () => server.httpServer?.address()?.port),
      );
      server.httpServer?.once("close", () => void controller.stop());
    },
    async closeBundle() {
      await controller?.stop();
    },
  };
}
