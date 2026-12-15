import { describe, expect, it } from "vitest";
import { isValidWebhookSecret, webhookUrlFor } from "./setup";

describe("secreto del webhook", () => {
  it("acepta letras, números, guion y guion bajo", () => {
    expect(isValidWebhookSecret("a1B2-c_3")).toBe(true);
    expect(isValidWebhookSecret("f".repeat(64))).toBe(true);
  });
  it("rechaza vacío, base64 con + / = y más de 256 caracteres", () => {
    expect(isValidWebhookSecret("")).toBe(false);
    expect(isValidWebhookSecret("abc+def/ghi=")).toBe(false);
    expect(isValidWebhookSecret("x".repeat(257))).toBe(false);
  });
});

describe("URL del webhook", () => {
  it("agrega la ruta del webhook sin dobles barras", () => {
    expect(webhookUrlFor("https://mis-finanzas.vercel.app")).toBe(
      "https://mis-finanzas.vercel.app/api/telegram/webhook",
    );
    expect(webhookUrlFor("https://mis-finanzas.vercel.app/")).toBe(
      "https://mis-finanzas.vercel.app/api/telegram/webhook",
    );
  });
  it("exige HTTPS y una URL válida", () => {
    expect(() => webhookUrlFor("http://localhost:3000")).toThrow(/HTTPS/);
    expect(() => webhookUrlFor("no-es-url")).toThrow(/URL inválida/);
  });
});
