import { NextRequest } from "next/server";
import { forwardResponse, jsonResponse, requireUser } from "../../../../../_proxy/helpers";
import { loadScopedSubscription, resolveScopedTenant, scopeErrorResponse } from "../../_scope";

export const runtime = "nodejs";
export const revalidate = 0;
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, props: { params: Promise<{ tenantId?: string }> }) {
  const params = await props.params;
  const user = await requireUser();
  if (!user) {
    return jsonResponse({ error: "Nao autenticado" }, { status: 401 });
  }

  const scopedTenant = await resolveScopedTenant(user, true);
  if ("error" in scopedTenant) {
    return scopeErrorResponse(scopedTenant);
  }

  const requestedTenantId = params?.tenantId;
  if (requestedTenantId && requestedTenantId !== scopedTenant.tenantId) {
    return jsonResponse({ error: "TenantId invalido para o escopo ativo" }, { status: 403 });
  }

  const { response, body } = await loadScopedSubscription(user, scopedTenant);

  return forwardResponse(response.status, body, response);
}
