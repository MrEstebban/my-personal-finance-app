import { expect, test, type Page } from "@playwright/test";

/**
 * Humo de préstamos (paso 19.9): prestar con interés → el saldo en Préstamos y el patrimonio (prestar no lo baja: solo
 * suben los intereses) → registrar un abono y ver el reparto entre intereses y capital.
 *
 * Comparte el usuario con las demás pruebas de humo: el dinero sale de "Nómina E2E" y vuelve a ella (no cambia
 * "Ahorros E2E"), y prestar, abonar y los intereses no son gasto ni ingreso (no cambia "Gastos del mes").
 */

/** Fecha de hoy en Bogotá (la de la app), como AAAA-MM-DD. */
function todayInBogota(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(new Date());
}

/** El día `day` del mes que está `offset` meses antes del de `today`. */
function dayOfMonthBefore(today: string, offset: number, day: number): string {
  const [y, m] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 - offset, day)).toISOString().slice(0, 10);
}

async function nav(page: Page, name: string) {
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name }).click();
}

/** "Patrimonio hoy" del Resumen, en pesos. */
async function netWorth(page: Page): Promise<number> {
  await nav(page, "Resumen");
  await expect(page).toHaveURL(/\/resumen/);
  const card = page.locator('[data-slot="card"]', { has: page.getByText("Patrimonio hoy", { exact: true }) });
  const text = await card.locator("p").nth(1).innerText();
  return Number(text.replace(/[^\d]/g, ""));
}

test("préstamo con interés: prestar → saldo en Préstamos y patrimonio → abono con su reparto", async ({ page }) => {
  // Desde el día 1 de hace dos meses al 2 % mensual: ya cerraron dos periodos (el 1 del mes pasado y el de este mes),
  // así que se deben $ 1.000.000 + 2 × $ 20.000 de intereses.
  const startDate = dayOfMonthBefore(todayInBogota(), 2, 1);
  const person = `Juan E2E ${Date.now() % 10_000}`;
  const loanName = `Préstamo a ${person}`;
  let before = 0;

  await test.step("iniciar sesión y anotar el patrimonio", async () => {
    await page.goto("/prestamos");
    await expect(page).toHaveURL(/\/login/);
    await page.getByLabel("Usuario").fill(process.env.E2E_USERNAME!);
    await page.getByLabel("Contraseña").fill(process.env.E2E_PASSWORD!);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/resumen$/);
    before = await netWorth(page);
    expect(before).toBeGreaterThan(0);
  });

  await test.step("prestar $ 1.000.000 al 2 % mensual desde Nómina", async () => {
    await nav(page, "Préstamos");
    await expect(page).toHaveURL(/\/prestamos$/);
    await page.getByRole("button", { name: "Nuevo préstamo" }).first().click();
    const dialog = page.getByRole("dialog", { name: "Nuevo préstamo" });
    await expect(dialog.getByRole("radio", { name: /Presté/ })).toBeChecked();
    await dialog.getByLabel("¿A quién?").fill(person);
    await dialog.getByLabel("Monto").fill("1000000");
    await dialog.getByLabel("Fecha del préstamo").fill(startDate);
    await dialog.getByLabel("Sale de la cuenta").click();
    await page.getByRole("option", { name: /Nómina E2E/ }).click();
    await dialog.getByLabel("Tasa mensual").fill("2");
    await expect(dialog).toContainText("Interés del primer mes: $ 20.000");
    await dialog.getByRole("button", { name: "Registrar préstamo" }).click();
    await expect(page.getByText("Préstamo registrado")).toBeVisible();
    await expect(dialog).toBeHidden();
  });

  const row = page.getByRole("row").filter({ has: page.getByRole("link", { name: loanName }) });

  await test.step("Préstamos: lo que me deben, con los intereses de los dos meses", async () => {
    await expect(row).toContainText("$ 1.040.000");
    await expect(row).toContainText("incluye $ 40.000 de intereses");
    await expect(row).toContainText("2 % mensual sobre el saldo");
    await expect(row).toContainText("Al día");
  });

  await test.step("el patrimonio no baja al prestar: solo suben los intereses", async () => {
    expect(await netWorth(page)).toBe(before + 40_000);
  });

  await test.step("registrar un abono de $ 100.000: primero intereses, luego capital", async () => {
    await nav(page, "Préstamos");
    await row.getByRole("link", { name: loanName }).click();
    await expect(page.getByRole("heading", { level: 1, name: loanName })).toBeVisible();
    await page.getByRole("button", { name: "Registrar abono" }).click();
    const dialog = page.getByRole("dialog", { name: new RegExp(`${person} te abona`) });
    await dialog.getByLabel("Monto").fill("100000");
    await expect(dialog).toContainText("A intereses: $ 40.000 · a capital: $ 60.000");
    await dialog.getByLabel("Llega a la cuenta").click();
    await page.getByRole("option", { name: /Nómina E2E/ }).click();
    await dialog.getByRole("button", { name: "Registrar abono" }).click();
    await expect(page.getByText("Abono registrado: $ 40.000 a intereses y $ 60.000 a capital")).toBeVisible();
    await expect(dialog).toBeHidden();
  });

  await test.step("el detalle muestra el saldo y el reparto del abono", async () => {
    const owed = page.locator('[data-slot="card"]', { has: page.getByText(`${person} te debe`, { exact: true }) });
    await expect(owed).toContainText("$ 940.000");
    await expect(owed).toContainText("intereses $ 0");
    const payment = page
      .locator('[data-slot="card"]', { has: page.getByText("Abonos", { exact: true }) })
      .getByRole("row")
      .nth(1);
    await expect(payment).toContainText("$ 100.000");
    await expect(payment).toContainText("$ 40.000");
    await expect(payment).toContainText("$ 60.000");
  });

  await test.step("el abono es una transferencia: el patrimonio no cambia", async () => {
    expect(await netWorth(page)).toBe(before + 40_000);
  });
});
