import { cache } from "react";
import { getApiBase } from "@/lib/get-api-base";
import {
  isPublicVitrineSlug,
  getVitrineTenantResponse,
  getVitrineAthletesResponse,
  getVitrineAthleteResponse,
  getVitrineTeamsResponse,
  getVitrinePlayerRankingsResponse,
  getVitrineTeamRankingsResponse,
} from "@/lib/public-vitrine-demo";

export const fetchPublicResource = cache(async (path: string): Promise<unknown | null> => {
  const url = new URL(path, "https://public.invalid/");
  const [slug, resource, resourceSlug] = url.pathname.split("/").filter(Boolean);
  if (isPublicVitrineSlug(slug)) {
    if (resource === "tenant") return getVitrineTenantResponse();
    if (resource === "athletes" && !resourceSlug) return getVitrineAthletesResponse();
    if (resource === "athletes" && resourceSlug && !url.pathname.endsWith("/premium-profile")) {
      return getVitrineAthleteResponse(decodeURIComponent(resourceSlug));
    }
    if (resource === "teams") return getVitrineTeamsResponse();
    if (resource === "player-rankings") return getVitrinePlayerRankingsResponse(url.searchParams);
    if (resource === "team-rankings") return getVitrineTeamRankingsResponse(url.searchParams);
  }
  try {
    const response = await fetch(`${getApiBase()}/public/${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    // O cliente mantém seu estado de erro e a possibilidade de consultar novamente.
    return null;
  }
});
