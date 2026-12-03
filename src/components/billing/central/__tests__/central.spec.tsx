import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CentralProvider, useCentral } from "../CentralProvider";
import OverviewPanel from "../OverviewPanel";
import FinancialDialogs from "../FinancialDialogs";
import PaymentsPanel from "../PaymentsPanel";
import BenefitsPanel from "../BenefitsPanel";
import PlansPanel from "../PlansPanel";
import PaymentConfirmationNotice, {
  PAYMENT_CONFIRMATION_MESSAGE,
} from "../PaymentConfirmationNotice";
import useSubscription from "@/hooks/useSubscription";
import BillingAPI from "@/lib/api/billing";
import { centralRequest, historyRequest } from "@/lib/api/subscription-central";
import { OPERATION_CHECK_INTERVAL } from "../usePendingOperationRefresh";
jest.mock("@/hooks/useSubscription");
jest.mock("@/lib/api/subscription-central", () => ({
  centralRequest: jest.fn(),
  historyRequest: jest.fn(),
  reconcileInvoice: jest.fn(),
}));
jest.mock("next-auth/react", () => ({
  useSession: () => ({ data: { user: { email: principalEmail, name: "Admin" } } }),
}));
jest.mock("@/components/ui/feedback/Fut7DialogBase", () => ({
  DialogHelpToggle: () => null,
  __esModule: true,
  default: ({ open, title, children, onClose }: any) =>
    open ? (
      <div role="dialog" aria-label={title}>
        <button onClick={onClose}>Fechar</button>
        {children}
      </div>
    ) : null,
}));
let principalEmail = "admin@fixture.invalid";
let group = "a",
  search = "";
const replace = jest.fn();
jest.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ replace }),
  usePathname: () => "/admin/assinatura",
}));
jest.mock("@/context/RachaContext", () => ({
  useRacha: () => ({ rachaId: group, tenantSlug: group }),
}));
jest.mock("@/lib/api/billing", () => ({
  __esModule: true,
  ...jest.requireActual("@/lib/api/billing"),
  default: {
    validateCoupon: jest.fn(),
    activateSubscription: jest.fn(),
    createPixCharge: jest.fn(),
    applyCouponToSubscription: jest.fn(),
    cancelSubscription: jest.fn(),
    changeSubscriptionPlan: jest.fn(),
    createSubscription: jest.fn(),
    startEnterpriseMonthly: jest.fn(),
  },
}));
const caps = {
  canViewHistory: true,
  canPay: true,
  canUseRecurring: true,
  canUsePix: true,
  canCreateSubscription: false,
  canStartEnterprise: false,
  canChangePlan: true,
  canApplyCoupon: true,
  canCancel: true,
  changePlanRequiresSupport: false,
  operationPending: false,
};
const access = {
  canAccess: false,
  blocked: true,
  source: "SUBSCRIPTION",
  accessStatus: "EXPIRADO",
  effectiveAccessUntil: "2099-01-01T00:00:00Z",
};
let hookError: string | null = null;
let loading = false;
let historyAllowed = true;
function hook() {
  return {
    subscription: loading
      ? null
      : {
          id: `sub-${group}`,
          tenantId: group,
          planKey: "monthly_essential",
          status: "active",
          interval: "month",
          amount: 15000,
          pricingPreview: {
            totalCents: 15000,
            baseAmountCents: 15000,
            discountCents: 0,
            discountPct: 0,
            isFirstPayment: true,
            firstPaymentDiscountApplied: false,
          },
        },
    subscriptionLoading: loading,
    subscriptionResolved: !loading,
    subscriptionError: hookError,
    subscriptionStatus: { access, financialStatus: { code: "PENDENTE", label: "Pendente" } },
    plans: [
      {
        key: "monthly_essential",
        label: "Essencial",
        amount: 150,
        interval: "month",
        features: ["Gestão do grupo"],
      },
    ],
    plansLoading: false,
    plansError: null,
    planMeta: {},
    refreshSubscription: jest.fn(),
    refreshPlans: jest.fn(),
  };
}
it("explica cortesia confirmada e não transforma três PIX expirados em dívida", async () => {
  const officialAccess = {
    ...access,
    canAccess: true,
    blocked: false,
    source: "COMPENSATION",
    compensationActive: true,
    effectiveAccessUntil: "2026-12-15T10:41:18Z",
  };
  (useSubscription as jest.Mock).mockImplementation(() => ({
    ...hook(),
    subscriptionStatus: {
      access: officialAccess,
      financialStatus: { code: "VENCIDO", label: "Pagamento vencido" },
    },
  }));
  (historyRequest as jest.Mock).mockResolvedValue({
    subscription: {
      id: "sub-a",
      tenantId: "a",
      status: "past_due",
      amountCents: 15000,
      createdAt: "2026-01-01",
      periodIsProspective: true,
      currentPeriodEnd: "2027-01-15",
    },
    access: officialAccess,
    activeAccessBenefit: {
      source: "ADMIN_ADJUSTMENT",
      days: 90,
      reasonCategory: "COMMERCIAL_COURTESY",
      customerReason: "Cortesia",
      newAccessUntil: "2026-12-15T10:41:18Z",
    },
    invoices: {
      pending: 0,
      confirmed: 0,
      pixAttempts: 3,
      pixExpired: 3,
      pixCanceled: 0,
      overdueConfirmed: 0,
      attemptsAreNotDebt: true,
      assessmentComplete: true,
    },
  });
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  expect(await screen.findByText("Período gratuito")).toBeInTheDocument();
  expect(screen.getByText(/mais 90 dias grátis de cortesia/)).toBeInTheDocument();
  expect(screen.queryByText(/tentativas PIX registradas/)).not.toBeInTheDocument();
  expect(screen.queryByText(/não comprovam, por si só/)).not.toBeInTheDocument();
  expect(screen.queryByText("Pagamento vencido")).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Regularizar pagamento" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Ver opções de pagamento" })).toBeEnabled();
});

