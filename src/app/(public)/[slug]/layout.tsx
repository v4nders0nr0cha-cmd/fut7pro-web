import { loadTenantIndexingPolicy, isTenantPathIndexable } from "@/lib/seo/tenant-indexing";
import type { Metadata } from "next";
import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { cache } from "react";
import { getApiBase } from "@/lib/get-api-base";
import { getRachaTheme } from "@/config/rachaThemes";
import { resolveCanonicalPathForPublicSlug } from "@/lib/seo/public-canonical";
import { resolvePublicPageSeo } from "@/lib/seo/public-page-seo";
import {
  isPrestacaoDeContasPathForSlug,
  PUBLIC_PATH_HEADER_CANDIDATES,
  resolvePathnameFromHeaders,
} from "./layout-path-utils";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const APP_URL = (process.env.NEXT_PUBLIC_APP_URL || "https://app.fut7pro.com.br").replace(
  /\/+$/,
  ""
);

const ROBOTS_PREVIEW_DIRECTIVES = {
  "max-video-preview": -1,
  "max-image-preview": "large",
  "max-snippet": -1,
} as const;

type PublicTenantLayoutData = {
  slug: string;
  name: string;
  themeKey: string;
};

const fetchPublicTenantLayoutData = cache(async (slug?: string | null) => {
  if (!slug) return null;
  const normalizedSlug = slug.trim().toLowerCase();
  if (!normalizedSlug) return null;

  try {
    const base = getApiBase().replace(/\/+$/, "");
    const res = await fetch(`${base}/public/${encodeURIComponent(normalizedSlug)}/tenant`, {
      cache: "no-store",
    });
    if (res.status === 404) {
      return null;
    }
    if (!res.ok) {
      return {
        slug: normalizedSlug,
        name: normalizedSlug,
        themeKey: getRachaTheme(null).key,
      } satisfies PublicTenantLayoutData;
    }
    const data = await res.json().catch(() => null);
    return {
      slug:
        String(data?.slug || normalizedSlug)
          .trim()
          .toLowerCase() || normalizedSlug,
      name: String(data?.name || normalizedSlug).trim() || normalizedSlug,
      themeKey: getRachaTheme(data?.themeKey ?? data?.theme_key).key,
    } satisfies PublicTenantLayoutData;
  } catch {
    return {
      slug: normalizedSlug,
      name: normalizedSlug,
      themeKey: getRachaTheme(null).key,
    } satisfies PublicTenantLayoutData;
  }
});

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug: rawSlug } = await params;
  const slug = rawSlug?.trim().toLowerCase() || "";
  const tenant = await fetchPublicTenantLayoutData(slug);
  const tenantName = tenant?.name || slug || "Fut7Pro";

  const hdrs = await headers();
  const canonicalPath = resolveCanonicalPathForPublicSlug(slug, [
    ...PUBLIC_PATH_HEADER_CANDIDATES.map((headerName) => hdrs.get(headerName)),
  ]);

  const canonicalUrl = `${APP_URL}${canonicalPath}`;
  const pageSeo = resolvePublicPageSeo(canonicalPath, tenantName);
  const title = pageSeo.title;
  const description = pageSeo.description;
  const policy = await loadTenantIndexingPolicy(slug);
  const shouldIndex =
    Boolean(tenant) && !pageSeo.noindex && isTenantPathIndexable(policy, canonicalPath);

  return {
    title: {
      default: title,
      template: `%s | ${tenantName}`,
    },
    description,
    alternates: {
      canonical: canonicalUrl,
    },
    robots: {
      index: shouldIndex,
      follow: true,
      googleBot: {
        index: shouldIndex,
        follow: true,
        ...ROBOTS_PREVIEW_DIRECTIVES,
      },
    },
    openGraph: {
      title,
      description,
      url: canonicalUrl,
      siteName: "Fut7Pro",
      type: "website",
      locale: "pt_BR",
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function PublicSlugLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tenant = await fetchPublicTenantLayoutData(slug ?? null);
  if (!tenant) {
    const hdrs = await headers();
    const requestPathname = resolvePathnameFromHeaders(hdrs);
    const requestedSlug = slug ?? "";

    // Permite que a rota de prestação pública trate slug inválido com UX dedicada,
    // em vez de cair no 404 genérico do framework.
    if (isPrestacaoDeContasPathForSlug(requestPathname, requestedSlug)) {
      return <div data-theme={getRachaTheme(null).key}>{children}</div>;
    }

    notFound();
  }
  return <div data-theme={tenant.themeKey}>{children}</div>;
}
