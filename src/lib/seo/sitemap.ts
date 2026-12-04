import { resolvePublicTenantSlug } from "@/utils/public-links";

type ChangeFrequency = "always" | "hourly" | "daily" | "weekly" | "monthly" | "yearly" | "never";

type SitemapUrlEntry = {
  loc: string;
  lastmod?: string;
  changefreq?: ChangeFrequency;
  priority?: number;
};

type SitemapIndexEntry = {
  loc: string;
  lastmod?: string;
};

const TENANT_SLUG_REGEX = /^[a-z0-9-]{3,30}$/;
const QA_TENANT_SLUG_PREFIXES = ["qa-", "qa_"];

function trimBaseUrl(baseUrl: string) {
  return baseUrl.trim().replace(/\/+$/, "");
}

function normalizeTenantSlug(input?: string | null) {
  const slug = (input || "").trim().toLowerCase();
  if (!slug) return null;
  if (!TENANT_SLUG_REGEX.test(slug)) return null;
  if (QA_TENANT_SLUG_PREFIXES.some((prefix) => slug.startsWith(prefix))) return null;
  if (resolvePublicTenantSlug(`/${slug}`) !== slug) return null;
  return slug;
}

function normalizePathSegment(input?: string | null) {
  const segment = (input || "").trim();
  if (!segment) return null;
  if (segment.includes("/") || segment.includes("?") || segment.includes("#")) return null;
  return segment;
}

function dedupeSlugs(slugs: string[]) {
  return Array.from(
    new Set(slugs.map(normalizeTenantSlug).filter((slug): slug is string => Boolean(slug)))
  );
}

function extractSlugCandidatesFromArray(payload: unknown): string[] {
  if (Array.isArray(payload)) {
    return payload
      .map((item) => {
        if (typeof item === "string") return item;
        if (
          item &&
          typeof item === "object" &&
          typeof (item as { slug?: unknown }).slug === "string"
        ) {
          return (item as { slug: string }).slug;
        }
        return null;
      })
      .filter((value): value is string => Boolean(value));
  }
  return [];
}

function extractSlugCandidates(payload: unknown): string[] {
  if (!payload || typeof payload !== "object") {
    return extractSlugCandidatesFromArray(payload);
  }

  const data = payload as {
    slugs?: unknown;
    results?: unknown;
  };

  const fromSlugs = extractSlugCandidatesFromArray(data.slugs);
  if (fromSlugs.length > 0) return fromSlugs;

  const fromResults = extractSlugCandidatesFromArray(data.results);
  if (fromResults.length > 0) return fromResults;

  return [];
}

async function fetchTenantSlugsFromBackend(
  apiBase: string
): Promise<{ ok: boolean; slugs: string[] }> {
  const customEndpoint = process.env.SITEMAP_BACKEND_SLUGS_ENDPOINT?.trim();
  const endpoint = customEndpoint || `${trimBaseUrl(apiBase)}/public/sitemap/slugs`;

  try {
    const response = await fetch(endpoint, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return { ok: false, slugs: [] };
    const payload = (await response.json().catch(() => null)) as unknown;
    if (!payload) return { ok: false, slugs: [] };
    if (
      !Array.isArray(payload) &&
      !(
        typeof payload === "object" &&
        (Array.isArray((payload as { results?: unknown }).results) ||
          Array.isArray((payload as { slugs?: unknown }).slugs))
      )
    ) {
      return { ok: false, slugs: [] };
    }
    return { ok: true, slugs: dedupeSlugs(extractSlugCandidates(payload)) };
  } catch {
    return { ok: false, slugs: [] };
  }
}

function escapeXml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function createSitemapUrl(baseUrl: string, slug: string, path = "") {
  const normalizedBase = trimBaseUrl(baseUrl);
  const normalizedPath = path ? path : "";
  return `${normalizedBase}/${encodeURIComponent(slug)}${normalizedPath}`;
}

async function fetchAthletePaths(apiBase: string, slug: string) {
  const url = `${trimBaseUrl(apiBase)}/public/${encodeURIComponent(slug)}/athletes`;
  const paths = new Set<string>();

  try {
    const response = await fetch(url, { cache: "no-store" });
    if (!response.ok) throw new Error("Atletas temporariamente indisponíveis.");

    const payload = (await response.json().catch(() => null)) as {
      results?: Array<{ slug?: string | null }>;
    } | null;
    const athletes = Array.isArray(payload?.results) ? payload.results : [];

    for (const athlete of athletes) {
      const athleteSlug = normalizePathSegment(athlete?.slug);
      if (!athleteSlug) continue;

      const encodedAthleteSlug = encodeURIComponent(athleteSlug);
      paths.add(`/atletas/${encodedAthleteSlug}`);
    }
  } catch (error) {
    throw error;
  }

  return paths;
}

export function resolveAppBaseUrl() {
  const base = process.env.NEXT_PUBLIC_APP_URL || "https://app.fut7pro.com.br";
  return trimBaseUrl(base);
}

export function isValidTenantSlug(slug?: string | null) {
  return normalizeTenantSlug(slug);
}

export async function resolveSitemapTenantSlugs(apiBase: string) {
  const backend = await fetchTenantSlugsFromBackend(apiBase);
  if (!backend.ok) throw new Error("Lista de grupos temporariamente indisponível.");
  return backend.slugs;
}

export async function resolveTenantSitemapEntries(baseUrl: string, apiBase: string, slug: string) {
  const response = await fetch(`${trimBaseUrl(apiBase)}/public/${encodeURIComponent(slug)}/seo`, {
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error("Política pública temporariamente indisponível.");
  const policy = (await response.json()) as {
    slug?: string;
    indexable?: boolean;
    paths?: string[];
  };
  if (
    policy.slug !== slug ||
    typeof policy.indexable !== "boolean" ||
    !Array.isArray(policy.paths)
  ) {
    throw new Error("Política pública inválida.");
  }
  if (!policy.indexable) return [];
  const entries: SitemapUrlEntry[] = policy.paths
    .filter((path) => path === "" || /^\/[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(path))
    .map((path) => ({ loc: createSitemapUrl(baseUrl, slug, path) }));
  if (policy.paths.includes("/atletas")) {
    for (const path of await fetchAthletePaths(apiBase, slug)) {
      entries.push({ loc: createSitemapUrl(baseUrl, slug, path) });
    }
  }
  return Array.from(new Map(entries.map((entry) => [entry.loc, entry])).values());
}

export function renderSitemapIndexXml(entries: SitemapIndexEntry[]) {
  const body = entries
    .map((entry) => {
      const lastmod = entry.lastmod ? `<lastmod>${escapeXml(entry.lastmod)}</lastmod>` : "";
      return `<sitemap><loc>${escapeXml(entry.loc)}</loc>${lastmod}</sitemap>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</sitemapindex>`;
}

export function renderSitemapUrlSetXml(entries: SitemapUrlEntry[]) {
  const body = entries
    .map((entry) => {
      const lastmod = entry.lastmod ? `<lastmod>${escapeXml(entry.lastmod)}</lastmod>` : "";
      const changefreq = entry.changefreq ? `<changefreq>${entry.changefreq}</changefreq>` : "";
      const priority =
        typeof entry.priority === "number"
          ? `<priority>${entry.priority.toFixed(1)}</priority>`
          : "";

      return `<url><loc>${escapeXml(entry.loc)}</loc>${lastmod}${changefreq}${priority}</url>`;
    })
    .join("");

  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`;
}
