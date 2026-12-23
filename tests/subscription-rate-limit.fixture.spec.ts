import { expect, test, type Page } from "@playwright/test";

const billing = "/api/admin/billing";
const label = "Central de Assinatura";
const pages = [
  { name: "Benefícios", slug: "/beneficios" },
  { name: "Pagamentos", slug: "/pagamentos" },
  { name: "Planos", slug: "/planos" },
  { name: "Visão geral", slug: "" },
];

async function open(
  page: Page,
  origin: string,
  email = "presidente@fixture.invalid",
  slug = "grupo-fixture"
) {
  const headers = { Origin: origin };
  const login = await page.request.post("/api/auth/login", {
    headers,
    data: { email, password: "fixture-only-password" },
  });
  await expect(login).toBeOK();
  const { accessToken, refreshToken } = await login.json();
  const csrf = await page.request.get("/api/auth/csrf");
  await expect(csrf).toBeOK();
  const { csrfToken } = await csrf.json();
  const session = await page.request.post("/api/auth/callback/credentials", {
    headers,
    form: {
      email,
      accessToken,
      refreshToken,
      csrfToken,
      authProvider: "credentials",
      callbackUrl: `${origin}/admin/assinatura`,
      json: "true",
    },
  });
  await expect(session).toBeOK();
  const selectGroup = await page.request.post("/api/admin/hub/select", {
    headers,
    data: { slug },
  });
  await expect(selectGroup).toBeOK();

  await page.addInitScript(() => localStorage.setItem("cookie-consent", "accepted"));
  await page.goto("/admin/assinatura");
  await expect(page.getByRole("navigation", { name: label })).toBeVisible({ timeout: 30_000 });
}

test("mantém as consultas de assinatura isoladas entre abas, administradores e grupos", async ({
  browser,
  page,
  context,
  baseURL,
}, testInfo) => {
  test.setTimeout(180_000);
  expect(process.env.CENTRAL_RATE_LIMIT_FIXTURE).toBe("1");
  expect(baseURL).toMatch(/^https?:\/\/127\.0\.0\.1:/);
  const origin = new URL(baseURL!).origin;
  const contextOptions = {
    baseURL,
    ignoreHTTPSErrors: true,
    viewport: testInfo.project.use.viewport,
    isMobile: testInfo.project.use.isMobile,
    hasTouch: testInfo.project.use.hasTouch,
  };
  const adminContext = await browser.newContext(contextOptions);
  const groupContext = await browser.newContext(contextOptions);
  const secondTab = await context.newPage();
  const otherAdmin = await adminContext.newPage();
  const otherGroup = await groupContext.newPage();
  const failures: string[] = [];
  for (const tab of [page, secondTab, otherAdmin, otherGroup]) {
    tab.on("response", (response) => {
      if (new URL(response.url()).pathname.startsWith(billing) && response.status() >= 400)
        failures.push(`${response.status()} ${new URL(response.url()).pathname}`);
    });
  }

  try {
    await Promise.all([
      open(page, origin),
      open(otherAdmin, origin, "admin@fixture.invalid"),
      open(otherGroup, origin, "outro-grupo@fixture.invalid", "grupo-fixture-b"),
    ]);
    await secondTab.goto("/admin/assinatura/beneficios");
    await expect(secondTab.getByRole("navigation", { name: label })).toBeVisible({
      timeout: 30_000,
    });
    const read = async (tab: Page, tenantId: string) => {
      const response = await tab.request.get(`${billing}/subscription/tenant/${tenantId}`);
      expect(response.status()).toBe(200);
      expect(await response.json()).toMatchObject({ tenantId });
    };
    await Promise.all([
      read(page, "fixture-tenant"),
      read(secondTab, "fixture-tenant"),
      read(otherAdmin, "fixture-tenant"),
      read(otherGroup, "fixture-tenant-b"),
    ]);
    const offScope = await otherGroup.request.get(`${billing}/subscription/tenant/fixture-tenant`);
    expect(offScope.status()).toBe(403);

    for (let round = 0; round < 3; round++) {
      for (const tab of pages) {
        const nav = page.getByRole("navigation", { name: label });
        await nav.getByRole("link", { name: tab.name, exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`/admin/assinatura${tab.slug}$`));
      }
    }
    await Promise.all([page.reload(), secondTab.reload()]);
    await expect(page.getByRole("navigation", { name: label })).toBeVisible({ timeout: 30_000 });
    await expect(secondTab).toHaveURL(/\/admin\/assinatura\/beneficios$/);
    await expect(secondTab.getByRole("heading", { name: "Benefícios do grupo" })).toBeVisible({
      timeout: 30_000,
    });
    expect(failures).toEqual([]);
  } finally {
    await Promise.all([adminContext.close(), groupContext.close()]);
  }
});
