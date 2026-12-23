import { getApiBase } from "@/lib/get-api-base";
import {
  buildHeaders,
  jsonResponse,
  proxyBackend,
  requireUser,
  resolveTenantSlug,
} from "../../../_proxy/helpers";

type AuthUser = NonNullable<Awaited<ReturnType<typeof requireUser>>>;

type ScopedTenant = { tenantId: string; tenantSlug: string };
type ScopeError = { error: string; status: number; retryAfter?: string | null };

export type ScopedTenantResult = ScopedTenant | ScopeError;

const accessInFlight = new Map<string, Promise<ScopedTenantResult>>();
const subscriptionIdsInFlight = new Map<string, Promise<{ id: string } | ScopeError>>();

function sharePending<T>(pending: Map<string, Promise<T>>, key: string, load: () => Promise<T>) {
  const existing = pending.get(key);
  if (existing) return existing;

  const request = load().finally(() => pending.delete(key));
  pending.set(key, request);
  return request;
}

export function scopeErrorResponse({ error, status, retryAfter }: ScopeError) {
  return jsonResponse(
    { error },
    { status, headers: retryAfter ? { "Retry-After": retryAfter } : undefined }
  );
}

function scopedKey(user: AuthUser, tenantSlug: string, tenantId?: string) {
  return JSON.stringify([user.id, user.authRealm, user.accessToken, tenantSlug, tenantId]);
}

export async function resolveScopedTenant(
  user: AuthUser,
  coalesceReads = false
): Promise<ScopedTenantResult> {
  const tenantSlug = resolveTenantSlug(user);
  if (!tenantSlug) return { error: "Slug do racha obrigatorio", status: 400 };
  const load = () => fetchScopedTenant(user, tenantSlug);
  return coalesceReads ? sharePending(accessInFlight, scopedKey(user, tenantSlug), load) : load();
}

async function fetchScopedTenant(user: AuthUser, tenantSlug: string): Promise<ScopedTenantResult> {
  const baseUrl = getApiBase().replace(/\/+$/, "");
  const { response, body } = await proxyBackend(`${baseUrl}/admin/access`, {
    method: "GET",
    headers: {
      ...buildHeaders(user, tenantSlug),
      "x-auth-context": "admin",
    },
    cache: "no-store",
  });

  if (!response.ok) {
    return {
      error: "Nao foi possivel validar o tenant ativo",
      status: response.status,
      retryAfter: response.headers.get("Retry-After"),
    };
  }

  const tenantId =
    typeof (body as { tenant?: { id?: unknown; tenantId?: unknown } } | null)?.tenant?.id ===
    "string"
      ? String((body as { tenant?: { id?: string } }).tenant?.id)
      : typeof (body as { tenant?: { tenantId?: unknown } } | null)?.tenant?.tenantId === "string"
        ? String((body as { tenant?: { tenantId?: string } }).tenant?.tenantId)
        : "";

  if (!tenantId) {
    return { error: "Tenant ativo nao identificado", status: 400 };
  }

  return { tenantId, tenantSlug };
}

export function loadScopedSubscription(user: AuthUser, scope: ScopedTenant) {
  return proxyBackend(
    `${getApiBase()}/billing/subscription/tenant/${encodeURIComponent(scope.tenantId)}`,
    {
      headers: buildHeaders(user, scope.tenantSlug),
      cache: "no-store",
    }
  );
}

async function fetchScopedSubscriptionId(
  user: AuthUser,
  scope: ScopedTenant
): Promise<{ id: string } | ScopeError> {
  const { response, body } = await loadScopedSubscription(user, scope);
  if (!response.ok) {
    return {
      error: "Nao foi possivel validar a assinatura do tenant ativo",
      status: response.status,
      retryAfter: response.headers.get("Retry-After"),
    };
  }
  const id = typeof (body as { id?: unknown } | null)?.id === "string" ? body.id : "";
  return { id };
}

export async function ensureScopedSubscription(
  user: AuthUser,
  subscriptionId: string,
  coalesceReads = false
): Promise<{ tenantSlug: string } | ScopeError> {
  const scopedTenant = await resolveScopedTenant(user, coalesceReads);
  if ("error" in scopedTenant) return scopedTenant;

  const load = () => fetchScopedSubscriptionId(user, scopedTenant);
  const subscription = coalesceReads
    ? await sharePending(
        subscriptionIdsInFlight,
        scopedKey(user, scopedTenant.tenantSlug, scopedTenant.tenantId),
        load
      )
    : await load();
  if ("error" in subscription) return subscription;
  if (!subscription.id) {
    return { error: "Assinatura nao encontrada para o tenant ativo", status: 404 };
  }
  if (subscription.id !== subscriptionId) {
    return { error: "Assinatura fora do escopo do tenant ativo", status: 403 };
  }
  return { tenantSlug: scopedTenant.tenantSlug };
}
