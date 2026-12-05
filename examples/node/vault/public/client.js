const status = document.getElementById("status");
const log = document.getElementById("request-log");
function showDocuments(signedIn) {
  const login = document.getElementById("login-form");
  const documents = document.getElementById("document-area");
  if (login) login.hidden = signedIn;
  if (documents) documents.hidden = !signedIn;
}
async function api(method, path, body) {
  const response = await fetch(path, {
    method,
    credentials: "same-origin",
    ...(body
      ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }
      : {}),
  });
  const data = await response.json();
  if (log)
    log.textContent = (
      method +
      " " +
      path +
      " → " +
      response.status +
      "\n" +
      log.textContent
    ).slice(0, 3000);
  if (response.status === 401) showDocuments(false);
  if (!response.ok) throw Error(data.error || "요청 실패");
  return data;
}
async function load() {
  const documents = await api("GET", "/api/documents");
  const list = document.getElementById("documents");
  list.replaceChildren();
  for (const doc of documents) {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = doc.title;
    button.addEventListener("click", async () => {
      try {
        const data = await api("GET", "/api/documents/" + doc.id);
        status.textContent = data.content;
      } catch (error) {
        status.textContent = error.message;
      }
    });
    li.append(button);
    list.append(li);
  }
}
document.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const body = Object.fromEntries(new FormData(form));
  try {
    if (form.id === "login-form") {
      const user = await api("POST", "/api/login", body);
      showDocuments(true);
      status.textContent = "로그인됨: " + user.username;
      await load();
    }
    if (form.id === "document-form") {
      await api("POST", "/api/documents", body);
      status.textContent = "문서를 저장했습니다.";
      form.reset();
      await load();
    }
  } catch (error) {
    status.textContent = error.message;
  }
});
document
  .getElementById("refresh")
  ?.addEventListener("click", () => load().catch((error) => (status.textContent = error.message)));
document.getElementById("logout")?.addEventListener("click", async () => {
  try {
    await api("POST", "/api/logout", {});
    showDocuments(false);
    status.textContent = "로그아웃됨";
    document.getElementById("documents").replaceChildren();
  } catch (error) {
    status.textContent = error.message;
  }
});
api("GET", "/api/me")
  .then((user) => {
    showDocuments(true);
    status.textContent = "로그인됨: " + user.username;
    return load();
  })
  .catch(() => {});
