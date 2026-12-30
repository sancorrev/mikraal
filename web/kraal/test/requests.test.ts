import { describe, expect, it, vi } from "vitest";
import { createKraalApi } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { createTransport, type Send } from "@/lib/api/transport";
import { adjustmentGap, adjustmentOf, startingAdjustment } from "@/lib/documents/adjustment";
import { apiFileOpener } from "@/lib/documents/api-source";
import type { DocumentContent } from "@/lib/documents/types";
import { admissionOf, adultCase, overCapacity, RIGHTS, startingRights, withRight } from "@/lib/enrollments/admission";
import { apiEnrollments } from "@/lib/enrollments/api-source";
import { bySection } from "@/lib/enrollments/by-section";
import { fullDate, moment } from "@/lib/dates";
import { fakeEnrollments, fakeOccupancy } from "@/lib/fake/enrollments";
import { oldestWaiting, openAreas, waitingRequests } from "@/lib/requests/areas";
import { decide, Overtaken } from "@/lib/requests/overtaken";
import type { Summary } from "@/lib/workspace/types";

const [hugo, nora] = fakeEnrollments();
const [, , troop, rovers] = fakeOccupancy();

describe("the parts of the applications", () => {
  const area = (key: string, count: number) => ({ key, count, inbox: { name: key, filter: {} } });
  const summary = (areas: Summary["areas"], unavailable: string[] = []): Summary => ({
    areas,
    unavailable,
    complete: unavailable.length === 0,
    generatedAt: "2026-11-02T10:00:00Z",
  });
  it("are those the server says this person decides, also with nothing waiting", () => {
    const open = openAreas(summary([area("documents", 3), area("enrollments", 0), area("renewal-not-continuing", 2)]));
    expect(open.map(({ key, count }) => [key, count])).toEqual([["enrollments", 0], ["documents", 3]]);
  });
  it("include the ones it could not count, without a number", () => {
    expect(openAreas(summary([], ["documents"]))).toEqual([{ key: "documents", href: "/solicitudes/documentos", count: undefined }]);
  });
  it("say which one has waited longest, whatever its kind and its offset", () => {
    const since = (key: string, oldestSince?: string) => ({ ...area(key, oldestSince ? 1 : 0), oldestSince });
    const open = openAreas(summary([since("enrollments", "2026-11-02T09:30:00+01:00"), since("documents", "2026-11-02T09:00:00Z"), since("health")]));
    expect(oldestWaiting(open)).toBe("2026-11-02T09:30:00+01:00");
    expect(oldestWaiting(openAreas(summary([since("health")])))).toBeUndefined();
  });
  it("count only what has a screen, and nothing is made up before the answer", () => {
    expect(waitingRequests({ status: "ready", data: summary([area("documents", 3), area("renewal-not-continuing", 2)]) })).toBe(3);
    expect(waitingRequests({ status: "loading" })).toBeUndefined();
  });
});

describe("admitting", () => {
  it("starts with everything for whoever applied and nothing for the others", () => {
    expect(startingRights(hugo!.guardians)).toEqual({ 0: RIGHTS, 1: [] });
  });
  it("gives and takes one right without touching the rest, always in the same order", () => {
    const some = withRight(withRight({ 0: RIGHTS, 1: [] }, 1, "pickup", true), 1, "view", true);
    expect(some).toEqual({ 0: RIGHTS, 1: ["view", "pickup"] });
    expect(withRight(some, 1, "view", false)[1]).toEqual(["pickup"]);
  });
  it("says how many there would be only when it goes over the cap", () => {
    expect(overCapacity(troop)).toEqual({ next: 25, capacity: 24 });
    expect(overCapacity({ ...troop!, taken: 23 })).toBeUndefined();
    expect(overCapacity(rovers)).toBeUndefined();
    expect(overCapacity(undefined)).toBeUndefined();
  });
  it("sends the rights of every guardian, and the section only if it is another one", () => {
    const rights = startingRights(hugo!.guardians);
    const all = [{ index: 0, rights: [...RIGHTS] }, { index: 1, rights: [] }];
    expect(admissionOf(hugo!, { sectionId: hugo!.section!.id, rights, confirmsOverCapacity: false })).toEqual({ rights: all });
    expect(admissionOf(hugo!, { sectionId: "other", rights, confirmsOverCapacity: true })).toEqual({
      sectionId: "other",
      confirmOverCapacity: true,
      rights: all,
    });
  });
  it("tells an adult who applied from one whose family did", () => {
    expect(adultCase({ forWhom: "self", notices: ["adult"] })).toBe("self");
    expect(adultCase({ forWhom: "child", notices: ["adult"] })).toBe("by-family");
    expect(adultCase(hugo!)).toBe("none");
  });
});

