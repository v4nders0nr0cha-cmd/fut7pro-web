import { normalizeTeamRankingPeriod } from "./public-ranking-period";
import { fetchPublicResource } from "./public-resource";

export async function publicPageSeed(
  slug: string,
  path: string,
  search: Record<string, string | string[] | undefined> = {}
) {
  const prefix = `/api/public/${encodeURIComponent(slug)}`;
  const fallback: Record<string, unknown> = {};
  async function seed(key: string) {
    const data = await fetchPublicResource(key.slice("/api/public/".length));
    if (data !== null) {
      if (key.endsWith("/tenant")) {
        const tenant = data as { slug?: string; name?: string; createdAt?: string };
        fallback[key] = { slug: tenant.slug, name: tenant.name, createdAt: tenant.createdAt };
      } else fallback[key] = data;
    }
    return data;
  }
  const athlete = path.match(/^\/atletas\/([^/]+)(?:\/(historico|conquistas))?$/);
  if (athlete) {
    await seed(`${prefix}/athletes/${athlete[1]}`);
    if (!athlete[2])
      await seed(`${prefix}/athletes/${athlete[1]}/premium-profile?statsPeriod=current`);
  }
  if (path.startsWith("/estatisticas/") || path === "/os-campeoes") {
    const athletes = (await seed(`${prefix}/athletes`)) as { total?: number } | null;
    const scalar = (key: string) =>
      typeof search[key] === "string" ? (search[key] as string) : undefined;
    const yearParam = scalar("year");
    const validYear =
      yearParam &&
      /^\d{4}$/.test(yearParam) &&
      Number(yearParam) >= 1900 &&
      Number(yearParam) <= 2200;
    const year = validYear ? Number(yearParam) : new Date().getFullYear();
    const periodParam = scalar("period")?.toLowerCase();
    const teamPeriod = normalizeTeamRankingPeriod(periodParam);
    const isTeamRanking = path.endsWith("classificacao-dos-times");
    const fixed = [
      "/estatisticas/ranking-geral",
      "/estatisticas/ranking-quadrimestral",
      "/estatisticas/ranking-anual",
    ].includes(path);
    const annual = isTeamRanking
      ? teamPeriod === "temporada"
      : path.endsWith("ranking-anual") ||
        (!fixed &&
          ((validYear && !periodParam) ||
            ["temporada", "anual", "year"].includes(periodParam || "")));
    const all = isTeamRanking
      ? teamPeriod === "todas"
      : !fixed && ["todas", "all"].includes(periodParam || "");
    const quarterPeriod = isTeamRanking ? teamPeriod : periodParam;
    const quarter =
      !fixed && ["q2", "q3"].includes(quarterPeriod || "") ? Number(quarterPeriod!.slice(1)) : 1;
    const position = (
      {
        atacantes: "atacante",
        meias: "meia",
        zagueiros: "zagueiro",
        goleiros: "goleiro",
      } as Record<string, string>
    )[path.split("/").pop() || ""];
    const type = path.endsWith("artilheiros")
      ? "artilheiros"
      : path.endsWith("assistencias")
        ? "assistencias"
        : "geral";
    const ranking = (period: string, q?: number) => {
      const params = new URLSearchParams({ type, period });
      if (period !== "all") params.set("year", String(year));
      if (q) params.set("quarter", String(q));
      if (athletes?.total) params.set("limit", String(athletes.total));
      if (position) params.set("position", position);
      return seed(`${prefix}/player-rankings?${params}`);
    };
    if (path === "/os-campeoes") {
      await Promise.all([
        ranking("year"),
        ...[1, 2, 3].map((q) => ranking("quarter", q)),
        seed(`${prefix}/tenant`),
        seed(`${prefix}/teams`),
        seed(`${prefix}/team-rankings?year=${year}`),
        ...[1, 2, 3].map((q) =>
          seed(`${prefix}/team-rankings?period=quarter&year=${year}&quarter=${q}`)
        ),
      ]);
    } else if (path.endsWith("classificacao-dos-times")) {
      const params = new URLSearchParams({ period: all ? "all" : annual ? "year" : "quarter" });
      if (!all) params.set("year", String(year));
      if (!all && !annual) params.set("quarter", String(quarter));
      await Promise.all([seed(`${prefix}/teams`), seed(`${prefix}/team-rankings?${params}`)]);
    } else
      await ranking(all ? "all" : annual ? "year" : "quarter", all || annual ? undefined : quarter);
  }
  return fallback;
}