function Harness({ children }: { children: React.ReactNode }) {
  return (
    <CentralProvider>
      {children}
      <DialogMount />
    </CentralProvider>
  );
}
function DialogMount() {
  const c = useCentral();
  return <FinancialDialogs key={c.scope} />;
}
beforeEach(() => {
  principalEmail = "admin@fixture.invalid";
  jest.clearAllMocks();
  group = "a";
  search = "";
  hookError = null;
  loading = false;
  historyAllowed = true;
  (useSubscription as jest.Mock).mockImplementation(hook);
  (centralRequest as jest.Mock).mockImplementation(async () => ({
    tenantId: group,
    subscriptionId: `sub-${group}`,
    capabilities: { ...caps, canViewHistory: historyAllowed },
  }));
  (historyRequest as jest.Mock).mockImplementation(async (id, area) =>
    area === "overview"
      ? {
          subscription: {
            id,
            tenantId: group,
            status: "active",
            amountCents: 15000,
            createdAt: "2026-01-01T00:00:00Z",
          },
          access,
          financialStatus: { label: "Pendente", code: "PENDENTE" },
          invoices: { pending: 1, confirmed: 0 },
          historyAvailable: historyAllowed,
        }
      : {
          items: [],
          page: { limit: 10, hasMore: false, nextCursor: null },
          initialTrial: { evidence: "UNAVAILABLE", originalDays: null },
          currentCouponTerms: null,
        }
  );
});
afterEach(() => jest.useRealTimers());

async function openPendingOperation() {
  jest.useFakeTimers();
  let pending = false;
  (centralRequest as jest.Mock).mockImplementation(async () => ({
    tenantId: group,
    subscriptionId: `sub-${group}`,
    capabilities: {
      ...caps,
      operationPending: pending,
      canUseRecurring: !pending,
      canUsePix: !pending,
    },
  }));
  (BillingAPI.activateSubscription as jest.Mock).mockImplementation(async () => {
    pending = true;
    throw new Error("provider response lost");
  });
  const view = render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  const open = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  await waitFor(() => expect(open).toBeEnabled());
  fireEvent.click(open);
  fireEvent.click(screen.getByRole("button", { name: "Ver formas de pagamento" }));
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Continuar para o Mercado Pago" }));
  await screen.findByText("Estamos conferindo sua assinatura...");
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Verificar novamente" })).toBeEnabled()
  );
  return {
    view,
    complete: () => {
      pending = false;
    },
  };
}

