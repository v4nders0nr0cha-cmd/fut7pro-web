import type { NextRequest } from "next/server";
import { POST as archive } from "../archive/route";
import { POST as restore } from "../restore/route";
import { requireUser, proxyBackend, forwardResponse } from "@/app/api/_proxy/helpers";

jest.mock("@/app/api/_proxy/helpers", () => ({
  requireUser: jest.fn(),
  proxyBackend: jest.fn(),
  forwardResponse: jest.fn((status: number) => ({ status })),
  jsonResponse: jest.fn((_body, options) => ({ status: options.status })),
  buildHeaders: jest.fn(() => ({ "x-tenant-slug": "grupo-a" })),
  resolveTenantSlug: jest.fn(() => "grupo-a"),
}));

describe.each([
  ["archive", archive],
  ["restore", restore],
] as const)("params assíncronos de %s", (action, handler) => {
  beforeEach(() => jest.clearAllMocks());
  it("mantém a autenticação", async () => {
    (requireUser as jest.Mock).mockResolvedValue(null);
    const response = await handler({} as NextRequest, {
      params: Promise.resolve({ id: "athlete-a" }),
    });
    expect(response.status).toBe(401);
    expect(proxyBackend).not.toHaveBeenCalled();
  });
  it("aguarda params e mantém o tenant no proxy", async () => {
    (requireUser as jest.Mock).mockResolvedValue({ id: "user-a" });
    (proxyBackend as jest.Mock).mockResolvedValue({ response: { status: 204 }, body: "" });
    await handler({} as NextRequest, { params: Promise.resolve({ id: "athlete-a" }) });
    expect(proxyBackend).toHaveBeenCalledWith(
      expect.stringContaining(`/athlete-a/${action}`),
      expect.objectContaining({ method: "POST", headers: { "x-tenant-slug": "grupo-a" } })
    );
    expect(forwardResponse).toHaveBeenCalledWith(204, "");
  });
});
