import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { fileURLToPath } from "node:url";
import test from "node:test";

test("fixture mantém os contratos públicos de SEO sem liberar áreas privadas", async (t) => {
  const fixturePath = fileURLToPath(new URL("./fixture-server.mjs", import.meta.url));
  const server = spawn(process.execPath, [fixturePath], {
    env: { ...process.env, CENTRAL_HOMOLOGATION: "0" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stderr.resume();
  t.after(async () => {
    if (server.exitCode === null) {
      server.kill();
      await once(server, "exit");
    }
  });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Fixture não iniciou")), 10000);
    server.once("error", reject);
    server.once("exit", () => {
      clearTimeout(timer);
      reject(new Error("Fixture encerrou antes de iniciar"));
    });
    server.stdout.on("data", (chunk) => {
      if (chunk.toString().includes("Admin fixture listening")) {
        clearTimeout(timer);
        resolve();
      }
    });
  });
  const base = "http://127.0.0.1:4317";
  await t.test("grupo conhecido é consultado sem cookie ou Authorization", async () => {
    const tenant = await fetch(base + "/public/grupo-fixture/tenant");
    assert.equal(tenant.status, 200);
    assert.equal((await tenant.json()).slug, "grupo-fixture");
    const policy = await fetch(base + "/public/grupo-fixture/seo");
    assert.equal(policy.status, 200);
    assert.deepEqual(await policy.json(), {
      slug: "grupo-fixture",
      indexable: false,
      reason: "insufficient_content",
      paths: [],
    });
    const resource = await fetch(base + "/public/grupo-fixture/seo-resource");
    assert.equal(resource.status, 200);
    assert.deepEqual(await resource.json(), { exists: true });
  });
  await t.test("ausência permanece isolada pelo grupo e recurso", async () => {
    for (const pathname of [
      "/public/outro-grupo/seo-resource",
      "/public/grupo-fixture/seo-resource?athlete=ausente",
      "/public/grupo-fixture/seo-resource?tournament=ausente",
    ]) {
      const response = await fetch(base + pathname);
      assert.equal(response.status, 200);
      assert.deepEqual(await response.json(), { exists: false });
    }
    assert.equal((await fetch(base + "/public/outro-grupo/tenant")).status, 404);
    assert.equal((await fetch(base + "/public/outro-grupo/seo")).status, 404);
  });
  await t.test("endpoints administrativos continuam exigindo sessão", async () => {
    assert.equal((await fetch(base + "/admin/access")).status, 401);
    assert.equal((await fetch(base + "/admin/hub")).status, 401);
    assert.equal((await fetch(base + "/me")).status, 401);
  });
});
