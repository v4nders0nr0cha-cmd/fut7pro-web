import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL || "https://app.fut7pro.com.br";
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/api/public/"],
        disallow: [
          "/api",
          "/admin",
          "/admin/login",
          "/superadmin",
          "/superadmin/login",
          "/login",
          "/entrar",
          "/register",
          "/esqueci-senha",
          "/confirmar-email",
          "/aguardando-aprovacao",
          "/*/login",
          "/*/entrar",
          "/*/register",
          "/*/esqueci-senha",
          "/*/confirmar-email",
          "/*/aguardando-aprovacao",
        ],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
