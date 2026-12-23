import { getServerSession } from "next-auth/next";
import { getToken } from "next-auth/jwt";
import {
  cookies as nextCookies,
  headers as nextHeaders,
  type UnsafeUnwrappedCookies,
} from "next/headers";
import { authOptions } from "@/server/auth/admin-options";
import { superAdminAuthOptions } from "@/server/auth/superadmin-options";
import { resolveAuthRealm, type AuthRealm } from "@/lib/auth/realm";
import {
  ADMIN_ACTIVE_TENANT_COOKIE,
  LEGACY_ADMIN_ACTIVE_TENANT_COOKIE,
} from "@/lib/admin-tenant-cookie";
const TENANT_SCOPE_QUERY_KEYS = new Set(["tenantid", "tenantslug", "rachaid", "slug"]);
const BLOCKED_QUERY_KEYS = new Set([
  "include",
  "select",
  "where",
  "expand",
  "populate",
  "fields",
  "projection",
  "relations",
  "join",
  "orderby",
  "$where",
  "$select",
  "$expand",
]);
const DEFAULT_ALLOWED_QUERY_KEYS = new Set([
  "page",
  "pagesize",
  "limit",
  "offset",
  "cursor",
  "q",
  "search",
  "query",
  "status",
  "category",
  "severity",
  "priority",
  "type",
  "scope",
  "period",
  "year",
  "quarter",
  "month",
  "date",
  "from",
  "to",
  "startdate",
  "enddate",
  "sort",
  "order",
  "unread",
  "isread",
  "read",
  "count",
  "channel",
  "groupkey",
  "source",
  "view",
  "tab",
  "competencia",
  "action",
]);

type UserLike = {
  id: string;
  email?: string | null;
  name?: string | null;
  role?: string;
  authRealm?: AuthRealm;
  tenantId?: string;
  tenantSlug?: string | null;
  accessToken?: string;
  refreshToken?: string | null;
  accessTokenExp?: number | null;
};

type RequireUserScope = "any" | "athlete" | "admin" | "superadmin" | "adminOrSuperadmin";

type RequireUserOptions = {
  scope?: RequireUserScope;
};

const ADMIN_SESSION_COOKIE_CANDIDATES = [
  "__Secure-next-auth.session-token",
  "next-auth.session-token",
  "next-auth.session-token-dev",
];

const SUPERADMIN_SESSION_COOKIE_CANDIDATES = [
  `next-auth.session-token-superadmin${process.env.NODE_ENV === "development" ? "-dev" : ""}`,
  "next-auth.session-token-superadmin",
  "next-auth.session-token-superadmin-dev",
  "__Secure-next-auth.session-token-superadmin",
];

function decodeExp(token?: string | null): number | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], "base64").toString("utf8"));
    return typeof payload.exp === "number" ? payload.exp : null;
  } catch {
    return null;
  }
}

async function resolveRequestMeta() {
  const headers = await nextHeaders();
  const forwardedFor = headers.get("x-forwarded-for") || "";
  const ip = (forwardedFor.split(",")[0] || headers.get("x-real-ip") || "unknown").trim();
  const userAgent = (headers.get("user-agent") || "unknown").slice(0, 160);
  const path = headers.get("x-invoke-path") || headers.get("next-url") || "unknown";
  return { ip, userAgent, path };
}

async function logSuperAdminUnauthorized(reason: string) {
  const meta = await resolveRequestMeta();
  console.warn(
    `[security][superadmin][unauthorized] reason=${reason} ip=${meta.ip} path=${meta.path} ua="${meta.userAgent}"`
  );
}

type AuthScope = "admin" | "superadmin";

function resolveCookieCandidates(scope: AuthScope) {
  return scope === "superadmin"
    ? SUPERADMIN_SESSION_COOKIE_CANDIDATES
    : ADMIN_SESSION_COOKIE_CANDIDATES;
}

async function resolveTokenFromCookies(scope: AuthScope) {
  const [cookies, headers] = await Promise.all([await nextCookies(), await nextHeaders()]);
  for (const cookieName of resolveCookieCandidates(scope)) {
    try {
      const token = await getToken({
        req: {
          cookies,
          headers,
        } as any,
        cookieName,
      });
      if (token) {
        return token as any;
      }
    } catch {
      // ignore and try next candidate
    }
  }
  return null;
}

