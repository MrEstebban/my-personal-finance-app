import { describe, expect, it } from "vitest";
import { addDays, addMonths, addMonthsToDate, diffDays, lastMonths, monthRange, todayIso } from "./dates";

describe("dates", () => {
  it("usa la fecha de Colombia, no la de UTC", () => {
    // 2026-12-01 03:00 UTC = 2026-11-30 22:00 en Bogotá
    expect(todayIso(new Date("2026-12-01T03:00:00Z"))).toBe("2026-11-30");
  });

  it("suma días y meses", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addMonths("2026-11", 3)).toBe("2027-02");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonthsToDate("2026-01-31", 1)).toBe("2026-02-28");
  });

  it("calcula rangos y diferencias", () => {
    expect(monthRange("2024-02")).toEqual({ from: "2024-02-01", to: "2024-02-29" });
    expect(diffDays("2026-01-01", "2026-12-31")).toBe(364);
    expect(lastMonths("2026-02", 3)).toEqual(["2025-12", "2026-01", "2026-02"]);
  });
});
