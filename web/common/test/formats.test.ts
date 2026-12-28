import { describe, expect, it } from "vitest";
import { money, roundName, shortDate } from "../src/formats";

const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");
const MADRID = "Europe/Madrid";

describe("formats of the guide", () => {
  it("writes amounts from cents, with the thousands point also under ten thousand", () => {
    expect(plain(money(128_450))).toBe("1.284,50 €");
    expect(plain(money(0))).toBe("0,00 €");
  });
  it("writes a day as «lun 2 nov»", () => {
    expect(shortDate("2026-11-02", MADRID)).toBe("lun 2 nov");
  });
  it("tells a moment in the group's time zone", () => {
    expect(shortDate("2026-11-01T23:30:00Z", MADRID)).toBe("lun 2 nov");
    expect(shortDate("2026-11-01T23:30:00Z", "Atlantic/Canary")).toBe("dom 1 nov");
  });
  it("names the round, also at the turn of the century", () => {
    expect(roundName(2026)).toBe("2026–27");
    expect(roundName(2099)).toBe("2099–00");
  });
});