it("aguarda a nova confirmação comercial antes de liberar pagamento", async () => {
  let refreshing = false;
  let finish!: () => void;
  const refreshSubscription = jest.fn(() => {
    refreshing = true;
    return new Promise<void>((resolve) => {
      finish = () => {
        refreshing = false;
        resolve();
      };
    });
  });
  (useSubscription as jest.Mock).mockImplementation(() => ({
    ...hook(),
    subscriptionLoading: refreshing,
    refreshSubscription,
  }));
  const { complete, view } = await openPendingOperation();
  complete();
  await act(async () =>
    fireEvent.click(screen.getByRole("button", { name: "Verificar novamente" }))
  );
  expect(refreshSubscription).toHaveBeenCalledTimes(1);
  expect(screen.getByText("Estamos conferindo sua assinatura...")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Pagar com PIX" })).not.toBeInTheDocument();
  await act(async () => {
    finish();
    view.rerender(
      <Harness>
        <OverviewPanel />
      </Harness>
    );
  });
  await waitFor(() => expect(screen.getByRole("checkbox")).toBeEnabled());
  expect(screen.queryByText("Estamos conferindo sua assinatura...")).not.toBeInTheDocument();
});

it("não força uma modalidade que continua indisponível após a conferência", async () => {
  await openPendingOperation();
  (centralRequest as jest.Mock).mockResolvedValue({
    tenantId: group,
    subscriptionId: `sub-${group}`,
    capabilities: { ...caps, operationPending: false, canUseRecurring: false, canUsePix: true },
  });
  fireEvent.click(screen.getByRole("button", { name: "Verificar novamente" }));
  await waitFor(() => expect(screen.getByRole("button", { name: "Pagar com PIX" })).toBeEnabled());
  expect(screen.queryByRole("button", { name: "Ver formas de pagamento" })).not.toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(BillingAPI.activateSubscription).toHaveBeenCalledTimes(1);
});

it.each(["automatic", "manual"])(
  "conclui operação pendente com modal aberto por conferência %s",
  async (mode) => {
    const { complete } = await openPendingOperation();
    expect(screen.queryByText(/Não foi possível confirmar a operação/)).not.toBeInTheDocument();

    complete();
    await act(async () => {
      if (mode === "automatic") jest.advanceTimersByTime(OPERATION_CHECK_INTERVAL);
      else fireEvent.click(screen.getByRole("button", { name: "Verificar novamente" }));
    });
    await waitFor(() =>
      expect(screen.queryByText("Estamos conferindo sua assinatura...")).not.toBeInTheDocument()
    );
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("checkbox")).toBeEnabled();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.queryByRole("link", { name: "Falar com o suporte" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Voltar às opções de pagamento" }));
    expect(screen.getByRole("button", { name: "Pagar com PIX" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Ver formas de pagamento" })).toBeEnabled();
    const requests = (centralRequest as jest.Mock).mock.calls.length;
    await act(async () => jest.advanceTimersByTime(OPERATION_CHECK_INTERVAL * 3));
    expect(centralRequest).toHaveBeenCalledTimes(requests);
    expect(BillingAPI.activateSubscription).toHaveBeenCalledTimes(1);
    expect(BillingAPI.createPixCharge).not.toHaveBeenCalled();
  }
);

it.each(["close", "tenant"])(
  "serializa conferências lentas e cancela a consulta ao %s",
  async (exit) => {
    const { view } = await openPendingOperation();
    let finish!: (value: unknown) => void;
    let signal!: AbortSignal;
    (centralRequest as jest.Mock).mockImplementation((_path, requestSignal) => {
      signal = requestSignal;
      return new Promise((resolve) => {
        finish = resolve;
      });
    });
    const baseline = (centralRequest as jest.Mock).mock.calls.length;
    await act(async () => jest.advanceTimersByTime(OPERATION_CHECK_INTERVAL));
    fireEvent.click(screen.getByRole("button", { name: "Verificar novamente" }));
    await act(async () => jest.advanceTimersByTime(OPERATION_CHECK_INTERVAL * 10));
    expect(centralRequest).toHaveBeenCalledTimes(baseline + 1);
    const oldSignal = signal;
    const oldFinish = finish;
    if (exit === "close") fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    else {
      group = "b";
      (centralRequest as jest.Mock).mockResolvedValue({
        tenantId: "b",
        subscriptionId: "sub-b",
        capabilities: caps,
      });
      view.rerender(
        <Harness>
          <OverviewPanel />
        </Harness>
      );
    }
    expect(oldSignal.aborted).toBe(true);
    await act(async () =>
      oldFinish({
        tenantId: "a",
        subscriptionId: "sub-a",
        capabilities: { ...caps, operationPending: false },
      })
    );
    const count = (centralRequest as jest.Mock).mock.calls.length;
    await act(async () => jest.advanceTimersByTime(OPERATION_CHECK_INTERVAL * 3));
    expect(centralRequest).toHaveBeenCalledTimes(count);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.queryByText("Estamos conferindo sua assinatura...")).not.toBeInTheDocument();
    expect(BillingAPI.activateSubscription).toHaveBeenCalledTimes(1);
  }
);

it("falha temporária conserva bloqueio e permite nova conferência sem suporte duplicado", async () => {
  const { complete } = await openPendingOperation();
  const original = (centralRequest as jest.Mock).getMockImplementation()!;
  (centralRequest as jest.Mock)
    .mockRejectedValueOnce(new Error("temporary failure"))
    .mockImplementation(original);
  fireEvent.click(screen.getByRole("button", { name: "Verificar novamente" }));
  expect(await screen.findByText(/Não foi possível atualizar a conferência/)).toBeInTheDocument();
  expect(screen.queryByText(/Não foi possível confirmar a operação/)).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Falar com o suporte" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Pagar com PIX" })).not.toBeInTheDocument();
  complete();
  fireEvent.click(screen.getByRole("button", { name: "Verificar novamente" }));
  await waitFor(() =>
    expect(screen.queryByText(/Não foi possível atualizar a conferência/)).not.toBeInTheDocument()
  );
  await waitFor(() => expect(screen.getByRole("checkbox")).toBeEnabled());
});
it("aguarda a assinatura antes de consultar capacidades, evitando cancelar a consulta inicial sem id", async () => {
  loading = true;
  const view = render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  await act(async () => {});
  expect(centralRequest).not.toHaveBeenCalled();
  loading = false;
  view.rerender(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  await waitFor(() => expect(centralRequest).toHaveBeenCalledTimes(1));
  const signal = (centralRequest as jest.Mock).mock.calls[0][1] as AbortSignal;
  expect(signal.aborted).toBe(false);
  const open = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  await waitFor(() => expect(open).toBeEnabled());
});
it.each(["close-before-response", "back-after-error"])(
  "descarta erros da interação encerrada: %s",
  async (flow) => {
    let reject!: (reason: unknown) => void;
    (BillingAPI.activateSubscription as jest.Mock).mockImplementation(
      () =>
        new Promise((_resolve, failure) => {
          reject = failure;
        })
    );
    render(
      <Harness>
        <OverviewPanel />
      </Harness>
    );
    const open = await screen.findByRole("button", { name: "Ver opções de pagamento" });
    await waitFor(() => expect(open).toBeEnabled());
    fireEvent.click(open);
    fireEvent.click(screen.getByRole("button", { name: /Ver formas de pagamento/ }));
    expect(screen.queryByRole("button", { name: "Pagar com PIX" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Continuar para o Mercado Pago" }));
    expect(BillingAPI.activateSubscription).toHaveBeenCalledTimes(1);
    if (flow === "close-before-response") {
      fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
      expect(open).toBeDisabled();
    }
    await act(async () => reject(new Error("provider unavailable")));
    if (flow === "back-after-error") {
      expect(await screen.findByText(/Não foi possível confirmar a operação/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Voltar às opções de pagamento" }));
      expect(screen.queryByText(/Não foi possível confirmar a operação/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /Ver formas de pagamento/ }));
      expect(screen.getByRole("checkbox")).not.toBeChecked();
      fireEvent.click(screen.getByRole("button", { name: "Fechar" }));
    }
    await waitFor(() => expect(open).toBeEnabled());
    expect(screen.queryByText(/Não foi possível confirmar a operação/)).not.toBeInTheDocument();
    fireEvent.click(open);
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/Não foi possível confirmar a operação/)).not.toBeInTheDocument();
    expect(BillingAPI.activateSubscription).toHaveBeenCalledTimes(1);
  }
);
it("atualiza operação desconhecida após falha e aguarda conferência sem nova contratação", async () => {
  let operationPending = false;
  (centralRequest as jest.Mock).mockImplementation(async () => ({
    tenantId: group,
    subscriptionId: `sub-${group}`,
    capabilities: {
      ...caps,
      operationPending,
      canPay: !operationPending,
      canUseRecurring: !operationPending,
      canUsePix: !operationPending,
    },
  }));
  (BillingAPI.activateSubscription as jest.Mock).mockImplementation(async () => {
    operationPending = true;
    throw new Error("provider response lost");
  });
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  const open = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  await waitFor(() => expect(open).toBeEnabled());
  fireEvent.click(open);
  fireEvent.click(screen.getByRole("button", { name: /Ver formas de pagamento/ }));
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Continuar para o Mercado Pago" }));
  expect(await screen.findByText(/Estamos conferindo sua assinatura/)).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Falar com o suporte" })).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: "Continuar para o Mercado Pago" })
  ).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Pagar com PIX" })).not.toBeInTheDocument();
  expect(BillingAPI.activateSubscription).toHaveBeenCalledTimes(1);
});
it("tentativa sem comprovação oferece suporte e não repete contratação bloqueada", async () => {
  (useSubscription as jest.Mock).mockImplementation(() => ({
    ...hook(),
    subscription: { ...hook().subscription, mpPreapprovalId: "previous" },
  }));
  const previous = (historyRequest as jest.Mock).getMockImplementation()!;
  (historyRequest as jest.Mock).mockImplementation((id, area, ...rest) =>
    area === "recurring-status"
      ? Promise.resolve({
          state: "pending",
          canReplacePending: false,
          replacementRequired: true,
          requiresSupport: true,
        })
      : previous(id, area, ...rest)
  );
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  const open = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  await waitFor(() => expect(open).toBeEnabled());
  fireEvent.click(open);
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /Ver formas de pagamento/ })).toBeEnabled()
  );
  fireEvent.click(screen.getByRole("button", { name: /Ver formas de pagamento/ }));
  expect(screen.getByRole("link", { name: "Falar com o suporte" })).toHaveAttribute(
    "href",
    expect.stringContaining("https://wa.me/")
  );
  expect(screen.getByRole("button", { name: "Continuar para o Mercado Pago" })).toBeDisabled();
  expect(BillingAPI.activateSubscription).not.toHaveBeenCalled();
});
it("pagamento localizado oferece suporte sem inadimplência nem nova cobrança", async () => {
  (centralRequest as jest.Mock).mockResolvedValue({
    tenantId: group,
    subscriptionId: `sub-${group}`,
    capabilities: { ...caps, paymentConfirmationPending: true, canPay: true },
  });
  (useSubscription as jest.Mock).mockImplementation(() => ({
    ...hook(),
    subscription: { ...hook().subscription, status: "past_due" },
    subscriptionStatus: {
      access,
      financialStatus: {
        code: "VENCIDO",
        label: "Pagamento vencido",
        message: "Regularize seu pagamento",
      },
    },
  }));
  (historyRequest as jest.Mock).mockResolvedValue({
    subscription: { id: "sub-a", tenantId: "a", status: "past_due", amountCents: 15000 },
    access,
    financialStatus: { code: "VENCIDO", label: "Pagamento vencido" },
  });
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  expect(await screen.findByText(PAYMENT_CONFIRMATION_MESSAGE)).toBeInTheDocument();
  expect(screen.getAllByText("Contrato em conferência").length).toBeGreaterThan(0);
  expect(screen.queryByText("Pagamento vencido", { exact: true })).not.toBeInTheDocument();
  expect(screen.queryByText("Regularize seu pagamento")).not.toBeInTheDocument();
  expect(
    screen.queryByRole("button", { name: /pagamento|Pagar cobrança/i })
  ).not.toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Solicitar conferência ao suporte" })).toHaveAttribute(
    "href",
    expect.stringContaining("https://wa.me/")
  );
  expect(BillingAPI.createPixCharge).not.toHaveBeenCalled();
});
it("orientação compartilhada do pagamento localizado não promete prazo", () => {
  render(<PaymentConfirmationNotice />);
  expect(screen.getByText(PAYMENT_CONFIRMATION_MESSAGE)).toBeInTheDocument();
  expect(screen.getByText(/Se a confirmação continuar pendente/)).toBeInTheDocument();
  expect(screen.queryByText(/minutos|horas|até amanhã/i)).not.toBeInTheDocument();
});
it("não sugere dívida no teste gratuito e remove atalhos redundantes", async () => {
  (useSubscription as jest.Mock).mockImplementation(() => ({
    ...hook(),
    subscriptionStatus: { access, financialStatus: { code: "TESTE", label: "Em teste" } },
  }));
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Configurar pagamento" })).toBeEnabled()
  );
  expect(screen.queryByRole("link", { name: "Consultar benefícios" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Ver planos disponíveis" })).not.toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Consultar cobranças" })).not.toBeInTheDocument();
});
it("mantém o resumo parcial quando a contagem de cobranças não está disponível", async () => {
  (historyRequest as jest.Mock).mockImplementation(async (id: string) => ({
    subscription: { id, tenantId: group, status: "active" },
    access,
    financialStatus: { code: "PENDENTE", label: "Pendente" },
  }));
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  await waitFor(() =>
    expect(screen.getByRole("button", { name: "Ver opções de pagamento" })).toBeEnabled()
  );
  expect(screen.getByText("Confira seus pagamentos")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Regularizar pagamento" })).not.toBeInTheDocument();
});
it("valida cupom inválido sem conceder benefício nem fechar o pagamento", async () => {
  (BillingAPI.validateCoupon as jest.Mock).mockResolvedValue({ valid: false });
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  const payment = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  await waitFor(() => expect(payment).toBeEnabled());
  fireEvent.click(payment);
  fireEvent.click(screen.getByText("Tem um cupom de desconto?"));
  fireEvent.change(screen.getByLabelText("Código do cupom"), { target: { value: "INVALIDO" } });
  fireEvent.click(screen.getByRole("button", { name: "Aplicar cupom" }));
  expect(await screen.findByText(/Este cupom não está disponível/)).toBeInTheDocument();
  expect(BillingAPI.validateCoupon).toHaveBeenCalledWith("INVALIDO", "monthly_essential");
  expect(BillingAPI.applyCouponToSubscription).not.toHaveBeenCalled();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
});
it("bloqueia preços anteriores depois de aplicar cupom e renova o consentimento", async () => {
  (BillingAPI.validateCoupon as jest.Mock).mockResolvedValue({ valid: true, extraTrialDays: 5 });
  (BillingAPI.applyCouponToSubscription as jest.Mock).mockResolvedValue({
    ...hook().subscription,
    couponCode: "VALIDO",
  });
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  const payment = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  await waitFor(() => expect(payment).toBeEnabled());
  fireEvent.click(payment);
  fireEvent.click(screen.getByRole("button", { name: /Ver formas de pagamento/ }));
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(screen.getByRole("button", { name: "Voltar às opções de pagamento" }));
  fireEvent.click(screen.getByText("Tem um cupom de desconto?"));
  fireEvent.change(screen.getByLabelText("Código do cupom"), { target: { value: "VALIDO" } });
  fireEvent.click(screen.getByRole("button", { name: "Aplicar cupom" }));
  expect(await screen.findByText(/Cupom aplicado à assinatura. O resumo/)).toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Pagar com PIX/ })).toBeDisabled();
  expect(screen.getByRole("button", { name: /Ver formas de pagamento/ })).toBeDisabled();
  expect(BillingAPI.applyCouponToSubscription).toHaveBeenCalledWith("sub-a", "VALIDO");
});
it.each(["authorized", "cancelled", "pending"])(
  "usa a periodicidade e o vínculo oficiais no modal (%s)",
  async (preapproval) => {
    (useSubscription as jest.Mock).mockImplementation(() => ({
      ...hook(),
      subscription: {
        ...hook().subscription,
        interval: undefined,
        planKey: "yearly_essential",
        mpPreapprovalId: "fixture-recurring",
      },
      subscriptionStatus: { ...hook().subscriptionStatus, preapproval },
      plans: [{ ...hook().plans[0], key: "yearly_essential", interval: "year" }],
    }));
    const previousHistory = (historyRequest as jest.Mock).getMockImplementation()!;
    (historyRequest as jest.Mock).mockImplementation((id, area, ...rest) =>
      area === "recurring-status"
        ? Promise.resolve({
            state: preapproval,
            overlapRisk: preapproval === "authorized",
            canReplacePending: preapproval === "pending",
            replacementRequired: false,
          })
        : previousHistory(id, area, ...rest)
    );
    render(
      <Harness>
        <OverviewPanel />
      </Harness>
    );
    const payment = await screen.findByRole("button", { name: "Ver opções de pagamento" });
    await waitFor(() => expect(payment).toBeEnabled());
    fireEvent.click(payment);
    expect(screen.getByText(/um ano de cada vez. No ano seguinte/)).toBeVisible();
    if (preapproval === "authorized")
      expect(await screen.findByText(/Você já tem uma assinatura automática/)).toBeVisible();
    else {
      await waitFor(() =>
        expect(screen.getByRole("button", { name: /Pagar com PIX/ })).toBeEnabled()
      );
      expect(screen.queryByText(/Você já tem uma assinatura automática/)).not.toBeInTheDocument();
      expect(screen.queryByText(/Há uma assinatura vinculada/)).not.toBeInTheDocument();
    }
    expect(BillingAPI.activateSubscription).not.toHaveBeenCalled();
    expect(BillingAPI.cancelSubscription).not.toHaveBeenCalled();
  }
);
it("não mostra código PIX quando a cobrança diverge do resumo", async () => {
  (BillingAPI.createPixCharge as jest.Mock).mockResolvedValue({
    invoice: { amount: 9900 },
    pix: { qrCode: "PRIVATE-PRICE-MISMATCH" },
  });
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  const payment = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  await waitFor(() => expect(payment).toBeEnabled());
  fireEvent.click(payment);
  expect(screen.getByRole("dialog").parentElement).toBe(document.body);
  fireEvent.click(screen.getByRole("button", { name: /Pagar com PIX/ }));
  expect(await screen.findByText(/O valor da cobrança PIX difere/)).toBeInTheDocument();
  expect(screen.queryByDisplayValue("PRIVATE-PRICE-MISMATCH")).not.toBeInTheDocument();
  expect(BillingAPI.createPixCharge).toHaveBeenCalledTimes(1);
});
it("não aplica o cupom se o grupo mudar durante sua validação", async () => {
  let finish!: (value: unknown) => void;
  (BillingAPI.validateCoupon as jest.Mock).mockImplementation(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      })
  );
  const view = render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  const payment = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  await waitFor(() => expect(payment).toBeEnabled());
  fireEvent.click(payment);
  fireEvent.click(screen.getByText("Tem um cupom de desconto?"));
  fireEvent.change(screen.getByLabelText("Código do cupom"), { target: { value: "VALIDO" } });
  fireEvent.click(screen.getByRole("button", { name: "Aplicar cupom" }));
  group = "b";
  view.rerender(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  await act(async () => {
    finish({ valid: true });
  });
  expect(BillingAPI.applyCouponToSubscription).not.toHaveBeenCalled();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
it("abre a comparação na periodicidade do plano anual confirmado após carregar", async () => {
  let annual = false;
  (useSubscription as jest.Mock).mockImplementation(() => ({
    ...hook(),
    subscription: annual
      ? { ...hook().subscription, planKey: "yearly_essential", interval: "year" }
      : null,
  }));
  const view = render(
    <Harness>
      <PlansPanel />
    </Harness>
  );
  annual = true;
  view.rerender(
    <Harness>
      <PlansPanel />
    </Harness>
  );
  expect(screen.getByRole("button", { name: "Anual" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "Mensal" }));
  expect(screen.getByRole("button", { name: "Mensal" })).toHaveAttribute("aria-pressed", "true");
  await act(async () => undefined);
});
it("preserva o link de autorização devolvido na contratação Enterprise", async () => {
  (useSubscription as jest.Mock).mockImplementation(() => ({ ...hook(), subscription: null }));
  (centralRequest as jest.Mock).mockResolvedValue({
    tenantId: group,
    subscriptionId: null,
    capabilities: { ...caps, canCreateSubscription: true, canStartEnterprise: true },
  });
  (BillingAPI.startEnterpriseMonthly as jest.Mock).mockResolvedValue({
    preapproval: { url: "https://www.mercadopago.com.br/checkout-demo" },
    pix: { qrCode: "demo" },
    upfrontInvoice: { amount: 15000 },
  });
  function Trigger() {
    const c = useCentral();
    return (
      <button
        disabled={!c.ready}
        onClick={() =>
          c.openDialog("create", {
            key: "monthly_enterprise",
            label: "Enterprise",
            interval: "month",
            amount: 150,
            requiresUpfront: true,
          } as any)
        }
      >
        Contratar demonstração
      </button>
    );
  }
  render(
    <Harness>
      <Trigger />
    </Harness>
  );
  const trigger = screen.getByRole("button", { name: "Contratar demonstração" });
  await waitFor(() => expect(trigger).toBeEnabled());
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole("button", { name: "Confirmar escolha" }));
  const link = await screen.findByRole("link", { name: "Autorizar recorrência no Mercado Pago" });
  expect(link).toHaveAttribute("href", "https://www.mercadopago.com.br/checkout-demo");
  expect(BillingAPI.startEnterpriseMonthly).toHaveBeenCalledTimes(1);
});
it("não autoriza acesso por uma data futura e bloqueia ações durante o carregamento", async () => {
  loading = true;
  const view = render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  expect(screen.getByRole("status", { name: /Consultando informações/ })).toBeInTheDocument();
  expect(
    screen.queryByText("Este grupo ainda não tem uma assinatura registrada.")
  ).not.toBeInTheDocument();
  loading = false;
  view.rerender(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  expect(await screen.findByText("Acesso bloqueado")).toBeInTheDocument();
  expect(screen.queryByText("Ativo", { exact: true })).not.toBeInTheDocument();
});
it("preserva o plano quando a confirmação falha e não permite pagar", async () => {
  hookError = "Falha de status";
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  expect(await screen.findByText("Essencial")).toBeInTheDocument();
  const button = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  expect(button).toBeDisabled();
  fireEvent.click(button);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
it("impede cobrança duplicada e descarta PIX atrasado após A → B → A", async () => {
  let finish!: (value: unknown) => void;
  (BillingAPI.createPixCharge as jest.Mock).mockReturnValue(
    new Promise((resolve) => {
      finish = resolve;
    })
  );
  const view = render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  const button = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  const pix = screen.getByRole("button", { name: "Pagar com PIX" });
  fireEvent.click(pix);
  fireEvent.click(pix);
  expect(BillingAPI.createPixCharge).toHaveBeenCalledTimes(1);
  group = "b";
  view.rerender(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  group = "a";
  view.rerender(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  await act(async () =>
    finish({ pix: { qrCode: "PRIVATE-OLD-PIX" }, invoice: { id: "old", amount: 15000 } })
  );
  expect(screen.queryByDisplayValue("PRIVATE-OLD-PIX")).not.toBeInTheDocument();
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
it("impede uso de PIX com prazo encerrado sem cancelar ou criar outra cobrança", async () => {
  (BillingAPI.createPixCharge as jest.Mock).mockResolvedValue({
    pix: {
      qrCode: "DEMO-EXPIRADO",
      qrCodeBase64: "AA",
      ticketUrl: "https://www.mercadopago.com.br/demo",
      expiresAt: "2000-01-01T12:00:00Z",
    },
    invoice: { amount: 15000 },
  });
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  const payment = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  await waitFor(() => expect(payment).toBeEnabled());
  fireEvent.click(payment);
  fireEvent.click(screen.getByRole("button", { name: "Pagar com PIX" }));
  expect(await screen.findByText(/O prazo informado para este PIX terminou/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Copiar código PIX" })).toBeDisabled();
  expect(screen.getByLabelText("Código PIX copia e cola")).toBeDisabled();
  expect(screen.queryByRole("link", { name: "Abrir pagamento" })).not.toBeInTheDocument();
  expect(screen.queryByAltText("QR Code para pagamento da assinatura")).not.toBeInTheDocument();
  expect(BillingAPI.createPixCharge).toHaveBeenCalledTimes(1);
  expect(BillingAPI.cancelSubscription).not.toHaveBeenCalled();
});
it("não solicita históricos para o Diretor de Futebol", async () => {
  historyAllowed = false;
  render(
    <Harness>
      <BenefitsPanel />
      <PaymentsPanel />
    </Harness>
  );
  expect((await screen.findAllByText(/histórico detalhado está disponível/)).length).toBe(2);
  expect(
    (historyRequest as jest.Mock).mock.calls.some((call) =>
      ["benefits", "invoices"].includes(call[1])
    )
  ).toBe(false);
});
it("mantém desconhecidos os valores antigos e separa devolução parcial do bruto pago", async () => {
  search = "cobranca=invoice-a";
  (historyRequest as jest.Mock).mockImplementation(async (id, area) =>
    area === "overview"
      ? { subscription: { id, tenantId: group }, access }
      : area.startsWith("invoices/")
        ? {
            id: "invoice-a",
            status: "paid",
            type: "RECURRING",
            createdAt: "2026-01-01T00:00:00Z",
            chargedAmountCents: 15000,
            paidAmountCents: 15000,
            refundedAmountCents: 2500,
            confirmedDiscountAmountCents: null,
            currency: "BRL",
            paymentConfirmedAt: "2026-01-01T00:00:00Z",
            commercialSnapshot: null,
            historicalTermsAvailable: false,
          }
        : { items: [], page: { hasMore: false, nextCursor: null, limit: 10 } }
  );
  render(
    <Harness>
      <PaymentsPanel />
    </Harness>
  );
  expect(await screen.findByText("Devolução parcial")).toBeInTheDocument();
  expect(screen.getByText("R$ 25,00")).toBeInTheDocument();
  expect(screen.getAllByText("R$ 150,00")).toHaveLength(2);
  expect(screen.getByText(/Nenhum comprovante foi disponibilizado/)).toBeInTheDocument();
  expect(
    screen.getByText(/condições comerciais originais.*não estão disponíveis/)
  ).toBeInTheDocument();
});
it("não calcula descontos de plano no frontend e respeita capacidades de troca", async () => {
  (centralRequest as jest.Mock).mockImplementation(async () => ({
    tenantId: group,
    subscriptionId: `sub-${group}`,
    capabilities: { ...caps, canChangePlan: false, changePlanRequiresSupport: true },
  }));
  (useSubscription as jest.Mock).mockImplementation(() => ({
    ...hook(),
    plans: [
      { key: "monthly_other", label: "Outro plano", amount: 207, interval: "month", features: [] },
    ],
  }));
  render(
    <Harness>
      <PlansPanel />
    </Harness>
  );
  expect(await screen.findByText("R$ 207,00")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Troca indisponível/ })).toBeDisabled();
});

it("não apresenta cancelamento concluído quando o provedor falha", async () => {
  (BillingAPI.cancelSubscription as jest.Mock).mockRejectedValue(new Error("timeout"));
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  const cancel = await screen.findByRole("button", { name: "Solicitar cancelamento" });
  await waitFor(() => expect(cancel).toBeEnabled());
  fireEvent.click(cancel);
  fireEvent.click(screen.getByRole("button", { name: "Confirmar cancelamento" }));
  expect(await screen.findByText(/Não foi possível confirmar a operação/)).toBeInTheDocument();
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  expect(screen.queryByText(/Cancelamento confirmado/)).not.toBeInTheDocument();
});

it("descarta o diálogo e os dados privados ao mudar a conta no mesmo grupo", async () => {
  const view = render(
    <Harness>
      <OverviewPanel />
      <BenefitsPanel />
    </Harness>
  );
  const button = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  await waitFor(() => expect(button).toBeEnabled());
  fireEvent.click(button);
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  principalEmail = "futebol@fixture.invalid";
  historyAllowed = false;
  view.rerender(
    <Harness>
      <OverviewPanel />
      <BenefitsPanel />
    </Harness>
  );
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(await screen.findByText(/histórico detalhado está disponível/)).toBeInTheDocument();
});

it("distingue falha de consulta de ausência de cobranças e permite tentar novamente", async () => {
  let failed = true;
  (historyRequest as jest.Mock).mockImplementation(async (id, area) => {
    if (area === "overview") return { subscription: { id, tenantId: group }, access };
    if (failed) throw new Error("timeout");
    return { items: [], page: { hasMore: false, nextCursor: null, limit: 10 } };
  });
  render(
    <Harness>
      <PaymentsPanel />
    </Harness>
  );
  expect(
    await screen.findByText(/Não foi possível carregar estas informações/)
  ).toBeInTheDocument();
  expect(screen.queryByText(/Nenhuma cobrança encontrada/)).not.toBeInTheDocument();
  failed = false;
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  expect(await screen.findByText(/Nenhuma cobrança encontrada/)).toBeInTheDocument();
});

it.each(["unknown", "timeout"])(
  "bloqueia decisões sobre recorrência sem confirmação autenticada: %s",
  async (state) => {
    (useSubscription as jest.Mock).mockImplementation(() => ({
      ...hook(),
      subscription: { ...hook().subscription, mpPreapprovalId: "previous" },
    }));
    const previous = (historyRequest as jest.Mock).getMockImplementation()!;
    (historyRequest as jest.Mock).mockImplementation((id, area, ...rest) =>
      area === "recurring-status"
        ? state === "timeout"
          ? Promise.reject(new Error("timeout"))
          : Promise.resolve({ state: "unknown", overlapRisk: null })
        : previous(id, area, ...rest)
    );
    render(
      <Harness>
        <OverviewPanel />
      </Harness>
    );
    const open = await screen.findByRole("button", { name: "Ver opções de pagamento" });
    await waitFor(() => expect(open).toBeEnabled());
    fireEvent.click(open);
    expect(
      await screen.findByText(/Não foi possível conferir sua assinatura automática/)
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Pagar com PIX/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Ver formas de pagamento/ })).toBeDisabled();
    expect(BillingAPI.activateSubscription).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: /Falar com o suporte/ })).not.toBeInTheDocument();
    (BillingAPI.createPixCharge as jest.Mock).mockResolvedValue({
      invoice: { amount: 15000 },
      pix: { qrCode: "SAFE-MANUAL-PIX" },
    });
    fireEvent.click(screen.getByRole("button", { name: /Pagar com PIX/ }));
    expect(await screen.findByDisplayValue("SAFE-MANUAL-PIX")).toBeInTheDocument();
    expect(BillingAPI.createPixCharge).toHaveBeenCalledTimes(1);
  }
);
it("consentimento de substituição é enviado explicitamente; carregamento e erro ficam junto da ação", async () => {
  (useSubscription as jest.Mock).mockImplementation(() => ({
    ...hook(),
    subscription: { ...hook().subscription, mpPreapprovalId: "previous" },
  }));
  const previous = (historyRequest as jest.Mock).getMockImplementation()!;
  (historyRequest as jest.Mock).mockImplementation((id, area, ...rest) =>
    area === "recurring-status"
      ? Promise.resolve({
          state: "pending",
          overlapRisk: false,
          canReplacePending: true,
          replacementRequired: true,
          replacementToken: "fixture-revision",
        })
      : previous(id, area, ...rest)
  );
  let reject!: (reason: unknown) => void;
  (BillingAPI.activateSubscription as jest.Mock).mockImplementation(
    () =>
      new Promise((_resolve, r) => {
        reject = r;
      })
  );
  render(
    <Harness>
      <OverviewPanel />
    </Harness>
  );
  const open = await screen.findByRole("button", { name: "Ver opções de pagamento" });
  await waitFor(() => expect(open).toBeEnabled());
  fireEvent.click(open);
  await waitFor(() =>
    expect(screen.getByRole("button", { name: /Ver formas de pagamento/ })).toBeEnabled()
  );
  fireEvent.click(screen.getByRole("button", { name: /Ver formas de pagamento/ }));
  expect(screen.getByText(/a tentativa anterior não concluída será encerrada/)).toBeInTheDocument();
  const confirm = screen.getByRole("button", { name: "Continuar para o Mercado Pago" });
  expect(confirm).toBeDisabled();
  fireEvent.click(screen.getByRole("checkbox"));
  fireEvent.click(confirm);
  expect(await screen.findByRole("button", { name: /Preparando assinatura/ })).toHaveAttribute(
    "aria-busy",
    "true"
  );
  expect(BillingAPI.activateSubscription).toHaveBeenCalledWith("sub-a", expect.any(String), {
    automatic: true,
    replacementToken: "fixture-revision",
  });
  await act(async () => {
    reject(new Error("Falha de consulta do provedor"));
  });
  const error = await screen.findByText(/Não foi possível confirmar a operação/);
  const button = screen.getByRole("button", { name: "Continuar para o Mercado Pago" });
  expect(error.closest("#central-card-consent")).toBe(button.closest("#central-card-consent"));
  expect(error.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByRole("checkbox")).not.toBeChecked();
});
it.each(["OVERDUE", "CONFIRMATION_PENDING", "CHECK"])(
  "cortesia não esconde situação financeira que exige atenção: %s",
  async (state) => {
    const officialAccess = { ...access, canAccess: true, blocked: false, source: "COMPENSATION" };
    (useSubscription as jest.Mock).mockImplementation(() => ({
      ...hook(),
      subscriptionStatus: { access: officialAccess },
    }));
    (historyRequest as jest.Mock).mockResolvedValue({
      subscription: { id: "sub-a", tenantId: "a", status: "past_due" },
      financialOverview: { state },
      activeAccessBenefit: { days: 90, reasonCategory: "COMMERCIAL_COURTESY" },
      access: officialAccess,
    });
    render(
      <Harness>
        <OverviewPanel />
      </Harness>
    );
    expect(
      await screen.findByText(
        state === "OVERDUE"
          ? "Pagamento vencido"
          : state === "CONFIRMATION_PENDING"
            ? "Pagamento em confirmação"
            : "Confira seus pagamentos"
      )
    ).toBeInTheDocument();
    expect(screen.queryByText("Período gratuito")).not.toBeInTheDocument();
  }
);
