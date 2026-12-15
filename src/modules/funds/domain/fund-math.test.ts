import { describe, expect, it } from "vitest";
import {
  computeSnapshotYields,
  feeCostEstimate,
  impliedEaBetween,
  ledgerBalanceAt,
  movementDelta,
  netContributions,
  outOfSyncSnapshots,
  periodReturn,
  snapshotYield,
  type FundMovement,
} from "./fund-math";

const mv = (p: Partial<FundMovement> & Pick<FundMovement, "id" | "date" | "amount">): FundMovement => ({
  type: "TRANSFER",
  incoming: true,
  counterpartAmount: null,
  ...p,
});

describe("movementDelta", () => {
  it("aporte (transferencia entrante) suma", () => {
    expect(movementDelta(mv({ id: "a", date: "2026-01-01", amount: 100 }))).toBe(100);
  });
  it("usa counterpartAmount si existe", () => {
    expect(movementDelta(mv({ id: "a", date: "2026-01-01", amount: 100, counterpartAmount: 25 }))).toBe(25);
  });
  it("retiro (transferencia saliente) resta", () => {
    expect(movementDelta(mv({ id: "a", date: "2026-01-01", amount: 100, incoming: false }))).toBe(-100);
  });
  it("YIELD respeta el signo", () => {
    expect(movementDelta(mv({ id: "a", date: "2026-01-01", amount: -30, type: "YIELD", incoming: false }))).toBe(-30);
  });
});

describe("ledgerBalanceAt", () => {
  const movements = [
    mv({ id: "t1", date: "2026-01-10", amount: 1_000_000 }),
    mv({ id: "y1", date: "2026-01-31", amount: 8_000, type: "YIELD", incoming: false }),
    mv({ id: "t2", date: "2026-02-15", amount: 200_000, incoming: false }),
  ];
  const opening = { balance: 500_000, date: "2026-01-01" };

  it("incluye apertura y movimientos hasta la fecha", () => {
    expect(ledgerBalanceAt(opening, movements, "2026-01-31")).toBe(1_508_000);
    expect(ledgerBalanceAt(opening, movements, "2026-02-28")).toBe(1_308_000);
  });
  it("ignora la apertura si es posterior", () => {
    expect(ledgerBalanceAt({ balance: 500_000, date: "2026-03-01" }, movements, "2026-01-31")).toBe(1_008_000);
  });
  it("excluye ids indicados (el YIELD del propio snapshot)", () => {
    expect(ledgerBalanceAt(opening, movements, "2026-01-31", new Set(["y1"]))).toBe(1_500_000);
  });
});

describe("snapshotYield", () => {
  it("es la diferencia con signo", () => {
    expect(snapshotYield(1_010_000, 1_000_000)).toBe(10_000);
    expect(snapshotYield(990_000.5, 1_000_000)).toBe(-9_999.5);
  });
});

describe("computeSnapshotYields", () => {
  it("cada snapshot solo aporta su rendimiento incremental", () => {
    const result = computeSnapshotYields([
      { id: "s1", date: "2026-01-31", balance: 1_010_000, baseBalance: 1_000_000 },
      { id: "s2", date: "2026-02-28", balance: 1_220_000, baseBalance: 1_200_000 },
    ]);
    expect(result.map((r) => r.yieldAmount)).toEqual([10_000, 10_000]);
  });

  it("ordena por fecha aunque lleguen desordenados", () => {
    const result = computeSnapshotYields([
      { id: "s2", date: "2026-02-28", balance: 1_025_000, baseBalance: 1_000_000 },
      { id: "s1", date: "2026-01-31", balance: 1_010_000, baseBalance: 1_000_000 },
    ]);
    expect(result.map((r) => [r.id, r.yieldAmount])).toEqual([
      ["s1", 10_000],
      ["s2", 15_000],
    ]);
  });

  it("insertar un snapshot intermedio reajusta el siguiente", () => {
    const before = computeSnapshotYields([
      { id: "s1", date: "2026-01-31", balance: 1_010_000, baseBalance: 1_000_000 },
      { id: "s3", date: "2026-03-31", balance: 1_030_000, baseBalance: 1_000_000 },
    ]);
    expect(before.map((r) => r.yieldAmount)).toEqual([10_000, 20_000]);
    const after = computeSnapshotYields([
      { id: "s1", date: "2026-01-31", balance: 1_010_000, baseBalance: 1_000_000 },
      { id: "s2", date: "2026-02-28", balance: 1_022_000, baseBalance: 1_000_000 },
      { id: "s3", date: "2026-03-31", balance: 1_030_000, baseBalance: 1_000_000 },
    ]);
    expect(after.map((r) => r.yieldAmount)).toEqual([10_000, 12_000, 8_000]);
    // La suma de rendimientos siempre lleva el libro al saldo del último extracto.
    expect(after.reduce((s, r) => s + r.yieldAmount, 0)).toBe(30_000);
  });

  it("admite pérdidas (rendimiento negativo) y cero", () => {
    const result = computeSnapshotYields([
      { id: "s1", date: "2026-01-31", balance: 990_000, baseBalance: 1_000_000 },
      { id: "s2", date: "2026-02-28", balance: 990_000, baseBalance: 1_000_000 },
    ]);
    expect(result.map((r) => r.yieldAmount)).toEqual([-10_000, 0]);
  });

  it("el libro cuadra con cada extracto", () => {
    const snaps = [
      { id: "s1", date: "2026-01-31", balance: 1_010_123.45, baseBalance: 1_000_000 },
      { id: "s2", date: "2026-02-28", balance: 1_515_000.1, baseBalance: 1_500_000 },
      { id: "s3", date: "2026-03-31", balance: 1_300_000, baseBalance: 1_280_000 },
    ];
    const result = computeSnapshotYields(snaps);
    let acc = 0;
    for (const r of result) {
      acc += r.yieldAmount;
      expect(Math.round((r.baseBalance + acc) * 100) / 100).toBe(r.balance);
    }
  });
});

