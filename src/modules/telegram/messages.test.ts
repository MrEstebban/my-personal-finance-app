import { describe, expect, it } from "vitest";
import {
  BOT_COMMANDS,
  balancesText,
  dateLabel,
  escapeHtml,
  lastMovementsText,
  monthSummaryText,
  recordedText,
} from "./messages";

const TODAY = "2026-12-13";

describe("escapeHtml", () => {
  it("escapa caracteres especiales de HTML", () => {
    expect(escapeHtml("<b>A & B</b>")).toBe("&lt;b&gt;A &amp; B&lt;/b&gt;");
  });
});

describe("dateLabel", () => {
  it("usa hoy / ayer / fecha", () => {
    expect(dateLabel(TODAY, TODAY)).toBe("hoy (13/12/2026)");
    expect(dateLabel("2026-12-12", TODAY)).toBe("ayer (12/12/2026)");
    expect(dateLabel("2026-11-15", TODAY)).toBe("15/11/2026");
  });
});

describe("recordedText", () => {
  it("resume el movimiento y escapa la nota", () => {
    const text = recordedText(
      {
        type: "EXPENSE",
        amount: 25000,
        currency: "COP",
        date: TODAY,
        categoryName: "Restaurantes",
        accountName: "Nequi",
        note: "almuerzo <rico>",
      },
      TODAY,
      ["No encontré la cuenta @x"],
    );
    expect(text).toContain("Gasto registrado");
    expect(text).toMatch(/25\.000/);
    expect(text).toContain("Restaurantes");
    expect(text).toContain("almuerzo &lt;rico&gt;");
    expect(text).toContain("⚠️ No encontré la cuenta @x");
  });
});

describe("balancesText", () => {
  it("agrupa por entidad y totaliza COP aparte de USD", () => {
    const text = balancesText([
      { name: "Ahorros", currency: "COP", balance: 1000000, institutionName: "Bancolombia" },
      { name: "Nómina", currency: "COP", balance: 500000, institutionName: "Bancolombia" },
      { name: "Dólares", currency: "USD", balance: 100, institutionName: "Nu" },
    ]);
    expect(text).toContain("<b>Bancolombia</b>");
    expect(text).toMatch(/Total COP: \$\s?1\.500\.000/);
    expect(text).toContain("Total USD");
  });

  it("sin cuentas", () => {
    expect(balancesText([])).toContain("Aún no tienes cuentas");
  });
});

describe("monthSummaryText", () => {
  it("muestra neto negativo y porcentajes", () => {
    const text = monthSummaryText({
      month: "2026-12",
      income: 100000,
      expense: 200000,
      topCategories: [{ name: "Mercado", amount: 100000 }],
    });
    expect(text).toContain("🔴 Neto: <b>−");
    expect(text).toContain("Mercado");
    expect(text).toContain("(50 %)");
  });
});

describe("lastMovementsText", () => {
  it("pone signo según el tipo", () => {
    const text = lastMovementsText([
      {
        date: TODAY,
        type: "INCOME",
        typeLabel: "Ingreso",
        amount: 5000,
        currency: "COP",
        accountName: "Nequi",
        counterpartName: null,
        categoryName: null,
        note: null,
      },
      {
        date: TODAY,
        type: "EXPENSE",
        typeLabel: "Gasto",
        amount: 3000,
        currency: "COP",
        accountName: "Nequi",
        counterpartName: null,
        categoryName: "Transporte",
        note: "bus",
      },
    ]);
    expect(text).toMatch(/\+\$\s?5\.000/);
    expect(text).toMatch(/−\$\s?3\.000/);
  });
});

describe("BOT_COMMANDS", () => {
  it("cumple el formato de Telegram", () => {
    for (const c of BOT_COMMANDS) {
      expect(c.command).toMatch(/^[a-z0-9_]{1,32}$/);
      expect(c.description.length).toBeLessThanOrEqual(256);
    }
  });
});