function tokenToUser(token: any, fallback?: UserLike | null): UserLike | null {
  if (!token) return null;
  const accessToken = String(token?.accessToken || "").trim();
  if (!accessToken) return null;

  const id = String(token?.id || token?.sub || fallback?.id || "").trim();
  if (!id) return null;

  const now = Math.floor(Date.now() / 1000);
  const accessTokenExp =
    (token?.accessTokenExp as number | null | undefined) ??
    fallback?.accessTokenExp ??
    decodeExp(accessToken);
  if (accessTokenExp && accessTokenExp <= now) {
    return null;
  }

  return {
    id,
    email: (token?.email as string | null | undefined) ?? fallback?.email ?? null,
    name: (token?.name as string | null | undefined) ?? fallback?.name ?? null,
    role: (token?.role as string | undefined) ?? fallback?.role,
    authRealm: resolveAuthRealm({
      role: (token?.role as string | undefined) ?? fallback?.role,
      authRealm: (token?.authRealm as string | undefined) ?? fallback?.authRealm,
    }),
    tenantId: (token?.tenantId as string | undefined) ?? fallback?.tenantId,
    tenantSlug: (token?.tenantSlug as string | null | undefined) ?? fallback?.tenantSlug ?? null,
    accessToken,
    refreshToken:
      (token?.refreshToken as string | null | undefined) ?? fallback?.refreshToken ?? null,
    accessTokenExp: accessTokenExp ?? null,
  };
}

async function mergeTokenUser(
  sessionUser: UserLike | null,
  scope: AuthScope
): Promise<UserLike | null> {
  if (!sessionUser) return null;
  if (sessionUser.accessToken) return sessionUser;

  try {
    const token = await resolveTokenFromCookies(scope);
    const fromToken = tokenToUser(token, sessionUser);
    return fromToken ?? sessionUser;
  } catch {
    return sessionUser;
  }
}

async function resolveSessionUser(session: unknown, scope: AuthScope): Promise<UserLike | null> {
  const sessionUser = (session as any)?.user ?? null;
  const merged = await mergeTokenUser(sessionUser, scope);
  if (!merged?.accessToken) return null;
  return merged;
}

async function resolveTokenOnlyUser(scope: AuthScope): Promise<UserLike | null> {
  const token = await resolveTokenFromCookies(scope);
  return tokenToUser(token, null);
}

function matchesUserScope(user: UserLike | null, scope: RequireUserScope) {
  if (!user) return false;
  if (scope === "any") return true;

  const realm = resolveAuthRealm({
    role: user.role,
    authRealm: user.authRealm,
  });

  if (scope === "athlete") return realm === "athlete";
  if (scope === "admin") return realm === "admin";
  if (scope === "superadmin") return realm === "superadmin";
  if (scope === "adminOrSuperadmin") return realm === "admin" || realm === "superadmin";
  return false;
}

export async function requireUser(options?: RequireUserOptions): Promise<UserLike | null> {
  const scope = options?.scope ?? "any";

  const adminTokenUser = await resolveTokenOnlyUser("admin");
  if (matchesUserScope(adminTokenUser, scope)) {
    return adminTokenUser;
  }

  const superAdminTokenUser = await resolveTokenOnlyUser("superadmin");
  if (matchesUserScope(superAdminTokenUser, scope)) {
    return superAdminTokenUser;
  }

  const adminSession = await getServerSession?.(authOptions as any);
  const adminUser = await resolveSessionUser(adminSession, "admin");
  if (matchesUserScope(adminUser, scope)) {
    return adminUser;
  }

  const superAdminSession = await getServerSession?.(superAdminAuthOptions as any);
  const superAdminUser = await resolveSessionUser(superAdminSession, "superadmin");
  if (matchesUserScope(superAdminUser, scope)) {
    return superAdminUser;
  }

  return null;
}

export async function requirePublicAthleteUser(): Promise<UserLike | null> {
  const user = await requireUser({ scope: "any" });
  if (!user) return null;

  const realm = resolveAuthRealm({
    role: user.role,
    authRealm: user.authRealm,
  });

  if (realm === "superadmin") {
    return null;
  }

  return user;
}

