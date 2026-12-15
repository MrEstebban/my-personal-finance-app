import { describe, expect, it } from "vitest";
import { createCdtInput } from "@/modules/cdts/schemas";
import { requiredId } from "./validation";

describe("requiredId", () => {
  const schema = requiredId("Elige la entidad");
  const message = (value: unknown) => schema.safeParse(value).error?.issues[0]?.message;

  it("usa el mismo mensaje si el campo no se eligió (undefined o null) o está vacío", () => {
    expect(message(undefined)).toBe("Elige la entidad");
    expect(message(null)).toBe("Elige la entidad");
    expect(message("")).toBe("Elige la entidad");
    expect(schema.safeParse("abc").success).toBe(true);
  });

  it("un CDT sin banco muestra el error en español", () => {
    const result = createCdtInput.safeParse({
      principal: 1_000_000,
      startDate: "2026-12-01",
      termDays: 90,
      rateEa: 10,
    });
    const issue = result.error?.issues.find((i) => i.path[0] === "institutionId");
    expect(issue?.message).toBe("Elige la entidad");
  });
});
