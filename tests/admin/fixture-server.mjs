import http from "node:http";
import { createHmac } from "node:crypto";

const host = "127.0.0.1";
const port = 4317;
const password = "fixture-only-password";
const primaryTenant = { id: "fixture-tenant", slug: "grupo-fixture", name: "Grupo Fixture" };
const accounts = {
  "presidente@fixture.invalid": { role: "PRESIDENTE", blocked: false, group: true },
  "admin@fixture.invalid": { role: "ADMIN", blocked: false, group: true },
  "futebol@fixture.invalid": { role: "DIRETOR_FUTEBOL", blocked: false, group: true },
  "bloqueado@fixture.invalid": { role: "PRESIDENTE", blocked: true, group: true },
  "sem-grupo@fixture.invalid": { role: "ADMIN", blocked: false, group: false },
};
const integratedBilling = process.env.CENTRAL_HOMOLOGATION === "1";
if (integratedBilling) {
  accounts["vice@fixture.invalid"] = { role: "VICE_PRESIDENTE", blocked: false, group: true };
  accounts["financeiro@fixture.invalid"] = {
    role: "DIRETOR_FINANCEIRO",
    blocked: false,
    group: true,
  };
  accounts["superadmin@fixture.invalid"] = { role: "SUPERADMIN", blocked: false, group: true };
  primaryTenant.name = "Demonstração — Futebol entre Amigos";
}

function send(res, status, data) {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(data));
}

function token(email) {
  if (integratedBilling) {
    const head = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
    const body = Buffer.from(
      JSON.stringify({
        sub: `fixture-${accounts[email].role.toLowerCase()}`,
        email,
        role: "ADMIN",
        tenantId: primaryTenant.id,
        exp: Math.floor(Date.now() / 1000) + 3600,
      })
    ).toString("base64url");
    return `${head}.${body}.${createHmac("sha256", "central-homologation-local-only").update(`${head}.${body}`).digest("base64url")}`;
  }
  const payload = Buffer.from(
    JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 })
  ).toString("base64url");
  return `fixture.${payload}.${Buffer.from(email).toString("base64url")}`;
}

const alternateTenant = {
  id: "fixture-tenant-b",
  slug: "grupo-fixture-b",
  name: "Grupo Fixture B",
};
const rateLimitFixture = process.env.CENTRAL_RATE_LIMIT_FIXTURE === "1";
if (rateLimitFixture)
  accounts["outro-grupo@fixture.invalid"] = {
    role: "PRESIDENTE",
    blocked: false,
    group: true,
    tenant: alternateTenant,
  };

function billingReadFixture(pathname, tenant) {
  const id = `subscription-${tenant.id}`;
  const access = { canAccess: true, blocked: false, source: "PAID", accessStatus: "ATIVO" };
  const financialStatus = { code: "PAGO", label: "Pago" };
  const subscription = {
    id,
    tenantId: tenant.id,
    planKey: "monthly_essential",
    status: "active",
    interval: "month",
    amount: 15000,
    amountCents: 15000,
    access,
    financialStatus,
    invoices: [],
  };
  const emptyPage = { items: [], page: { limit: 10, hasMore: false, nextCursor: null } };
  if (pathname === "/billing/plans") return { plans: [], meta: {} };
  if (pathname === "/billing/capabilities")
    return {
      tenantId: tenant.id,
      subscriptionId: id,
      capabilities: { canViewHistory: true, canPay: true, operationPending: false },
    };
  if (pathname === `/billing/subscription/tenant/${tenant.id}`) return subscription;
  if (pathname === `/billing/subscription/${id}/status`)
    return { access, active: true, financialStatus };
  if (pathname === `/billing/subscription/${id}/overview`)
    return { subscription, access, financialStatus };
  if (pathname === `/billing/subscription/${id}/benefits`)
    return {
      ...emptyPage,
      initialTrial: { evidence: "UNAVAILABLE", originalDays: null },
      currentCouponTerms: null,
    };
  if (["events", "invoices"].some((area) => pathname === `/billing/subscription/${id}/${area}`))
    return emptyPage;
  return null;
}

