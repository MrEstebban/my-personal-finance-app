import { describe, expect, it } from "vitest";
import { chatAlias, levenshtein, matchAccount, matchCategory, normalizeText, scoreText } from "./matching";

const categories = [
  { id: "c1", name: "Restaurantes", kind: "EXPENSE" as const, keywords: ["almuerzo", "comida", "café", "domicilio"] },
  { id: "c2", name: "Transporte", kind: "EXPENSE" as const, keywords: ["uber", "taxi", "gasolina"] },
  { id: "c3", name: "Educación", kind: "EXPENSE" as const, keywords: ["curso", "universidad"] },
  { id: "c4", name: "Cuidado personal", kind: "EXPENSE" as const, keywords: ["peluquería", "gym"] },
  { id: "c5", name: "Otros gastos", kind: "EXPENSE" as const, keywords: [] },
  { id: "c6", name: "Salario", kind: "INCOME" as const, keywords: ["salario", "nómina", "quincena"] },
  { id: "c7", name: "Reembolsos", kind: "INCOME" as const, keywords: ["reembolso", "me pagaron"] },
  { id: "c8", name: "Otros ingresos", kind: "INCOME" as const, keywords: [] },
];

const accounts = [
  { id: "a1", name: "Ahorros", institutionName: "Bancolombia" },
  { id: "a2", name: "Nómina", institutionName: "Bancolombia" },
  { id: "a3", name: "Nequi", institutionName: "Nequi" },
  { id: "a4", name: "Efectivo", institutionName: null },
  { id: "a5", name: "Cuenta Nu", institutionName: "Nu" },
];

describe("normalizeText", () => {
  it("quita tildes, mayúsculas y signos", () => {
    expect(normalizeText("  Educación—Más ")).toBe("educacion mas");
  });
});

describe("levenshtein", () => {
  it("calcula distancias", () => {
    expect(levenshtein("taxi", "taxi")).toBe(0);
    expect(levenshtein("almuerzo", "almuerso")).toBe(1);
    expect(levenshtein("", "abc")).toBe(3);
  });
});

describe("scoreText", () => {
  it("prefiere coincidencia exacta sobre prefijo", () => {
    expect(scoreText("nequi", "Nequi")).toBeGreaterThan(scoreText("neq", "Nequi"));
    expect(scoreText("xyz", "Nequi")).toBe(0);
  });
});

describe("matchCategory", () => {
  it("usa la pista por nombre sin tildes", () => {
    const m = matchCategory(categories, "EXPENSE", "educacion", null);
    expect(m).toMatchObject({ category: { id: "c3" }, matchedBy: "hint", hintUnmatched: false });
  });

  it("usa la pista por prefijo o palabra clave", () => {
    expect(matchCategory(categories, "EXPENSE", "transp", null).category?.id).toBe("c2");
    expect(matchCategory(categories, "EXPENSE", "comida", null).category?.id).toBe("c1");
    expect(matchCategory(categories, "EXPENSE", "cuidado personal", null).category?.id).toBe("c4");
  });

  it("solo busca categorías del tipo correcto", () => {
    expect(matchCategory(categories, "INCOME", "restaurantes", null)).toMatchObject({
      category: { id: "c8" },
      matchedBy: "fallback",
      hintUnmatched: true,
    });
  });

  it("adivina por palabras clave de la nota", () => {
    expect(matchCategory(categories, "EXPENSE", null, "almuerzo con Juan")).toMatchObject({
      category: { id: "c1" },
      matchedBy: "keyword",
    });
    expect(matchCategory(categories, "EXPENSE", null, "Taxi al aeropuerto").category?.id).toBe("c2");
    expect(matchCategory(categories, "INCOME", null, "quincena diciembre").category?.id).toBe("c6");
  });

  it("tolera plurales, tildes y errores de tipeo en la nota", () => {
    expect(matchCategory(categories, "EXPENSE", null, "almuerzos").category?.id).toBe("c1");
    expect(matchCategory(categories, "EXPENSE", null, "cafe").category?.id).toBe("c1");
    expect(matchCategory(categories, "EXPENSE", null, "almuerso").category?.id).toBe("c1");
    expect(matchCategory(categories, "EXPENSE", null, "peluqueria").category?.id).toBe("c4");
  });

  it("reconoce frases clave de varias palabras", () => {
    expect(matchCategory(categories, "INCOME", null, "me pagaron lo del viaje").category?.id).toBe("c7");
  });

  it("si la pista no existe, intenta con la nota y avisa", () => {
    expect(matchCategory(categories, "EXPENSE", "zzz", "uber")).toMatchObject({
      category: { id: "c2" },
      matchedBy: "keyword",
      hintUnmatched: true,
    });
  });

  it("cae en Otros gastos / Otros ingresos", () => {
    expect(matchCategory(categories, "EXPENSE", null, "cosa rara").category?.id).toBe("c5");
    expect(matchCategory(categories, "INCOME", null, null).category?.id).toBe("c8");
  });

  it("sin categoría de respaldo devuelve null", () => {
    const onlyFood = categories.filter((c) => c.id === "c1");
    expect(matchCategory(onlyFood, "EXPENSE", null, "nada que ver")).toEqual({
      category: null,
      matchedBy: "none",
      hintUnmatched: false,
    });
  });
});

