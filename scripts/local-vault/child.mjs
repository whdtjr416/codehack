import { startVault } from "../../examples/node/vault/server.mjs";
const [directory, frameOrigin] = process.argv.slice(2);
let app;
try {
  app = await startVault({ directory, port: 0, frameOrigin });
  process.send?.({ type: "ready", url: app.url });
} catch (error) {
  process.send?.({ type: "failed", error: error.message });
  process.exitCode = 1;
  process.disconnect?.();
}
let closing = false;
async function stop() {
  if (closing) return;
  closing = true;
  await app?.close();
  process.disconnect?.();
}
process.on("disconnect", () => void stop());
process.on("SIGTERM", () => void stop());
process.on("SIGINT", () => void stop());
