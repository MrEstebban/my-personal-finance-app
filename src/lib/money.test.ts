import { describe, expect, it } from "vitest";
import { formatMoney, formatMoneyCompact, parseAmountText, round2 } from "./money";

describe("parseAmountText", () => {
  it.each([
    ["25000", 25000],
    ["25.000", 25000],
    ["$ 6.667.000", 6667000],
    ["25k", 25000],
    ["25 mil", 25000],
    ["1,5M", 1500000],
    ["1.5 millones", 1500000],
    ["2 palos", 2000000],
    ["12.50", 12.5],
    ["1.234,56", 1234.56],
    ["1,234.56", 1234.56],
  ])("%s → %d", (input, expected) => {
    expect(parseAmountText(input)).toBe(expected);
  });

  it.each(["", "abc", "0", "-5", "12a"])("rechaza %j", (input) => {
    expect(parseAmountText(input)).toBeNull();
  });
});

describe("formatMoney", () => {
  it("formatea COP sin decimales", () => {
    expect(formatMoney(6667000)).toMatch(/^\$\s?6\.667\.000$/);
  });
});

describe("round2", () => {
  it("redondea a centavos", () => {
    expect(round2(1.005)).toBe(1.01);
    expect(round2(0.1 + 0.2)).toBe(0.3);
  });
});

describe("formatMoneyCompact", () => {
  it("escribe los miles siempre con «k» (es-CO mezcla «8 K» y «16 k»)", () => {
    expect([8_000, 16_000, 1_500_000].map((v) => formatMoneyCompact(v).replace(/\s/g, " "))).toEqual([
      "$8 k",
      "$16 k",
      "$1,5 M",
    ]);
  });
});
