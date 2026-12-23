import { describe, expect, it } from "vitest";
import { matchLoan } from "./matching";

const loans = [
  { id: "juan", name: "Préstamo a Juan", counterparty: "Juan" },
  { id: "juanp", name: "Préstamo a Juan Pablo", counterparty: "Juan Pablo" },
  { id: "mama", name: "Deuda con Mamá", counterparty: "Mamá" },
];

describe("matchLoan", () => {
  it("por la persona, sin tildes ni mayúsculas", () => {
    expect(matchLoan(loans, "mama").loan?.id).toBe("mama");
    expect(matchLoan(loans, "MAMÁ").loan?.id).toBe("mama");
    expect(matchLoan(loans, "juan pablo").loan?.id).toBe("juanp");
  });

  it("la coincidencia exacta gana a la parcial; si empatan, avisa", () => {
    expect(matchLoan(loans, "juan").loan?.id).toBe("juan");
    const twins = [...loans, { id: "juan2", name: "Otro préstamo a Juan", counterparty: "Juan" }];
    expect(matchLoan(twins, "juan")).toMatchObject({ loan: null, ambiguous: [{ id: "juan" }, { id: "juan2" }] });
  });

  it("un nombre más largo es otra persona", () => {
    const onlyJuan = [loans[0], loans[2]];
    expect(matchLoan(onlyJuan, "juan pablo")).toEqual({ loan: null, ambiguous: [] });
    expect(matchLoan(onlyJuan, "prestamo")).toEqual({ loan: null, ambiguous: [] });
  });

  it("cada palabra de la pista debe estar en el nombre: compartir solo una palabra es otra persona", () => {
    expect(matchLoan(loans, "juan carlos")).toEqual({ loan: null, ambiguous: [] });
    expect(matchLoan([loans[1]], "juan deuda")).toEqual({ loan: null, ambiguous: [] });
    expect(matchLoan([loans[1]], "juan").loan?.id).toBe("juanp");
    expect(matchLoan([loans[1]], "pablo").loan?.id).toBe("juanp");
    expect(matchLoan(loans, "juan_pablo").loan?.id).toBe("juanp");
  });

  it("un tipeo suelto o una persona desconocida no coinciden", () => {
    expect(matchLoan(loans, "pedro")).toEqual({ loan: null, ambiguous: [] });
    expect(matchLoan(loans, "taxista")).toEqual({ loan: null, ambiguous: [] });
  });
});
