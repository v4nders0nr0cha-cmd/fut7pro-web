/** @jest-environment node */
import {
  ensureScopedSubscription,
  loadScopedSubscription,
  resolveScopedTenant,
  scopeErrorResponse,
} from "../subscription/_scope";

import { forwardResponse, proxyBackend, resolveTenantSlug } from "@/app/api/_proxy/helpers";

jest.mock("@/server/auth/admin-options", () => ({ authOptions: {} }));
jest.mock("@/server/auth/superadmin-options", () => ({ superAdminAuthOptions: {} }));
jest.mock("@/lib/get-api-base", () => ({ getApiBase: () => "http://fixture.invalid" }));
jest.mock("@/app/api/_proxy/helpers", () => ({
  ...jest.requireActual("@/app/api/_proxy/helpers"),
  proxyBackend: jest.fn(),
  resolveTenantSlug: jest.fn(),
}));

const actor = {
  id: "admin-a",
  accessToken: "fixture-a",
  tenantSlug: "group-a",
};
const proxy = jest.mocked(proxyBackend);

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(resolveTenantSlug).mockImplementation((user) => user.tenantSlug ?? null);
  proxy.mockImplementation(async (url, options) => {
    const slug = new Headers(options?.headers).get("x-tenant-slug");
    const body = url.endsWith("/admin/access")
      ? { tenant: { id: slug } }
      : { id: `subscription-${slug}` };
    return { response: new Response(null, { status: 200 }), body };
  });
});

it("consolida os dois preflights de três consultas concorrentes da mesma sessão", async () => {
  const current = await Promise.all([
    ensureScopedSubscription(actor, "subscription-group-a", true),
    ensureScopedSubscription(actor, "subscription-group-a", true),
    ensureScopedSubscription(actor, "subscription-other", true),
  ]);

  expect(current).toEqual([
    { tenantSlug: "group-a" },
    { tenantSlug: "group-a" },
    { error: expect.any(String), status: 403 },
  ]);
  expect(proxy).toHaveBeenCalledTimes(2);
  await ensureScopedSubscription(actor, "subscription-group-a", true);
  expect(proxy).toHaveBeenCalledTimes(4);
});

it("isola administradores, grupos e tokens de uma mesma conta", async () => {
  await Promise.all([
    ensureScopedSubscription(actor, "subscription-group-a", true),
    ensureScopedSubscription({ ...actor, id: "admin-b" }, "subscription-group-a", true),
    ensureScopedSubscription(
      { ...actor, accessToken: "fixture-renewed" },
      "subscription-group-a",
      true
    ),
    ensureScopedSubscription({ ...actor, tenantSlug: "group-b" }, "subscription-group-b", true),
  ]);
  expect(proxy).toHaveBeenCalledTimes(8);
});

it("mantém as consultas de dados financeiros independentes e sem cache", async () => {
  const scope = await resolveScopedTenant(actor);
  if ("error" in scope) throw new Error(scope.error);
  await Promise.all([loadScopedSubscription(actor, scope), loadScopedSubscription(actor, scope)]);
  expect(proxy).toHaveBeenCalledTimes(3);
});

it("devolve Retry-After do preflight e da resposta final, e libera nova consulta após a falha", async () => {
  const response = new Response(null, { status: 429, headers: { "Retry-After": "15" } });
  proxy.mockResolvedValueOnce({ response, body: null });
  const result = await resolveScopedTenant(actor);
  if (!("error" in result)) throw new Error("Esperava o bloqueio de escopo");
  expect(scopeErrorResponse(result).headers.get("Retry-After")).toBe("15");
  expect(forwardResponse(429, {}, response).headers.get("Retry-After")).toBe("15");
  await expect(resolveScopedTenant(actor)).resolves.toEqual({
    tenantId: "group-a",
    tenantSlug: "group-a",
  });
});
