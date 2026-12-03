"use client";
import { useEffect, useRef } from "react";
import Image from "next/image";
import { Info, QrCode, ChevronDown, ArrowRight, LoaderCircle } from "lucide-react";
import type { ChargePricing } from "@/lib/api/billing";
import { money, date } from "./presentation";
import { Notice } from "./Common";
import s from "./central.module.css";

type Props = {
  label: string;
  recurringUnknown?: boolean;
  operationPending?: boolean;
  verifyOperation?: () => void;
  operationLoading?: boolean;
  operationFailed?: boolean;
  scheduledStartDate?: string;
  recurringLoading?: boolean;
  retryRecurring?: () => void;
  replacePending?: boolean;
  requiresSupport?: boolean;
  supportHref?: string;
  backToChoices?: () => void;
  actionError?: string | null;
  errorAction?: "recurring" | "pix" | "coupon" | null;
  paymentAction?: "recurring" | "pix" | "coupon" | null;
  protectedUntil?: string;
  freeAccess?: boolean;

  trialEnd?: string | null;
  couponCode?: string;
  existingRecurring?: boolean;
  recurringStatus?: string | null;
  interval?: string | null;
  pricing?: ChargePricing;
  enabled: boolean;
  recurring: boolean;
  pix: boolean;
  canApplyCoupon: boolean;
  cardSelected: boolean;
  selectCard: () => void;
  accepted: boolean;
  accept: (value: boolean) => void;
  payCard: () => void;
  payPix: () => void;
  coupon: string;
  setCoupon: (value: string) => void;
  applyCoupon: () => void;
  couponMessage: string | null;
  quotePending: boolean;
  retry: () => void;
};

