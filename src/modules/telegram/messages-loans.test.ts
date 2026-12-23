import { describe, expect, it } from "vitest";
import {
  BOT_COMMANDS,
  HELP_TEXT,
  loanDraftText,
  loanRecordedText,
  loansText,
  loanUndoneText,
  type LoanChatSummary,
  type LoanLine,
} from "./messages";

const TODAY = "2026-12-23";

const payment: LoanChatSummary = {
  kind: "PAYMENT_IN",
  isNew: false,
  counterparty: "Juan <Pérez>",
  amount: 200_000,
  accountName: "Nequi",
  date: TODAY,
  split: { toInterest: 32_000, toPrincipal: 168_000 },
  owedAfter: 432_000,
  terms: null,
};

describe("textos de préstamos en el chat", () => {
  it("borrador de un abono que recibo: monto, cuenta, reparto y lo que quedaría", () => {
    const text = loanDraftText(payment, TODAY);
    expect(text).toContain("🤝 ¿Lo registro?");
    expect(text).toMatch(/Juan &lt;Pérez&gt; te abona: <b>\$\s?200\.000<\/b>/);
    expect(text).toContain("🏦 Llega a Nequi");
    expect(text).toMatch(/\$\s?32\.000 a intereses · \$\s?168\.000 a capital/);
    expect(text).toMatch(/te quedaría debiendo \$\s?432\.000/);
    expect(text).toContain("no son gasto ni ingreso");
  });

  it("préstamo nuevo que hago: sale de la cuenta y dice las condiciones", () => {
    const lend: LoanChatSummary = {
      ...payment,
      kind: "LEND",
      isNew: true,
      counterparty: "Carlos",
      amount: 1_000_000,
      split: null,
      owedAfter: 1_000_000,
      terms: "2 % mensual sobre el saldo",
    };
    const text = loanDraftText(lend, TODAY, ["Una nota"]);
    expect(text).toMatch(/Le prestas a Carlos: <b>\$\s?1\.000\.000<\/b>/);
    expect(text).toContain("🏦 Sale de Nequi");
    expect(text).toContain("📄 Préstamo nuevo: 2 % mensual sobre el saldo, cuando se pueda");
    expect(text).toContain("⚠️ Una nota");
  });

  it("debo: abono que hago y préstamo que me hacen (más)", () => {
    const out = loanDraftText({ ...payment, kind: "PAYMENT_OUT", counterparty: "Mamá" }, TODAY);
    expect(out).toMatch(/Le abonas a Mamá/);
    expect(out).toContain("Sale de Nequi");
    expect(out).toMatch(/Le quedarías debiendo a Mamá/);
    const more = loanDraftText({ ...payment, kind: "BORROW", counterparty: "Mamá", split: null }, TODAY);
    expect(more).toMatch(/Mamá te presta más/);
    expect(more).toContain("Llega a Nequi");
  });

  it("registrado y deshecho", () => {
    expect(loanRecordedText(payment, TODAY)).toMatch(/✅ Abono registrado[\s\S]*te abonó[\s\S]*te debe/);
    expect(loanRecordedText({ ...payment, kind: "LEND", split: null }, TODAY)).toContain("✅ Préstamo registrado");
    const undone = loanUndoneText({ ...payment, kind: "LEND", isNew: true, owedAfter: null, split: null }, TODAY);
    expect(undone).toContain("↩️ Préstamo eliminado");
    expect(undone).toContain("<s>");
    expect(undone).not.toContain("debe");
  });
});

describe("/prestamos", () => {
  const juan: LoanLine = {
    name: "Préstamo a Juan",
    counterparty: "Juan",
    direction: "RECEIVABLE",
    owed: 632_000,
    pendingInterest: 32_000,
    rate: "2 % mensual sobre el saldo",
    nextDue: null,
    overdue: false,
  };
  const mama: LoanLine = {
    ...juan,
    name: "Deuda con Mamá",
    counterparty: "Mamá",
    direction: "PAYABLE",
    owed: 900_000,
    pendingInterest: 0,
    rate: "Sin interés",
    nextDue: { date: "2026-12-01", amount: 300_000, installment: 1 },
    overdue: true,
  };

  it("me deben y debo, con totales, intereses, próximo y atrasos", () => {
    const text = loansText([juan, mama]);
    expect(text).toMatch(/<b>Te deben<\/b> · \$\s?632\.000/);
    expect(text).toMatch(/• Juan: <b>\$\s?632\.000<\/b> \(incluye \$\s?32\.000 de intereses\) · 2 % mensual/);
    expect(text).toMatch(/<b>Debes<\/b> · \$\s?900\.000/);
    expect(text).toMatch(/Próximo: \$\s?300\.000 \(cuota 1\) el 01\/12\/2026/);
    expect(text).toContain("⚠️ Atrasado");
    expect(text).toContain("<code>juan me pagó 100k</code>");
  });

  it("sin préstamos con saldo, cómo empezar; el ejemplo sigue al primero de la lista", () => {
    expect(loansText([])).toContain("No tienes préstamos con saldo");
    expect(loansText([mama])).toContain("<code>le pagué a mama 100k</code>");
  });

  it("el comando y la ayuda", () => {
    expect(BOT_COMMANDS.map((c) => c.command)).toContain("prestamos");
    expect(HELP_TEXT).toContain("<b>Préstamos</b>");
    expect(HELP_TEXT).toContain("/prestamos");
  });
});
