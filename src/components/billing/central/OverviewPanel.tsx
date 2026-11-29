"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ShieldCheck, ShieldAlert, ArrowUpRight } from "lucide-react";
import { useCentral } from "./CentralProvider";
import { Empty, Notice, Pill, Skeleton } from "./Common";
import { date, money, statusLabel } from "./presentation";
import PaymentConfirmationNotice from "./PaymentConfirmationNotice";
import RecordTimeline from "./RecordTimeline";
import { formatBillingPlanLabel } from "@/utils/billing-plan-label";
import s from "./central.module.css";

export default function OverviewPanel() {
  const c = useCentral();
  const params = useSearchParams();
  const [timeline, setTimeline] = useState(false);
  const sub = c.subscription;
  if (c.subscriptionLoading && !sub) return <Skeleton />;
  if (!sub)
    return c.subscriptionError ? (
      <Notice error retry={() => void c.refresh()}>
        {c.subscriptionError}
      </Notice>
    ) : (
      <Empty>
        <p>Este grupo ainda não tem uma assinatura registrada.</p>
        <Link className={s.linkButton} href="/admin/assinatura/planos">
          Conhecer os planos disponíveis <ArrowUpRight size={15} />
        </Link>
      </Empty>
    );
  const overview = c.overview.data;
  const caps = c.capabilities.data?.capabilities;
  const access = c.subscriptionStatus?.access ?? sub.access ?? overview?.access;
  const financial =
    c.subscriptionStatus?.financialStatus ?? sub.financialStatus ?? overview?.financialStatus;
  const allowed = access?.canAccess === true && access.blocked !== true;
  const accessKnown =
    !c.subscriptionError && !c.subscriptionLoading && typeof access?.canAccess === "boolean";
  const plan = c.plans.find((plan) => plan.key === sub.planKey);
  const end = access?.effectiveAccessUntil;
  const benefit = overview?.activeAccessBenefit;
  const free = accessKnown && allowed && Boolean(benefit);
  const assessment = overview?.invoices?.attemptsAreNotDebt === true ? overview.invoices : null;
  const confirmationPending =
    caps?.paymentConfirmationPending === true ||
    overview?.financialOverview?.state === "CONFIRMATION_PENDING" ||
    (assessment?.confirmationPending ?? 0) > 0;
  const summaryState = confirmationPending
    ? "CONFIRMATION_PENDING"
    : (overview?.financialOverview?.state ??
      ((assessment?.overdueConfirmed ?? 0) > 0
        ? "OVERDUE"
        : assessment?.assessmentComplete === false
          ? "CHECK"
          : allowed &&
              (free || access?.source === "TRIAL") &&
              assessment?.assessmentComplete === true
            ? "FREE_PERIOD"
            : financial?.code === "EM_DIA"
              ? "PAID"
              : assessment && assessment.pending === 0
                ? "NO_PAYMENT_DUE"
                : assessment && assessment.pending > 0
                  ? "AWAITING_PAYMENT"
                  : "CHECK"));
  const overdue = summaryState === "OVERDUE";
  const freePeriod = summaryState === "FREE_PERIOD";
  const financialLabel = {
    FREE_PERIOD: "Período gratuito",
    OVERDUE: "Pagamento vencido",
    CONFIRMATION_PENDING: "Pagamento em confirmação",
    PAID: "Em dia",
    AWAITING_PAYMENT: "Aguardando pagamento",
    NO_PAYMENT_DUE: "Sem pagamentos pendentes",
    CHECK: "Confira seus pagamentos",
  }[summaryState];
  const contractLabel = confirmationPending
    ? "Contrato em conferência"
    : statusLabel(overview?.subscription.status || sub.status);

  return (
    <>
      {params.get("retorno") === "pagamento" && (
        <Notice>
          Retorno do checkout recebido. A situação abaixo depende da confirmação do sistema.
        </Notice>
      )}
      {c.subscriptionError && (
        <Notice error retry={() => void c.refresh()}>
          Os dados do plano foram preservados, mas não foi possível confirmar a situação atual. As
          ações financeiras estão bloqueadas.
        </Notice>
      )}
      {c.overview.error && (
        <Notice error retry={c.overview.retry}>
          O resumo do plano continua disponível. Não foi possível consultar as informações
          complementares agora.
        </Notice>
      )}
      {caps?.operationPending && (
        <Notice>
          Existe uma solicitação financeira em conferência. Atualize a assinatura para consultar a
          situação. Uma nova cobrança não será iniciada automaticamente.
        </Notice>
      )}
      {confirmationPending && <PaymentConfirmationNotice />}
      <div className={`${s.grid} ${s.three}`}>
        <section className={`${s.card} ${s.hero}`}>
          <h3>Plano contratado</h3>
          <strong className={s.value}>{plan?.label || formatBillingPlanLabel(sub.planKey)}</strong>
          <p className={s.muted}>
            {money(overview?.subscription.amountCents ?? sub.amount)} /{" "}
            {sub.interval === "year" ? "ano" : "mês"}
          </p>
        </section>
        <section className={s.card}>
          <h3>Seu acesso</h3>
          <Pill tone={!accessKnown ? "neutral" : allowed ? "good" : "danger"}>
            {allowed ? <ShieldCheck size={13} /> : <ShieldAlert size={13} />}{" "}
            {accessKnown
              ? allowed
                ? benefit?.reasonCategory === "COMMERCIAL_COURTESY"
                  ? "Cortesia ativa"
                  : access?.source === "TRIAL"
                    ? "Teste gratuito"
                    : "Acesso liberado"
                : "Acesso bloqueado"
              : c.subscriptionLoading
                ? "Verificando acesso"
                : "Não confirmado"}
          </Pill>
          <strong className={s.value}>
            {end ? date(end) : allowed ? "Acesso autorizado" : "Consulte a situação"}
          </strong>
          <p className={s.muted}>
            {free && benefit
              ? benefit.reasonCategory === "COMMERCIAL_COURTESY"
                ? benefit.days
                  ? `Você ganhou mais ${benefit.days} dias grátis de cortesia do Fut7Pro.`
                  : "Você está usando uma cortesia do Fut7Pro."
                : benefit.source === "GUIDE_REWARD"
                  ? `Você ganhou${benefit.days ? ` mais ${benefit.days} dias grátis` : " esse período gratuito"} por concluir o Guia Interativo.`
                  : benefit.customerReason
              : access?.source === "TRIAL" && allowed
                ? "Aproveite seu período de teste gratuito."
                : "Prazo do seu acesso ao Fut7Pro."}
          </p>
        </section>
        <section className={s.card}>
          <h3>Status financeiro</h3>
          <strong className={s.value}>{financialLabel}</strong>
          <p className={s.muted}>
            {freePeriod
              ? benefit?.reasonCategory === "COMMERCIAL_COURTESY"
                ? "Você não precisa pagar para continuar usando o Fut7Pro durante a cortesia."
                : "Você não precisa pagar para continuar usando o Fut7Pro durante o período gratuito."
              : overdue
                ? "Existe um pagamento vencido. Confira os detalhes em Pagamentos."
                : confirmationPending
                  ? "Seu pagamento foi localizado. Não é necessário pagar novamente."
                  : summaryState === "PAID"
                    ? "Os pagamentos da sua assinatura estão em dia."
                    : summaryState === "AWAITING_PAYMENT"
                      ? "Confira o pagamento em andamento na aba Pagamentos."
                      : summaryState === "CHECK"
                        ? "Atualize a assinatura para conferir a situação dos seus pagamentos."
                        : "Você pode consultar seu histórico na aba Pagamentos."}
          </p>
        </section>
      </div>
      <div className={s.actions}>
        {caps?.canPay && !confirmationPending && (
          <button
            className={s.button}
            type="button"
            disabled={!c.ready || c.busy || (!caps.canUsePix && !caps.canUseRecurring)}
            onClick={() => c.openDialog("payment")}
          >
            {overdue
              ? "Regularizar pagamento"
              : financial?.code === "TESTE"
                ? "Configurar pagamento"
                : "Ver opções de pagamento"}
          </button>
        )}
      </div>
      <div className={s.sectionTitle}>
        <h2>Gestão da assinatura</h2>
      </div>
      <section className={s.card}>
        <dl className={s.details}>
          <div>
            <dt>Situação contratual</dt>
            <dd>{contractLabel}</dd>
          </div>
          <div>
            <dt>Periodicidade</dt>
            <dd>
              {sub.interval === "year"
                ? "Anual"
                : sub.interval === "month"
                  ? "Mensal"
                  : "Não registrada"}
            </dd>
          </div>
          <div>
            <dt>Assinatura registrada em</dt>
            <dd>
              {overview
                ? date(overview.subscription.createdAt)
                : c.overview.error
                  ? "Consulta indisponível"
                  : "Consultando..."}
            </dd>
          </div>
          <div>
            <dt>Teste gratuito até</dt>
            <dd>{date(sub.trialEnd)}</dd>
          </div>
        </dl>
        {caps?.canCancel && (
          <button
            type="button"
            className={s.linkButton}
            disabled={!c.ready || c.busy}
            onClick={() => c.openDialog("cancel")}
          >
            Solicitar cancelamento
          </button>
        )}
        {!caps?.canViewHistory && (
          <p className={s.small}>
            Você está consultando o resumo permitido ao seu acesso administrativo.
          </p>
        )}
      </section>
      {caps?.canViewHistory && (
        <>
          <button
            className={s.linkButton}
            type="button"
            aria-expanded={timeline}
            onClick={() => setTimeline((value) => !value)}
          >
            {timeline ? "Ocultar" : "Consultar"} histórico da assinatura
          </button>
          {timeline && <RecordTimeline key={c.scope} />}
        </>
      )}
    </>
  );
}
