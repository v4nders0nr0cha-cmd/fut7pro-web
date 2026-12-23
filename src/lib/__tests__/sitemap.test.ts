import { isValidTenantSlug, resolveSitemapTenantSlugs } from "@/lib/seo/sitemap";

describe("sitemap tenant slugs", () => {
  const originalFetch = global.fetch;
  const originalSitemapEndpoint = process.env.SITEMAP_BACKEND_SLUGS_ENDPOINT;
  const originalPublicTenantSlugs = process.env.SITEMAP_PUBLIC_TENANT_SLUGS;
  const originalTenantSlugs = process.env.SITEMAP_TENANT_SLUGS;

  afterEach(() => {
    global.fetch = originalFetch;

    if (originalSitemapEndpoint === undefined) {
      delete process.env.SITEMAP_BACKEND_SLUGS_ENDPOINT;
    } else {
      process.env.SITEMAP_BACKEND_SLUGS_ENDPOINT = originalSitemapEndpoint;
    }

    if (originalPublicTenantSlugs === undefined) {
      delete process.env.SITEMAP_PUBLIC_TENANT_SLUGS;
    } else {
      process.env.SITEMAP_PUBLIC_TENANT_SLUGS = originalPublicTenantSlugs;
    }

    if (originalTenantSlugs === undefined) {
      delete process.env.SITEMAP_TENANT_SLUGS;
    } else {
      process.env.SITEMAP_TENANT_SLUGS = originalTenantSlugs;
    }
  });

  it("valida sintaxe sem inferir finalidade pelo nome do grupo", () => {
    expect(isValidTenantSlug("qa-fluxo-01")).toBe("qa-fluxo-01");
    expect(isValidTenantSlug("qa_pr66")).toBeNull();
    expect(isValidTenantSlug("sertao")).toBe("sertao");
  });

  it("preserva a elegibilidade estrutural retornada pelo backend", async () => {
    process.env.SITEMAP_BACKEND_SLUGS_ENDPOINT = "https://sitemap.example.test/slugs";
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        slugs: ["vitrine", "sertao", "qa-fluxo-01", "qa_pr66", "nome-do-racha"],
      }),
    }) as unknown as typeof fetch;

    const slugs = await resolveSitemapTenantSlugs("https://api.example.test");
    expect(slugs).toEqual(["sertao", "qa-fluxo-01", "nome-do-racha"]);
  });

  it("não publica fallback quando o backend está indisponível", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: false }) as unknown as typeof fetch;
    process.env.SITEMAP_PUBLIC_TENANT_SLUGS = "grupo-sem-validacao";
    await expect(resolveSitemapTenantSlugs("https://api.example.test")).rejects.toThrow(
      "indisponível"
    );
  });
});
