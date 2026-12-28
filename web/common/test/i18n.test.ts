import { describe, expect, it } from "vitest";
import { documentLanguage, fallbackChain, isLocale, t } from "../src/i18n";

describe("catalogue", () => {
  it("falls back from Valencian to Catalan and then to Spanish", () => {
    expect(fallbackChain("ca-ES-valencia")).toEqual(["ca-ES-valencia", "ca-ES", "es-ES"]);
    expect(fallbackChain("eu-ES")).toEqual(["eu-ES", "es-ES"]);
  });
  it("uses Spanish while a translation is missing, and says so in the document language", () => {
    expect(t("welcome.createAccount", "eu-ES")).toBe("Crear cuenta");
    expect(documentLanguage("ca-ES-valencia")).toBe("es-ES");
  });
  it("fills in values", () => {
    expect(t("code.resendIn", "es-ES", { time: "0:45" })).toBe("Otro código en 0:45");
  });
  it("knows the four languages and nothing else", () => {
    expect(["es-ES", "ca-ES", "ca-ES-valencia", "eu-ES"].every(isLocale)).toBe(true);
    expect(isLocale("en-GB")).toBe(false);
  });
});