describe("the list by section", () => {
  it("keeps the server's order, leaves out the empty ones and puts those without a section at the end", () => {
    const abril = fakeEnrollments().at(-1)!;
    const queues = bySection({ sections: fakeOccupancy(), enrollments: [hugo!, nora!, abril] });
    expect(queues.map(({ place, enrollments }) => [place?.section.name, enrollments.map(({ name }) => name)])).toEqual([
      ["Manada", ["Nora"]],
      ["Tropa", ["Hugo"]],
      [undefined, ["Abril"]],
    ]);
  });
});

describe("when somebody else gets there first", () => {
  it.each(["enrollment-already-decided", "transition-not-allowed", "change-request-already-resolved"])("%s says how it is now", async (code) => {
    const call = decide(() => Promise.reject(new ApiError(code, 409)), async () => "Ya está admitida.");
    await expect(call).rejects.toMatchObject({ what: "Ya está admitida." });
    await expect(call).rejects.toBeInstanceOf(Overtaken);
  });
  it("any other failure is itself, and asks for nothing more", async () => {
    const whatHappened = vi.fn(async () => "");
    await expect(decide(() => Promise.reject(new ApiError("section-full", 409)), whatHappened)).rejects.toMatchObject({ code: "section-full" });
    expect(whatHappened).not.toHaveBeenCalled();
  });
});

describe("adjusting a document", () => {
  const file = (id: string) => ({ id, name: `${id}.jpg`, mimeType: "image/jpeg" as const, size: 1 });
  const sent: DocumentContent = { files: [file("a"), file("b")], expiresOn: "2031-10-15" };
  const draft = startingAdjustment(sent);
  it("needs a correction, a file and the date the family gave", () => {
    expect(adjustmentGap(sent, draft)).toBe("no-change");
    expect(adjustmentGap(sent, { ...draft, kept: new Set() })).toBe("no-files");
    expect(adjustmentGap(sent, { ...draft, expiresOn: "" })).toBe("no-date");
    expect(adjustmentGap(sent, { ...draft, expiresOn: "2030-10-15" })).toBeUndefined();
    expect(adjustmentGap(sent, { ...draft, kept: new Set(["b"]) })).toBeUndefined();
  });
  it("sends the files in their order, and the message only if there is one", () => {
    expect(adjustmentOf(sent, { ...draft, kept: new Set(["b", "a"]), familyMessage: "  " })).toEqual({ fileIds: ["a", "b"], expiresOn: "2031-10-15" });
    expect(adjustmentOf({ files: sent.files }, { kept: new Set(["a"]), expiresOn: "", familyMessage: " Sobra una. " })).toEqual({
      fileIds: ["a"],
      familyMessage: "Sobra una.",
    });
  });
});

describe("what leaves for the server", () => {
  const api = (send: Send) => createKraalApi(createTransport({ send, wait: () => Promise.resolve() }), "https://kraal.example.com");
  it("keeps the message for the family and the internal note in their own fields", async () => {
    const send = vi.fn<Send>(async () => Response.json({}));
    await apiEnrollments(api(send)).reject("0193", { familyMessage: "No quedan plazas.", internalNote: "Hablar en consejo." });
    const [request] = send.mock.calls[0]!;
    expect(new URL(request.url).pathname).toBe("/v1/kraal/enrollments/0193/reject");
    expect(await request.json()).toEqual({ familyMessage: "No quedan plazas.", internalNote: "Hablar en consejo." });
  });
  it("asks for a file once, even if it fails, and opens it with the link it was given", async () => {
    const failing = vi.fn<Send>(async () => Response.json({ code: "unavailable" }, { status: 503 }));
    await expect(apiFileOpener(api(failing), vi.fn())("0193")).rejects.toMatchObject({ code: "unavailable" });
    expect(failing).toHaveBeenCalledOnce();
    const open = vi.fn(async () => new Blob());
    await apiFileOpener(api(async () => Response.json({ url: "https://a/v1/files/content?token=x", expiresAt: "" })), open)("0193");
    expect(open).toHaveBeenCalledExactlyOnceWith("https://a/v1/files/content?token=x");
  });
});

describe("dates", () => {
  it("tell a moment in the group's time zone, and a day as it is", () => {
    expect(moment("2026-11-01T23:30:00Z", "Atlantic/Canary")).toBe("1 nov 2026, 23:30");
    expect(moment("2026-11-01T23:30:00Z", "Europe/Madrid")).toBe("2 nov 2026, 00:30");
    expect(fullDate("2014-02-11", "Atlantic/Canary")).toBe("11 feb 2014");
  });
});
