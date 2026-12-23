import { describe, expect, it } from "vitest";
import { loanEventsFromLedger, owedFromBalance, type LedgerMovement } from "./ledger-events";

const LOAN = "loan";
const BANK = "bank";
const move = (m: Partial<LedgerMovement> & Pick<LedgerMovement, "id" | "type" | "amount">): LedgerMovement => ({
  date: "2026-11-01",
  accountId: LOAN,
  counterpartAccountId: null,
  counterpartAmount: null,
  ...m,
});

describe("lo que se debe según el saldo de la cuenta", () => {
  it("me deben: el saldo positivo; debo: el saldo negativo", () => {
    expect(owedFromBalance("RECEIVABLE", 720_000)).toBe(720_000);
    expect(owedFromBalance("PAYABLE", -1_540_000)).toBe(1_540_000);
  });
});

describe("loanEventsFromLedger", () => {
  const base = { accountId: LOAN, openingDate: "2026-10-05", interestIds: new Set<string>(), writeOffId: null };

  it("me deben: prestar desde el banco es desembolso y lo que me devuelven es abono", () => {
    const events = loanEventsFromLedger({
      ...base,
      direction: "RECEIVABLE",
      openingBalance: 0,
      movements: [
        move({
          id: "lend",
          type: "TRANSFER",
          amount: 1_000_000,
          accountId: BANK,
          counterpartAccountId: LOAN,
          date: "2026-10-05",
        }),
        move({ id: "pay", type: "TRANSFER", amount: 300_000, counterpartAccountId: BANK, date: "2026-11-10" }),
      ],
    });
    expect(events).toEqual([
      { kind: "DISBURSEMENT", date: "2026-10-05", amount: 1_000_000, id: "lend" },
      { kind: "PAYMENT", date: "2026-11-10", amount: 300_000, id: "pay" },
    ]);
  });

  it("debo: el saldo inicial negativo es lo que me prestaron; recibir más es desembolso y pagarle es abono", () => {
    const events = loanEventsFromLedger({
      ...base,
      direction: "PAYABLE",
      openingBalance: -2_000_000,
      movements: [
        move({ id: "more", type: "TRANSFER", amount: 500_000, counterpartAccountId: BANK, date: "2026-10-20" }),
        move({
          id: "pay",
          type: "TRANSFER",
          amount: 400_000,
          accountId: BANK,
          counterpartAccountId: LOAN,
          date: "2026-11-20",
        }),
      ],
    });
    expect(events.map((e) => [e.kind, e.amount])).toEqual([
      ["DISBURSEMENT", 2_000_000],
      ["DISBURSEMENT", 500_000],
      ["PAYMENT", 400_000],
    ]);
  });

  it("los intereses de la app no son eventos; el cierre es WRITE_OFF; un ajuste cuenta según su signo", () => {
    const events = loanEventsFromLedger({
      ...base,
      direction: "RECEIVABLE",
      openingBalance: 100_000,
      interestIds: new Set(["int"]),
      writeOffId: "loss",
      movements: [
        move({ id: "int", type: "YIELD", amount: 2_000, date: "2026-11-05" }),
        move({ id: "adj", type: "ADJUSTMENT", amount: -10_000, date: "2026-11-06" }),
        move({ id: "loss", type: "EXPENSE", amount: 92_000, date: "2026-12-01" }),
      ],
    });
    expect(events.map((e) => [e.kind, e.amount, e.id ?? null])).toEqual([
      ["DISBURSEMENT", 100_000, null],
      ["PAYMENT", 10_000, "adj"],
      ["WRITE_OFF", 92_000, "loss"],
    ]);
  });

  it('debo: los intereses (FEE) también se excluyen y "me la perdonaron" (ingreso) cierra la deuda', () => {
    const events = loanEventsFromLedger({
      ...base,
      direction: "PAYABLE",
      openingBalance: -300_000,
      interestIds: new Set(["fee"]),
      writeOffId: "gift",
      movements: [
        move({ id: "fee", type: "FEE", amount: 6_000, date: "2026-11-05" }),
        move({ id: "gift", type: "INCOME", amount: 306_000, date: "2026-12-01" }),
      ],
    });
    expect(events.map((e) => [e.kind, e.amount])).toEqual([
      ["DISBURSEMENT", 300_000],
      ["WRITE_OFF", 306_000],
    ]);
  });

  it("una transferencia entre monedas cuenta lo que llega a la cuenta del préstamo", () => {
    const events = loanEventsFromLedger({
      ...base,
      direction: "RECEIVABLE",
      openingBalance: 0,
      movements: [
        move({
          id: "usd",
          type: "TRANSFER",
          amount: 100,
          accountId: BANK,
          counterpartAccountId: LOAN,
          counterpartAmount: 400_000,
        }),
      ],
    });
    expect(events[0]).toMatchObject({ kind: "DISBURSEMENT", amount: 400_000 });
  });
});
