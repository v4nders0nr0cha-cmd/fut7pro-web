// API para integraçao com Mercado Pago via proxys do App Router

const API_BASE_URL = "/api/admin/billing";

export class BillingApiError extends Error {
  status: number;
  body: unknown;
  retryAt: number | null;

  constructor(message: string, status: number, body: unknown, retryAfter?: string | null) {
    const now = Date.now();
    const value = retryAfter?.trim() || "";
    const retryAt = /^\d+$/.test(value) ? now + Number(value) * 1000 : Date.parse(value);
    const deadline =
      status === 429 ? (Number.isFinite(retryAt) ? Math.max(now, retryAt) : now + 5000) : null;
    super(
      deadline === null
        ? message
        : "Muitas consultas em pouco tempo. Aguarde antes de tentar novamente."
    );
    this.name = "BillingApiError";
    this.status = status;
    this.body = body;
    this.retryAt = deadline;
  }
}

export type PlanCtaType = "checkout" | "contact";

export interface Plan {
  key: string;
  label: string;
  amount: number;
  interval: "month" | "year";
  trialDays: number;
  marketingStartsAfterFirstPayment: boolean;
  requiresUpfront?: boolean;
  upfrontAmount?: number;
  recurringAmount?: number;
  description?: string;
  features?: string[];
  limits?: string[];
  badge?: string;
  highlight?: boolean;
  ctaLabel?: string;
  ctaType?: PlanCtaType;
  contactEmail?: string;
  order?: number;
  active?: boolean;
  paymentNote?: string;
}

export interface PlanCatalogMeta {
  bannerTitle?: string;
  bannerSubtitle?: string;
  annualNote?: string;
  trialDaysDefault?: number;
}

export interface PlanCatalog {
  version?: number;
  updatedAt?: string;
  meta?: PlanCatalogMeta;
  plans: Plan[];
}

export interface Invoice {
  id: string;
  amount: number;
  status?: string | null;
  paidAt?: string | null;
  periodStart?: string | null;
  periodEnd?: string | null;
  createdAt: string;
  mpPaymentId?: string | null;
  metadata?: Record<string, any> | null;
}

export interface ChargePricing {
  isFirstPayment: boolean;
  firstPaymentDiscountApplied: boolean;
  recurringDiscountApplied?: boolean;
  couponAppliesToRecurring?: boolean;
  baseAmountCents: number;
  recurringAmountCents?: number | null;
  discountPct: number;
  discountCents: number;
  totalCents: number;
}

export type FinancialStatusCode =
  | "EM_DIA"
  | "PENDENTE"
  | "VENCIDO"
  | "EM_APROVACAO"
  | "CANCELADO"
  | "TESTE"
  | "INDEFINIDO";

export interface FinancialStatus {
  code: FinancialStatusCode;
  label: string;
  message: string;
  statusRaw?: string | null;
  providerStatus?: {
    preapproval?: string | null;
    upfront?: string | null;
    recurring?: string | null;
  };
}

export type EffectiveAccessStatus = "ATIVO" | "LIBERADO_POR_COMPENSACAO" | "EXPIRADO";
export type SubscriptionAccessStatus = "ATIVO" | "ALERTA" | "BLOQUEADO";
export type SubscriptionAccessSource =
  | "SUBSCRIPTION"
  | "TRIAL"
  | "COMPENSATION"
  | "MANUAL_BLOCK"
  | "LIFECYCLE_ARCHIVED"
  | "MISSING_SUBSCRIPTION"
  | "VITRINE";

export interface ActiveCompensation {
  id?: string | null;
  daysGranted?: number | null;
  newAccessUntil: string;
  appliedAt?: string | null;
  reasonCategory?: string | null;
  reasonDescription?: string | null;
  incidentCode?: string | null;
  batchOperationId?: string | null;
}

export interface SubscriptionAccess {
  status: SubscriptionAccessStatus;
  accessStatus: EffectiveAccessStatus;
  blocked: boolean;
  canAccess: boolean;
  reason?: string;
  statusRaw?: string | null;
  trialEnd?: string | null;
  currentPeriodEnd?: string | null;
  compensatedUntil?: string | null;
  effectiveAccessUntil?: string | null;
  planKey?: string | null;
  daysRemaining?: number | null;
  source: SubscriptionAccessSource;
  accessSource?: SubscriptionAccessSource;
  manualBlocked?: boolean;
  lifecycleBlocked?: boolean;
  compensationActive?: boolean;
  activeCompensation?: ActiveCompensation | null;
}

