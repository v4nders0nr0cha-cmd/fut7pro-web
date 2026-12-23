jest.mock("react", () => ({ ...jest.requireActual("react"), cache: (fn: unknown) => fn }));
import { generateWebsiteStructuredData } from "@/lib/structured-data";
import { isTenantPathIndexable, loadTenantIndexingPolicy } from "../tenant-indexing";
import { resolveTenantSitemapEntries } from "../sitemap";

describe("metadata e sitemap públicos", () => {
  const original = global.fetch;
  const policy = { slug: "grupo-a", indexable: true, paths: ["", "/atletas", "/estatisticas"] };
  afterEach(() => {
    global.fetch = original;
  });
  it("desativa o sitemap e a metadata da antiga Vitrine", async () => {
    expect((await loadTenantIndexingPolicy("vitrine")).indexable).toBe(false);
    expect(await resolveTenantSitemapEntries("https://app.example.test", "", "vitrine")).toEqual(
      []
    );
  });

  it("preserva tenant e exclui páginas operacionais e provisórias", () => {
    expect(isTenantPathIndexable(policy, "/grupo-a/atletas/joao")).toBe(true);
    for (const p of [
      "/grupo-b/estatisticas",
      "/grupo-a/entrar",
      "/grupo-a/atletas/joao/historico",
      "/grupo-a/sobre-nos/prestacao-de-contas",
    ]) {
      expect(isTenantPathIndexable(policy, p)).toBe(false);
    }
  });
  it("não indexa resposta de outro grupo", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ ...policy, slug: "grupo-b" }) });
    expect((await loadTenantIndexingPolicy("grupo-a")).indexable).toBe(false);
  });
  it("usa política e atletas públicos, sem lastmod ou históricos artificiais", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => policy })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ results: [{ slug: "joao" }] }) });
    const entries = await resolveTenantSitemapEntries(
      "https://app.example.test",
      "https://api.example.test",
      "grupo-a"
    );
    expect(entries?.map((e) => e.loc)).toEqual([
      "https://app.example.test/grupo-a",
      "https://app.example.test/grupo-a/atletas",
      "https://app.example.test/grupo-a/estatisticas",
      "https://app.example.test/grupo-a/atletas/joao",
    ]);
    expect(entries?.every((e) => !e.lastmod)).toBe(true);
  });
  it("não produz sitemap para grupo privado ou ausente", async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ ...policy, indexable: false }),
      })
      .mockResolvedValueOnce({ ok: false, status: 404 });
    expect(
      await resolveTenantSitemapEntries(
        "https://app.example.test",
        "https://api.example.test",
        "grupo-a"
      )
    ).toEqual([]);
    expect(
      await resolveTenantSitemapEntries(
        "https://app.example.test",
        "https://api.example.test",
        "ausente"
      )
    ).toBeNull();
  });
});

it("mantém o site, a organização e a imagem no domínio comercial", () => {
  const website = JSON.parse(generateWebsiteStructuredData());
  expect(website.url).toBe("https://www.fut7pro.com.br");
  expect(website.publisher.url).toBe(website.url);
  expect(website.publisher.logo.url).toBe(website.url + "/images/logo_fut7pro.png");
});
