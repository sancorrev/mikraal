import jsQR from "jsqr";
import { describe, expect, it } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { FAKE_SECTIONS } from "@/lib/fake/people";
import { changeOf, changesOf, draftOf, isSame, placesOf, rebased, wrongCap } from "@/lib/settings/draft";
import { membersIn } from "@/lib/settings/places";
import { qrModules } from "@/lib/settings/qr";
import type { GroupSettings } from "@/lib/settings/types";
import { ask, newWorld, refusal } from "./contract";

const read = (world = newWorld()) => ask<Schemas["GroupSettings"]>("GET", "/v1/kraal/settings", { world });
const { troop, rovers, cubs } = FAKE_SECTIONS;

describe("the places of a section", () => {
  it("the ones taken add up to the members of the round, also where there is no cap", () => {
    expect(membersIn(read())).toBe(9 + 21 + 24 + 11);
    expect(membersIn({ sections: [] })).toBe(0);
  });
  it("no cap and zero places are different things", () => {
    expect(placesOf({ isCapped: false, written: "0" })).toBeUndefined();
    expect(placesOf({ isCapped: true, written: "0" })).toBe(0);
    expect(placesOf({ isCapped: true, written: " 24 " })).toBe(24);
    for (const written of ["", "-1", "2,5", "501", "veinte"]) expect(placesOf({ isCapped: true, written }), written).toBeNull();
  });
  it("what is not a number is found before sending it", () => {
    const base = read();
    const draft = draftOf(base);
    expect(wrongCap(draft, base)).toBeUndefined();
    expect(wrongCap({ ...draft, caps: { ...draft.caps, [cubs.id]: { isCapped: true, written: "" } } }, base)).toBe(cubs.id);
  });
});

describe("what is sent", () => {
  const base = read();
  const draft = draftOf(base);
  it("nothing has changed until something does", () => {
    expect(changesOf(base, draft)).toEqual([]);
    expect(changeOf(base, draft)).toEqual({ visibility: "searchable", enrollmentOpen: true });
  });
  it("of the sections, only the ones that change; taking a cap away is sent without a number", () => {
    const caps = { ...draft.caps, [troop.id]: { isCapped: false, written: "24" }, [rovers.id]: { isCapped: true, written: "0" } };
    const world = newWorld();
    const change = changeOf(base, { ...draft, caps });
    expect(JSON.parse(JSON.stringify(change)).capacities).toEqual([{ sectionId: troop.id }, { sectionId: rovers.id, capacity: 0 }]);
    const { sections } = ask<GroupSettings>("PUT", "/v1/kraal/settings", { world, body: JSON.parse(JSON.stringify(change)) });
    const capOf = (id: string) => sections.find(({ section }) => section.id === id)?.capacity;
    expect([capOf(troop.id), capOf(rovers.id), capOf(cubs.id)]).toEqual([undefined, 0, 24]);
  });
});

describe("when a colleague has saved meanwhile", () => {
  const base = read();
  const theirs: GroupSettings = { ...base, enrollmentOpen: false, sections: base.sections.map((one) => (one.section.id === cubs.id ? { ...one, capacity: 30 } : one)) };
  it("theirs stays, with what was touched here on top", () => {
    const mine = { ...draftOf(base), visibility: "link_only" as const, caps: { ...draftOf(base).caps, [troop.id]: { isCapped: true, written: "26" } } };
    const next = rebased(mine, base, theirs);
    expect(next).toMatchObject({ visibility: "link_only", enrollmentOpen: false });
    expect([next.caps[cubs.id]?.written, next.caps[troop.id]?.written]).toEqual(["30", "26"]);
  });
  it("somebody admitted is not a change of the settings", () => {
    expect(isSame(base, theirs)).toBe(false);
    expect(isSame(base, { ...base, sections: base.sections.map((one) => ({ ...one, taken: one.taken + 1 })) })).toBe(true);
  });
});

it("a phone reads the group's link in the QR that is drawn", () => {
  const url = "https://familias.example.com/enlaces/0f9ab2c4d6e8f0a1b3c5";
  const [scale, quiet] = [4, 4];
  const modules = qrModules(url);
  const side = (modules.length + quiet * 2) * scale;
  const pixels = new Uint8ClampedArray(side * side * 4).fill(255);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const isDark = modules[Math.floor(y / scale) - quiet]?.[Math.floor(x / scale) - quiet];
      if (isDark) pixels.fill(0, (y * side + x) * 4, (y * side + x) * 4 + 3);
    }
  }
  expect(jsQR(pixels, side, side)?.data).toBe(url);
});

describe("the invented server, as the contract says", () => {
  it("only whoever coordinates the group sees the settings", () => {
    for (const persona of ["secretary", "section-coordinator", "scouter"] as const) {
      expect(refusal(() => ask("GET", "/v1/kraal/settings", { world: newWorld(), persona }))).toBe("forbidden");
    }
  });
  it("a group that mikraal has not checked cannot open", () => {
    const world = newWorld();
    const scenario = "unverified-group";
    expect(ask<GroupSettings>("GET", "/v1/kraal/settings", { world, scenario })).toMatchObject({ verified: false, enrollmentOpen: false, visibility: "link_only" });
    const open = { visibility: "link_only", enrollmentOpen: true };
    expect(refusal(() => ask("PUT", "/v1/kraal/settings", { world, scenario, body: open }))).toBe("group-not-verified");
  });
  it("each time it is renewed the link is another one", () => {
    const world = newWorld();
    const codes = [read(world), ask<GroupSettings>("POST", "/v1/kraal/settings/link", { world }), ask<GroupSettings>("POST", "/v1/kraal/settings/link", { world })].map(({ link }) => link.code);
    expect(new Set(codes).size).toBe(3);
  });
});
