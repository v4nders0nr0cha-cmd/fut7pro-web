import { render, screen } from "@testing-library/react";
import { billingDialogHelp, invoiceDialogHelp } from "../dialog-help";
it("distingue o PIX inicial do plano com autorização automática posterior", () => {
  render(<>{billingDialogHelp({ kind: "create", pix: true, upfront: true })?.content}</>);
  expect(screen.getByText(/etapa inicial do plano/)).toBeInTheDocument();
  expect(screen.queryByText(/novo pagamento para renovar/)).not.toBeInTheDocument();
});

it.each(["month", "year"])(
  "explica somente as modalidades disponíveis e o prazo confirmado: %s",
  (interval) => {
    const view = render(
      <>
        {billingDialogHelp({ kind: "payment", recurring: true, manual: false, interval })?.content}
      </>
    );
    expect(screen.getByRole("heading", { name: "Assinatura automática" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "PIX" })).not.toBeInTheDocument();
    expect(screen.queryByText("Dias gratuitos")).not.toBeInTheDocument();
    view.rerender(
      <>
        {
          billingDialogHelp({
            kind: "payment",
            manual: true,
            interval,
            freeUntil: "2099-01-01T12:00:00Z",
          })?.content
        }
      </>
    );
    expect(screen.getByText("Dias gratuitos")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "PIX" })).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Assinatura automática" })
    ).not.toBeInTheDocument();
  }
);
it.each([undefined, "invalid", "2000-01-01T00:00:00Z"])(
  "não anuncia dias gratuitos sem prazo vigente: %s",
  (freeUntil) => {
    render(<>{billingDialogHelp({ kind: "payment", recurring: true, freeUntil })?.content}</>);
    expect(screen.queryByText("Dias gratuitos")).not.toBeInTheDocument();
  }
);
it("a confirmação automática não apresenta PIX e a conferência não presume pagamento", () => {
  const view = render(
    <>{billingDialogHelp({ kind: "payment", automatic: true, manual: true })?.content}</>
  );
  expect(screen.queryByRole("heading", { name: "PIX" })).not.toBeInTheDocument();
  view.rerender(<>{billingDialogHelp({ kind: "payment", pending: true })?.content}</>);
  expect(screen.getByText(/consultada automaticamente/)).toBeInTheDocument();
  expect(screen.queryByText("Assinatura automática")).not.toBeInTheDocument();
});
it.each(["plan", "create", "coupon", "contact"])("apresenta ajuda específica em %s", (kind) => {
  const help = billingDialogHelp({ kind })!;
  render(<>{help.content}</>);
  expect(help.title).toBeTruthy();
  expect(screen.queryByText("Dias gratuitos")).not.toBeInTheDocument();
  expect(screen.queryByText(/R\$/)).not.toBeInTheDocument();
});
it("preserva o alerta de cancelamento e explica PIX expirado e detalhes sem iniciar pagamentos", () => {
  expect(billingDialogHelp({ kind: "cancel" })).toBeUndefined();
  const view = render(
    <>{billingDialogHelp({ kind: "payment", pix: true, pixExpired: true })?.content}</>
  );
  expect(screen.getByText(/O prazo deste PIX terminou/)).toBeInTheDocument();
  view.rerender(<>{invoiceDialogHelp.content}</>);
  expect(
    screen.getByText(/Um código ou link de pagamento não é um comprovante/)
  ).toBeInTheDocument();
});
