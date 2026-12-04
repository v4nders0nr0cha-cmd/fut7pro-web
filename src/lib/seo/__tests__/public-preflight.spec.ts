import { publicResourceStatus } from "../public-preflight";

describe("status antes do streaming público", () => {
  const original = global.fetch;
  afterEach(() => {
    global.fetch = original;
  });
  it("consulta só o recurso e o grupo solicitados, sem credenciais", async () => {
    const fetchMock = jest
      .fn()
      .mockResolvedValue({ ok: true, json: async () => ({ exists: true }) });
    global.fetch = fetchMock;
    expect(await publicResourceStatus("grupo-a", "/atletas/joao/historico")).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining("/public/grupo-a/seo-resource?athlete=joao"),
      expect.objectContaining({ cache: "no-store" })
    );
    expect(fetchMock.mock.calls[0][1].headers).toBeUndefined();
  });
  it("retorna 404 para recurso ausente", async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ exists: false }) });
    expect(await publicResourceStatus("grupo-a", "/atletas/ausente")).toBe(404);
  });
  it("falha transitória não vira 404", async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error("timeout"));
    expect(await publicResourceStatus("grupo-a", "/estatisticas")).toBe(503);
  });
  it("preserva o fluxo de autenticação", async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock;
    expect(await publicResourceStatus("grupo-a", "/entrar")).toBe(200);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