export interface Subscription {
  id: string;
  tenantId: string;
  planKey: string;
  interval?: "month" | "year";
  amount?: number;
  status: "trialing" | "active" | "past_due" | "canceled" | "paused" | "expired";
  trialStart?: string;
  trialEnd?: string;
  currentPeriodStart?: string;
  currentPeriodEnd?: string;
  firstPaymentAt?: string;
  marketingEnabled: boolean;
  requiresUpfront: boolean;
  upfrontInvoiceId?: string;
  mpPreapprovalId?: string;
  payerEmail?: string;
  couponCode?: string;
  discountPct?: number;
  extraTrialDays?: number;
  pricingPreview?: ChargePricing;
  invoices?: Invoice[];
  access?: SubscriptionAccess;
  financialStatus?: FinancialStatus;
  financial?: FinancialStatus;
}

export interface SubscriptionStatus {
  preapproval: "authorized" | "pending" | "cancelled";
  upfront: "paid" | "pending" | "expired";
  recurring?: "paid" | "pending" | "expired";
  active: boolean;
  access?: SubscriptionAccess;
  financialStatus?: FinancialStatus;
  financial?: FinancialStatus;
  subscription?: {
    id: string;
    status: Subscription["status"];
    planKey: string;
    trialEnd?: string | null;
    currentPeriodEnd?: string | null;
  };
}

export interface PixChargeResponse {
  invoice: Invoice;
  pricing?: ChargePricing;
  pix: {
    id?: string;
    qrCode?: string;
    qrCodeBase64?: string;
    ticketUrl?: string;
    expiresAt?: string | null;
  };
}

