jest.mock("react", () => ({ ...jest.requireActual("react"), cache: (fn: unknown) => fn }));
import { fetchPublicResource } from "../public-resource";
import {
  getVitrineAthletesResponse,
  getVitrinePlayerRankingsResponse,
} from "@/lib/public-vitrine-demo";
import { normalizeTeamRankingPeriod } from "../public-ranking-period";

describe("seed público", () => {
  const original = global.fetch;
  afterEach(() => {
    global.fetch = original;
  });
  it("preserva o resolvedor local da vitrine, sem consultar atletas do backend", async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock;
    expect(await fetchPublicResource("vitrine/athletes")).toEqual(getVitrineAthletesResponse());
    const params = new URLSearchParams("type=artilheiros&period=year&year=2026");
    expect(await fetchPublicResource(`vitrine/player-rankings?${params}`)).toEqual(
      getVitrinePlayerRankingsResponse(params)
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("falha transitória vira ausência de seed, preservando a interface do cliente", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("timeout"));
    expect(await fetchPublicResource("grupo-a/player-rankings")).toBeNull();
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 503 });
    expect(await fetchPublicResource("grupo-a/player-rankings")).toBeNull();
  });
  it.each([
    [null, "temporada"],
    ["historico", "todas"],
    ["all", "todas"],
    ["year", "temporada"],
    ["anual", "temporada"],
    ["invalido", "temporada"],
    ["q2", "q2"],
  ])("normaliza %s em %s para servidor e cliente", (input, expected) => {
    expect(normalizeTeamRankingPeriod(input)).toBe(expected);
  });
});
