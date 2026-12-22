import { cache } from "react";
import { getApiBase } from "@/lib/get-api-base";

export type TenantIndexingPolicy = { slug: string; indexable: boolean; paths: string[] };

export const loadTenantIndexingPolicy = cache(
  async (slug: string): Promise<TenantIndexingPolicy> => {
    const unavailable = { slug, indexable: false, paths: [] };
    if (slug.toLowerCase() === "vitrine") return unavailable;
    try {
      const response = await fetch(`${getApiBase()}/public/${encodeURIComponent(slug)}/seo`, {
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
      });
      if (!response.ok) return unavailable;
      const data = await response.json();
      if (
        data?.slug !== slug ||
        typeof data.indexable !== "boolean" ||
        !Array.isArray(data.paths)
      ) {
        return unavailable;
      }
      return data;
    } catch {
      return unavailable;
    }
  }
);

export function isTenantPathIndexable(policy: TenantIndexingPolicy, path: string): boolean {
  if (!policy.indexable) return false;
  if (path !== `/${policy.slug}` && !path.startsWith(`/${policy.slug}/`)) return false;
  const relative = path.slice(`/${policy.slug}`.length);
  if (/^\/atletas\/[^/]+$/.test(relative)) return policy.paths.includes("/atletas");
  return policy.paths.includes(relative);
}
