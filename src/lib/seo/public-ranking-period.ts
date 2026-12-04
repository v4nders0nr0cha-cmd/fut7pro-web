export function normalizeTeamRankingPeriod(value?: string | null) {
  if (!value) return "temporada";
  const lower = value.toLowerCase();
  if (lower === "anual" || lower === "year") return "temporada";
  if (lower === "all" || lower === "historico") return "todas";
  if (["q1", "q2", "q3", "temporada", "todas"].includes(lower)) return lower;
  return "temporada";
}
