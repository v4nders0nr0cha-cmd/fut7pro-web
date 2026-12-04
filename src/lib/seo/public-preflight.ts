import { getApiBase } from "@/lib/get-api-base";

export async function publicResourceStatus(
  slug: string,
  relativePath: string
): Promise<200 | 404 | 503> {
  if (/^\/(admin|login|entrar|register|esqueci-senha|resetar-senha|confirmar-email|aguardando-aprovacao)(\/|$)/.test(relativePath)) return 200;
  try {
    const athlete = relativePath.match(/^\/atletas\/([^/]+)(?:\/(historico|conquistas))?$/);
    const tournament = relativePath.match(/^\/grandes-torneios\/([^/]+)$/);
    const params = new URLSearchParams();
    if (athlete) params.set("athlete", decodeURIComponent(athlete[1]));
    if (tournament) params.set("tournament", decodeURIComponent(tournament[1]));
    const suffix = params.size ? `?${params}` : "";
    const response = await fetch(`${getApiBase()}/public/${encodeURIComponent(slug)}/seo-resource${suffix}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return 503;
    const data = await response.json();
    return data?.exists === true ? 200 : data?.exists === false ? 404 : 503;
  } catch {
    return 503;
  }
}
