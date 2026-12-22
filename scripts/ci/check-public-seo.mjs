import http from "node:http";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import path from "node:path";

const fixture = http.createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1:4100");
  res.setHeader("Content-Type", "application/json");
  if (url.pathname.endsWith("/seo-resource")) {
    if (url.pathname.includes("/instavel/")) {
      res.statusCode = 503;
      return res.end("{}");
    }
    return res.end(
      JSON.stringify({
        exists:
          !url.pathname.includes("/ausente/") &&
          ![url.searchParams.get("athlete"), url.searchParams.get("tournament")].includes(
            "ausente"
          ),
      })
    );
  }
  if (url.pathname.includes("/ausente")) {
    res.statusCode = 404;
    return res.end("{}");
  }
  const athlete = { id: "athlete-a", slug: "joao", firstName: "João de integração" };
  const payload = url.pathname.endsWith("/seo")
    ? {
        slug: "grupo-integracao",
        indexable: true,
        paths: ["", "/atletas", "/estatisticas/artilheiros"],
      }
    : url.pathname.endsWith("/tenant")
      ? { slug: "grupo-integracao", name: "Grupo de integração", createdAt: "2025-01-01T00:00:00Z" }
      : url.pathname.endsWith("/athletes/joao")
        ? {
            slug: "grupo-integracao",
            athlete,
            conquistas: {
              titulosAnuais: [],
              titulosQuadrimestrais: [],
              titulosGrandesTorneios: [],
            },
          }
        : url.pathname.endsWith("/athletes")
          ? { total: 1, results: [{ id: athlete.id, slug: athlete.slug, nome: athlete.firstName }] }
          : url.pathname.endsWith("/player-rankings")
            ? {
                slug: "grupo-integracao",
                total: 1,
                results: [
                  {
                    id: athlete.id,
                    slug: athlete.slug,
                    nome: athlete.firstName,
                    jogos: 3,
                    gols: 5,
                    pontos: 9,
                    assistencias: 1,
                    vitorias: 3,
                    empates: 0,
                    derrotas: 0,
                  },
                ],
                availableYears: [2026],
              }
            : url.pathname.endsWith("/sitemap/slugs")
              ? { results: [{ slug: "grupo-integracao" }] }
              : { results: [], total: 0 };
  res.end(JSON.stringify(payload));
});
await new Promise((resolve) => fixture.listen(4100, "127.0.0.1", resolve));
const app = spawn(
  process.execPath,
  [path.resolve("node_modules/next/dist/bin/next"), "start", "-p", "3100"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      BACKEND_URL: "http://127.0.0.1:4100",
      NEXT_PUBLIC_API_URL: "http://127.0.0.1:4100",
      NEXTAUTH_URL: "http://127.0.0.1:3100",
      NEXTAUTH_SECRET: "local-seo-integration-secret-only",
    },
  }
);
const get = (pathname, userAgent = "Mozilla/5.0") =>
  fetch(`http://127.0.0.1:3100${pathname}`, { headers: { "user-agent": userAgent } });
try {
  let ready = false;
  for (let i = 0; i < 120; i++) {
    try {
      if ((await get("/robots.txt")).ok) {
        ready = true;
        break;
      }
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.ok(ready, "servidor não iniciou");
  const robots = await (await get("/robots.txt")).text();
  const allowed = (pathname) => {
    const matching = [...robots.matchAll(/^(Allow|Disallow):\s*(\S+)$/gm)]
      .filter((rule) => pathname.startsWith(rule[2]))
      .sort((a, b) => b[2].length - a[2].length);
    return !matching.length || matching[0][1] === "Allow";
  };
  assert.equal(allowed("/api/public/grupo-integracao/athletes"), true);
  assert.equal(allowed("/api/admin/atletas"), false);
  assert.equal(allowed("/api/auth/session"), false);
  assert.equal(allowed("/_next/static/css/atual.css"), true);
  const root = await fetch("http://127.0.0.1:3100/", { redirect: "manual" });
  assert.equal(root.status, 308);
  assert.equal(
    new URL(root.headers.get("location"), root.url).href,
    "http://127.0.0.1:3100/seu-racha"
  );
  const publicApi = await get("/api/public/grupo-integracao/athletes");
  assert.equal(publicApi.status, 200);
  assert.match(publicApi.headers.get("x-robots-tag"), /noindex/);
  assert.equal((await publicApi.json()).results.length, 1);
  for (const ua of ["Mozilla/5.0", "Googlebot"]) {
    for (const pathname of [
      "/ausente/estatisticas",
      "/grupo-integracao/atletas/ausente",
      "/grupo-integracao/grandes-torneios/ausente",
    ]) {
      const response = await get(pathname, ua);
      assert.equal(response.status, 404, pathname);
      assert.match(response.headers.get("x-robots-tag"), /noindex/);
      assert.match(await response.text(), /Página não encontrada/);
    }
    assert.equal((await get("/instavel/estatisticas", ua)).status, 503);
    const history = await get("/grupo-integracao/atletas/joao/historico", ua);
    assert.equal(history.status, 200);
    const historyHtml = await history.text();
    assert.match(historyHtml, /Histórico do atleta/);
    assert.match(historyHtml, /name="robots" content="noindex, follow"/);
    const ranking = await get("/grupo-integracao/estatisticas/artilheiros", ua);
    assert.equal(ranking.status, 200);
    const html = (await ranking.text()).replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, "");
    assert.match(html, /João de integração/);
    assert.match(
      html,
      /rel="canonical" href="https:\/\/app.fut7pro.com.br\/grupo-integracao\/estatisticas\/artilheiros"/
    );
  }
  console.log(
    "SEO HTTP aprovado: status antes do streaming, HTML inicial, canonical e robots para navegador e Googlebot."
  );
} finally {
  app.kill();
  fixture.closeAllConnections();
  fixture.close();
}
