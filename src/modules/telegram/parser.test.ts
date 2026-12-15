import { describe, expect, it } from "vitest";
import { parseDateToken, parseEntry, type ParsedEntry } from "./parser";

const TODAY = "2026-12-13";

function entry(text: string): ParsedEntry {
  const result = parseEntry(text, TODAY);
  if (!result.ok) throw new Error(`No se pudo interpretar "${text}": ${result.reason}`);
  return result.entry;
}

describe("parseEntry", () => {
  it("gasto con palabra clave", () => {
    expect(entry("gasto 25000 almuerzo")).toEqual({
      type: "EXPENSE",
      explicitType: true,
      amount: 25000,
      date: TODAY,
      categoryHint: null,
      accountHint: null,
      note: "almuerzo",
    });
  });

  it("abreviatura, k, categoría y cuenta", () => {
    const e = entry("g 25k almuerzo #comida @nequi");
    expect(e).toMatchObject({
      type: "EXPENSE",
      amount: 25000,
      categoryHint: "comida",
      accountHint: "nequi",
      note: "almuerzo",
    });
  });

  it("ingreso con puntos de miles", () => {
    expect(entry("ingreso 6.667.000 salario @bancolombia")).toMatchObject({
      type: "INCOME",
      amount: 6667000,
      accountHint: "bancolombia",
      note: "salario",
    });
  });

  it("ingreso abreviado con millones y fecha relativa", () => {
    expect(entry("i 1,5M freelance ayer")).toMatchObject({
      type: "INCOME",
      amount: 1500000,
      date: "2026-12-12",
      note: "freelance",
    });
  });

  it("sin palabra clave es gasto por defecto", () => {
    expect(entry("25000 taxi")).toMatchObject({ type: "EXPENSE", explicitType: false, amount: 25000, note: "taxi" });
  });

  it("signo + es ingreso y - es gasto", () => {
    expect(entry("+50000 venta")).toMatchObject({ type: "INCOME", explicitType: true, amount: 50000, note: "venta" });
    expect(entry("-8000 tinto")).toMatchObject({ type: "EXPENSE", explicitType: true, amount: 8000 });
  });

  it("comandos /gasto e /ingreso (incluso con @bot)", () => {
    expect(entry("/gasto 12000 pan")).toMatchObject({ type: "EXPENSE", amount: 12000, note: "pan" });
    expect(entry("/ingreso@MiFinanzasBot 300000 reembolso")).toMatchObject({ type: "INCOME", amount: 300000 });
  });

  it("monto separado de su sufijo: 25 mil, 1.5 millones, 2 palos", () => {
    expect(entry("gasto 25 mil mercado").amount).toBe(25000);
    expect(entry("ingreso 1.5 millones prima").amount).toBe(1500000);
    expect(entry("2 palos arriendo").amount).toBe(2000000);
  });

  it("signo pesos suelto o pegado", () => {
    expect(entry("gasto $ 45.000 gasolina").amount).toBe(45000);
    expect(entry("gasto $45.000 gasolina").amount).toBe(45000);
  });

  it("el monto puede ir después de la descripción", () => {
    expect(entry("almuerzo 18000")).toMatchObject({ amount: 18000, note: "almuerzo" });
  });

  it("quita conectores al inicio de la nota y conserva mayúsculas", () => {
    expect(entry("gasté 30000 en almuerzo con Juan").note).toBe("almuerzo con Juan");
  });

  it("palabras clave con tilde y de dos palabras", () => {
    expect(entry("gasté 10000 café")).toMatchObject({ type: "EXPENSE", note: "café" });
    expect(entry("me pagaron 200000 asesoría")).toMatchObject({ type: "INCOME", note: "asesoría" });
  });

  it("pistas con guion bajo se leen como espacios", () => {
    expect(entry("g 50000 #cuidado_personal @ahorros_bancolombia")).toMatchObject({
      categoryHint: "cuidado personal",
      accountHint: "ahorros bancolombia",
      note: null,
    });
  });

  it.each([
    ["hoy", TODAY],
    ["ayer", "2026-12-12"],
    ["antier", "2026-12-11"],
    ["antes de ayer", "2026-12-11"],
    ["15/11", "2026-11-15"],
    ["15/11/2025", "2025-11-15"],
    ["5/1/26", "2026-01-05"],
    ["2026-11-15", "2026-11-15"],
  ])("fecha %s", (token, expected) => {
    expect(entry(`gasto 1000 algo ${token}`).date).toBe(expected);
  });

  it("dd/mm sin año en el futuro se asume del año pasado", () => {
    const result = parseEntry("gasto 1000 regalo 24/12", TODAY);
    expect(result.ok && result.entry.date).toBe("2025-12-24");
  });

  it("solo usa la primera fecha y deja números extra en la nota", () => {
    expect(entry("gasto 20000 taxi 2 personas ayer")).toMatchObject({ amount: 20000, note: "taxi 2 personas" });
  });

  it("la palabra clave solo cuenta al inicio", () => {
    expect(entry("25000 gasto raro")).toMatchObject({ type: "EXPENSE", explicitType: false, note: "gasto raro" });
  });

  it("falla sin monto", () => {
    expect(parseEntry("hola, ¿cómo vas?", TODAY)).toEqual({ ok: false, reason: "no_amount" });
    expect(parseEntry("gasto almuerzo", TODAY)).toEqual({ ok: false, reason: "no_amount" });
    expect(parseEntry("/gasto", TODAY)).toEqual({ ok: false, reason: "no_amount" });
  });

  it("falla con texto vacío", () => {
    expect(parseEntry("   ", TODAY)).toEqual({ ok: false, reason: "empty" });
  });

  it("falla con fecha imposible", () => {
    expect(parseEntry("gasto 1000 31/02", TODAY)).toEqual({ ok: false, reason: "invalid_date" });
    expect(parseEntry("gasto 1000 2026-13-01", TODAY)).toEqual({ ok: false, reason: "invalid_date" });
  });

  it("monto cero no es válido", () => {
    expect(parseEntry("gasto 0 nada", TODAY)).toEqual({ ok: false, reason: "no_amount" });
  });
});

