import { expect, test, type Page } from "@playwright/test";

/**
 * Humo de tarjetas (paso 18.10): crear una tarjeta de crédito → gasto con la tarjeta → registrar el extracto del banco
 * → pago mínimo → la deuda baja en Tarjetas y aparece en Resumen.
 *
 * Comparte el usuario con la prueba de humo general: la compra va con fecha del mes anterior (no cambia los gastos
 * de este mes) y el pago sale de "Nómina E2E" (no cambia el saldo de "Ahorros E2E").
 */

/** Fecha de hoy en Bogotá (la de la app), como AAAA-MM-DD. */
function todayInBogota(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
}

/** El día `day` del mes que está `offset` meses antes del de `today`. */
function dayOfMonthBefore(today: string, offset: number, day: number): string {
  const [y, m] = today.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1 - offset, day));
  return date.toISOString().slice(0, 10);
}

async function nav(page: Page, name: string) {
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name }).click();
}

test("tarjeta de crédito: crear → gasto → extracto → pago mínimo → deuda en Tarjetas y Resumen", async ({ page }) => {
  const today = todayInBogota();
  // Registrada desde hace dos meses con corte el 28: siempre hay al menos un corte ya pasado (el del mes anterior).
  const startDate = dayOfMonthBefore(today, 2, 1);
  const purchaseDate = dayOfMonthBefore(today, 1, 20);
  const cardName = `Visa E2E ${Date.now() % 10_000}`;

  await test.step("iniciar sesión", async () => {
    await page.goto("/tarjetas");
    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel("Usuario").fill(process.env.E2E_USERNAME!);
    await page.getByLabel("Contraseña").fill(process.env.E2E_PASSWORD!);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/resumen$/);
  });

  await test.step("crear la tarjeta de crédito", async () => {
    await nav(page, "Tarjetas");
    await expect(page).toHaveURL(/\/tarjetas$/);
    await page.getByRole("button", { name: "Nueva tarjeta" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Nueva tarjeta" });
    await dialog.getByLabel("Nombre").fill(cardName);
    await dialog.getByLabel("Últimos 4 dígitos (opcional)").fill("4321");
    await dialog.getByLabel("Cupo (opcional)").fill("2000000");
    await dialog.getByLabel("Registrar desde").fill(startDate);
    await dialog.getByLabel("Día de corte").fill("28");
    await dialog.getByRole("spinbutton", { name: "Días después del corte" }).fill("15");
    await dialog.getByRole("button", { name: "Crear tarjeta" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("link", { name: cardName })).toBeVisible();
  });

  await test.step("registrar un gasto con la tarjeta", async () => {
    await page.getByRole("button", { name: "Registrar", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Registrar movimiento" });
    await dialog.getByLabel(/^Monto/).fill("300000");
    await dialog.getByLabel("Pagar con").click();
    await page.getByRole("option", { name: new RegExp(cardName) }).click();
    await dialog.getByLabel("Fecha").fill(purchaseDate);
    await dialog.getByLabel("Nota (opcional)").fill("Mercado con tarjeta E2E");
    await dialog.getByRole("button", { name: "Guardar movimiento" }).click();
    await expect(dialog).toBeHidden();
  });

  const tile = page.locator('[data-slot="card"]', { has: page.getByRole("link", { name: cardName }) });

  await test.step("registrar el extracto del banco (pago mínimo)", async () => {
    await expect(tile).toContainText("$ 300.000");
    await tile.getByRole("button", { name: "Registrar extracto" }).click();
    const dialog = page.getByRole("dialog", { name: new RegExp(`Registrar extracto · ${cardName}`) });
    await dialog.getByLabel("Pago mínimo").fill("30000");
    await dialog.getByRole("button", { name: "Guardar extracto" }).click();
    await expect(dialog).toBeHidden();
    await expect(tile).toContainText("$ 30.000");
  });

  await test.step("pagar el mínimo desde Nómina", async () => {
    await tile.getByRole("button", { name: "Pagar tarjeta" }).click();
    const dialog = page.getByRole("dialog", { name: new RegExp(`Pagar · ${cardName}`) });
    await expect(dialog.getByRole("radio", { name: /Pago mínimo/ })).toBeChecked();
    await expect(dialog.getByRole("textbox", { name: "Monto" })).toHaveValue("30.000");
    await dialog.getByLabel("Pagar desde").click();
    await page.getByRole("option", { name: /Nómina E2E/ }).click();
    await dialog.getByRole("button", { name: "Registrar pago" }).click();
    await expect(page.getByText("Pago de $ 30.000 registrado")).toBeVisible();
    await expect(dialog).toBeHidden();
  });

  await test.step("la deuda bajó y el mínimo quedó cubierto", async () => {
    await expect(tile).toContainText("Debes");
    await expect(tile).toContainText("$ 270.000");
    await expect(tile).toContainText("Mínimo cubierto");
  });

  await test.step("Resumen: widget de tarjetas y la deuda como pasivo", async () => {
    await nav(page, "Resumen");
    await expect(page).toHaveURL(/\/resumen/);
    const widget = page.locator('[data-slot="card"]', { has: page.getByText("Deuda y próximo pago") });
    await expect(widget).toContainText("Debes en 1 tarjeta");
    await expect(widget).toContainText("$ 270.000");
    await expect(page.getByText("Patrimonio hoy").locator("..")).toContainText("deudas");
  });

  await test.step("Movimientos: el pago es una transferencia con la tarjeta", async () => {
    await nav(page, "Movimientos");
    const row = page.getByRole("row").filter({ hasText: `Pago mínimo · ${cardName}` });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Transferencia");
    await expect(row).toContainText("4321");
  });
});
