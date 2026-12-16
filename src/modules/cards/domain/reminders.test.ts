import { describe, expect, it } from "vitest";
import { cardReminderKind } from "./reminders";

const due = "2026-12-30";
const kind = (today: string, over: Partial<Parameters<typeof cardReminderKind>[0]> = {}) =>
  cardReminderKind({ status: "PENDING", dueDate: due, lastReminderOn: null, daysBefore: 3, today, ...over });

describe("cardReminderKind", () => {
  it("avisa N días antes (una vez), el mismo día y al vencer", () => {
    expect(kind("2026-12-26")).toBeNull();
    expect(kind("2026-12-27")).toBe("SOON");
    expect(kind("2026-12-28", { lastReminderOn: "2026-12-27" })).toBeNull();
    expect(kind("2026-12-30", { lastReminderOn: "2026-12-27" })).toBe("TODAY");
    expect(kind("2026-12-30", { lastReminderOn: "2026-12-30" })).toBeNull();
    expect(kind("2026-12-31", { status: "OVERDUE", lastReminderOn: "2026-12-30" })).toBe("OVERDUE");
    expect(kind("2027-01-05", { status: "OVERDUE", lastReminderOn: "2026-12-31" })).toBeNull();
  });

  it("recupera un aviso si el cron no corrió ese día", () => {
    // No corrió el 27: el 29 aún avisa que se acerca la fecha.
    expect(kind("2026-12-29")).toBe("SOON");
    // No corrió el día siguiente al vencimiento: avisa después, una sola vez.
    expect(kind("2027-01-03", { status: "OVERDUE", lastReminderOn: "2026-12-30" })).toBe("OVERDUE");
  });

  it("no avisa si ya se cubrió el mínimo, se pagó o no hay saldo", () => {
    for (const status of ["MINIMUM_COVERED", "PAID", "NOTHING_DUE"] as const) {
      expect(kind("2026-12-30", { status })).toBeNull();
      expect(kind("2026-12-31", { status })).toBeNull();
    }
  });

  it("un pago parcial (sin cubrir el mínimo) sigue avisando", () => {
    expect(kind("2026-12-30", { status: "PARTIAL" })).toBe("TODAY");
  });

  it("sin «días antes» solo avisa el mismo día y al vencer", () => {
    expect(kind("2026-12-27", { daysBefore: null })).toBeNull();
    expect(kind("2026-12-30", { daysBefore: null })).toBe("TODAY");
  });
});