describe("parseDateToken", () => {
  it("ignora tokens que no son fechas", () => {
    expect(parseDateToken("almuerzo", TODAY)).toBeUndefined();
    expect(parseDateToken("25000", TODAY)).toBeUndefined();
  });

  it("acepta puntuación final y mayúsculas", () => {
    expect(parseDateToken("Ayer,", TODAY)).toBe("2026-12-12");
  });
});

describe("varios números en el mensaje", () => {
  it("toma el que parece dinero aunque no sea el primero", () => {
    expect(entry("taxi 2 personas 20000")).toMatchObject({ amount: 20000, note: "taxi 2 personas" });
    expect(entry("2 almuerzos 15.000")).toMatchObject({ amount: 15000, note: "2 almuerzos" });
    expect(entry("pan 3 x 2k")).toMatchObject({ amount: 2000, note: "pan 3 x" });
  });

  it("prefiere el número con marca de dinero ($, signo, k/mil/M, miles) sobre uno más grande sin marca", () => {
    expect(entry("factura 5000 $ 3.500")).toMatchObject({ amount: 3500, note: "factura 5000" });
    expect(entry("+20000 regalo 50000")).toMatchObject({ type: "INCOME", amount: 20000 });
    expect(entry("propina 2 mil mesa 15")).toMatchObject({ amount: 2000, note: "propina mesa 15" });
  });

  it("sin marcas toma el mayor; con marcas empatadas, el mayor", () => {
    expect(entry("gasto 3 cuadernos 12000")).toMatchObject({ amount: 12000, note: "3 cuadernos" });
    expect(entry("25k almuerzo 2k propina")).toMatchObject({ amount: 25000, note: "almuerzo 2k propina" });
  });

  it("un solo número sigue funcionando igual (también decimales)", () => {
    expect(entry("gasto 1.5 chicle")).toMatchObject({ amount: 1.5 });
    expect(entry("1.234,56 papelería")).toMatchObject({ amount: 1234.56 });
  });
});

describe("venta / vendí al inicio", () => {
  it("es ingreso y la palabra queda en la nota para elegir la categoría", () => {
    expect(entry("venta 50000")).toMatchObject({ type: "INCOME", explicitType: true, amount: 50000, note: "venta" });
    expect(entry("vendí 200000 bicicleta")).toMatchObject({ type: "INCOME", note: "vendí bicicleta" });
  });

  it("en otra posición no cambia el tipo", () => {
    expect(entry("50000 venta")).toMatchObject({ type: "EXPENSE", explicitType: false });
  });
});
