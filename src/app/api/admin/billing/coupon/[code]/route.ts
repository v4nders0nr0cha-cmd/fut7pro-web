import { NextRequest } from "next/server";
import { getApiBase } from "@/lib/get-api-base";
import {
  buildHeaders,
  forwardResponse,
  jsonResponse,
  proxyBackend,
  requireUser,
  resolveTenantSlug,
} from "../../../../_proxy/helpers";

export const runtime = "nodejs";
export const revalidate = 0;
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, props: { params: Promise<{ code?: string }> }) {
  const params = await props.params;
  const user = await requireUser();
  if (!user) {
    return jsonResponse({ error: "Nao autenticado" }, { status: 401 });
  }

  const code = params?.code;
  if (!code) {
    return jsonResponse({ error: "Codigo do cupom obrigatorio" }, { status: 400 });
  }

  const tenantSlug = resolveTenantSlug(user);
  const planKey = req.nextUrl.searchParams.get("planKey");
  const query = planKey ? `?planKey=${encodeURIComponent(planKey)}` : "";
  const { response, body } = await proxyBackend(`${getApiBase()}/billing/coupon/${code}${query}`, {
    headers: buildHeaders(user, tenantSlug),
    cache: "no-store",
  });

  return forwardResponse(response.status, body, response);
}
