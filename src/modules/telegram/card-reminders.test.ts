import { describe, expect, it } from "vitest";
import { cardReminderText, type CardReminderItem } from "./messages";

const TODAY = "2026-12-16";
const item = (over: Partial<CardReminderItem>): CardReminderItem => ({
  kind: "SOON",
  cardName: "Visa Oro",
  dueDate: "2026-12-19",
  minimumRemaining: 80_000,
  remaining: 800_000,
  ...over,
});

describe("cardReminderText", () => {
  it("agrupa lo que vence hoy, pronto y lo vencido, con montos y fechas", () => {
    const text = cardReminderText(
      [
        item({ kind: "SOON" }),
        item({ kind: "TODAY", cardName: "Master <Nu>", dueDate: TODAY, minimumRemaining: null, remaining: 120_000 }),
        item({ kind: "OVERDUE", cardName: "Amex", dueDate: "2026-12-10", minimumRemaining: 30_000 }),
      ],
      TODAY,
      "https://finanzas.example.com/",
    );
    expect(text).toContain("🔔 Recordatorio de tarjetas");
    expect(text).toMatch(/<b>Vencen hoy<\/b>\n• Master &lt;Nu&gt;: total \$\s?120\.000 \(sin mínimo registrado\)/);
    expect(text).toMatch(
      /Visa Oro: mínimo \$\s?80\.000 \(total \$\s?800\.000\) · antes del 19\/12\/2026 \(en 3 días\)/,
    );
    expect(text).toMatch(/Vencidos sin cubrir el mínimo<\/b>\n• Amex: mínimo \$\s?30\.000/);
    expect(text).toContain("venció el 10/12/2026");
    expect(text).toContain("intereses de mora");
    expect(text).toContain("https://finanzas.example.com/tarjetas");
    expect(text).toContain("Configuración → Preferencias");
    // El ejemplo de pago usa la primera tarjeta del aviso.
    expect(text).toContain("pago tarjeta visa_oro minimo");
  });

  it("dice «mañana» cuando falta un día y omite los grupos vacíos", () => {
    const text = cardReminderText([item({ dueDate: "2026-12-17" })], TODAY, "https://x.co");
    expect(text).toContain("(mañana)");
    expect(text).not.toContain("Vencen hoy");
    expect(text).not.toContain("Vencidos");
  });

  it("sin mínimo registrado, el ejemplo de pago usa el total (el mínimo daría error)", () => {
    const text = cardReminderText([item({ minimumRemaining: null })], TODAY, "https://x.co");
    expect(text).toContain("pago tarjeta visa_oro total");
  });
});
