import { describe, expect, it } from "vitest";
import { splitRights } from "@/lib/children/describe";
import { dateAndTime, dayMonth, weekdayDate } from "@/lib/dates";
import { blockOf, historyOf, viewerKeys } from "@/lib/documents/describe";
import type { ChangeRequest, FamilyDocument } from "@/lib/documents/types";
import { firstUnfinishedStep } from "@/lib/enrollment/resume";
import { inReviewPlace, pendingPlace, pendingText } from "@/lib/home/describe";

const target = (screen: string, memberIds = ["m1"], referenceId: string | null = "t1") => ({ screen, memberIds, referenceId, forMe: false });

describe("where each row of the home leads (package 09)", () => {
  it.each([
    ["document-missing", target("document"), "/familia/m1/documentos/t1/entregar"],
    ["document-rejected", target("document"), "/familia/m1/documentos"],
    ["document-missing", target("document", ["m1", "m2"]), "/entregar/t1/m1/m2"],
    ["signature-pending", target("signature", ["m1", "m2"]), "/firmar/t1/m1/m2"],
    ["enrollment-draft", target("enrollment", [], "e1"), "/solicitud/seguir/e1"],
    ["update-confirmation", target("update-period", ["m1"], "p1"), "/pronto/actualizacion"],
    ["health", target("health", ["m1"], null), "/familia/m1/salud"],
    ["data-change", target("data-change", ["m1"], "r1"), "/familia/m1/datos/r1"],
    ["something-new", target("a-screen-of-the-future"), "/inicio"],
  ])("%s", (kind, to, place) => expect(pendingPlace({ kind, target: to } as never)).toBe(place));

  it("what is in the group's hands opens its detail", () => {
    expect(inReviewPlace({ target: target("document") } as never)).toBe("/familia/m1/documentos/t1");
    expect(inReviewPlace({ target: target("enrollment", [], "e1") } as never)).toBe("/solicitud/enviada/e1");
  });

  it("a kind this version does not know gets a generic row, not an error", () => {
    expect(pendingText({ kind: "something-new" } as never)).toMatchObject({ title: "home.kind.unknown", button: "home.open" });
  });
});

describe("a child's documents", () => {
  const document = (d: Partial<FamilyDocument>) => ({ status: "missing", actionNeeded: false, ...d }) as FamilyDocument;
  const request = (status: ChangeRequest["status"]) => ({ id: status, status, submittedAt: "2026-11-01T10:00:00Z", resolvedAt: "2026-11-02T10:00:00Z" }) as ChangeRequest;
  it("each one goes to the block the server's answer says", () => {
    expect(blockOf(document({ lastRejected: request("rejected"), status: "up-to-date" }))).toBe("rejected");
    expect(blockOf(document({ actionNeeded: true }))).toBe("to-do");
    expect(blockOf(document({ openRequest: request("submitted"), status: "expired" }))).toBe("in-review");
    expect(blockOf(document({ status: "expiring-soon" }))).toBe("up-to-date");
    expect(blockOf(document({}))).toBe("optional");
  });
  it("the history tells when it was sent and what was decided, the latest first", () => {
    expect(historyOf([request("rejected")]).map((h) => h.label)).toEqual(["document.history.rejected", "document.history.sent"]);
  });
  it("who sees it, once each", () => {
    expect(viewerKeys(["section_coordinator", "secretary", "group_coordinator"], "Tropa")).toEqual(["viewer.secretary", "viewer.sectionAndGroup"]);
  });
  it("what a guardian can and cannot do covers every right", () => {
    const { can, cannot } = splitRights(["view", "pickup"]);
    expect(can).toHaveLength(2);
    expect(cannot).toHaveLength(4);
  });
});

describe("an application left halfway", () => {
  const me = { isMe: true, name: "Carla", surnames: "Inventada" };
  it.each([
    [{}, [me], "/solicitud/nombre"],
    [{ name: "Nora", surnames: "Inventada" }, [me], "/solicitud/fecha"],
    [{ name: "Nora", surnames: "Inventada", birthDate: "2014-05-14" }, [me], "/solicitud/tutores"],
    [{ name: "Nora", surnames: "Inventada", birthDate: "2014-05-14" }, [{ ...me, relationship: "mother" }], "/solicitud/revisar"],
  ])("goes on at the first thing missing", (member, guardians, step) => expect(firstUnfinishedStep({ member, guardians } as never)).toBe(step));
});

describe("dates", () => {
  it("are short and do not break over two lines", () => {
    expect(dayMonth("es-ES", "2026-09-14")).toBe("14\u00a0sep");
    expect(weekdayDate("es-ES", "2026-11-05")).toBe("jue\u00a05\u00a0nov");
    expect(dateAndTime("es-ES", "2026-11-12T17:42:00Z")).toMatch(/^12\u00a0nov\u00a02026, \d\d:42$/);
  });
});
