import type { DialogHelp } from "@/components/ui/feedback/Fut7DialogBase";

type Context = {
  kind?: string;
  automatic?: boolean;
  pix?: boolean;
  pixExpired?: boolean;
  upfront?: boolean;
  pending?: boolean;
  recurring?: boolean;
  manual?: boolean;
  interval?: string | null;
  freeUntil?: string | null;
};
const Item = ({ title, text }: { title: string; text: string }) => (
  <section>
    <h4>{title}</h4>
    <p>{text}</p>
  </section>
);

export function billingDialogHelp(c: Context): DialogHelp | undefined {
  const renewal =
    c.interval === "month"
      ? "a cada mês"
      : c.interval === "year"
        ? "a cada ano"
        : "a cada renovação do plano";
  const free = Boolean(c.freeUntil && Date.parse(c.freeUntil) > Date.now());
  if (c.kind === "cancel") return undefined; // O escudo vermelho é um alerta, não um ícone de ajuda.
  if (c.kind === "payment" || c.pix) {
    if (c.pix && c.upfront)
      return {
        title: "Sobre o pagamento inicial",
        content: (
          <>
            <Item
              title="Etapa inicial do plano"
              text="Este PIX corresponde à etapa inicial do plano. A assinatura automática é autorizada pelo link indicado nesta tela. Cada etapa tem sua própria confirmação."
            />
            <Item
              title="Segurança"
              text="Um código ou link não confirma o pagamento. Confira os registros da assinatura após concluir cada etapa."
            />
          </>
        ),
      };
    if (c.pending)
      return {
        title: "Sobre a conferência da assinatura",
        content: (
          <Item
            title="Conferência em andamento"
            text="A situação será consultada automaticamente. Você também pode usar Verificar novamente. As opções de pagamento voltam quando a conferência confirma que estão disponíveis."
          />
        ),
      };
    return {
      title: c.pix
        ? "Sobre o pagamento por PIX"
        : c.automatic
          ? "Sobre a assinatura automática"
          : "Entenda as formas de pagamento",
      content: (
        <>
          {((!c.pix && c.recurring) || c.automatic) && (
            <Item
              title="Assinatura automática"
              text={`Você autoriza a cobrança pelo Mercado Pago. As renovações acontecem ${renewal}, conforme as condições confirmadas, sem precisar pagar manualmente a cada renovação.`}
            />
          )}
          {(c.pix || (!c.automatic && c.manual)) && (
            <Item
              title="PIX"
              text={
                c.pixExpired
                  ? "O prazo deste PIX terminou. Consulte a situação da cobrança antes de tentar pagar. Abrir esta ajuda não gera outro código."
                  : `O pagamento é manual, ${renewal}. Você usa o aplicativo do banco e precisa realizar um novo pagamento para renovar o plano.`
              }
            />
          )}
          {free && (
            <Item
              title="Dias gratuitos"
              text="Você pode contratar sem perder os dias de acesso gratuito que ainda possui. Confira no resumo as condições e o início do período pago para a forma escolhida."
            />
          )}
          <Item
            title="Segurança"
            text="Os pagamentos são processados pelo Mercado Pago. Confira o valor e as condições antes de confirmar."
          />
        </>
      ),
    };
  }
  if (c.kind === "coupon")
    return {
      title: "Sobre o cupom",
      content: (
        <Item
          title="Condições do cupom"
          text="A validade e a elegibilidade são conferidas antes da aplicação. Descontos e dias extras, quando previstos no cupom, aparecem após a confirmação do sistema."
        />
      ),
    };
  if (c.kind === "plan")
    return {
      title: "Sobre a alteração de plano",
      content: (
        <Item
          title="Confira sua escolha"
          text="Confira o plano, o valor e a periodicidade antes de confirmar. A disponibilidade da alteração depende da situação da assinatura."
        />
      ),
    };
  if (c.kind === "create")
    return {
      title: "Sobre a contratação",
      content: (
        <Item
          title="Confira as condições"
          text="Confira o plano e a periodicidade e informe o e-mail do responsável pelo pagamento. Cupons e condições disponíveis são validados pelo sistema antes da confirmação."
        />
      ),
    };
  if (c.kind === "contact")
    return {
      title: "Sobre o contato comercial",
      content: (
        <Item
          title="Converse com a equipe"
          text="Use os canais indicados para consultar as condições do plano selecionado. Enviar uma mensagem não confirma uma contratação nem um pagamento."
        />
      ),
    };
  return undefined;
}

export const invoiceDialogHelp: DialogHelp = {
  title: "Sobre os detalhes da cobrança",
  content: (
    <>
      <Item
        title="Situação do pagamento"
        text="Esta tela apresenta os registros da cobrança. A confirmação depende dos dados recebidos e conferidos pelo Fut7Pro. Um código ou link de pagamento não é um comprovante."
      />
      <Item
        title="Histórico"
        text="Valores, descontos e devoluções são apresentados conforme os registros disponíveis. Consultar os detalhes não inicia outro pagamento."
      />
    </>
  ),
};