describe("periodReturn", () => {
  it("sin flujos es la variación simple", () => {
    const r = periodReturn(1_000_000, 1_010_000, 0);
    expect(r.gain).toBe(10_000);
    expect(r.returnPct).toBeCloseTo(1, 10);
  });
  it("descuenta los aportes del período", () => {
    const r = periodReturn(1_000_000, 1_510_000, 500_000);
    expect(r.gain).toBe(10_000);
    expect(r.returnPct).toBeCloseTo((10_000 / 1_250_000) * 100, 10);
  });
  it("sin capital no hay retorno", () => {
    expect(periodReturn(0, 0, 0).returnPct).toBeNull();
  });
});

describe("impliedEaBetween", () => {
  it("anualiza el retorno del período", () => {
    const ea = impliedEaBetween(
      { date: "2026-01-01", balance: 1_000_000 },
      { date: "2027-01-01", balance: 1_100_000 },
      0,
    );
    expect(ea).toBeCloseTo(10, 6);
  });
  it("con aportes no confunde el aporte con rendimiento", () => {
    const ea = impliedEaBetween(
      { date: "2026-01-31", balance: 1_000_000 },
      { date: "2026-03-02", balance: 1_500_000 },
      500_000,
    );
    expect(ea).toBeCloseTo(0, 10);
  });
  it("null si las fechas no avanzan", () => {
    expect(impliedEaBetween({ date: "2026-01-01", balance: 1 }, { date: "2026-01-01", balance: 2 }, 0)).toBeNull();
  });
});

describe("feeCostEstimate", () => {
  it("calcula el costo anual y mensual", () => {
    expect(feeCostEstimate(10_000_000, 1.5)).toEqual({ yearly: 150_000, monthly: 12_500 });
  });
  it("null sin comisión o sin saldo", () => {
    expect(feeCostEstimate(10_000_000, null)).toBeNull();
    expect(feeCostEstimate(0, 1)).toBeNull();
  });
});

describe("netContributions", () => {
  it("suma aportes y resta retiros en (from, to]", () => {
    const movements = [
      mv({ id: "a", date: "2026-01-31", amount: 999 }),
      mv({ id: "b", date: "2026-02-10", amount: 300_000 }),
      mv({ id: "c", date: "2026-02-20", amount: 100_000, incoming: false }),
      mv({ id: "y", date: "2026-02-28", amount: 5_000, type: "YIELD", incoming: false }),
    ];
    expect(netContributions(movements, "2026-01-31", "2026-02-28")).toBe(200_000);
  });
});

describe("outOfSyncSnapshots", () => {
  const opening = { balance: 1_000_000, date: "2026-01-01" };
  const snapshots = [
    { date: "2026-01-31", balance: 1_010_000 },
    { date: "2026-02-28", balance: 1_120_000 },
  ];
  // Libro cuadrado: rendimiento de enero, aporte y rendimiento de febrero.
  const synced = [
    mv({ id: "y1", date: "2026-01-31", amount: 10_000, type: "YIELD", incoming: false }),
    mv({ id: "a1", date: "2026-02-10", amount: 100_000 }),
    mv({ id: "y2", date: "2026-02-28", amount: 10_000, type: "YIELD", incoming: false }),
  ];

  it("sin descuadres cuando el libro coincide con cada extracto", () => {
    expect(outOfSyncSnapshots(opening, synced, snapshots)).toEqual([]);
  });

  it("detecta un aporte registrado después con fecha anterior a los extractos", () => {
    const late = [...synced, mv({ id: "a0", date: "2026-01-15", amount: 50_000 })];
    expect(outOfSyncSnapshots(opening, late, snapshots)).toEqual(["2026-01-31", "2026-02-28"]);
  });

  it("tolera diferencias de centavos por redondeo", () => {
    const cents = [...synced, mv({ id: "c", date: "2026-02-20", amount: 0.4, type: "ADJUSTMENT", incoming: false })];
    expect(outOfSyncSnapshots(opening, cents, snapshots)).toEqual([]);
  });
});
