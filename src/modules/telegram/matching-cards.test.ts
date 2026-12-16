import { describe, expect, it } from "vitest";
import { cardAliases, matchCard, scoreCard, type MatchableCard } from "./matching";

const cards: MatchableCard[] = [
  { id: "visa", name: "Visa Oro", kind: "CREDIT", network: "VISA", last4: "4321" },
  { id: "master", name: "Master Nu", kind: "CREDIT", network: "MASTERCARD", last4: null },
  { id: "debito", name: "Débito Nómina", kind: "DEBIT", network: "VISA", last4: "1111" },
];

describe("scoreCard", () => {
  it("los últimos 4 dígitos exactos ganan (solos o junto al nombre)", () => {
    expect(scoreCard("4321", cards[0])).toBe(100);
    expect(scoreCard("visa 4321", cards[0])).toBe(100);
    expect(scoreCard("9999", cards[0])).toBe(0);
  });

  it("por nombre (con tolerancia) y, un poco menos, por franquicia", () => {
    expect(scoreCard("visa oro", cards[0])).toBe(100);
    expect(scoreCard("debito", cards[2])).toBeGreaterThan(0);
    expect(scoreCard("mastercard", cards[1])).toBeGreaterThan(0);
    expect(scoreCard("amex", cards[1])).toBe(0);
  });
});

describe("matchCard", () => {
  it("encuentra por nombre, dígitos o franquicia", () => {
    expect(matchCard(cards, "visa_oro").card?.id).toBe("visa");
    expect(matchCard(cards, "1111").card?.id).toBe("debito");
    expect(matchCard(cards, "master").card?.id).toBe("master");
  });

  it("con dos tarjetas de la misma franquicia, en empate prefiere la de crédito", () => {
    // "visa" coincide con Visa Oro por nombre (prefijo) y con la débito solo por franquicia.
    expect(matchCard(cards, "visa").card?.id).toBe("visa");
    const twoVisas: MatchableCard[] = [
      { id: "d", name: "Cuenta", kind: "DEBIT", network: "VISA", last4: null },
      { id: "c", name: "Otra", kind: "CREDIT", network: "VISA", last4: null },
    ];
    expect(matchCard(twoVisas, "visa").card?.id).toBe("c");
  });

  it("sin pista o sin coincidencia no hay tarjeta", () => {
    expect(matchCard(cards, null)).toEqual({ card: null, score: 0 });
    expect(matchCard(cards, "bancolombia").card).toBeNull();
  });
});

describe("cardAliases", () => {
  it("nombre para el chat y últimos 4 dígitos", () => {
    expect(cardAliases(cards[0])).toEqual(["visa_oro", "4321"]);
    expect(cardAliases(cards[1])).toEqual(["master_nu"]);
  });
});
