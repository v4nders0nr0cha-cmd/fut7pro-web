import { fireEvent, render, screen } from "@testing-library/react";
import PaymentOptions from "../PaymentOptions";
import Fut7DialogBase from "@/components/ui/feedback/Fut7DialogBase";
import { billingDialogHelp } from "../dialog-help";
import { paymentActionLabel } from "../payment-presentation";

const props = () => ({
  label: "Essencial",
  interval: "month" as const,
  pricing: {
    totalCents: 12000,
    baseAmountCents: 15000,
    recurringAmountCents: 15000,
    discountCents: 3000,
    discountPct: 20,
    isFirstPayment: true,
    firstPaymentDiscountApplied: true,
  },
  enabled: true,
  recurring: true,
  pix: true,
  canApplyCoupon: true,
  cardSelected: false,
  selectCard: jest.fn(),
  accepted: false,
  accept: jest.fn(),
  payCard: jest.fn(),
  payPix: jest.fn(),
  coupon: "",
  setCoupon: jest.fn(),
  applyCoupon: jest.fn(),
  couponMessage: null,
  quotePending: false,
  retry: jest.fn(),
});

it.each([
  ["TESTE", 0, "Configurar pagamento"],
  ["VENCIDO", 0, "Regularizar pagamento"],
  ["PENDENTE", 1, "Pagar cobrança"],
  ["PENDENTE", 0, "Opções de pagamento"],
  ["EM_DIA", 0, "Opções de pagamento"],
  [undefined, 0, "Opções de pagamento"],
] as const)("usa o estado financeiro oficial %s", (code, count, label) => {
  expect(paymentActionLabel(code, count)).toBe(label);
});
it("mostra as duas modalidades sem pedir consentimento antes da escolha", () => {
  const p = props();
  render(<PaymentOptions {...p} />);
  expect(
    screen.getByRole("region", { name: "Mercado Pago - assinatura automática" })
  ).toBeInTheDocument();
  expect(
    screen.getByText(/O Mercado Pago mostrará as opções disponíveis para sua assinatura/)
  ).toBeInTheDocument();
  expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Ver formas de pagamento" })).toHaveAttribute(
    "aria-expanded",
    "false"
  );
  expect(screen.getAllByText(/120,00/)).toHaveLength(2);
  expect(screen.getByText(/Depois:.*150,00/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: /Ver formas de pagamento/ }));
  expect(p.selectCard).toHaveBeenCalledTimes(1);
  expect(p.payCard).not.toHaveBeenCalled();
});
it("usa a imagem fornecida sem substituir o QR Code do PIX", () => {
  render(<PaymentOptions {...props()} />);
  const mercadoPago = screen.getByRole("region", { name: "Mercado Pago - assinatura automática" });
  const logo = mercadoPago.querySelector("img");
  expect(logo).toHaveAttribute("src", "/images/payments/mercado-pago-logo.png");
  expect(logo).toHaveAttribute("width", "32");
  expect(logo).toHaveAttribute("height", "24");
  expect(logo).toHaveAttribute("alt", "");
  expect(
    screen.getByRole("region", { name: "PIX - pagamento manual" }).querySelector("svg")
  ).toBeInTheDocument();
});
it.each([
  ["month", "um mês de cada vez. No mês seguinte", "a cada mês"],
  ["year", "um ano de cada vez. No ano seguinte", "a cada ano"],
  ["quarter", "um período de cada vez. Para renovar", "a cada renovação do plano"],
  [undefined, "um período de cada vez. Para renovar", "a cada renovação do plano"],
] as const)(
  "explica o PIX conforme a periodicidade oficial %s",
  (interval, description, renewal) => {
    render(
      <Fut7DialogBase
        open
        title="Pagamento"
        onClose={jest.fn()}
        help={billingDialogHelp({ kind: "payment", recurring: true, manual: true, interval })}
      >
        <PaymentOptions {...props()} interval={interval} />
      </Fut7DialogBase>
    );
    expect(screen.getByText(new RegExp(description))).toBeInTheDocument();
    const lower = screen.getByRole("button", { name: "Qual a diferença entre as opções?" });
    const upper = screen.getByRole("button", { name: "Ajuda: Entenda as formas de pagamento" });
    expect(lower).toHaveAttribute("aria-controls", upper.getAttribute("aria-controls"));
    expect(lower).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(lower);
    expect(upper).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByRole("region", { name: "Entenda as formas de pagamento" })
    ).toHaveTextContent(renewal);
    expect(screen.getByRole("button", { name: "Pagar com PIX" })).toBeEnabled();
    fireEvent.click(upper);
    expect(lower).toHaveAttribute("aria-expanded", "false");
    expect(
      screen.queryByRole("region", { name: "Entenda as formas de pagamento" })
    ).not.toBeInTheDocument();
  }
);
it.each([["authorized", "Você já tem uma assinatura automática autorizada."]] as const)(
  "avisa sobre vínculo existente %s junto à ação PIX",
  (recurringStatus, message) => {
    const p = props();
    render(<PaymentOptions {...p} existingRecurring recurringStatus={recurringStatus} />);
    expect(screen.getByText(new RegExp(message))).toBeVisible();
    expect(screen.getByRole("button", { name: "Pagar com PIX" })).toHaveAccessibleDescription(
      "Você já tem uma assinatura automática autorizada. Pagar com PIX não cancela essa assinatura."
    );
    fireEvent.click(screen.getByRole("button", { name: "Pagar com PIX" }));
    expect(p.payPix).toHaveBeenCalledTimes(1);
    expect(p.payCard).not.toHaveBeenCalled();
  }
);
it.each(["pending", "cancelled", "canceled", "paused", undefined])(
  "não anuncia assinatura %s como automática ativa",
  (recurringStatus) => {
    render(<PaymentOptions {...props()} existingRecurring recurringStatus={recurringStatus} />);
    expect(screen.queryByText(/Você já tem uma assinatura automática/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Há uma assinatura vinculada/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pagar com PIX" })).not.toHaveAttribute(
      "aria-describedby"
    );
  }
);
it("não mostra aviso de outra assinatura quando não há vínculo", () => {
  render(<PaymentOptions {...props()} recurringStatus="authorized" />);
  expect(screen.queryByText(/Você já tem uma assinatura automática/)).not.toBeInTheDocument();
});
it("PIX não exige consentimento de recorrência", () => {
  const p = props();
  render(<PaymentOptions {...p} />);
  fireEvent.click(screen.getByRole("button", { name: /Pagar com PIX/ }));
  expect(p.payPix).toHaveBeenCalledTimes(1);
  expect(p.payCard).not.toHaveBeenCalled();
});
it("exige autorização depois da opção Mercado Pago e informa a confirmação final", () => {
  const p = { ...props(), cardSelected: true };
  const view = render(<PaymentOptions {...p} />);
  expect(screen.getByText(/conferir o meio de pagamento, o valor/)).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Pagar com PIX" })).not.toBeInTheDocument();
  expect(screen.getByRole("checkbox")).toHaveFocus();
  expect(screen.queryByRole("button", { name: "Ver formas de pagamento" })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Continuar para o Mercado Pago" })).toBeDisabled();
  view.rerender(<PaymentOptions {...p} accepted />);
  fireEvent.click(screen.getByRole("button", { name: "Continuar para o Mercado Pago" }));
  expect(p.payCard).toHaveBeenCalledTimes(1);
});
it("bloqueia os dois meios durante atualização após cupom", () => {
  render(<PaymentOptions {...props()} quotePending cardSelected accepted />);
  expect(screen.queryByRole("button", { name: /Pagar com PIX/ })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Continuar para o Mercado Pago" })).toBeDisabled();
});
it("não inventa preços quando o resumo financeiro está indisponível", () => {
  render(<PaymentOptions {...props()} pricing={undefined} />);
  expect(screen.getAllByText("Consultando valor")).toHaveLength(2);
  expect(screen.getByRole("button", { name: /Pagar com PIX/ })).toBeDisabled();
});
it("oferece o cupom somente com permissão", () => {
  const p = props();
  const view = render(<PaymentOptions {...p} />);
  expect(screen.getByText("Tem um cupom de desconto?")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Aplicar cupom", hidden: true })).toBeDisabled();
  view.rerender(<PaymentOptions {...p} canApplyCoupon={false} />);
  expect(screen.queryByText("Tem um cupom de desconto?")).not.toBeInTheDocument();
});
it("mostra somente as modalidades permitidas e distingue condição recorrente", () => {
  const p = props();
  render(
    <PaymentOptions
      {...p}
      recurring={false}
      pricing={{ ...p.pricing, firstPaymentDiscountApplied: false, recurringDiscountApplied: true }}
    />
  );
  expect(screen.queryByRole("button", { name: /Ver formas de pagamento/ })).not.toBeInTheDocument();
  expect(screen.getByRole("button", { name: /Pagar com PIX/ })).toBeEnabled();
});
it("explica a condição recorrente na assinatura automática e no PIX sem prometer nova promoção", () => {
  const p = props();
  render(
    <PaymentOptions
      {...p}
      pricing={{ ...p.pricing, firstPaymentDiscountApplied: false, recurringDiscountApplied: true }}
      couponCode="CREATOR"
      trialEnd="2027-01-15T12:00:00Z"
    />
  );
  expect(screen.getAllByText("Condição recorrente considerada neste valor.")).toHaveLength(2);
  expect(screen.getByText(/Seu acesso gratuito está garantido até/)).toBeInTheDocument();
  expect(screen.getByText("CREATOR")).toBeInTheDocument();
  expect(screen.queryByText(/Desconto somente nesta cobrança/)).not.toBeInTheDocument();
});

it.each([false, true])(
  "falha de recorrência não bloqueia PIX; suporte prevalece sobre nova tentativa %s",
  (requiresSupport) => {
    const p = props();
    render(
      <PaymentOptions
        {...p}
        recurringUnknown
        retryRecurring={jest.fn()}
        requiresSupport={requiresSupport}
      />
    );
    expect(screen.getByRole("button", { name: "Pagar com PIX" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Ver formas de pagamento" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Tentar novamente" }) !== null).toBe(
      !requiresSupport
    );
    expect(screen.queryByText(/Falar com o suporte/) !== null).toBe(requiresSupport);
  }
);
it("operação financeira pendente impede as duas modalidades sem avisos contraditórios", () => {
  render(<PaymentOptions {...props()} operationPending recurringUnknown requiresSupport />);
  expect(screen.getByRole("button", { name: "Pagar com PIX" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Ver formas de pagamento" })).toBeDisabled();
  expect(screen.getByText(/Estamos conferindo sua assinatura/)).toBeInTheDocument();
  expect(screen.queryByText(/Falar com o suporte/)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Tentar novamente" })).not.toBeInTheDocument();
});
it("promete a primeira data apenas com agendamento conferido no provedor", () => {
  const p = {
    ...props(),
    cardSelected: true,
    freeAccess: true,
    protectedUntil: "2098-12-15T10:41:18.001Z",
  };
  const view = render(<PaymentOptions {...p} />);
  expect(screen.queryByText(/primeira cobrança está/)).not.toBeInTheDocument();
  view.rerender(<PaymentOptions {...p} scheduledStartDate="2098-12-15T10:41:18.000Z" />);
  expect(screen.getByText(/contratar agora sem perder seus dias grátis/)).toBeInTheDocument();
  expect(screen.getByText(/primeira cobrança está/)).toHaveTextContent(/15/);
  expect(screen.getAllByRole("checkbox")).toHaveLength(1);
});