describe("matchAccount", () => {
  it("por nombre de cuenta", () => {
    expect(matchAccount(accounts, "efectivo", null)).toMatchObject({ account: { id: "a4" }, matchedBy: "hint" });
    expect(matchAccount(accounts, "nomina", null).account?.id).toBe("a2");
  });

  it("por entidad, prefiriendo la predeterminada", () => {
    expect(matchAccount(accounts, "bancolombia", null).account?.id).toBe("a1");
    expect(matchAccount(accounts, "bancolombia", "a2").account?.id).toBe("a2");
    expect(matchAccount(accounts, "nu", null).account?.id).toBe("a5");
  });

  it("nombre exacto gana a la entidad", () => {
    expect(matchAccount(accounts, "nequi", null).account?.id).toBe("a3");
  });

  it("sin pista usa la predeterminada o la primera", () => {
    expect(matchAccount(accounts, null, "a3")).toMatchObject({ account: { id: "a3" }, matchedBy: "default" });
    expect(matchAccount(accounts, null, null)).toMatchObject({ account: { id: "a1" }, matchedBy: "first" });
    expect(matchAccount(accounts, null, "borrada")).toMatchObject({ account: { id: "a1" }, matchedBy: "first" });
  });

  it("pista desconocida cae en la predeterminada y avisa", () => {
    expect(matchAccount(accounts, "daviplata", "a3")).toMatchObject({
      account: { id: "a3" },
      matchedBy: "default",
      hintUnmatched: true,
    });
  });

  it("sin cuentas", () => {
    expect(matchAccount([], "nequi", null)).toEqual({ account: null, matchedBy: "none", hintUnmatched: true });
  });
});

describe("chatAlias", () => {
  it("genera alias para escribir con # o @", () => {
    expect(chatAlias("Cuidado personal")).toBe("cuidado_personal");
    expect(chatAlias("Educación")).toBe("educacion");
  });
});

describe("tolerancia a errores de tipeo (misma primera letra)", () => {
  const withTaxes = [
    ...categories,
    { id: "c9", name: "Impuestos", kind: "EXPENSE" as const, keywords: ["renta", "predial"] },
    { id: "c10", name: "Ventas", kind: "INCOME" as const, keywords: ["venta", "vendí"] },
  ];

  it("'venta' ya no se confunde con 'renta' (Impuestos)", () => {
    expect(matchCategory(withTaxes, "EXPENSE", null, "venta").category?.id).toBe("c5");
    expect(matchCategory(withTaxes, "INCOME", null, "venta").category?.id).toBe("c10");
  });

  it("sigue tolerando errores que no cambian la primera letra", () => {
    expect(matchCategory(withTaxes, "EXPENSE", null, "almuerso").category?.id).toBe("c1");
    expect(matchCategory(withTaxes, "EXPENSE", null, "predal").category?.id).toBe("c9");
  });
});
