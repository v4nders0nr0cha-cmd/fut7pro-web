const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const blocked =
  /RAILWAY_BACKEND_URL|fut7pro-backend\.up\.railway\.app|fut7pro\.com(?!\.br\b)|fut7pro\.com\.br\.br\b/i;
function checkPublicSources(directory) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory() && entry.name !== "__tests__") {
      checkPublicSources(file);
    } else if (
      entry.isFile() &&
      /\.(?:[cm]?[jt]sx?|html|json|xml|txt|webmanifest|ya?ml)$/i.test(file) &&
      !/\.(?:test|spec)\./.test(file)
    ) {
      assert.doesNotMatch(fs.readFileSync(file, "utf8"), blocked, file);
    }
  }
}
test("domínios oficiais nas fontes públicas e configurações", () => {
  for (const directory of ["src", "public", ".github/workflows"]) checkPublicSources(directory);
  for (const file of fs.readdirSync(".").filter((name) => /^next\.config\./.test(name))) {
    assert.doesNotMatch(fs.readFileSync(file, "utf8"), blocked, file);
  }
});

test("a raiz pública abre Seu Racha e mantém os perfis legados isolados", async () => {
  const config = require("../../next.config.js");
  const redirects = await config.redirects();
  assert.deepEqual(
    redirects.find((rule) => rule.source === "/"),
    {
      source: "/",
      destination: "/seu-racha",
      permanent: true,
    }
  );
  assert.ok(!redirects.some((rule) => rule.source.startsWith("/vitrine")));
});
