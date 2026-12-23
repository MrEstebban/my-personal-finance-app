import { describe, expect, it } from "vitest";
import { loanReminderText, type LoanReminderItem } from "./messages";

const TODAY = "2026-12-23";

const item = (over: Partial<LoanReminderItem>): LoanReminderItem => ({
  kind: "TODAY",
  direction: "RECEIVABLE",
  counterparty: "Juan",
  upcoming: { date: TODAY, amount: 300_000, installment: 2 },
  overdue: null,
  ...over,
});

describe("loanReminderText", () => {
  it("hoy, pronto y atrasados, de cobro y de pago, con el ejemplo para registrar el abono", () => {
    const text = loanReminderText(
      [
        item({}),
        item({
          kind: "SOON",
          direction: "PAYABLE",
          counterparty: "Mamá <la>",
          upcoming: { date: "2026-12-25", amount: 1_000_000, installment: null },
          overdue: { lastDate: "2026-11-25", amount: 50_000, installments: 1 },
        }),
        item({
          kind: "OVERDUE",
          counterparty: "Pedro",
          upcoming: null,
          overdue: { lastDate: "2026-12-10", amount: 200_000, installments: 2 },
        }),
      ],
      TODAY,
      "https://finanzas.example.com/",
    );
    expect(text).toContain("<b>🔔 Recordatorio de préstamos</b>");
    expect(text).toMatch(/<b>Hoy<\/b>\n• Cobrar a Juan: \$\s?300\.000 \(cuota 2\)/);
    expect(text).toMatch(
      /<b>Pronto<\/b>\n• Pagar a Mamá &lt;la&gt;: \$\s?1\.000\.000 \(fecha acordada\) · el 25\/12\/2026 \(en 2 días\)/,
    );
    expect(text).toMatch(/⚠️ Además hay \$\s?50\.000 atrasados \(1 cuota\)/);
    expect(text).toMatch(/<b>⚠️ Atrasados<\/b>\n• Cobrar a Pedro: \$\s?200\.000 \(2 cuotas\) · venció el 10\/12\/2026/);
    expect(text).toContain("<code>juan me pagó 300000</code>");
    expect(text).toContain("https://finanzas.example.com/prestamos");
    expect(text).toContain("Configuración → Preferencias");
  });

  it("debo: el ejemplo es un abono que hago; mañana", () => {
    const text = loanReminderText(
      [
        item({
          kind: "SOON",
          direction: "PAYABLE",
          counterparty: "Tío Luis",
          upcoming: { date: "2026-12-24", amount: 150_000.4, installment: null },
        }),
      ],
      TODAY,
      "https://x.co",
    );
    expect(text).toContain("(mañana)");
    expect(text).toContain("<code>le pagué a tio_luis 150000</code>");
    expect(text).not.toContain("Atrasados");
  });
});