export async function requireSuperAdminUser(): Promise<UserLike | null> {
  const session = await getServerSession?.(superAdminAuthOptions as any);
  const user =
    (await resolveSessionUser(session, "superadmin")) ?? (await resolveTokenOnlyUser("superadmin"));
  if (!user) {
    await logSuperAdminUnauthorized("missing_session");
    return null;
  }

  const role = String(user.role || "").toUpperCase();
  if (role !== "SUPERADMIN") {
    await logSuperAdminUnauthorized("invalid_role");
    return null;
  }

  return user;
}

export function resolveTenantSlug(user: UserLike, slug?: string) {
  // Este helper possui muitos chamadores síncronos dentro de handlers assíncronos.
  // Next 15 mantém o acesso síncrono como ponte de compatibilidade; a migração
  // completa para async deve ocorrer antes de um futuro upgrade para Next 16.
  const cookieStore = nextCookies() as unknown as UnsafeUnwrappedCookies;
  const cookieSlug =
    cookieStore.get(ADMIN_ACTIVE_TENANT_COOKIE)?.value?.trim() ||
    cookieStore.get(LEGACY_ADMIN_ACTIVE_TENANT_COOKIE)?.value?.trim();
  const sessionSlug = String(user.tenantSlug || (user as any).slug || "").trim();
  const tenantId = String(user.tenantId || "").trim();
  const requestedSlug = String(slug || "").trim();

  // Segurança multi-tenant: o escopo ativo vem do cookie/hub; não permitimos
  // que query/body do client sobrescreva um tenant já definido na sessão.
  if (cookieSlug) return cookieSlug;
  if (sessionSlug) return sessionSlug;
  if (tenantId) return tenantId;
  if (requestedSlug) return requestedSlug;
  return null;
}

export function appendSafeQueryParams(
  source: URLSearchParams,
  target: URL,
  options?: { allowTenantKeys?: boolean; allowedKeys?: string[] }
) {
  const allowed = new Set(DEFAULT_ALLOWED_QUERY_KEYS);
  if (Array.isArray(options?.allowedKeys)) {
    options?.allowedKeys.forEach((key) => {
      const normalized = String(key || "")
        .trim()
        .toLowerCase();
      if (normalized) {
        allowed.add(normalized);
      }
    });
  }

  source.forEach((value, key) => {
    const normalizedKey = key.toLowerCase();
    if (!options?.allowTenantKeys && TENANT_SCOPE_QUERY_KEYS.has(normalizedKey)) {
      return;
    }
    if (BLOCKED_QUERY_KEYS.has(normalizedKey)) {
      return;
    }
    if (!allowed.has(normalizedKey)) {
      return;
    }
    target.searchParams.set(key, value);
  });
}

export function buildHeaders(
  user: UserLike,
  tenantSlug?: string,
  options?: { includeContentType?: boolean; includeTenantHeaders?: boolean }
) {
  const headers: Record<string, string> = {};
  const tenantId = String(user.tenantId || "").trim();
  const scopedTenant = String(tenantSlug || "").trim();
  const includeTenantHeaders = options?.includeTenantHeaders !== false;

  if (user.accessToken) {
    headers.Authorization = `Bearer ${user.accessToken}`;
  }

  if (includeTenantHeaders) {
    if (scopedTenant) {
      headers["x-tenant-slug"] = scopedTenant;
      // Mantem compatibilidade com endpoints que ainda validam x-tenant-id,
      // usando sempre o tenant explicitamente solicitado pelo fluxo atual.
      headers["x-tenant-id"] = scopedTenant;
    }

    if (!scopedTenant && tenantId) {
      headers["x-tenant-id"] = tenantId;
    }
  }

  if (options?.includeContentType) {
    headers["Content-Type"] = "application/json";
  }

  return headers;
}

export function forwardResponse(status: number, body: string | object, upstream?: Response) {
  const headers = new Headers();
  if (status === 429) {
    const retryAfter = upstream?.headers.get("Retry-After");
    if (retryAfter) headers.set("Retry-After", retryAfter);
  }

  if (typeof body === "object") {
    headers.set("Content-Type", "application/json");
    return new Response(JSON.stringify(body), { status, headers });
  }

  return new Response(body, { status, headers });
}

export function jsonResponse(data: object, init?: ResponseInit) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
}

export async function proxyBackend(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const bodyText = await response.text();

  let body: any = bodyText;
  try {
    body = JSON.parse(bodyText);
  } catch {
    // ignore JSON parse errors, fallback to text
  }

  return { response, body };
}
