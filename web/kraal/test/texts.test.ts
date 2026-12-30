import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { ERROR_CODES } from "@/lib/api/generated/error-codes";
import { areaKey, catalogue, errorKey, preferredLocale } from "@/lib/i18n";

describe("texts", () => {
  it("has a text for every error code of the contract", () => {
    const missing = ERROR_CODES.filter((code) => !catalogue.has(`errors.${code}`));
    expect(missing, "add them to lib/i18n/es-ES.ts").toEqual([]);
  });
  it("says something general for a code it does not know, and for what is not even an ApiError", () => {
    expect(errorKey(new ApiError("from-a-newer-server"))).toBe("errors.unknown");
    expect(errorKey(new Error("boom"))).toBe("errors.unknown");
  });
  it("shows an area it does not know with a general name", () => {
    expect(areaKey("waitlist")).toBe("area.waitlist");
    expect(areaKey("from-a-newer-server")).toBe("area.other");
  });
  it("takes the first language of the browser that mikraal has", () => {
    expect(preferredLocale("ca-ES-valencia,es;q=0.8")).toBe("ca-ES-valencia");
    expect(preferredLocale("ca;q=0.9")).toBe("ca-ES");
    expect(preferredLocale("en-GB, eu;q=0.5")).toBe("eu-ES");
    expect(preferredLocale("en-GB")).toBe("es-ES");
    expect(preferredLocale(null)).toBe("es-ES");
  });
});
