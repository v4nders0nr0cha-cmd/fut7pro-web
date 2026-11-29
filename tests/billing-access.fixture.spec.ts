import { expect, test } from "@playwright/test";
import { installGuide, login } from "./fixtures/guide-continuity";
import { openSubscriptionCentral } from "./fixtures/subscription-central";

for (const width of [1280, 390, 320]) {
  test(`assinatura respeita acesso oficial em ${width}px`, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width, height: 900 });
    const guide = await installGuide(page);
    Object.assign(guide.state, {
      dashboardInviteDismissedAt: "2026-11-21T12:00:00Z",
      preparationCelebratedAt: "2026-11-21T12:00:00Z",
      footballInvitePresentedAt: "2026-11-21T12:00:00Z",
      footballStartedAt: "2026-11-21T12:00:00Z",
    });
    let canAccess = false;
    const access = () => ({
      canAccess,
      blocked: !canAccess,
      accessStatus: canAccess ? "LIBERADO_POR_COMPENSACAO" : "EXPIRADO",
      source: canAccess ? "COMPENSATION" : "SUBSCRIPTION",
      effectiveAccessUntil: "2099-01-01T00:00:00Z",
      daysRemaining: 55,
      compensationActive: canAccess,
    });
    const subscription = () => ({
      id: "fixture-sub",
      tenantId: "fixture-tenant",
      planKey: "monthly_essential",
      interval: "month",
      amount: 15000,
      status: "past_due",
      requiresUpfront: false,
      marketingEnabled: false,
      financialStatus: { code: "PENDENTE", label: "Pendente" },
      access: access(),
      invoices: [],
    });
    await page.route("**/api/admin/billing/**", async (route) => {
      const path = new URL(route.request().url()).pathname;
      expect(route.request().method()).toBe("GET");
      await route.fulfill({
        json: path.endsWith("/plans")
          ? { plans: [], meta: {} }
          : path.endsWith("/capabilities")
            ? {
                tenantId: "fixture-tenant",
                subscriptionId: "fixture-sub",
                capabilities: {
                  canViewHistory: true,
                  canPay: true,
                  canUsePix: true,
                  canUseRecurring: true,
                },
              }
            : path.endsWith("/overview")
              ? {
                  subscription: { ...subscription(), amountCents: 15000 },
                  access: access(),
                  financialStatus: { code: "PENDENTE", label: "Pendente" },
                }
              : path.endsWith("/status")
                ? {
                    access: access(),
                    active: false,
                    financialStatus: { code: "PENDENTE", label: "Pendente" },
                  }
                : subscription(),
      });
    });
    const groupReady = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/admin/access" && response.ok(),
      { timeout: 90000 }
    );
    await Promise.all([login(page), groupReady]);
    await expect(page.getByTestId("admin-dashboard-card-monetizacao")).toBeVisible({
      timeout: 30000,
    });
    await expect
      .poll(
        async () =>
          (await page.context().cookies()).find(
            (cookie) => cookie.name === "fut7pro_admin_active_tenant"
          )?.value
      )
      .toBe("grupo-fixture");
    await openSubscriptionCentral(page);
    const payment = page.getByRole("button", { name: "Ver opções de pagamento", exact: true });
    await expect(payment).toBeEnabled({ timeout: 30000 });
    await page.goto("/admin/financeiro/planos-limites");
    await expect(page).toHaveURL(/\/admin\/assinatura$/, { timeout: 30000 });
    await expect(payment).toBeEnabled({ timeout: 30000 });
    const accessField = page.getByText("Seu acesso", { exact: true }).locator("..");
    await expect(accessField.getByText("Acesso bloqueado", { exact: true })).toBeVisible();
    await expect(page.getByText("Ativo", { exact: true })).toHaveCount(0);
    canAccess = true;
    await page.reload();
    const courtesyPayment = page.getByRole("button", {
      name: "Ver opções de pagamento",
      exact: true,
    });
    await expect(courtesyPayment).toBeEnabled({ timeout: 30000 });
    await expect(accessField.getByText("Acesso liberado", { exact: true })).toBeVisible();
    await expect(
      page
        .getByText("Status financeiro", { exact: true })
        .locator("..")
        .getByText("Confira seus pagamentos", { exact: true })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: "Regularizar pagamento" })).toHaveCount(0);
    await courtesyPayment.focus();
    await expect(courtesyPayment).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
  });
}