const tokenToEmail = new Map();

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://${host}:${port}`);
  console.error(`[fixture] ${req.method} ${url.pathname}`);
  if (url.pathname === "/health") return send(res, 200, { fixture: true });

  // Contratos públicos usados também pelo middleware e metadata no servidor.
  const publicRoute = url.pathname.match(/^\/public\/([^/]+)\/(tenant|seo|seo-resource)$/);
  if (publicRoute && req.method === "GET") {
    const [, slug, resource] = publicRoute;
    const tenant =
      rateLimitFixture && slug === alternateTenant.slug ? alternateTenant : primaryTenant;
    const knownTenant = slug === tenant.slug;
    if (resource === "seo-resource") {
      const hasResource = url.searchParams.has("athlete") || url.searchParams.has("tournament");
      return send(res, 200, { exists: knownTenant && !hasResource });
    }
    if (!knownTenant) return send(res, 404, { message: "Grupo de fixture inexistente" });
    if (resource === "tenant") return send(res, 200, { ...tenant, themeKey: "default" });
    return send(res, 200, {
      slug: tenant.slug,
      indexable: false,
      reason: "insufficient_content",
      paths: [],
    });
  }

  if (url.pathname === "/auth/login" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const credentials = JSON.parse(body || "{}");
    const email = String(credentials.email || "").toLowerCase();
    if (!accounts[email] || credentials.password !== password) {
      return send(res, 401, { message: "Credenciais de fixture inválidas" });
    }
    const accessToken = token(email);
    tokenToEmail.set(accessToken, email);
    return send(res, 200, { accessToken, refreshToken: `fixture-refresh:${email}` });
  }

  const accessToken = String(req.headers.authorization || "").replace(/^Bearer /, "");
  const email = tokenToEmail.get(accessToken);
  const account = email && accounts[email];
  if (!account) return send(res, 401, { message: "Fixture sem sessão" });

  const tenant = account.tenant ?? primaryTenant;
  if (rateLimitFixture && url.pathname.startsWith("/billing/")) {
    if (req.method !== "GET")
      return send(res, 405, { message: "Fixture aceita somente consultas" });
    if (req.headers["x-tenant-slug"] !== tenant.slug)
      return send(res, 403, { message: "Grupo fora do escopo da fixture" });
    const body = billingReadFixture(url.pathname, tenant);
    return body
      ? send(res, 200, body)
      : send(res, 404, { message: "Consulta inexistente na fixture" });
  }

  // In integrated homologation only, every billing request reaches the real Nest API.
  if (integratedBilling && url.pathname.startsWith("/billing/")) {
    let body = "";
    for await (const chunk of req) body += chunk;
    try {
      const upstream = await fetch(`http://127.0.0.1:4318${url.pathname}${url.search}`, {
        method: req.method,
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
          "x-tenant-slug": String(req.headers["x-tenant-slug"] || ""),
        },
        body: ["GET", "HEAD"].includes(req.method) ? undefined : body,
      });
      res.writeHead(upstream.status, {
        "content-type": "application/json",
        "cache-control": "no-store",
      });
      return res.end(await upstream.text());
    } catch {
      return send(res, 503, { message: "Backend de homologação indisponível" });
    }
  }

  if (url.pathname === "/auth/me") {
    return send(res, 200, {
      id: `fixture-${account.role.toLowerCase()}`,
      name: "Usuário Fixture",
      image: "/images/avatar_padrao_admin.png",
      email,
      role: account.role,
      tenantId: account.group ? tenant.id : null,
      tenantSlug: account.group ? tenant.slug : null,
      emailVerified: true,
    });
  }
  if (url.pathname === "/admin/hub") {
    return send(
      res,
      200,
      account.group
        ? [
            {
              tenantId: tenant.id,
              tenantSlug: tenant.slug,
              tenantName: tenant.name,
              role: account.role,
              subscription: {
                status: account.blocked ? "BLOQUEADO" : "ATIVO",
                blocked: account.blocked,
              },
            },
          ]
        : []
    );
  }
  if (url.pathname === "/admin/access") {
    if (!account.group || req.headers["x-tenant-slug"] !== tenant.slug) {
      return send(res, 403, { message: "Grupo não autorizado" });
    }
    return send(res, 200, {
      allowed: !account.blocked,
      blocked: account.blocked,
      status: account.blocked ? "BLOQUEADO" : "ATIVO",
      reason: account.blocked ? "Assinatura bloqueada" : null,
      tenant,
      role: account.role,
    });
  }
  if (url.pathname === "/me") {
    return send(res, 200, {
      user: { id: `fixture-${account.role.toLowerCase()}`, email },
      tenant: account.group ? { tenantId: tenant.id, tenantSlug: tenant.slug } : null,
      membership: account.group ? { role: account.role, status: "APROVADO" } : null,
      athlete: null,
    });
  }
  if (account.blocked || !account.group) {
    return send(res, 403, { message: "Acesso ao grupo bloqueado" });
  }
  if (url.pathname === "/admin/about" && req.method === "GET") {
    return send(res, 200, {
      data: {
        nome: tenant.name,
        presidente: { nome: "Presidente Fixture", email: "presidente@fixture.invalid" },
      },
    });
  }
  if (url.pathname === "/admin/administradores" && req.method === "GET") {
    return send(res, 200, {
      slots: [
        { role: "PRESIDENTE", status: "ACTIVE", name: "Presidente Fixture" },
        { role: "VICE_PRESIDENTE", status: "EMPTY" },
        { role: "DIRETOR_FUTEBOL", status: "EMPTY" },
        { role: "DIRETOR_FINANCEIRO", status: "EMPTY" },
      ],
    });
  }
  if (url.pathname === "/admin/solicitacoes/count") {
    return send(res, 200, { count: 2 });
  }
  if (url.pathname === "/admin/mensalistas/requests/count") {
    return send(res, 200, { total: 1 });
  }
  return send(res, 404, { message: `Fixture sem contrato: ${req.method} ${url.pathname}` });
});

server.listen(port, host, () => console.log(`Admin fixture listening on ${host}:${port}`));
