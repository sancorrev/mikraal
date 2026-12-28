import { describe, expect, it } from "vitest";
import { createCatalogue } from "../src/catalogue";

const catalogue = createCatalogue(
  { hello: "Hola, {name}", bye: "Adiós" },
  { "ca-ES": { bye: "Adéu" } },
);

describe("the catalogue of an application", () => {
  it("falls from Valencian to Catalan, and to Spanish when neither has it", () => {
    expect(catalogue.text("bye", "ca-ES-valencia")).toBe("Adéu");
    expect(catalogue.text("hello", "ca-ES-valencia", { name: "Marta" })).toBe("Hola, Marta");
    expect(catalogue.text("bye", "eu-ES")).toBe("Adiós");
  });
  it("says the language the texts are really in", () => {
    expect(catalogue.documentLanguage("ca-ES-valencia")).toBe("ca-ES");
    expect(catalogue.documentLanguage("eu-ES")).toBe("es-ES");
  });
  it("knows its own keys and nothing inherited", () => {
    expect(catalogue.has("hello")).toBe(true);
    expect(catalogue.has("toString")).toBe(false);
  });
});