export class BillingAPI {
  private static parseBody(raw: string) {
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return raw;
    }
  }

  private static extractMessage(body: unknown) {
    if (!body) return "";
    if (typeof body === "string") return body.trim();

    const payload = body as { message?: unknown; error?: unknown };
    if (typeof payload.message === "string" && payload.message.trim()) {
      return payload.message.trim();
    }
    if (Array.isArray(payload.message) && payload.message.length > 0) {
      return payload.message
        .map((item) => String(item))
        .join(" ")
        .trim();
    }
    if (typeof payload.error === "string" && payload.error.trim()) {
      return payload.error.trim();
    }
    return "";
  }

  private static defaultMessage(status: number) {
    if (status === 401) return "Sessão expirada. Entre novamente para continuar.";
    if (status === 403) return "Acesso negado ao tenant ativo.";
    if (status === 404) return "Dados de assinatura não encontrados para este racha.";
    if (status === 409) return "Conflito de assinatura. Atualize e tente novamente.";
    if (status >= 500) return "Serviço de assinatura indisponível no momento.";
    return "Falha ao carregar os dados de assinatura.";
  }

  private static async request<T>(endpoint: string, options?: RequestInit): Promise<T> {
    const url = `${API_BASE_URL}${endpoint}`;

    const response = await fetch(url, {
      headers: {
        "Content-Type": "application/json",
        ...options?.headers,
      },
      ...options,
    });

    const rawBody = await response.text();
    const parsedBody = this.parseBody(rawBody);

    if (!response.ok) {
      const message =
        this.extractMessage(parsedBody) ||
        this.defaultMessage(response.status) ||
        response.statusText;
      throw new BillingApiError(
        message,
        response.status,
        parsedBody,
        response.headers?.get("Retry-After")
      );
    }

    if (!rawBody) {
      return null as T;
    }

    return parsedBody as T;
  }

  // Buscar todos os planos disponiveis
  static async getPlans(): Promise<PlanCatalog> {
    return this.request<PlanCatalog>("/plans");
  }

  // Buscar assinatura por tenant
  static async getSubscriptionByTenant(tenantId?: string): Promise<Subscription | null> {
    if (tenantId) {
      return this.request<Subscription | null>(
        `/subscription/tenant/${encodeURIComponent(tenantId)}`
      );
    }
    return this.request<Subscription | null>("/subscription/tenant");
  }

  // Buscar status da assinatura
  static async getSubscriptionStatus(subscriptionId: string): Promise<SubscriptionStatus> {
    return this.request<SubscriptionStatus>(`/subscription/${subscriptionId}/status`);
  }

  // Criar nova assinatura
  static async createSubscription(data: {
    tenantId: string;
    planKey: string;
    payerEmail: string;
    couponCode?: string;
  }): Promise<{ subscriptionId: string; checkoutUrl: string }> {
    return this.request<{ subscriptionId: string; checkoutUrl: string }>("/subscription", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  // Ativar assinatura
  static async activateSubscription(
    subscriptionId: string,
    backUrl: string,
    checkoutAuthorization?: { automatic: true; replacementToken?: string }
  ): Promise<{
    checkoutUrl?: string;
    pricing?: ChargePricing;
    subscription?: Subscription;
    mpResponse?: Record<string, any>;
  }> {
    return this.request<{
      checkoutUrl?: string;
      pricing?: ChargePricing;
      subscription?: Subscription;
      mpResponse?: Record<string, any>;
    }>(`/subscription/${subscriptionId}/activate`, {
      method: "POST",
      body: JSON.stringify({
        backUrl,
        ...(checkoutAuthorization ? { checkoutAuthorization } : {}),
      }),
    });
  }

  static async createPixCharge(
    subscriptionId: string,
    payerName?: string
  ): Promise<PixChargeResponse> {
    return this.request<PixChargeResponse>(`/subscription/${subscriptionId}/pix`, {
      method: "POST",
      body: JSON.stringify({ payerName }),
    });
  }

  // Cancelar assinatura
  static async cancelSubscription(subscriptionId: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/subscription/${subscriptionId}/cancel`, {
      method: "POST",
    });
  }

  // Iniciar fluxo Enterprise Monthly
  static async startEnterpriseMonthly(data: {
    tenantId: string;
    payerEmail: string;
    payerName: string;
  }): Promise<{
    subscription: Subscription;
    preapproval: {
      id: string;
      url: string;
    };
    pix: {
      id: string;
      qrCode: string;
      qrCodeBase64: string;
      ticketUrl: string;
    };
    upfrontInvoice: {
      id: string;
      amount: number;
      status: string;
    };
  }> {
    return this.request<{
      subscription: Subscription;
      preapproval: {
        id: string;
        url: string;
      };
      pix: {
        id: string;
        qrCode: string;
        qrCodeBase64: string;
        ticketUrl: string;
      };
      upfrontInvoice: {
        id: string;
        amount: number;
        status: string;
      };
    }>("/subscription/enterprise-monthly/start", {
      method: "POST",
      body: JSON.stringify(data),
    });
  }

  static async changeSubscriptionPlan(
    subscriptionId: string,
    planKey: string
  ): Promise<Subscription> {
    return this.request<Subscription>(`/subscription/${subscriptionId}/change-plan`, {
      method: "POST",
      body: JSON.stringify({ planKey }),
    });
  }

  static async applyCouponToSubscription(
    subscriptionId: string,
    couponCode: string
  ): Promise<Subscription> {
    return this.request<Subscription>(`/subscription/${subscriptionId}/apply-coupon`, {
      method: "POST",
      body: JSON.stringify({ couponCode }),
    });
  }

  // Validar cupom
  static async validateCoupon(
    code: string,
    planKey?: string
  ): Promise<{
    valid: boolean;
    discountPct?: number;
    extraTrialDays?: number;
    allowedPlans?: string[];
    publicPriceCents?: number;
    priceWithCouponCents?: number | null;
    recurringAmountCents?: number | null;
    couponAppliesToRecurring?: boolean;
  }> {
    const query = planKey ? `?planKey=${encodeURIComponent(planKey)}` : "";
    return this.request<{
      valid: boolean;
      discountPct?: number;
      extraTrialDays?: number;
      allowedPlans?: string[];
      publicPriceCents?: number;
      priceWithCouponCents?: number | null;
      recurringAmountCents?: number | null;
      couponAppliesToRecurring?: boolean;
    }>(`/coupon/${encodeURIComponent(code)}${query}`);
  }
}

export default BillingAPI;
