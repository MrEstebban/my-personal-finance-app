import { describe, expect, it } from "vitest";
import {
  BOT_COMMANDS,
  HELP_TEXT,
  cardPaymentDraftText,
  cardPaymentRecordedText,
  cardPaymentUndoneText,
  cardsText,
  recordedText,
  type CardLine,
  type CardPaymentSummary,
} from "./messages";

const TODAY = "2026-12-16";

const visa: CardLine = {
  name: "Visa <Oro>",
  label: "Visa •••• 4321",
  kind: "CREDIT",
  accountName: "Visa Oro",
  debt: 850_000,
  creditInFavor: 0,
  deferred: 0,
  available: 4_150_000,
  creditLimit: 5_000_000,
  nextClosing: "2027-01-15",
  statement: {
    closingDate: "2026-12-15",
    dueDate: "2026-12-30",
    balance: 800_000,
    minimumPayment: 80_000,
    minimumRemaining: 30_000,
    remaining: 750_000,
    status: "PARTIAL",
    estimated: false,
  },
  spentThisMonth: null,
};

describe("cardsText (/tarjetas)", () => {
  it("muestra deuda, cupo, corte, extracto, fecha límite, mínimo pendiente y estado", () => {
    const text = cardsText([visa]);
    expect(text).toContain("Visa &lt;Oro&gt;");
    expect(text).toMatch(/Debes: <b>\$\s?850\.000<\/b>/);
    expect(text).toMatch(/Cupo disponible: \$\s?4\.150\.000 de \$\s?5\.000\.000/);
    expect(text).toContain("Próximo corte: 15/01/2027");
    expect(text).toMatch(/Extracto del 15\/12\/2026: \$\s?800\.000/);
    expect(text).toContain("Fecha límite: 30/12/2026");
    expect(text).toMatch(/Pago mínimo: \$\s?80\.000 \(faltan \$\s?30\.000\)/);
    expect(text).toContain("◐ Pago parcial");
    expect(text).toContain("pago tarjeta visa_oro minimo");
    expect(text).not.toContain("Diferido");
  });

  it("muestra lo diferido a cuotas que aún no se factura", () => {
    expect(cardsText([{ ...visa, deferred: 600_000 }])).toMatch(
      /Debes: <b>\$\s?850\.000<\/b>\nDiferido a cuotas: \$\s?600\.000 \(aún sin facturar\)/,
    );
  });

  it("extracto estimado sin mínimo, saldo a favor, débito y deuda total", () => {
    const estimated: CardLine = {
      ...visa,
      name: "Master",
      statement: {
        ...visa.statement!,
        minimumPayment: null,
        minimumRemaining: null,
        estimated: true,
        status: "OVERDUE",
      },
    };
    const inFavor: CardLine = { ...visa, name: "Amex", debt: 0, creditInFavor: 20_000, statement: null };
    const debit: CardLine = {
      ...visa,
      name: "Débito",
      kind: "DEBIT",
      accountName: "Nómina",
      statement: null,
      spentThisMonth: 45_000,
    };
    const text = cardsText([estimated, inFavor, debit]);
    expect(text).toContain("(estimado)");
    expect(text).toContain("sin registrar");
    expect(text).toContain("⚠️ Vencido");
    expect(text).toMatch(/Saldo a favor: <b>\$\s?20\.000/);
    expect(text).toMatch(/Débito \(Visa •••• 4321\) → Nómina · este mes \$\s?45\.000/);
    expect(text).toMatch(/Deuda total: \$\s?850\.000/);
  });

  it("sin tarjetas lo dice", () => {
    expect(cardsText([])).toContain("Aún no tienes tarjetas");
  });
});

describe("pago de tarjeta por chat", () => {
  const summary: CardPaymentSummary = {
    cardName: "Visa Oro",
    cardLabel: "Visa •••• 4321",
    kindLabel: "Pago mínimo",
    amount: 30_000,
    fromAccountName: "Nómina",
    date: TODAY,
    statement: { closingDate: "2026-12-15", dueDate: "2026-12-30", estimated: true },
  };

  it("el borrador pide confirmar, explica que no es un gasto y muestra el aviso", () => {
    const text = cardPaymentDraftText(summary, TODAY, "Es menos que el pago mínimo <x>");
    expect(text).toContain("¿Registro este pago?");
    expect(text).toMatch(/Pago mínimo: <b>\$\s?30\.000<\/b>/);
    expect(text).toContain("Desde Nómina");
    expect(text).toContain("hoy (16/12/2026)");
    expect(text).toContain("Extracto del 15/12/2026 (estimado) · fecha límite 30/12/2026");
    expect(text).toContain("no es un gasto");
    expect(text).toContain("⚠️ Es menos que el pago mínimo &lt;x&gt;");
  });

  it("registrado y deshecho", () => {
    expect(cardPaymentRecordedText({ ...summary, statement: null }, TODAY)).toContain("✅ Pago registrado");
    expect(cardPaymentUndoneText(summary, TODAY)).toContain("<s>");
  });
});

describe("gasto con tarjeta", () => {
  it("muestra la tarjeta en lugar de la cuenta", () => {
    const text = recordedText(
      {
        type: "EXPENSE",
        amount: 25_000,
        currency: "COP",
        date: TODAY,
        categoryName: null,
        accountName: "Nómina",
        cardLabel: "Débito •••• 1111",
        note: null,
      },
      TODAY,
    );
    expect(text).toContain("💳 Débito •••• 1111");
    expect(text).not.toContain("🏦 Nómina");
  });
});

describe("ayuda y comandos", () => {
  it("incluyen las tarjetas", () => {
    expect(BOT_COMMANDS.map((c) => c.command)).toEqual(expect.arrayContaining(["tarjetas", "pagar"]));
    expect(HELP_TEXT).toContain("@4321");
    expect(HELP_TEXT).toContain("pago tarjeta visa minimo @nomina");
    expect(HELP_TEXT).toContain("/tarjetas");
  });

  it("las descripciones de los comandos caben en el límite de Telegram (3–256)", () => {
    for (const c of BOT_COMMANDS) {
      expect(c.description.length).toBeGreaterThanOrEqual(3);
      expect(c.description.length).toBeLessThanOrEqual(256);
    }
  });
});
