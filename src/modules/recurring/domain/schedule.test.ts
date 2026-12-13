import { describe, expect, it } from "vitest";
import { dueOccurrences, MAX_CATCH_UP, nextOccurrence, resolveAnchorDay, upcomingDates } from "./schedule";

describe("nextOccurrence", () => {
  it("diario, semanal y quincenal suman días", () => {
    expect(nextOccurrence("2026-12-31", "DAILY")).toBe("2027-01-01");
    expect(nextOccurrence("2026-12-28", "WEEKLY")).toBe("2027-01-04");
    expect(nextOccurrence("2026-12-15", "BIWEEKLY")).toBe("2026-12-29");
  });

  it("mensual conserva el día y lo ajusta al fin de mes", () => {
    expect(nextOccurrence("2026-11-15", "MONTHLY")).toBe("2026-12-15");
    expect(nextOccurrence("2027-01-31", "MONTHLY")).toBe("2027-02-28");
    expect(nextOccurrence("2028-01-31", "MONTHLY")).toBe("2028-02-29"); // bisiesto
  });

  it("con día ancla, un recorte de febrero vuelve al 31 en marzo", () => {
    expect(nextOccurrence("2027-02-28", "MONTHLY", 31)).toBe("2027-03-31");
    expect(nextOccurrence("2027-03-31", "MONTHLY", 31)).toBe("2027-04-30");
  });
});

describe("resolveAnchorDay", () => {
  it("usa la referencia cuando la fecha es un fin de mes recortado", () => {
    expect(resolveAnchorDay("2027-02-28", 31)).toBe(31);
    expect(resolveAnchorDay("2027-04-30", 31)).toBe(31);
  });

  it("usa el día de la fecha en los demás casos", () => {
    expect(resolveAnchorDay("2027-02-15", 31)).toBe(15); // no es fin de mes
    expect(resolveAnchorDay("2027-03-31", 15)).toBe(31); // referencia menor
    expect(resolveAnchorDay("2027-02-28", null)).toBe(28);
  });
});

describe("dueOccurrences", () => {
  it("pone al día todas las fechas pendientes hasta hoy (inclusive)", () => {
    const r = dueOccurrences({ nextDate: "2026-10-15", endDate: null, frequency: "MONTHLY" }, "2026-12-15");
    expect(r).toEqual({ dates: ["2026-10-15", "2026-11-15", "2026-12-15"], nextDate: "2027-01-15", finished: false });
  });

  it("no genera nada si la próxima fecha es futura", () => {
    const r = dueOccurrences({ nextDate: "2026-12-20", endDate: null, frequency: "WEEKLY" }, "2026-12-13");
    expect(r).toEqual({ dates: [], nextDate: "2026-12-20", finished: false });
  });

  it("respeta la fecha final y marca la regla como terminada", () => {
    const r = dueOccurrences({ nextDate: "2026-12-01", endDate: "2026-12-10", frequency: "WEEKLY" }, "2026-12-31");
    expect(r).toEqual({ dates: ["2026-12-01", "2026-12-08"], nextDate: "2026-12-15", finished: true });
  });

  it("conserva el ancla del día 31 a través de meses cortos", () => {
    const r = dueOccurrences({ nextDate: "2027-01-31", endDate: null, frequency: "MONTHLY" }, "2027-04-30");
    expect(r.dates).toEqual(["2027-01-31", "2027-02-28", "2027-03-31", "2027-04-30"]);
  });

  it("limita la recuperación a MAX_CATCH_UP ocurrencias", () => {
    const r = dueOccurrences({ nextDate: "2026-01-01", endDate: null, frequency: "DAILY" }, "2026-12-31");
    expect(r.dates).toHaveLength(MAX_CATCH_UP);
    expect(r.nextDate).toBe("2026-03-02"); // la siguiente corrida continúa desde aquí
  });
});

describe("upcomingDates", () => {
  it("lista las próximas fechas sin pasar la fecha final", () => {
    expect(upcomingDates({ nextDate: "2026-12-15", endDate: "2027-02-01", frequency: "MONTHLY" }, 5)).toEqual([
      "2026-12-15",
      "2027-01-15",
    ]);
  });
});
