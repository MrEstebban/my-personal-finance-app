import { describe, expect, it } from "vitest";
import { isCronAuthorized } from "./auth";

describe("autorización del cron", () => {
  it("acepta exactamente Bearer + secreto", () => {
    expect(isCronAuthorized("Bearer s3cr3t", "s3cr3t")).toBe(true);
  });
  it("rechaza encabezado ausente, sin Bearer o con otro secreto", () => {
    expect(isCronAuthorized(null, "s3cr3t")).toBe(false);
    expect(isCronAuthorized("s3cr3t", "s3cr3t")).toBe(false);
    expect(isCronAuthorized("Bearer otro", "s3cr3t")).toBe(false);
    expect(isCronAuthorized("bearer s3cr3t", "s3cr3t")).toBe(false);
  });
  it("sin secreto configurado nunca autoriza", () => {
    expect(isCronAuthorized("Bearer ", undefined)).toBe(false);
    expect(isCronAuthorized("Bearer ", "")).toBe(false);
    expect(isCronAuthorized(null, undefined)).toBe(false);
  });
});
