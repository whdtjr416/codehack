import { test } from "node:test";
import assert from "node:assert/strict";
import { hasSameOrigin } from "../../lib/server/request-origin.ts";

const request = (url, headers = {}) => new Request(url, { method: "POST", headers });

test("Next의 내부 호스트와 달라도 실제 Host와 같은 HTTP·HTTPS 출처를 허용한다", () => {
  for (const [url, host, origin] of [
    ["http://localhost:5189/api/training", "127.0.0.1:5189", "http://127.0.0.1:5189"],
    ["http://localhost:5189/api/exams", "localhost:5189", "http://localhost:5189"],
    ["http://localhost:5189/api/training", "[::1]:5189", "http://[::1]:5189"],
    ["https://localhost:3000/api/training", "codehack.example", "https://codehack.example"],
    [
      "https://internal.example/api/exams",
      "codehack.example:8443",
      "https://codehack.example:8443",
    ],
    ["https://codehack.example/api/exams", "codehack.example:443", "https://codehack.example"],
  ]) {
    assert.equal(hasSameOrigin(request(url, { host, origin })), true, `${host} / ${origin}`);
  }
  assert.equal(
    hasSameOrigin(
      request("https://codehack.example/api/exams", { origin: "https://codehack.example" }),
    ),
    true,
    "Host가 없는 표준 Request 환경에서는 URL의 host를 사용한다",
  );
});

test("누락·null·다른 도메인·scheme·포트와 올바르지 않은 Origin을 거부한다", () => {
  const url = "https://internal.example/api/training";
  const host = "codehack.example";
  for (const origin of [
    undefined,
    "null",
    "http://codehack.example",
    "https://codehack.example:8443",
    "https://other.example",
    "https://codehack.example.evil.test",
    "https://codehack.example/",
    "https://codehack.example/path",
    "https://codehack.example?query=1",
    "https://codehack.example#fragment",
    "https://user@codehack.example",
    "https://codehack.example, https://other.example",
    "not-an-origin",
  ]) {
    assert.equal(
      hasSameOrigin(request(url, { host, ...(origin === undefined ? {} : { origin }) })),
      false,
      String(origin),
    );
  }
  assert.equal(
    hasSameOrigin(
      request(url, { host, origin: "https://codehack.example", "sec-fetch-site": "cross-site" }),
    ),
    false,
  );
});

test("전달 헤더나 내부 호스트를 위조해 다른 출처를 허용할 수 없다", () => {
  const url = "https://internal.example/api/exams";
  const host = "codehack.example";
  for (const origin of ["https://evil.example", "https://internal.example"]) {
    assert.equal(
      hasSameOrigin(
        request(url, {
          host,
          origin,
          "x-forwarded-host": new URL(origin).host,
          forwarded: `host=${new URL(origin).host};proto=https`,
        }),
      ),
      false,
    );
  }
  assert.equal(
    hasSameOrigin(
      request(url, {
        host,
        origin: "http://codehack.example",
        "x-forwarded-proto": "http",
      }),
    ),
    false,
    "직접 보낸 전달 헤더로 Request의 scheme을 바꾸지 않는다",
  );
  assert.equal(
    hasSameOrigin(
      request(url, {
        host,
        origin: "https://codehack.example",
        "x-forwarded-host": "evil.example",
      }),
    ),
    true,
    "허용된 실제 출처는 불필요한 전달 호스트에 영향을 받지 않는다",
  );
});

test("경로·사용자 정보·복수 값이 포함된 Host를 거부한다", () => {
  for (const host of [
    "",
    "codehack.example/path",
    "user@codehack.example",
    "codehack.example,evil.example",
    "codehack.example?x=1",
    "codehack.example#x",
    "codehack.example\\evil",
    "codehack.example:invalid",
    "codehack.example:99999",
    "%63odehack.example",
  ]) {
    assert.equal(
      hasSameOrigin(
        request("https://codehack.example/api/exams", {
          host,
          origin: "https://codehack.example",
        }),
      ),
      false,
      host,
    );
  }
});
