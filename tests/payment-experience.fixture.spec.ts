import { test, expect } from "@playwright/test";
import { installGuide, login } from "./fixtures/guide-continuity";
import { openSubscriptionCentral } from "./fixtures/subscription-central";

test.use({ hasTouch: true });

const before = process.env.PAYMENT_CAPTURE_BASELINE === "1";
const scenarios = (["month", "year"] as const).flatMap((interval) =>
  [1280, 1366, 768, 423, 390, 320].map((width) => ({ interval, width }))
);
for (const { interval, width } of scenarios) {
  const baseCents = interval === "month" ? 15000 : 150000;
  const planKey = interval === "month" ? "monthly_essential" : "yearly_essential";
  const planLabel = interval === "month" ? "Essencial Mensal" : "Essencial Anual";
  test(`escolha de pagamento, cupom e foco ${interval} ${width}px`, async ({ page }, info) => {
    test.setTimeout(180000);
    const height = width === 423 ? 520 : width === 1366 ? 560 : 900;
    await page.setViewportSize({ width, height });
    if (width === 423) await page.emulateMedia({ reducedMotion: "reduce" });
    const guide = await installGuide(page);
    // O tema é público. O servidor genérico de fixture exige autenticação antes
    // desse contrato; o WebKit pode revalidá-lo durante as interações do modal.
    await page.route("**/api/public/grupo-fixture/tenant", (route) =>
      route.fulfill({ json: { themeKey: "default" } })
    );
    Object.assign(guide.state, {
      dashboardInviteDismissedAt: "2026-11-21T12:00:00Z",
      preparationCelebratedAt: "2026-11-21T12:00:00Z",
      footballInvitePresentedAt: "2026-11-21T12:00:00Z",
      footballStartedAt: "2026-11-21T12:00:00Z",
    });
    let coupon = "",
      mode = "TESTE",
      pixPosts = 0,
      cardPosts = 0,
      applyPosts = 0,
      recurringLinked = false;
    let remoteState = "authorized",
      replacePending = false;
    let returnCheckout = false;
    let operationPending = false;
    let leaveOperationPending = false;
    const checkoutUrl =
      "https://www.mercadopago.com.br/subscriptions/checkout?preapproval_id=fixture-only";
    let replacementConsent: { automatic: boolean; replacementToken?: string } | undefined;
    const access = {
      canAccess: true,
      blocked: false,
      source: "TRIAL",
      accessStatus: "TESTE",
      effectiveAccessUntil: "2027-01-15T12:00:00Z",
    };
    const pricing = () => ({
      baseAmountCents: baseCents,
      totalCents: coupon ? baseCents * 0.8 : baseCents,
      recurringAmountCents: baseCents,
      discountCents: coupon ? baseCents * 0.2 : 0,
      discountPct: coupon ? 20 : 0,
      isFirstPayment: true,
      firstPaymentDiscountApplied: Boolean(coupon),
      recurringDiscountApplied: false,
    });
    const subscription = () => ({
      id: "fixture-sub",
      tenantId: "fixture-tenant",
      planKey,
      interval,
      amount: baseCents,
      mpPreapprovalId: recurringLinked ? "fixture-recurring" : undefined,
      status: mode === "TESTE" ? "trialing" : "past_due",
      couponCode: coupon || undefined,
      trialEnd: "2027-01-15T12:00:00Z",
      pricingPreview: pricing(),
      access,
      financialStatus: { code: mode, label: mode === "TESTE" ? "Em teste" : "Vencido" },
    });
    await page.route("**/api/admin/billing/**", async (route) => {
      const url = new URL(route.request().url()),
        path = url.pathname;
      let body: any;
      if (route.request().method() === "POST") {
        if (path.endsWith("apply-coupon")) {
          applyPosts++;
          coupon = route.request().postDataJSON().couponCode;
          body = subscription();
        } else if (path.endsWith("/pix")) {
          pixPosts++;
          body = {
            invoice: { id: "fixture-invoice", amount: pricing().totalCents, status: "pending" },
            pricing: pricing(),
            pix: {
              qrCode: "PIX-FICTICIO-SEM-VALOR-PARA-PAGAMENTO",
              expiresAt: "2099-01-15T12:00:00Z",
            },
          };
        } else if (path.endsWith("activate")) {
          cardPosts++;
          if (leaveOperationPending) operationPending = true;
          replacementConsent = route.request().postDataJSON().checkoutAuthorization;
          if (returnCheckout) return route.fulfill({ json: { checkoutUrl, pricing: pricing() } });
          await new Promise((resolve) => setTimeout(resolve, 700));
          return route.fulfill({
            status: 409,
            json: { message: "Provedor simulado: checkout não iniciado nesta verificação." },
          });
        } else return route.fulfill({ status: 400, json: { message: "Operação fora da fixture" } });
      } else if (path.includes("/coupon/"))
        body = {
          valid: path.endsWith("/VALIDO"),
          discountPct: 20,
          extraTrialDays: 5,
          priceWithCouponCents: baseCents * 0.8,
          recurringAmountCents: baseCents,
          couponAppliesToRecurring: false,
        };
      else if (path.endsWith("plans"))
        body = {
          plans: [
            {
              key: planKey,
              label: planLabel,
              interval,
              amount: baseCents / 100,
              features: [],
            },
          ],
          meta: {},
        };
      else if (path.endsWith("capabilities"))
        body = {
          tenantId: "fixture-tenant",
          subscriptionId: "fixture-sub",
          capabilities: {
            canViewHistory: true,
            canPay: true,
            canUseRecurring: !operationPending,
            canUsePix: !operationPending,
            canApplyCoupon: !coupon,
            canChangePlan: false,
            canCancel: true,
            operationPending,
          },
        };
      else if (path.endsWith("recurring-status") && remoteState === "unavailable")
        return route.fulfill({ status: 503, json: { message: "Falha temporária simulada" } });
      else if (path.endsWith("recurring-status"))
        body = {
          state: remoteState,
          overlapRisk: remoteState === "authorized",
          replacementRequired: replacePending,
          replacementToken: replacePending ? "fixture-revision" : undefined,
          canReplacePending: remoteState === "pending",
          protectedUntil: access.effectiveAccessUntil,
          scheduledStartDate: returnCheckout ? access.effectiveAccessUntil : undefined,
        };
      else if (path.endsWith("status"))
        body = {
          active: false,
          preapproval: recurringLinked ? "authorized" : "pending",
          access,
          financialStatus: subscription().financialStatus,
        };
      else if (path.endsWith("overview"))
        body = {
          subscription: {
            ...subscription(),
            amountCents: baseCents,
            createdAt: "2026-11-01T12:00:00Z",
          },
          access,
          financialStatus: subscription().financialStatus,
          invoices: { pending: mode === "TESTE" ? 0 : 1, confirmed: 0 },
          historyAvailable: true,
          financialOverview: { state: mode === "TESTE" ? "FREE_PERIOD" : "OVERDUE" },
        };
      else if (path.includes("/subscription/tenant")) body = subscription();
      else body = { items: [], page: { limit: 10, hasMore: false, nextCursor: null } };
      return route.fulfill({ json: body });
    });
    const groupReady = page.waitForResponse(
      (response) => new URL(response.url()).pathname === "/api/admin/access" && response.ok(),
      { timeout: 90000 }
    );
    await Promise.all([login(page), groupReady]);
    await expect
      .poll(
        async () =>
          (await page.context().cookies()).find(
            (cookie) => cookie.name === "fut7pro_admin_active_tenant"
          )?.value
      )
      .toBe("grupo-fixture");
    await openSubscriptionCentral(page);
    const payment = page.getByRole("button", {
      name: "Configurar pagamento",
      exact: true,
    });
    await expect(payment).toBeEnabled({ timeout: 30000 });
    await page.screenshot({
      path: info.outputPath(`${before ? "before" : "after"}-overview-${width}.png`),
      fullPage: true,
    });
    if (!before) {
      await expect(
        page.getByRole("link", { name: "Consultar benefícios", exact: true })
      ).toHaveCount(0);
      await expect(
        page.getByRole("link", { name: "Ver planos disponíveis", exact: true })
      ).toHaveCount(0);
    }
    await payment.focus();
    await page.keyboard.press("Enter");
    let dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    if (!before) {
      const rect = await dialog.boundingBox();
      expect(rect).not.toBeNull();
      expect(rect!.y).toBeGreaterThanOrEqual(0);
      expect(rect!.y + rect!.height).toBeLessThanOrEqual(height + 1);
      expect(rect!.x).toBeGreaterThanOrEqual(0);
      expect(rect!.x + rect!.width).toBeLessThanOrEqual(width + 1);
    }
    await page.screenshot({
      path: info.outputPath(`${before ? "before" : "after"}-payment-${width}.png`),
      fullPage: false,
    });
    if (before) {
      await page.keyboard.press("Escape");
      return;
    }
    await expect(dialog.getByRole("checkbox")).toHaveCount(0);
    const mercadoPago = dialog.getByRole("region", {
      name: "Mercado Pago - assinatura automática",
    });
    await expect(mercadoPago).toBeVisible();
    const logo = mercadoPago.locator("img");
    await expect(logo).toHaveAttribute("src", "/images/payments/mercado-pago-logo.png");
    await expect
      .poll(() => logo.evaluate((image: HTMLImageElement) => image.naturalWidth))
      .toBe(600);
    const imageResponse = await page.request.get("/images/payments/mercado-pago-logo.png");
    expect(imageResponse.ok()).toBe(true);
    expect(imageResponse.headers()["content-type"]).toContain("image/png");
    expect(
      await logo.evaluate((image: HTMLImageElement) => {
        const canvas = document.createElement("canvas");
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        return {
          width: image.naturalWidth,
          height: image.naturalHeight,
          alpha: context.getImageData(0, 0, 1, 1).data[3],
          fit: getComputedStyle(image).objectFit,
          renderedWidth: image.getBoundingClientRect().width,
          renderedHeight: image.getBoundingClientRect().height,
        };
      })
    ).toEqual({
      width: 600,
      height: 442,
      alpha: 0,
      fit: "contain",
      renderedWidth: 32,
      renderedHeight: 24,
    });
    await expect(
      dialog.getByText(
        interval === "month"
          ? /um mês de cada vez. No mês seguinte/
          : /um ano de cada vez. No ano seguinte/
      )
    ).toBeVisible();
    await expect(dialog.getByText(/Você já tem uma assinatura automática/)).toHaveCount(0);
    // Aguarda também as requisições de layout iniciadas antes da interação com a ajuda.
    await page.waitForLoadState("networkidle");
    const consoleErrors: string[] = [];
    const failedResources: string[] = [];
    page.on("response", (response) => {
      if (response.status() >= 400)
        failedResources.push(`${response.status()} ${new URL(response.url()).pathname}`);
    });
    page.on("pageerror", (error) => consoleErrors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error")
        consoleErrors.push(`${message.text()} ${message.location().url || ""}`);
    });
    const lowerHelp = dialog.getByRole("button", { name: "Qual a diferença entre as opções?" });
    const topHelp = dialog.getByRole("button", { name: "Ajuda: Entenda as formas de pagamento" });
    const helpPanel = dialog.getByRole("region", { name: "Entenda as formas de pagamento" });
    await expect(topHelp).toHaveAttribute("aria-expanded", "false");
    expect(await lowerHelp.getAttribute("aria-controls")).toBe(
      await topHelp.getAttribute("aria-controls")
    );
    const backgroundScroll = await page.evaluate(() => scrollY);
    await dialog.getByRole("button", { name: "Pagar com PIX" }).focus();
    await page.keyboard.press("Tab");
    await expect(lowerHelp).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(topHelp).toHaveAttribute("aria-expanded", "true");
    await expect(helpPanel).toHaveCount(1);
    if (width === 423) {
      const duration = await helpPanel.evaluate((el) => getComputedStyle(el).transitionDuration);
      // A regra global usa 0,01 ms com !important para encerrar eventos de transição.
      expect(duration.split(",").every((value) => parseFloat(value) <= 0.00001)).toBe(true);
    }
    await expect(helpPanel).toContainText(interval === "month" ? "a cada mês" : "a cada ano");
    await expect(
      helpPanel.getByRole("heading", { name: "Entenda as formas de pagamento" })
    ).toBeInViewport();
    await expect(helpPanel.getByText("Dias gratuitos", { exact: true })).toBeVisible();
    await helpPanel.evaluate(async (element) => {
      await Promise.all(element.getAnimations().map((animation) => animation.finished));
    });
    await page.screenshot({ path: info.outputPath(`after-help-${width}.png`), fullPage: false });
    await topHelp.focus();
    await page.keyboard.press("Space");
    await expect(lowerHelp).toHaveAttribute("aria-expanded", "false");
    if (width <= 423) await topHelp.tap();
    else await topHelp.click();
    await expect(helpPanel).toBeVisible();
    await topHelp.click();
    await expect(helpPanel).not.toBeVisible();
    expect(await page.evaluate(() => scrollY)).toBe(backgroundScroll);
    expect(consoleErrors, failedResources.join("\n")).toEqual([]);
    await topHelp.focus();
    await page.keyboard.press("Tab");
    await expect(dialog.getByRole("button", { name: "Fechar modal" })).toBeFocused();
    expect(pixPosts + cardPosts + applyPosts).toBe(0);
    await expect(dialog.getByRole("heading", { name: /Cartão de crédito/ })).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: /Pagar com PIX/ })).toBeEnabled();
    await dialog.getByRole("button", { name: /Ver formas de pagamento/ }).click();
    await expect(dialog.getByRole("checkbox")).toBeFocused();
    await expect(
      dialog.getByRole("button", { name: "Continuar para o Mercado Pago" })
    ).toBeDisabled();
    await expect(dialog.getByRole("button", { name: /Pagar com PIX/ })).toHaveCount(0);
    await page.screenshot({ path: info.outputPath(`confirmation-${width}.png`), fullPage: false });
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Voltar às opções de pagamento" }).click();
    await dialog.getByText("Tem um cupom de desconto?").click();
    await dialog.getByLabel("Código do cupom").fill("INVALIDO");
    await dialog.getByRole("button", { name: "Aplicar cupom", exact: true }).click();
    await expect(dialog.getByText(/Este cupom não está disponível/)).toBeVisible();
    expect(applyPosts).toBe(0);
    await dialog.getByLabel("Código do cupom").fill("VALIDO");
    await dialog.getByRole("button", { name: "Aplicar cupom", exact: true }).click();
    await expect(dialog.getByRole("button", { name: /Pagar com PIX/ })).toBeEnabled();
    await expect(
      dialog.getByText(interval === "month" ? /120,00/ : /1\.200,00/).first()
    ).toBeVisible();
    await expect(
      dialog.getByText(interval === "month" ? /Depois:.*150,00/ : /Depois:.*1\.500,00/)
    ).toBeVisible();
    await dialog.getByRole("button", { name: /Ver formas de pagamento/ }).click();
    await expect(dialog.getByRole("checkbox")).not.toBeChecked();
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Continuar para o Mercado Pago" }).click();
    await expect(dialog.getByRole("button", { name: /Preparando assinatura/ })).toHaveAttribute(
      "aria-busy",
      "true"
    );
    await expect(dialog.getByText(/Provedor simulado/)).toBeVisible();
    const errorRect = await dialog.getByText(/Provedor simulado/).boundingBox();
    const actionRect = await dialog
      .getByRole("button", { name: "Continuar para o Mercado Pago" })
      .boundingBox();
    expect(errorRect!.y).toBeGreaterThanOrEqual(0);
    expect(errorRect!.y + errorRect!.height).toBeLessThanOrEqual(actionRect!.y + 2);
    expect(actionRect!.y - errorRect!.y - errorRect!.height).toBeLessThan(50);
    await page.screenshot({ path: info.outputPath(`action-error-${width}.png`), fullPage: false });
    expect(cardPosts).toBe(1);
    await dialog.getByRole("checkbox").uncheck();
    await expect(
      dialog.getByRole("button", { name: "Continuar para o Mercado Pago" })
    ).toBeDisabled();
    await dialog.getByRole("button", { name: "Voltar às opções de pagamento" }).click();
    await expect(dialog.getByText(/Provedor simulado/)).toHaveCount(0);
    await dialog.getByRole("button", { name: /Pagar com PIX/ }).click();
    await expect(page.getByLabel("Código PIX copia e cola")).toHaveValue(
      "PIX-FICTICIO-SEM-VALOR-PARA-PAGAMENTO"
    );
    await expect(
      page.getByRole("dialog").getByText(interval === "month" ? /120,00/ : /1\.200,00/)
    ).toBeVisible();
    expect(pixPosts).toBe(1);
    expect(applyPosts).toBe(1);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(payment).toBeFocused();
    mode = "VENCIDO";
    recurringLinked = true;
    await page.getByRole("button", { name: "Atualizar", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Regularizar pagamento", exact: true })
    ).toBeEnabled();
    await page.getByRole("button", { name: "Regularizar pagamento", exact: true }).click();
    await expect(page.getByRole("button", { name: "Pagar com PIX" })).toHaveAccessibleDescription(
      "Você já tem uma assinatura automática autorizada. Pagar com PIX não cancela essa assinatura."
    );
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await page.keyboard.press("Escape");
    for (const state of ["pending", "cancelled", "unknown", "unavailable"]) {
      remoteState = state;
      replacePending = state === "pending";
      await page.getByRole("button", { name: "Regularizar pagamento", exact: true }).click();
      dialog = page.getByRole("dialog");
      if (state === "unknown" || state === "unavailable") {
        await expect(
          dialog.getByText(/Não foi possível conferir sua assinatura automática/)
        ).toBeVisible();
        await expect(dialog.getByRole("button", { name: /Pagar com PIX/ })).toBeEnabled();
        await expect(dialog.getByRole("link", { name: "Falar com o suporte" })).toHaveCount(0);
        await expect(
          dialog.getByRole("button", { name: /Ver formas de pagamento/ })
        ).toBeDisabled();
        await page.screenshot({
          path: info.outputPath(`recurring-unknown-pix-available-${width}.png`),
          fullPage: false,
        });
      } else {
        await expect(dialog.getByRole("button", { name: /Pagar com PIX/ })).toBeEnabled();
        await expect(dialog.getByText(/Você já tem uma assinatura automática/)).toHaveCount(0);
        if (state === "pending") {
          await dialog.getByRole("button", { name: /Ver formas de pagamento/ }).click();
          await expect(
            dialog.getByText(/a tentativa anterior não concluída será encerrada/)
          ).toBeVisible();
          await dialog.getByRole("checkbox").check();
          await dialog.getByRole("button", { name: "Continuar para o Mercado Pago" }).click();
          await expect(dialog.getByText(/Provedor simulado/)).toBeVisible();
          expect(replacementConsent).toEqual({
            automatic: true,
            replacementToken: "fixture-revision",
          });
        }
      }
      await page.keyboard.press("Escape");
    }
    expect(cardPosts).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true
    );
    remoteState = "pending";
    replacePending = false;
    leaveOperationPending = true;
    await page.getByRole("button", { name: "Regularizar pagamento", exact: true }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Ver formas de pagamento" }).click();
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Continuar para o Mercado Pago" }).click();
    await expect(dialog.getByText("Estamos conferindo sua assinatura...")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Verificar novamente" })).toBeEnabled();
    await expect(dialog.getByText(/Provedor simulado/)).toHaveCount(0);
    await expect(dialog.getByRole("link", { name: "Falar com o suporte" })).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath(`pending-operation-${width}.png`),
      fullPage: false,
    });
    const pendingHelp = dialog.getByRole("button", {
      name: "Ajuda: Sobre a conferência da assinatura",
    });
    await pendingHelp.click();
    await expect(pendingHelp).toHaveAttribute("aria-expanded", "true");
    operationPending = false;
    leaveOperationPending = false;
    // A janela permanece aberta; somente o backend simulado muda de estado.
    await expect(dialog.getByText("Estamos conferindo sua assinatura...")).toHaveCount(0, {
      timeout: 20000,
    });
    await expect(dialog.getByRole("checkbox")).toBeEnabled();
    await expect(dialog.getByRole("checkbox")).not.toBeChecked();
    const continuedHelp = dialog.getByRole("button", {
      name: "Ajuda: Sobre a assinatura automática",
    });
    await expect(continuedHelp).toHaveAttribute("aria-expanded", "true");
    await continuedHelp.click();
    await dialog.getByRole("button", { name: "Voltar às opções de pagamento" }).click();
    await expect(dialog.getByRole("button", { name: "Pagar com PIX" })).toBeEnabled();
    expect(cardPosts).toBe(3);
    await page.keyboard.press("Escape");
    access.canAccess = false;
    access.source = "SUBSCRIPTION";
    await page.getByRole("button", { name: "Atualizar", exact: true }).click();
    await page.getByRole("button", { name: "Regularizar pagamento", exact: true }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Ajuda: Entenda as formas de pagamento" }).click();
    await expect(
      dialog
        .getByRole("region", { name: "Entenda as formas de pagamento" })
        .getByText("Dias gratuitos", { exact: true })
    ).toHaveCount(0);
    await page.keyboard.press("Escape");
    access.canAccess = true;
    access.source = "TRIAL";
    await page.getByRole("button", { name: "Atualizar", exact: true }).click();
    // O destino oficial é interceptado nesta fixture: nenhuma consulta ou operação real.
    await page.route(checkoutUrl, (route) =>
      route.fulfill({
        contentType: "text/html",
        body: "<title>Checkout simulado</title>",
      })
    );
    remoteState = "pending";
    replacePending = false;
    returnCheckout = true;
    await page.getByRole("button", { name: "Regularizar pagamento", exact: true }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Ver formas de pagamento" }).click();
    await expect(dialog.getByText(/contratar agora sem perder seus dias grátis/)).toBeVisible();
    await expect(dialog.getByRole("checkbox")).toHaveCount(1);
    await dialog.getByRole("checkbox").check();
    await dialog.getByRole("button", { name: "Continuar para o Mercado Pago" }).click();
    await expect(page).toHaveURL(checkoutUrl);
    expect(replacementConsent).toEqual({ automatic: true });
    expect(cardPosts).toBe(4);
  });
}
