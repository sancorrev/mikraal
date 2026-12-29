import { describe, expect, it, vi } from "vitest";
import { createKraalApi, type Schemas } from "@/lib/api/client";
import { createTransport, type Send } from "@/lib/api/transport";
import { numericDate, todayIn, yearAfter } from "@/lib/dates";
import { apiPeriods } from "@/lib/periods/api-source";
import { EMPTY_DRAFT, periodGap, periodOf, type PeriodDraft } from "@/lib/periods/draft";
import { uuidv7 } from "@/lib/uuid";
import { ask, newWorld, refusal } from "./contract";

const OPEN = "0193f1a0-0000-7000-8000-0000000eb001";
const CLOSED = "0193f1a0-0000-7000-8000-0000000eb002";
const NOA = "0193f1a0-0000-7000-8000-0000000d0064";
const LIST = "/v1/kraal/update-periods";

describe("the ids made here", () => {
  it("are UUIDv7: in order of time and never the same", () => {
    expect(uuidv7()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(uuidv7(1_000) < uuidv7(2_000)).toBe(true);
    expect(uuidv7(1_000)).not.toBe(uuidv7(1_000));
  });
});

describe("the days, as they are in the group", () => {
  it("at midnight in Madrid it is still the day before in the Canaries", () => {
    const now = new Date("2026-10-31T23:30:00Z");
    expect(todayIn("Europe/Madrid", now)).toBe("2026-11-01");
    expect(todayIn("Atlantic/Canary", now)).toBe("2026-10-31");
  });
  it("a year later, never more", () => {
    expect(yearAfter("2026-11-01")).toBe("2027-11-01");
    expect(numericDate("2027-01-05")).toBe("05/01/2027");
    expect(yearAfter("2028-02-29")).toBe("2029-02-28");
  });
});

describe("writing a review", () => {
  const today = "2026-11-01";
  const draft = (part: Partial<PeriodDraft>): PeriodDraft => ({ ...EMPTY_DRAFT, deadline: "2026-11-20", message: "Hola", ...part });
  it("tells the first thing that is missing", () => {
    expect(periodGap(draft({}), today)).toBeUndefined();
    expect(periodGap(draft({ isForAll: false }), today)).toBe("no-sections");
    expect(periodGap(draft({ deadline: "" }), today)).toBe("no-deadline");
    expect(periodGap(draft({ deadline: "2026-10-31" }), today)).toBe("past-deadline");
    expect(periodGap(draft({ deadline: today }), today)).toBeUndefined();
    expect(periodGap(draft({ deadline: "2027-11-02" }), today)).toBe("far-deadline");
    expect(periodGap(draft({ message: "  " }), today)).toBe("no-message");
  });
  it("sections marked and then left for everybody are not sent", () => {
    expect(periodOf("1", draft({ sectionIds: new Set(["t"]), message: " Hola " }))).toMatchObject({ sectionIds: [], message: "Hola" });
    expect(periodOf("1", draft({ isForAll: false, sectionIds: new Set(["t"]) })).sectionIds).toEqual(["t"]);
  });
});

describe("the invented server, as the contract says", () => {
  const tracking = (persona: "group-coordinator" | "secretary", world = newWorld()) =>
    ask<Schemas["UpdateTracking"]>("GET", `${LIST}/${OPEN}/tracking`, { world, persona });

  it("only the secretary's and the group's coordination manage them", () => {
    const list = (persona: "secretary" | "section-coordinator") => () => ask("GET", LIST, { world: newWorld(), persona });
    expect(list("secretary")).not.toThrow();
    expect(refusal(list("section-coordinator"))).toBe("forbidden");
  });
  it("the health answer only goes to whoever can see that health", () => {
    const of = (persona: Parameters<typeof tracking>[0]) => tracking(persona).responded.find(({ member }) => member.id === NOA)!.blocks;
    expect(of("group-coordinator").health).toBe("not-filled");
    expect(of("secretary")).not.toHaveProperty("health");
  });
  it("opens once with the same id, and closes once", () => {
    const world = newWorld();
    const body = periodOf(uuidv7(), { ...EMPTY_DRAFT, deadline: "2099-01-01", message: "Hola" });
    const before = world.periods.length;
    for (let i = 0; i < 2; i++) ask("POST", LIST, { world, body });
    expect(world.periods).toHaveLength(before + 1);
    const close = () => ask<Schemas["KraalUpdatePeriod"]>("POST", `${LIST}/${body.id}/close`, { world });
    expect(close().closedAt).toBe(close().closedAt);
  });
  it("reminds each family once a day, and nobody once it is closed", () => {
    const world = newWorld();
    const remind = (id: string) => ask<Schemas["UpdateReminderResult"]>("POST", `${LIST}/${id}/remind`, { world, body: {} });
    const { remindableFamilies } = tracking("secretary", world);
    expect(remindableFamilies).toBeGreaterThan(0);
    expect(remind(OPEN).reminded).toBe(remindableFamilies);
    expect(remind(OPEN)).toEqual({ reminded: 0, alreadyRemindedToday: remindableFamilies });
    expect(tracking("secretary", world).remindableFamilies).toBe(0);
    expect(refusal(() => remind(CLOSED))).toBe("update-period-closed");
  });
});

it("the reminder goes to whoever has not answered, without naming anybody", async () => {
  const send = vi.fn<Send>(async () => Response.json({ reminded: 2, alreadyRemindedToday: 0 }));
  const api = createKraalApi(createTransport({ send, wait: () => Promise.resolve() }), "https://kraal.example.com");
  await apiPeriods(api).remind(OPEN);
  expect(await send.mock.calls[0]![0].clone().json()).toEqual({});
});