export default function PaymentOptions(p: Props) {
  const consent = useRef<HTMLInputElement>(null);
  const choice = useRef<HTMLButtonElement>(null);
  const wasSelected = useRef(false);
  const errorRegion = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (p.actionError) errorRegion.current?.scrollIntoView?.({ block: "nearest" });
  }, [p.actionError]);
  const recurringLocked = ["authorized", "paused"].includes(p.recurringStatus || "");

  useEffect(() => {
    if (p.cardSelected) consent.current?.focus();
    else if (wasSelected.current) choice.current?.focus();
    wasSelected.current = p.cardSelected;
  }, [p.cardSelected, p.recurring, recurringLocked, p.operationPending]);
  const period = p.interval === "year" ? "ano" : p.interval === "month" ? "mês" : "período";
  const pixDescription =
    p.interval === "month" || p.interval === "year"
      ? `Com PIX, você paga um ${period} de cada vez. No ${period} seguinte, precisa voltar aqui e pagar novamente.`
      : "Com PIX, você paga um período de cada vez. Para renovar, precisa voltar aqui e pagar novamente.";
  const recurringNotice =
    p.existingRecurring && p.recurringStatus === "authorized"
      ? "Você já tem uma assinatura automática autorizada. Pagar com PIX não cancela essa assinatura."
      : null;
  const price = p.pricing;
  const available = p.enabled && !p.quotePending && !p.operationPending && Boolean(price);
  const recurringAvailable = available && !p.recurringUnknown && !p.requiresSupport;
  const supportNeeded = p.requiresSupport && !p.operationPending;
  const retryRecurring = p.recurringUnknown && !supportNeeded && !p.operationPending;
  const accessUntil = p.protectedUntil || p.trialEnd;
  const pendingNotice = p.operationPending && (
    <Notice>
      {p.operationFailed
        ? "Não foi possível atualizar a conferência. Vamos tentar novamente."
        : "Estamos conferindo sua assinatura..."}
      <div>
        <button
          type="button"
          className={s.textButton}
          onClick={p.verifyOperation}
          disabled={p.operationLoading}
          aria-busy={p.operationLoading}
        >
          Verificar novamente
        </button>
      </div>
    </Notice>
  );
  if (p.cardSelected && p.recurring && !recurringLocked)
    return (
      <div className={s.paymentFlow}>
        <button
          type="button"
          className={s.textButton}
          onClick={p.backToChoices}
          disabled={!p.enabled}
        >
          Voltar às opções de pagamento
        </button>
        <section
          id="central-card-consent"
          className={s.paymentConsent}
          aria-label="Confirmar Mercado Pago"
        >
          <Image
            src="/images/payments/mercado-pago-logo.png"
            alt=""
            width={32}
            height={24}
            unoptimized
          />
          <h3>
            Mercado Pago <span>Assinatura automática</span>
          </h3>
          <strong>{p.label}</strong>
          <strong className={s.paymentPrice}>
            {price ? money(price.totalCents) : "Consultando valor"}
          </strong>
          {price && (
            <p className={s.small}>
              {price.totalCents !== (price.recurringAmountCents ?? price.baseAmountCents)
                ? `Primeiro ${period}. Depois, ${money(price.recurringAmountCents ?? price.baseAmountCents)}/${period}.`
                : `Valor por ${period}.`}
            </p>
          )}
          {p.freeAccess && p.scheduledStartDate ? (
            <p className={s.small}>
              Você pode contratar agora sem perder seus dias grátis. A primeira cobrança está
              agendada para {date(p.scheduledStartDate)}, após o término do período gratuito.
            </p>
          ) : accessUntil ? (
            <p className={s.small}>
              Seu acesso{p.freeAccess || p.trialEnd ? " gratuito" : ""} está garantido até{" "}
              {date(accessUntil)}.
            </p>
          ) : null}
          {p.couponCode && (
            <p className={s.small}>
              Cupom aplicado: <strong>{p.couponCode}</strong>
            </p>
          )}
          <p>
            Você poderá conferir o meio de pagamento, o valor e as datas no Mercado Pago antes de
            confirmar.
          </p>
          <label>
            <input
              ref={consent}
              type="checkbox"
              checked={p.accepted}
              onChange={(event) => p.accept(event.target.checked)}
              disabled={!recurringAvailable}
            />
            <span>
              Autorizo a cobrança automática da assinatura.
              {p.replacePending &&
                " Se necessário, a tentativa anterior não concluída será encerrada para continuar."}
            </span>
          </label>
          {p.actionError && (
            <div ref={errorRegion}>
              <Notice error>{p.actionError}</Notice>
            </div>
          )}
          {supportNeeded && (
            <Notice>
              Precisamos conferir sua assinatura para continuar com segurança. Fale com o suporte
              para concluir a contratação.
            </Notice>
          )}
          {pendingNotice}
          {retryRecurring && (
            <Notice retry={p.recurringLoading ? undefined : p.retryRecurring}>
              {p.recurringLoading
                ? "Conferindo sua assinatura..."
                : "Não foi possível conferir sua assinatura. Tente novamente em instantes."}
            </Notice>
          )}
          {supportNeeded && (
            <a className={s.secondary} href={p.supportHref} target="_blank" rel="noreferrer">
              Falar com o suporte
            </a>
          )}
          <button
            className={s.button}
            type="button"
            disabled={!recurringAvailable || !p.accepted}
            aria-busy={p.paymentAction === "recurring"}
            onClick={p.payCard}
          >
            {p.paymentAction === "recurring" ? (
              <>
                <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> Preparando
                assinatura...
              </>
            ) : (
              "Continuar para o Mercado Pago"
            )}
          </button>
        </section>
      </div>
    );
  return (
    <div className={s.paymentFlow}>
      <div className={s.paymentSummary}>
        <div>
          <strong>{p.label}</strong>
        </div>
      </div>
      {pendingNotice}
      {retryRecurring && (
        <Notice retry={p.recurringLoading ? undefined : p.retryRecurring}>
          {p.recurringLoading
            ? "Conferindo sua assinatura automática..."
            : "Não foi possível conferir sua assinatura automática. Tente novamente antes de continuar."}
        </Notice>
      )}
      {supportNeeded && (
        <Notice>
          Precisamos conferir sua assinatura para continuar com segurança.{" "}
          <a href={p.supportHref} target="_blank" rel="noreferrer">
            Falar com o suporte
          </a>
        </Notice>
      )}
      {p.protectedUntil ? (
        <p className={s.small}>
          Seu acesso{p.freeAccess ? " gratuito" : ""} está garantido até {date(p.protectedUntil)}.
        </p>
      ) : (
        p.trialEnd && (
          <p className={s.small}>Seu acesso gratuito está garantido até {date(p.trialEnd)}.</p>
        )
      )}
      {p.canApplyCoupon && (
        <details className={s.paymentCoupon}>
          <summary>
            Tem um cupom de desconto? <ChevronDown size={15} aria-hidden="true" />
          </summary>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              p.applyCoupon();
            }}
          >
            <label htmlFor="central-payment-coupon">Código do cupom</label>
            <div className={s.couponFields}>
              <input
                id="central-payment-coupon"
                className={s.input}
                value={p.coupon}
                onChange={(event) => p.setCoupon(event.target.value)}
                autoComplete="off"
                maxLength={100}
                disabled={!p.enabled || p.quotePending}
              />
              {p.actionError && p.errorAction === "coupon" && (
                <Notice error>{p.actionError}</Notice>
              )}
              <button
                className={s.secondary}
                type="submit"
                disabled={!p.enabled || p.quotePending || !p.coupon.trim()}
              >
                Aplicar cupom
              </button>
            </div>
            <p className={s.small}>
              As condições e a elegibilidade serão verificadas antes da aplicação. Digitar o código
              não concede descontos nem dias extras.
            </p>
          </form>
        </details>
      )}
      <div className={s.paymentOptions}>
        {p.recurring && (
          <section className={s.paymentOption} aria-label="Mercado Pago - assinatura automática">
            <Image
              src="/images/payments/mercado-pago-logo.png"
              alt=""
              aria-hidden="true"
              width={32}
              height={24}
              className={s.paymentProviderLogo}
              unoptimized
            />
            <h3>
              Mercado Pago <span>Assinatura automática</span>
            </h3>
            <p>
              Escolha como deseja pagar. O Mercado Pago mostrará as opções disponíveis para sua
              assinatura.
            </p>
            <strong className={s.paymentPrice}>
              {price ? money(price.totalCents) : "Consultando valor"}
              <small> / {period}</small>
            </strong>
            {price?.firstPaymentDiscountApplied && (
              <p className={s.small}>
                Valor da primeira cobrança. Depois:{" "}
                {money(price.recurringAmountCents ?? price.baseAmountCents)}/{period}.
              </p>
            )}
            {price?.recurringDiscountApplied && (
              <p className={s.small}>Condição recorrente considerada neste valor.</p>
            )}
            {p.actionError &&
              p.errorAction === "recurring" &&
              (!p.cardSelected || recurringLocked) && (
                <div ref={errorRegion}>
                  <Notice error>{p.actionError}</Notice>
                </div>
              )}
            <button
              className={s.button}
              type="button"
              disabled={!available || p.recurringUnknown || recurringLocked}
              aria-expanded={p.cardSelected}
              aria-controls="central-card-consent"
              ref={choice}
              onClick={p.selectCard}
            >
              {p.recurringStatus === "authorized" ? (
                "Assinatura já autorizada"
              ) : p.recurringStatus === "paused" ? (
                "Assinatura pausada"
              ) : (
                <>
                  Ver formas de pagamento <ArrowRight size={15} aria-hidden="true" />
                </>
              )}
            </button>
          </section>
        )}
        {p.pix && (
          <section className={s.paymentOption} aria-label="PIX - pagamento manual">
            <QrCode size={23} aria-hidden="true" />
            <h3>
              PIX <span>Pagamento manual</span>
            </h3>
            <p>{pixDescription}</p>
            {p.freeAccess && accessUntil && (
              <p className={s.small}>
                Se pagar agora, seus dias grátis serão preservados. O período pago começa após o
                acesso gratuito, em {date(accessUntil)}.
              </p>
            )}
            <strong className={s.paymentPrice}>
              {price ? money(price.totalCents) : "Consultando valor"}
              <small> / {period}</small>
            </strong>
            {recurringNotice && (
              <p className={s.small} id="central-pix-recurring-notice">
                {recurringNotice}
              </p>
            )}
            {price?.firstPaymentDiscountApplied && (
              <p className={s.small}>
                Desconto somente nesta cobrança. Valor atual dos próximos períodos:{" "}
                {money(price.recurringAmountCents ?? price.baseAmountCents)}/{period}.
              </p>
            )}
            {price?.recurringDiscountApplied && (
              <p className={s.small}>Condição recorrente considerada neste valor.</p>
            )}
            {p.actionError && p.errorAction === "pix" && <Notice error>{p.actionError}</Notice>}
            <button
              className={s.button}
              type="button"
              disabled={!available}
              aria-busy={p.paymentAction === "pix"}
              aria-describedby={recurringNotice ? "central-pix-recurring-notice" : undefined}
              onClick={p.payPix}
            >
              {p.paymentAction === "pix" ? (
                <>
                  <LoaderCircle size={15} className="animate-spin" aria-hidden="true" /> Preparando
                  PIX...
                </>
              ) : (
                <>
                  Pagar com PIX <ArrowRight size={15} aria-hidden="true" />
                </>
              )}
            </button>
          </section>
        )}
      </div>
      <details className={s.paymentHelp}>
        <summary tabIndex={0}>
          <Info size={14} aria-hidden="true" /> Qual a diferença entre as opções?
          <ChevronDown size={14} aria-hidden="true" />
        </summary>
        <div>
          {p.recurring && (
            <section aria-label="Sobre a assinatura automática">
              <h3>Assinatura automática — Mercado Pago</h3>
              <p>
                Você escolhe como pagar e autoriza a assinatura. Depois, as próximas cobranças
                acontecem automaticamente, conforme as condições confirmadas no Mercado Pago.
              </p>
            </section>
          )}
          {p.pix && (
            <section aria-label="Sobre o pagamento manual">
              <h3>Pagamento manual — PIX</h3>
              <p>
                {p.interval === "month" || p.interval === "year"
                  ? `Você paga pelo PIX uma vez por ${period}.`
                  : "Você paga pelo PIX um período do seu plano."}{" "}
                O PIX não faz cobranças automáticas. Quando chegar a hora de renovar, volte ao
                Fut7Pro e faça outro pagamento. O valor final será mostrado na cobrança PIX.
              </p>
            </section>
          )}
        </div>
      </details>
      {!price && (
        <p role="status" className={s.small}>
          O valor precisa ser confirmado pelo sistema antes de iniciar o pagamento.{" "}
          <button type="button" className={s.textButton} onClick={p.retry} disabled={!p.enabled}>
            Atualizar valores
          </button>
        </p>
      )}
      {p.couponCode && (
        <p className={s.small}>
          Cupom aplicado: <strong>{p.couponCode}</strong>
        </p>
      )}
      {p.couponMessage && (
        <p role="status" className={s.small}>
          {p.couponMessage}
        </p>
      )}
      {p.quotePending && (
        <p role="status" className={s.notice}>
          Cupom aplicado. Atualizando valores e opções de pagamento…{" "}
          <button className={s.textButton} type="button" onClick={p.retry}>
            Consultar novamente
          </button>
        </p>
      )}
    </div>
  );
}
