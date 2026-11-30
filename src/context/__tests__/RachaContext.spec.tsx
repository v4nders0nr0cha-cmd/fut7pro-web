import { act, renderHook, waitFor } from "@testing-library/react";
import { RachaProvider, useRacha } from "../RachaContext";
import useSubscription from "@/hooks/useSubscription";
import BillingAPI from "@/lib/api/billing";
jest.mock("next/navigation", () => ({ usePathname: () => "/admin/assinatura" }));
jest.mock("@/lib/api/billing", () => ({
  __esModule: true,
  ...jest.requireActual("@/lib/api/billing"),
  default: {
    getPlans: jest.fn(),
    getSubscriptionByTenant: jest.fn(),
    getSubscriptionStatus: jest.fn(),
  },
}));
const api = BillingAPI as jest.Mocked<typeof BillingAPI>;
beforeEach(() => {
  jest.clearAllMocks();
  api.getPlans.mockResolvedValue({ plans: [], meta: null } as any);
  api.getSubscriptionByTenant.mockImplementation(
    async (id) => ({ id: `sub-${id}`, tenantId: id }) as any
  );
  api.getSubscriptionStatus.mockResolvedValue({ active: true } as any);
});
it("aguarda o grupo real, troca o escopo e limpar não restaura o identificador fictício", async () => {
  const { result } = renderHook(
    () => {
      const context = useRacha();
      return { ...context, billing: useSubscription(context.rachaId || undefined) };
    },
    {
      wrapper: ({ children }) => (
        <RachaProvider initialTenantSlug="seu-racha">{children}</RachaProvider>
      ),
    }
  );
  await waitFor(() => expect(result.current.billing.plansLoading).toBe(false));
  expect(result.current.rachaId).toBe("");
  expect(api.getSubscriptionByTenant).not.toHaveBeenCalled();
  act(() => result.current.setRachaId("authenticated-group-a"));
  await waitFor(() =>
    expect(result.current.billing.subscription?.tenantId).toBe("authenticated-group-a")
  );
  act(() => result.current.setTenantSlug("outro-grupo"));
  expect(result.current.rachaId).toBe("");
  expect(result.current.billing.subscription).toBeNull();
  expect(api.getSubscriptionByTenant).toHaveBeenCalledTimes(1);
  act(() => result.current.setRachaId("authenticated-group-b"));
  expect(result.current.billing.subscription).toBeNull();
  await waitFor(() =>
    expect(result.current.billing.subscription?.tenantId).toBe("authenticated-group-b")
  );
  act(() => result.current.clearRachaId());
  expect(result.current.rachaId).toBe("");
  expect(result.current.billing.subscription).toBeNull();
  expect(api.getSubscriptionByTenant.mock.calls.map(([id]) => id)).toEqual([
    "authenticated-group-a",
    "authenticated-group-b",
  ]);
});
