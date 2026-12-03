"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useSession } from "next-auth/react";
import Image from "next/image";
import { Copy, Check } from "lucide-react";
import Fut7DialogBase from "@/components/ui/feedback/Fut7DialogBase";
import BillingAPI, { BillingApiError, type ChargePricing } from "@/lib/api/billing";
import {
  buildFut7ProOfficialWhatsAppUrl,
  FUT7PRO_OFFICIAL_COMMERCIAL_EMAIL,
} from "@/config/fut7pro-contact";
import { useCentral } from "./CentralProvider";
import { money, dateTime, isPixExpired } from "./presentation";
import { Notice } from "./Common";
import useCentralResource from "./useCentralResource";
import { historyRequest, type RecurringSnapshot } from "@/lib/api/subscription-central";
import PaymentOptions from "./PaymentOptions";
import { billingDialogHelp } from "./dialog-help";
import usePendingOperationRefresh from "./usePendingOperationRefresh";
import { formatBillingPlanLabel } from "@/utils/billing-plan-label";
import s from "./central.module.css";

export function paymentHref(value?: string | null) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      ["mercadopago.com.br", "mercadopago.com", "mpago.la"].some(
        (host) => url.hostname === host || url.hostname.endsWith(`.${host}`)
      )
      ? url.href
      : null;
  } catch {
    return null;
  }
}
type PixView = {
  code?: string;
  image?: string;
  url?: string;
  expiresAt?: string | null;
  amount: number;
  pricing?: ChargePricing;
  recurringUrl?: string;
};

