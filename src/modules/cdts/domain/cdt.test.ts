import { describe, expect, it } from "vitest";
import {
  accruedInterestToDate,
  cdtProjection,
  cdtStatus,
  defaultCdtName,
  elapsedPct,
  grossInterest,
  maturityDate,
  netInterest,
  periodicInterest,
  suggestedLiquidation,
  withholding,
} from "./cdt";

describe("CDT", () => {
  it("calcula la fecha de vencimiento", () => {
    expect(maturityDate("2026-01-15", 180)).toBe("2026-07-14");
    expect(maturityDate("2026-12-01", 90)).toBe("2027-03-01");
  });

  it("interés bruto, retención y neto", () => {
    // 10.000.000 × (1,12^(90/365) − 1) = 283.381,57
    const gross = grossInterest(10_000_000, 12, 90);
    expect(gross).toBeCloseTo(283_381.57, 1);
    expect(withholding(gross)).toBeCloseTo(11_335.26, 2);
    expect(netInterest(gross)).toBeCloseTo(272_046.31, 1);
    // un año exacto rinde la E.A.
    expect(grossInterest(5_000_000, 10, 365)).toBe(500_000);
    expect(withholding(500_000, 7)).toBe(35_000);
    expect(withholding(-10)).toBe(0);
  });

  it("proyección al vencimiento", () => {
    const p = cdtProjection({
      principal: 20_000_000,
      rateEa: 10.5,
      termDays: 180,
      withholdingPct: 4,
      interestPayment: "AT_MATURITY",
    });
    const gross = 20_000_000 * (Math.pow(1.105, 180 / 365) - 1);
    expect(p.gross).toBeCloseTo(gross, 1);
    expect(p.withholding).toBeCloseTo(gross * 0.04, 1);
    expect(p.total).toBeCloseTo(20_000_000 + gross * 0.96, 0);
    expect(p.periodic).toBeNull();
  });

  it("pago periódico (informativo): mensual en un CDT de 180 días", () => {
    const p = periodicInterest(12_000_000, 12, 180, "MONTHLY");
    expect(p?.periods).toBe(6);
    expect(p?.periodDays).toBe(30);
    // 12.000.000 × (1,12^(30/365) − 1) ≈ 93.611
    expect(p?.grossPerPeriod).toBeCloseTo(
      12_000_000 * (Math.pow(1.12, 30 / 365) - 1),
      1,
    );
    expect(p?.netPerPeriod).toBeCloseTo(p!.grossPerPeriod * 0.96, 1);
    expect(periodicInterest(1, 1, 360, "QUARTERLY")?.periods).toBe(4);
    expect(periodicInterest(1, 1, 360, "SEMIANNUAL")?.periods).toBe(2);
    expect(periodicInterest(1, 1, 360, "AT_MATURITY")).toBeNull();

    const total = cdtProjection({
      principal: 12_000_000,
      rateEa: 12,
      termDays: 180,
      withholdingPct: 4,
      interestPayment: "MONTHLY",
    });
    expect(total.gross).toBeCloseTo(p!.grossPerPeriod * 6, 2);
    // sin capitalizar rinde menos que al vencimiento
    expect(total.gross).toBeLessThan(grossInterest(12_000_000, 12, 180));
  });

  it("interés causado y avance del plazo", () => {
    expect(
      accruedInterestToDate(10_000_000, 12, "2026-01-01", 90, "2025-12-01"),
    ).toBe(0);
    expect(
      accruedInterestToDate(10_000_000, 12, "2026-01-01", 90, "2026-01-31"),
    ).toBeCloseTo(10_000_000 * (Math.pow(1.12, 30 / 365) - 1), 1);
    // con tope en el vencimiento
    expect(
      accruedInterestToDate(10_000_000, 12, "2026-01-01", 90, "2027-01-01"),
    ).toBe(grossInterest(10_000_000, 12, 90));
    expect(elapsedPct("2026-01-01", 90, "2026-01-31")).toBeCloseTo(33.3, 1);
    expect(elapsedPct("2026-01-01", 90, "2027-01-01")).toBe(100);
  });

  it("estado: vigente, vencido pendiente y liquidado", () => {
    expect(cdtStatus("2026-03-01", "2026-03-02", "ACTIVE")).toBe("ACTIVE");
    expect(cdtStatus("2026-03-02", "2026-03-02", "ACTIVE")).toBe("MATURED");
    expect(cdtStatus("2026-04-01", "2026-03-02", "ACTIVE")).toBe("MATURED");
    expect(cdtStatus("2026-04-01", "2026-03-02", "LIQUIDATED")).toBe(
      "LIQUIDATED",
    );
  });

  it("nombre por defecto", () => {
    expect(defaultCdtName("Bancolombia", 180)).toBe(
      "CDT Bancolombia · 180 días",
    );
    expect(defaultCdtName(null, 90)).toBe("CDT · 90 días");
  });

  it("liquidación sugerida en pesos enteros: completa al vencer, causada antes", () => {
    const terms = {
      principal: 10_000_000,
      rateEa: 12,
      termDays: 90,
      withholdingPct: 4,
      interestPayment: "AT_MATURITY" as const,
      startDate: "2026-01-01",
    };
    // Bruto 283.381,57 → 283.382; retención 4 % → 11.335.
    expect(suggestedLiquidation(terms, "2026-04-01")).toEqual({
      gross: 283_382,
      withholding: 11_335,
    });
    expect(suggestedLiquidation(terms, "2026-05-15")).toEqual({
      gross: 283_382,
      withholding: 11_335,
    });
    const early = suggestedLiquidation(terms, "2026-02-15");
    expect(early.gross).toBe(
      Math.round(
        accruedInterestToDate(10_000_000, 12, "2026-01-01", 90, "2026-02-15"),
      ),
    );
    expect(early.gross).toBeLessThan(283_382);
    expect(suggestedLiquidation(terms, "2025-12-31")).toEqual({
      gross: 0,
      withholding: 0,
    });
  });
});
