import { describe, expect, it, vi } from "vitest";
import { createKraalApi, type Schemas } from "@/lib/api/client";
import { createTransport, type Send } from "@/lib/api/transport";
import { choicesOf, EVERY, inUse } from "@/lib/choices";
import { apiDataChanges } from "@/lib/data-changes/api-source";
import { approveAll, partGap, partOf, rejectAll, withDecision, type Rejections } from "@/lib/data-changes/decisions";
import { addressText, fieldText } from "@/lib/data-changes/describe";
import type { DataField } from "@/lib/data-changes/types";
import { ask, newWorld, refusal } from "./contract";

const FIELDS: DataField[] = ["address", "phone"];
const PATH = "/v1/kraal/data-change-requests";

describe("deciding field by field", () => {
  const without = (reason: string): Rejections => ({ phone: reason });
  it("all or nothing is another answer, and each one that is not approved needs a reason", () => {
    expect(partGap(FIELDS, {})).toEqual({ kind: "all-approved" });
    expect(partGap(FIELDS, { address: "a", phone: "b" })).toEqual({ kind: "none-approved" });
    expect(partGap(FIELDS, without("  "))).toEqual({ kind: "no-reason", field: "phone" });
    expect(partGap(FIELDS, without("No es suyo."))).toBeUndefined();
  });
  it("marks and unmarks without losing the others", () => {
    const one = withDecision({ address: "Falta el piso." }, "phone", false);
    expect(one).toEqual({ address: "Falta el piso.", phone: "" });
    expect(withDecision(one, "phone", true)).toEqual({ address: "Falta el piso." });
    expect(withDecision(one, "address", false)).toEqual(one);
  });
  it("sends one decision for each field, with the reason only where it is rejected", () => {
    expect(partOf(FIELDS, { phone: " No es suyo. " })).toEqual([
      { field: "address", decision: "approve" },
      { field: "phone", decision: "reject", reason: "No es suyo." },
    ]);
    expect(approveAll(FIELDS)).toEqual([{ field: "address", decision: "approve" }, { field: "phone", decision: "approve" }]);
    expect(rejectAll(FIELDS, "No.").every(({ reason }) => reason === "No.")).toBe(true);
  });
});

describe("a value as it is read", () => {
  const address = { line: "Calle del Olmo 14", postalCode: "28012", municipality: "Madrid" };
  it("tells the address in one line, the date as a date and what is empty as nothing", () => {
    expect(addressText(address)).toBe("Calle del Olmo 14, 28012 Madrid");
    expect(addressText({ ...address, province: "Madrid" })).toBe("Calle del Olmo 14, 28012 Madrid (Madrid)");
    expect(fieldText({ birthDate: "2014-02-11" }, "birthDate", (day) => `<${day}>`)).toBe("<2014-02-11>");
    expect(fieldText({}, "birthDate", String)).toBeUndefined();
    expect(fieldText({ phone: "600 1" }, "phone", String)).toBe("600 1");
  });
});

describe("filtering by what there is", () => {
  const [a, b] = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
  it("each choice once, and back to all when the chosen one runs out", () => {
    expect(choicesOf([a, undefined, b, a])).toEqual([a, b]);
    expect(inUse("a", [a, b])).toBe("a");
    expect(inUse("a", [b])).toBe(EVERY);
  });
});

describe("the invented server, as the contract says", () => {
  const first = (world: ReturnType<typeof newWorld>) => ask<Schemas["DataChangeInbox"]>("GET", PATH, { world }).changeRequests[0]!;
  it("lists what waits and tells the three values when one changed meanwhile", () => {
    const world = newWorld();
    const change = ask<Schemas["KraalDataChange"]>("GET", `${PATH}/${first(world).id}`, { world });
    expect(change.currentChanged).toEqual(["address"]);
    expect([change.before, change.current, change.value].map(({ address }) => address?.line)).toEqual([
      "Calle del Olmo 14, 2.º A",
      "Calle del Olmo 14, 3.º B",
      "Paseo de los Tilos 8, 1.º C",
    ]);
  });
  it("approving a part leaves the rest as it was and keeps the reason", () => {
    const world = newWorld();
    const { id, member } = first(world);
    const body = { decisions: partOf(FIELDS, { phone: "No es suyo." }) };
    const change = ask<Schemas["KraalDataChange"]>("POST", `${PATH}/${id}/resolve`, { world, body });
    expect(change).toMatchObject({ status: "adjusted", canResolve: false, resolvedBy: { name: "Marta" } });
    expect(world.members.find((one) => one.id === member.id)).toMatchObject({ address: { line: "Paseo de los Tilos 8, 1.º C" }, phone: "600 111 222" });
    expect(refusal(() => ask("POST", `${PATH}/${id}/resolve`, { world, body }))).toBe("change-request-already-resolved");
  });
  it("whoever does not answer them is refused", () => {
    expect(refusal(() => ask("GET", `${PATH}/${first(newWorld()).id}`, { world: newWorld(), persona: "section-coordinator" }))).toBe("forbidden");
  });
  it("the summary counts them only for whoever answers them", () => {
    const keys = (persona: "secretary" | "section-coordinator") =>
      ask<Schemas["KraalSummary"]>("GET", "/v1/kraal/summary", { world: newWorld(), persona }).areas.map(({ key }) => key);
    expect(keys("secretary")).toContain("data-changes");
    expect(keys("section-coordinator")).not.toContain("data-changes");
  });
});

describe("what leaves for the server", () => {
  it("only the decisions, to the request in the address", async () => {
    const send = vi.fn<Send>(async () => Response.json({}));
    const api = createKraalApi(createTransport({ send, wait: () => Promise.resolve() }), "https://kraal.example.com");
    await apiDataChanges(api).resolve("0193", approveAll(["phone"]));
    const [request] = send.mock.calls[0]!;
    expect(new URL(request.url).pathname).toBe(`${PATH}/0193/resolve`);
    expect(await request.json()).toEqual({ decisions: [{ field: "phone", decision: "approve" }] });
  });
});
