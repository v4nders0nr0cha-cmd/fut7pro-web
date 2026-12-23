import { NextRequest } from "next/server";
import { forwardResponse, jsonResponse, requireUser } from "../../../../_proxy/helpers";
import { loadScopedSubscription, resolveScopedTenant, scopeErrorResponse } from "../_scope";

export const runtime = "nodejs";
export const revalidate = 0;
export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest) {
  const user = await requireUser();
  if (!user) {
    return jsonResponse({ error: "Não autenticado" }, { status: 401 });
  }

  const scopedTenant = await resolveScopedTenant(user, true);
  if ("error" in scopedTenant) {
    return scopeErrorResponse(scopedTenant);
  }

  const { response, body } = await loadScopedSubscription(user, scopedTenant);

  return forwardResponse(response.status, body, response);
}
