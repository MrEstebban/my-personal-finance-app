import { expect, test } from "@playwright/test";

/**
 * Humo: iniciar sesión → registrar un gasto desde el botón "Registrar" → el
 * gasto aparece en Movimientos, en el Resumen del mes y en el saldo de la cuenta.
 */
test("login → registrar gasto → aparece en Movimientos y Resumen", async ({ page }) => {
  const username = process.env.E2E_USERNAME!;
  const password = process.env.E2E_PASSWORD!;
  const note = `Almuerzo E2E ${Date.now()}`;

  await test.step("iniciar sesión", async () => {
    await page.goto("/movimientos");
    await expect(page).toHaveURL(/\/login/); // sin sesión, el proxy manda al login
    await page.getByLabel("Usuario").fill(username);
    await page.getByLabel("Contraseña").fill(password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/resumen$/);
    await expect(page.getByRole("heading", { level: 1, name: `Hola, ${process.env.E2E_DISPLAY_NAME}` })).toBeVisible();
  });

  await test.step("registrar un gasto", async () => {
    await page.getByRole("button", { name: "Registrar", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Registrar movimiento" });
    await expect(dialog.getByRole("radio", { name: "Gasto" })).toHaveAttribute("aria-checked", "true");
    await dialog.getByLabel(/^Monto/).fill("25000");
    await expect(dialog.getByLabel("Pagar con")).toContainText("Ahorros E2E"); // la predeterminada
    await dialog.getByLabel("Categoría").click();
    await page.getByRole("option", { name: "Restaurantes" }).click();
    await dialog.getByLabel("Nota (opcional)").fill(note);
    await dialog.getByRole("button", { name: "Guardar movimiento" }).click();
    await expect(dialog).toBeHidden();
  });

  await test.step("aparece en Movimientos", async () => {
    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Movimientos" }).click();
    await expect(page).toHaveURL(/\/movimientos/);
    const row = page.getByRole("row").filter({ hasText: note });
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Restaurantes");
    await expect(row).toContainText("Ahorros E2E");
    await expect(row).toContainText("25.000");
  });

  await test.step("aparece en el Resumen y descuenta el saldo", async () => {
    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Resumen" }).click();
    await expect(page).toHaveURL(/\/resumen/);
    await expect(page.getByText("Gastos del mes").locator("..")).toContainText("$ 25.000");
    await expect(page.getByText(note)).toBeVisible(); // "Últimos movimientos"

    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Cuentas" }).click();
    await expect(page.getByText("Ahorros E2E").locator("xpath=ancestor::*[contains(., '975.000')][1]")).toBeVisible();
  });
});
