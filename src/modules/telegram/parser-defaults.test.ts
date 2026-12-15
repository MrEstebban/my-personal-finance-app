import { describe, expect, it } from "vitest";
import { DEFAULT_CATEGORIES } from "@/modules/onboarding/defaults";
import { matchCategory } from "./matching";
import { parseEntry } from "./parser";

/** Mensajes reales pasados por el parser y el emparejamiento con las categorías por defecto de un usuario nuevo. */
const categories = DEFAULT_CATEGORIES.map((c, i) => ({
  id: String(i),
  name: c.name,
  kind: c.kind,
  keywords: c.keywords,
}));

function classify(text: string) {
  const result = parseEntry(text, "2026-12-15");
  if (!result.ok) throw new Error(result.reason);
  const { entry } = result;
  return {
    type: entry.type,
    amount: entry.amount,
    category: matchCategory(categories, entry.type, entry.categoryHint, entry.note).category?.name,
  };
}

describe("mensajes con las categorías por defecto", () => {
  it("venta 50000 es un ingreso en Ventas (antes: gasto en Impuestos)", () => {
    expect(classify("venta 50000")).toEqual({ type: "INCOME", amount: 50000, category: "Ventas" });
  });

  it("taxi 2 personas 20000 registra 20.000 en Transporte (antes: $ 2)", () => {
    expect(classify("taxi 2 personas 20000")).toEqual({ type: "EXPENSE", amount: 20000, category: "Transporte" });
  });

  it("los casos de siempre no cambian", () => {
    expect(classify("g 25k almuerzo")).toEqual({ type: "EXPENSE", amount: 25000, category: "Restaurantes" });
    expect(classify("i 1,5M freelance ayer")).toMatchObject({ type: "INCOME", amount: 1_500_000 });
    expect(classify("pago predial 850000")).toMatchObject({ amount: 850000, category: "Impuestos" });
    expect(classify("gasto renta 1.200.000")).toMatchObject({ category: "Impuestos" });
  });
});
