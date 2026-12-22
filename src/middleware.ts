import { publicResourceStatus } from "@/lib/seo/public-preflight";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getToken } from "next-auth/jwt";
import { resolvePublicTenantSlug } from "@/utils/public-links";
import { isSuperAdminLegacyEnabled } from "@/lib/feature-flags";
import { buildWebCsp, WEB_SECURITY_HEADERS } from "@/lib/security/csp";
import { buildSecurityRequestHeaders } from "@/lib/security/requestHeaders";

const SUPERADMIN_LEGACY_PATHS = [
  "/superadmin/automacoes",
  "/superadmin/logs",
  "/superadmin/marketing",
  "/superadmin/monitoramento",
  "/superadmin/metricas/localizacao",
  "/superadmin/integracoes",
  "/superadmin/comunicacao/ajuda",
  "/superadmin/comunicacao/sugestoes",
];

const SUPERADMIN_PUBLIC_AUTH_PATHS = [
  "/superadmin/login",
  "/superadmin/mfa",
  "/superadmin/recuperar-senha",
];

const SUPERADMIN_SESSION_COOKIE_NAMES = [
  "next-auth.session-token-superadmin",
  "__Secure-next-auth.session-token-superadmin",
  "next-auth.session-token-superadmin-dev",
  "__Secure-next-auth.session-token-superadmin-dev",
];

function isLegacySuperAdminPath(pathname: string) {
  return SUPERADMIN_LEGACY_PATHS.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

function isSuperAdminPublicAuthPath(pathname: string) {
  return SUPERADMIN_PUBLIC_AUTH_PATHS.some(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
}

function shouldProtectSuperAdminPath(pathname: string) {
  return pathname.startsWith("/superadmin") && !isSuperAdminPublicAuthPath(pathname);
}

async function resolveSuperAdminToken(req: NextRequest) {
  for (const cookieName of SUPERADMIN_SESSION_COOKIE_NAMES) {
    const token = await getToken({
      req,
      secret: process.env.NEXTAUTH_SECRET,
      cookieName,
    });
    if (token) {
      return token;
    }
  }

  return getToken({
    req,
    secret: process.env.NEXTAUTH_SECRET,
  });
}

function applyWebSecurityHeaders(res: NextResponse, csp: string) {
  res.headers.set("Content-Security-Policy", csp);
  for (const header of WEB_SECURITY_HEADERS) {
    res.headers.set(header.key, header.value);
  }
  return res;
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Não mexa em headers de cache das APIs
  if (pathname.startsWith("/api")) {
    return NextResponse.next();
  }

  const nonce = crypto.randomUUID().replace(/-/g, "");
  const csp = buildWebCsp({ nonce });

  if (!isSuperAdminLegacyEnabled() && isLegacySuperAdminPath(pathname)) {
    const legacyResponse = new NextResponse("Not Found", {
      status: 404,
      headers: {
        "Cache-Control": "no-store, max-age=0, must-revalidate",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
    return applyWebSecurityHeaders(legacyResponse, csp);
  }

  if (shouldProtectSuperAdminPath(pathname)) {
    const token = await resolveSuperAdminToken(req);
    const role = String((token as { role?: string } | null)?.role || "").toUpperCase();

    if (!token || role !== "SUPERADMIN") {
      const loginUrl = new URL("/superadmin/login", req.url);
      const nextPath = `${pathname}${req.nextUrl.search || ""}`;
      if (nextPath && nextPath !== "/superadmin/login") {
        loginUrl.searchParams.set("next", nextPath);
      }
      return applyWebSecurityHeaders(NextResponse.redirect(loginUrl), csp);
    }
  }

  const adminMatch = pathname.match(/^\/([^/]+)\/admin(\/.*)?$/);
  if (adminMatch) {
    const redirectUrl = new URL("/admin/selecionar-racha", req.url);
    redirectUrl.search = req.nextUrl.search;
    return applyWebSecurityHeaders(NextResponse.redirect(redirectUrl, 308), csp);
  }

  let requestHeaders = new Headers(req.headers);
  const publicSlug = resolvePublicTenantSlug(pathname);
  if (publicSlug && ["GET", "HEAD"].includes(req.method)) {
    const status = await publicResourceStatus(publicSlug, pathname.slice(`/${publicSlug}`.length));
    if (status !== 200) {
      const title =
        status === 404 ? "Página não encontrada" : "Página temporariamente indisponível";
      const body = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} | Fut7Pro</title></head><body style="background:#111;color:#eee;font-family:system-ui;padding:3rem;max-width:44rem;margin:auto"><main><h1>${title}</h1><p>${status === 404 ? "O grupo ou recurso solicitado não está disponível neste endereço." : "Não foi possível consultar o grupo agora. Tente novamente em instantes."}</p><a href="https://www.fut7pro.com.br/" style="color:#f5c542">Ir para o Fut7Pro</a></main></body></html>`;
      return applyWebSecurityHeaders(
        new NextResponse(req.method === "HEAD" ? null : body, {
          status,
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            ...(status === 404 ? { "X-Robots-Tag": "noindex, follow" } : { "Retry-After": "60" }),
          },
        }),
        csp
      );
    }
  }
  if (publicSlug) {
    requestHeaders.set("x-public-tenant-slug", publicSlug);
  }
  // Header interno estável para resolver canonical por subrota no generateMetadata.
  requestHeaders.set("x-fut7pro-pathname", pathname);
  requestHeaders = buildSecurityRequestHeaders(requestHeaders, nonce, csp);

  const res = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  if (publicSlug === "vitrine") {
    res.headers.set("X-Robots-Tag", "noindex, follow");
  }

  if (pathname.startsWith("/admin") || pathname.startsWith("/superadmin") || adminMatch) {
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
  }

  // Cache para páginas (não-API) - só se não for API
  res.headers.set("Cache-Control", "public, max-age=0, must-revalidate");

  return applyWebSecurityHeaders(res, csp);
}

// reduz custo: não roda em _next/static, imagens, favicon, robots, sitemap
// IMPORTANTE: excluir APIs para não interferir nos headers de cache
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt|sitemap.xml|sitemaps|api).*)"],
};