export default function FinancialDialogs() {
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  useEffect(() => setPortalTarget(document.body), []);
  const c = useCentral();
  const caps = c.capabilities.data?.capabilities;
  const { data: session } = useSession();
  const [accepted, setAccepted] = useState(false);
  const [cardSelected, setCardSelected] = useState(false);
  const [appliedCode, setAppliedCode] = useState<string | null>(null);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  useEffect(() => {
    setAccepted(false);
  }, [
    c.subscription?.pricingPreview?.totalCents,
    c.subscription?.pricingPreview?.recurringAmountCents,
    c.subscription?.planKey,
    c.subscription?.interval,
  ]);
  useEffect(() => {
    if (c.ready && appliedCode && c.subscription?.couponCode === appliedCode) setAppliedCode(null);
  }, [c.ready, c.subscription?.couponCode, appliedCode]);
  const [coupon, setCoupon] = useState("");
  const [email, setEmail] = useState(session?.user?.email || "");
  const [pix, setPix] = useState<PixView | null>(null);
  const [copied, setCopied] = useState(false);
  const [expiryTick, setExpiryTick] = useState(0);
  useEffect(() => {
    const deadline = Date.parse(pix?.expiresAt || "");
    if (!Number.isFinite(deadline) || deadline <= Date.now()) return;
    const timer = setTimeout(
      () => setExpiryTick((n) => n + 1),
      Math.min(deadline - Date.now() + 25, 2147483647)
    );
    return () => clearTimeout(timer);
  }, [pix?.expiresAt, expiryTick]);
  const pixExpired = isPixExpired(pix?.expiresAt);
  useEffect(() => {
    setAccepted(false);
    setCardSelected(false);
    setAppliedCode(null);
    setCouponMessage(null);
    setCoupon("");
    setPix(null);
    setCopied(false);
  }, [c.dialog?.type]);
  const dialog = c.dialog;
  const plan = dialog?.plan;
  const pricing = c.subscription?.pricingPreview;
  const hasRecurring = Boolean(c.subscription?.mpPreapprovalId || caps?.hasRecurringLink);
  const recurringQuery = useCentralResource(
    dialog?.type === "payment" && c.subscription?.id && hasRecurring
      ? `${c.scope}:recurring:${c.subscription.id}`
      : null,
    (signal) =>
      historyRequest<RecurringSnapshot>(c.subscription!.id, "recurring-status", {}, signal),
    c.revision
  );
  const operationRefresh = usePendingOperationRefresh({
    scope:
      dialog?.type === "payment" && c.subscription?.id ? `${c.scope}:${c.subscription.id}` : null,
    pending: caps?.operationPending === true,
    loading: c.busy || c.capabilities.loading || c.subscriptionLoading,
    ready: c.ready,
    revalidate: c.capabilities.revalidate,
    completed: async () => {
      c.clearInteraction();
      setAccepted(false);
      setLastPaymentAction(null);
      await c.refresh();
    },
  });
  const operationPending = operationRefresh.pending;
  const remoteRecurring = hasRecurring
    ? recurringQuery.data
    : {
        state: "none" as const,
        canReplacePending: false,
        replacementRequired: false,
        protectedUntil: undefined,
        replacementToken: undefined,
        requiresSupport: false,
        scheduledStartDate: undefined,
      };
  const recurringUnknown =
    hasRecurring &&
    (recurringQuery.loading ||
      Boolean(recurringQuery.error) ||
      !remoteRecurring ||
      remoteRecurring.state === "unknown");
  // Não apresentar uma restrição antiga como diagnóstico atual durante uma nova consulta.
  const requiresSupport = Boolean(
    !operationPending &&
      !recurringQuery.loading &&
      !recurringQuery.error &&
      (remoteRecurring?.requiresSupport ||
        (remoteRecurring?.replacementRequired &&
          (!remoteRecurring.canReplacePending || !remoteRecurring.replacementToken)))
  );
  const officialAccess =
    c.subscriptionStatus?.access ?? c.subscription?.access ?? c.overview.data?.access;
  const freeUntil =
    officialAccess?.canAccess &&
    (officialAccess.source === "TRIAL" || officialAccess.compensationActive)
      ? officialAccess.effectiveAccessUntil
      : undefined;
  const [paymentAction, setPaymentAction] = useState<"recurring" | "pix" | "coupon" | null>(null);
  const [lastPaymentAction, setLastPaymentAction] = useState<"recurring" | "pix" | "coupon" | null>(
    null
  );
  useEffect(() => {
    setAccepted(false);
  }, [
    remoteRecurring?.state,
    remoteRecurring?.replacementRequired,
    remoteRecurring?.replacementToken,
  ]);
  const enabled = c.ready && !c.busy && !operationPending;

  const label =
    dialog?.type === "payment"
      ? pix
        ? "PIX da assinatura"
        : cardSelected
          ? "Confirme sua assinatura automática"
          : "Escolha como deseja pagar"
      : dialog?.type === "cancel"
        ? "Cancelar assinatura"
        : dialog?.type === "coupon"
          ? "Aplicar cupom"
          : dialog?.type === "contact"
            ? "Converse com o Fut7Pro"
            : dialog?.type === "create"
              ? "Escolher plano"
              : "Alterar plano";
  async function recurring() {
    if (
      !enabled ||
      recurringUnknown ||
      appliedCode ||
      !pricing ||
      !caps?.canUseRecurring ||
      !cardSelected ||
      !accepted ||
      requiresSupport ||
      !c.subscription
    )
      return;
    setPaymentAction("recurring");
    setLastPaymentAction("recurring");
    const result = await c.runAction(async () => {
      const reply = await BillingAPI.activateSubscription(
        c.subscription!.id,
        `${window.location.origin}/admin/assinatura?retorno=pagamento`,
        {
          automatic: true,
          ...(remoteRecurring?.replacementToken
            ? { replacementToken: remoteRecurring.replacementToken }
            : {}),
        }
      );

      if (
        !reply.pricing ||
        reply.pricing.totalCents !== pricing.totalCents ||
        reply.pricing.recurringAmountCents !== pricing.recurringAmountCents
      ) {
        throw new BillingApiError(
          "As condições da assinatura mudaram. Atualize os valores antes de continuar.",
          409,
          null
        );
      }
      const url = paymentHref(reply.checkoutUrl);
      if (!url)
        throw new BillingApiError(
          "Não foi possível abrir o pagamento. Atualize a assinatura e tente novamente.",
          409,
          null
        );
      return url;
    });
    setPaymentAction(null);
    if (!result && hasRecurring) {
      setAccepted(false);
      recurringQuery.retry();
    }
    if (result) window.location.assign(result);
  }
  async function createPix() {
    if (!enabled || appliedCode || !pricing || !caps?.canUsePix || !c.subscription) return;
    setPaymentAction("pix");
    setLastPaymentAction("pix");
    const result = await c.runAction(async () => {
      const reply = await BillingAPI.createPixCharge(
        c.subscription!.id,
        session?.user?.name || email
      );
      if (reply.invoice.amount !== pricing.totalCents)
        throw new BillingApiError(
          "O valor da cobrança PIX difere do resumo consultado. Atualize a assinatura e confira as cobranças existentes antes de pagar. Se a diferença continuar, entre em contato com o suporte.",
          409,
          null
        );
      return reply;
    });
    setPaymentAction(null);
    if (result)
      setPix({
        code: result.pix.qrCode,
        image: result.pix.qrCodeBase64,
        url: result.pix.ticketUrl,
        expiresAt: result.pix.expiresAt,
        amount: result.invoice.amount,
        pricing: result.pricing,
      });
  }
  async function applyCoupon() {
    if (!enabled || appliedCode || !caps?.canApplyCoupon || !c.subscription || !coupon.trim())
      return;
    setLastPaymentAction("coupon");
    const current = c.actionToken();
    const code = coupon.trim();
    const subscription = c.subscription;
    const result = await c.runAction(async () => {
      const validation = await BillingAPI.validateCoupon(code, subscription.planKey);
      if (!current()) return;
      if (!validation.valid)
        throw new BillingApiError(
          "Este cupom não está disponível para este plano. Confira o código e as condições.",
          400,
          null
        );
      return BillingAPI.applyCouponToSubscription(subscription.id, code);
    });
    if (result && current()) {
      setAccepted(false);
      setAppliedCode(result.couponCode || code);
      setCouponMessage(
        "Cupom aplicado à assinatura. O resumo será atualizado com as condições confirmadas pelo sistema. Dias extras, quando concedidos, ficam registrados em Benefícios."
      );
      if (dialog?.type === "payment") await c.refresh();
      else {
        c.success(
          "Cupom aplicado à assinatura. Consulte os benefícios para conferir as condições e as concessões registradas."
        );
        c.closeDialog();
      }
    }
  }
  async function cancel() {
    if (!caps?.canCancel || !c.subscription) return;
    const result = await c.runAction(async () => {
      const value = await BillingAPI.cancelSubscription(c.subscription!.id);
      if (!value.success) throw new Error("Cancelamento não confirmado");
      return value;
    });
    if (result) {
      c.success("Cancelamento confirmado pelo sistema.");
      c.closeDialog();
    }
  }
  async function choose() {
    if (!plan || !c.tenantId) return;
    if (dialog?.type === "create") {
      if (!caps?.canCreateSubscription || !email.trim()) return;
      if (plan.requiresUpfront) {
        if (!caps.canStartEnterprise || plan.key !== "monthly_enterprise") return;
        const result = await c.runAction(() =>
          BillingAPI.startEnterpriseMonthly({
            tenantId: c.tenantId!,
            payerEmail: email.trim(),
            payerName: session?.user?.name || email,
          })
        );
        if (result) {
          c.success(
            "Contratação registrada. Consulte a cobrança inicial e a autorização de recorrência."
          );
          setPix({
            code: result.pix.qrCode,
            image: result.pix.qrCodeBase64,
            url: result.pix.ticketUrl,
            amount: result.upfrontInvoice.amount,
            recurringUrl: result.preapproval.url,
          });
        }
      } else {
        const result = await c.runAction(() =>
          BillingAPI.createSubscription({
            tenantId: c.tenantId!,
            planKey: plan.key,
            payerEmail: email.trim(),
            couponCode: coupon.trim() || undefined,
          })
        );
        if (result) {
          c.success(
            "Plano registrado. Consulte a visão geral para acompanhar o acesso e os pagamentos."
          );
          c.closeDialog();
        }
      }
    } else if (caps?.canChangePlan && c.subscription) {
      const result = await c.runAction(() =>
        BillingAPI.changeSubscriptionPlan(c.subscription!.id, plan.key)
      );
      if (result) {
        c.success("Plano alterado pelo sistema.");
        c.closeDialog();
      }
    }
  }
  const pixUrl = paymentHref(pix?.url);
  return portalTarget
    ? createPortal(
        <Fut7DialogBase
          open={Boolean(dialog)}
          title={label}
          eyebrow="Assinatura Fut7Pro"
          helpKey={`${c.scope}:${dialog?.type}:${pix ? "pix" : cardSelected ? "automatic" : "choices"}`}
          help={billingDialogHelp({
            kind: dialog?.type,
            pix: Boolean(pix),
            upfront: Boolean(pix?.recurringUrl),
            pixExpired,
            automatic:
              cardSelected &&
              !pix &&
              caps?.canUseRecurring === true &&
              !["authorized", "paused"].includes(remoteRecurring?.state || ""),
            pending: operationPending,
            recurring: caps?.canUseRecurring === true,
            manual: caps?.canUsePix === true,
            interval: c.subscription?.interval ?? plan?.interval,
            freeUntil,
          })}
          bodyClassName={dialog?.type === "payment" ? s.paymentScroll : undefined}
          tone={dialog?.type === "cancel" ? "destructive" : "default"}
          onClose={c.closeDialog}
          size={dialog?.type === "payment" ? "lg" : "md"}
        >
          <div className={s.central} style={{ padding: 0 }}>
            {c.actionError && (dialog?.type !== "payment" || pix) && (
              <Notice error>{c.actionError}</Notice>
            )}
            {c.busy && (
              <p role="status" className={s.notice}>
                Solicitação em processamento. Aguarde a confirmação.
              </p>
            )}
            {pix ? (
              <>
                <p className={s.muted}>
                  {pixExpired
                    ? "O prazo informado para este PIX terminou. Atualize a assinatura para conferir a cobrança antes de tentar pagar."
                    : "Pague com o aplicativo do seu banco. A confirmação depende do processamento do pagamento."}
                </p>
                <p className={s.value}>{money(pix.amount)}</p>
                {pix.image && !pixExpired && (
                  <Image
                    src={
                      pix.image.startsWith("data:image/png;base64,")
                        ? pix.image
                        : `data:image/png;base64,${pix.image}`
                    }
                    alt="QR Code para pagamento da assinatura"
                    width={192}
                    height={192}
                    unoptimized
                    className="mx-auto my-5 rounded-xl"
                  />
                )}
                {pix.code && (
                  <>
                    <label htmlFor="central-pix" className={s.muted}>
                      Código PIX copia e cola
                    </label>
                    <textarea
                      id="central-pix"
                      readOnly
                      disabled={pixExpired}
                      value={pix.code}
                      className={`${s.input} mt-2`}
                      rows={3}
                    />
                    <button
                      type="button"
                      className={s.secondary}
                      disabled={pixExpired}
                      onClick={async () => {
                        const current = c.actionToken();
                        try {
                          await navigator.clipboard.writeText(pix.code!);
                          if (current()) setCopied(true);
                        } catch {
                          if (current()) setCopied(false);
                        }
                      }}
                    >
                      {copied ? <Check size={16} /> : <Copy size={16} />}{" "}
                      {copied ? "Código copiado" : "Copiar código PIX"}
                    </button>
                  </>
                )}
                {pix.expiresAt && (
                  <p className={s.small}>
                    Validade do PIX: {dateTime(pix.expiresAt)}. Essa data não representa o prazo de
                    acesso ao sistema.
                  </p>
                )}
                <div className={s.actions}>
                  {paymentHref(pix.recurringUrl) && (
                    <a
                      className={s.button}
                      href={paymentHref(pix.recurringUrl)!}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Autorizar recorrência no Mercado Pago
                    </a>
                  )}
                  {pixUrl && !pixExpired && (
                    <a
                      className={s.secondary}
                      href={pixUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Abrir pagamento
                    </a>
                  )}
                  <button
                    type="button"
                    className={s.button}
                    onClick={() => void c.refresh()}
                    disabled={c.subscriptionLoading}
                  >
                    Atualizar assinatura
                  </button>
                </div>
                <p className={s.small}>O link de pagamento não é um comprovante.</p>
              </>
            ) : dialog?.type === "payment" ? (
              <PaymentOptions
                freeAccess={Boolean(freeUntil)}
                requiresSupport={requiresSupport}
                supportHref={buildFut7ProOfficialWhatsAppUrl(
                  "Preciso de ajuda para concluir minha assinatura do Fut7Pro."
                )}
                backToChoices={() => {
                  c.clearInteraction();
                  setAccepted(false);
                  setCardSelected(false);
                  setLastPaymentAction(null);
                }}
                trialEnd={
                  c.subscription?.status === "trialing" ? c.subscription.trialEnd : undefined
                }
                couponCode={c.subscription?.couponCode}
                existingRecurring={hasRecurring}
                recurringStatus={remoteRecurring?.state}
                recurringUnknown={recurringUnknown}
                operationPending={operationPending}
                verifyOperation={operationRefresh.verify}
                operationLoading={operationRefresh.checking}
                operationFailed={operationRefresh.failed}
                scheduledStartDate={
                  !recurringUnknown && !requiresSupport
                    ? remoteRecurring?.scheduledStartDate
                    : undefined
                }
                recurringLoading={hasRecurring && recurringQuery.loading}
                retryRecurring={recurringQuery.retry}
                replacePending={Boolean(
                  remoteRecurring?.replacementRequired && remoteRecurring.canReplacePending
                )}
                actionError={operationPending ? null : c.actionError}
                errorAction={lastPaymentAction}
                paymentAction={paymentAction}
                protectedUntil={
                  freeUntil ||
                  (remoteRecurring?.protectedUntil &&
                  Date.parse(remoteRecurring.protectedUntil) > Date.now()
                    ? remoteRecurring.protectedUntil
                    : undefined)
                }
                label={
                  c.plans.find((item) => item.key === c.subscription?.planKey)?.label ||
                  formatBillingPlanLabel(c.subscription?.planKey || "")
                }
                interval={
                  c.subscription?.interval ??
                  c.plans.find((item) => item.key === c.subscription?.planKey)?.interval
                }
                pricing={pricing}
                enabled={enabled}
                recurring={caps?.canUseRecurring === true}
                pix={caps?.canUsePix === true}
                canApplyCoupon={caps?.canApplyCoupon === true}
                cardSelected={cardSelected}
                selectCard={() => {
                  c.clearInteraction();
                  setAccepted(false);
                  setCardSelected(true);
                }}
                accepted={accepted}
                accept={setAccepted}
                payCard={() => void recurring()}
                payPix={() => void createPix()}
                coupon={coupon}
                setCoupon={setCoupon}
                applyCoupon={() => void applyCoupon()}
                couponMessage={couponMessage}
                quotePending={Boolean(appliedCode)}
                retry={() => void c.refresh()}
              />
            ) : dialog?.type === "coupon" ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void applyCoupon();
                }}
              >
                <p className={s.muted}>
                  As condições serão verificadas pelo Fut7Pro antes da aplicação. Dias e descontos
                  recebidos serão mostrados nos registros confirmados.
                </p>
                <label htmlFor="central-coupon" className={s.muted}>
                  Código do cupom
                </label>
                <input
                  id="central-coupon"
                  className={`${s.input} my-3`}
                  value={coupon}
                  onChange={(event) => setCoupon(event.target.value)}
                  autoComplete="off"
                  maxLength={100}
                />
                <button
                  type="submit"
                  className={s.button}
                  disabled={!enabled || !caps?.canApplyCoupon || !coupon.trim()}
                >
                  Aplicar cupom
                </button>
              </form>
            ) : dialog?.type === "cancel" ? (
              <>
                <p className={s.muted}>
                  Deseja solicitar o cancelamento da assinatura? As condições vigentes serão
                  verificadas pelo sistema. O cancelamento só estará concluído após a confirmação.
                </p>
                <div className={s.actions}>
                  <button type="button" className={s.secondary} onClick={c.closeDialog}>
                    Manter assinatura
                  </button>
                  <button
                    type="button"
                    className={s.button}
                    disabled={!enabled || !caps?.canCancel}
                    onClick={() => void cancel()}
                  >
                    Confirmar cancelamento
                  </button>
                </div>
              </>
            ) : dialog?.type === "contact" ? (
              <>
                <p className={s.muted}>
                  Converse com a equipe sobre o plano {plan?.label || "selecionado"} e as condições
                  para o seu grupo.
                </p>
                <div className={s.actions}>
                  <a
                    className={s.button}
                    href={buildFut7ProOfficialWhatsAppUrl(
                      `Olá! Gostaria de conhecer as condições do plano ${plan?.label || "Enterprise"} para meu grupo de futebol.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Falar com a equipe
                  </a>
                  <a
                    className={s.secondary}
                    href={`mailto:${plan?.contactEmail || FUT7PRO_OFFICIAL_COMMERCIAL_EMAIL}`}
                  >
                    Enviar e-mail
                  </a>
                </div>
              </>
            ) : plan ? (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void choose();
                }}
              >
                <p className={s.value}>{plan.label}</p>
                <p className={s.muted}>
                  {money(Math.round(plan.amount * 100))}/{plan.interval === "year" ? "ano" : "mês"}
                </p>
                <p className={s.muted}>{plan.paymentNote || plan.description}</p>
                {dialog?.type === "create" && (
                  <>
                    <label className={s.field}>
                      E-mail do responsável pelo pagamento
                      <input
                        type="email"
                        required
                        className={`${s.input} my-3`}
                        value={email}
                        onChange={(event) => setEmail(event.target.value)}
                      />
                    </label>
                    {!plan.requiresUpfront && (
                      <label className={s.field}>
                        Cupom, se houver
                        <input
                          className={`${s.input} my-3`}
                          value={coupon}
                          onChange={(event) => setCoupon(event.target.value)}
                          maxLength={100}
                        />
                      </label>
                    )}
                  </>
                )}
                <div className={s.actions}>
                  <button type="button" className={s.secondary} onClick={c.closeDialog}>
                    Voltar
                  </button>
                  <button
                    type="submit"
                    className={s.button}
                    disabled={
                      !enabled ||
                      (dialog?.type === "create"
                        ? !caps?.canCreateSubscription
                        : !caps?.canChangePlan)
                    }
                  >
                    Confirmar escolha
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </Fut7DialogBase>,
        portalTarget
      )
    : null;
}
