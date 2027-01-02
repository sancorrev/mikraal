import { describe, expect, it, vi } from "vitest";
import type { Schemas } from "@/lib/api/client";
import { ApiError } from "@/lib/api/errors";
import { announcementState, byDay, clockIn, fileKind, hours, readOf, when, whom } from "@/lib/communication/describe";
import { announcementGap, draftOf, editOf, firstDraft, isSameDraft, newAnnouncementOf, publicationGap, rebased, type AnnouncementDraft } from "@/lib/communication/draft";
import { mimeTypeOf } from "@/lib/communication/files";
import { keep } from "@/lib/communication/keep";
import type { Announcement } from "@/lib/communication/types";
import { answeredAt, parseDay } from "@/lib/fake/clock";
import { announcementId, attachmentId, noticeId } from "@/lib/fake/communication";
import { FAKE_SECTIONS } from "@/lib/fake/people";
import { putFile } from "@/lib/files/put-file";
import { answerIn } from "@/lib/group-email/answer";
import { catalogue, type Translate } from "@/lib/i18n";
import { uuidv7 } from "@/lib/uuid";
import { ask as asking, newWorld as startWorld, refusal } from "./contract";

const t: Translate = (key, values) => catalogue.text(key, "es-ES", values);
const DAY = "2026-11-05";
const on = <T>(work: () => T): T => answeredAt(parseDay(DAY), work);
const ask = <T = unknown>(...args: Parameters<typeof asking>): T => on(() => asking<T>(...args));
const newWorld = () => on(startWorld);
type World = ReturnType<typeof newWorld>;

const BOARD = "/v1/kraal/announcements";
const item = (n: number, action = "") => `${BOARD}/${announcementId(n)}${action}`;
type Detail = Schemas["KraalAnnouncementDetail"];
const one = (n: number, world: World) => ask<Detail>("GET", item(n), { world });
const { cubs, troop } = FAKE_SECTIONS;
const writesFor = { allSections: true, sections: [cubs, troop] };

const draft = (part: Partial<AnnouncementDraft> = {}): AnnouncementDraft => ({ ...firstDraft(writesFor), title: "Salida", date: "2026-11-14", text: "A las nueve.", isForAll: true, ...part });

describe("how it is said", () => {
  const today = { today: DAY, timeZone: "Europe/Madrid" };
  it("when something happened, by the group's clock", () => {
    const said = (moment: string) => when(t, moment, today, "es-ES");
    expect(said("2026-11-05T17:10:00Z")).toBe("Hoy, 18:10");
    expect(said("2026-11-04T23:05:00Z")).toBe("Hoy, 0:05");
    expect(said("2026-11-04T20:15:00Z")).toBe("Ayer, 21:15");
    expect(said("2026-11-01T08:00:00Z")).toBe("dom 1 nov, 9:00");
    expect(said("2025-12-31T08:00:00Z")).toBe("mié 31 dic 2025, 9:00");
    expect(when(t, "2026-11-05T17:10:00Z", { ...today, timeZone: "Atlantic/Canary" }, "es-ES")).toBe("Hoy, 17:10");
    expect(clockIn("Atlantic/Canary", new Date("2026-11-05T09:30:00Z"))).toBe("2026-11-05T09:30");
  });
  it("one state for each announcement", () => {
    const said = (part: Partial<Announcement>) => announcementState(t, { status: "published", pinned: false, ...part }, "es-ES");
    expect(said({ status: "draft" })).toMatchObject({ kind: "action", label: "Borrador" });
    expect(said({ status: "scheduled", publishAt: "2026-11-07T09:00" })).toEqual({ kind: "neutral", label: "Programado", detail: "sáb 7 nov, 9:00" });
    expect(said({ pinned: true })).toMatchObject({ kind: "done" });
    expect([said({}).label, said({ status: "withdrawn" }).label]).toEqual(["Ya pasó", "Retirado"]);
  });
  it("for whom, at what time and how big", () => {
    expect([whom(t, { allSections: true, sections: [] }, "es-ES"), whom(t, { allSections: false, sections: [cubs, troop] }, "es-ES")]).toEqual(["Todo el grupo", "Manada y Tropa"]);
    expect([hours(t, {}), hours(t, { startTime: "09:00" }), hours(t, { startTime: "09:00", endTime: "13:30" })]).toEqual([undefined, "A las 9:00", "De 9:00 a 13:30"]);
    expect([fileKind(t, { mimeType: "application/pdf", size: 240_400 }, "es-ES"), fileKind(t, { mimeType: "image/png", size: 1_120_000 }, "es-ES")]).toEqual(["PDF, 240 KB", "Imagen, 1,1 MB"]);
  });
  it("what is coming first, the soonest first", () => {
    expect(byDay(["2026-10-01", "2026-12-01", "2026-11-05", "2026-10-20"].map((date) => ({ date })), DAY).map(({ date }) => date)).toEqual(["2026-11-05", "2026-12-01", "2026-10-20", "2026-10-01"]);
  });
  it("never more readers than people it was sent to", () => expect(readOf({ read: 40, recipients: 38 })).toEqual({ read: 38, recipients: 38 }));
});

describe("writing an announcement", () => {
  it("the first thing that is missing, and where", () => {
    const gap = (part: Partial<AnnouncementDraft>, before?: AnnouncementDraft, appears = DAY) => {
      const missing = announcementGap(draft(part), appears, before);
      return missing && `${missing.field} ${missing.gap}`;
    };
    expect(gap({})).toBeUndefined();
    expect(gap({ title: " ", date: "" })).toBe("title no-title");
    expect(gap({ date: "" })).toBe("date no-date");
    expect(gap({ date: "2026-11-04" })).toBe("date past-date");
    expect(gap({ date: "2026-11-04" }, draft({ date: "2026-11-04" }))).toBeUndefined();
    expect(gap({ endTime: "10:00" })).toBe("startTime no-start");
    expect(gap({ startTime: "10:00", endTime: "10:00" })).toBe("endTime end-before-start");
    expect(gap({ text: "\n" })).toBe("text no-text");
    expect(gap({ isForAll: false })).toBe("sections no-sections");
    expect(gap({ reminderOn: "2026-11-15" })).toBe("reminderOn late-reminder");
    expect(gap({ reminderOn: DAY })).toBe("reminderOn early-reminder");
    // A scheduled one is not seen before its day.
    expect(gap({ reminderOn: "2026-11-07" }, undefined, "2026-11-07")).toBe("reminderOn early-reminder");
  });
  it("whoever writes for one section has it chosen", () => {
    expect([...firstDraft({ allSections: false, sections: [troop] }).sectionIds]).toEqual([troop.id]);
    expect(firstDraft({ allSections: true, sections: [troop] }).sectionIds.size).toBe(0);
  });
  it("what somebody else has changed is kept, and what was written here too", () => {
    const before = draft();
    const theirs = draft({ place: "Parque", isForAll: false, sectionIds: new Set([cubs.id]) });
    expect(rebased({ ...before, title: "Mío" }, before, theirs)).toMatchObject({ title: "Mío", place: "Parque", isForAll: false });
  });
  it("when it can come out", () => {
    const gap = (at?: { day: string; time: string }, reminderOn?: string, date = "2026-11-14") => publicationGap({ date, reminderOn }, `${DAY}T12:00`, at);
    expect(gap()).toBeUndefined();
    expect(gap(undefined, undefined, "2026-11-04")).toBe("past-date");
    expect(gap(undefined, DAY)).toBe("early-reminder");
    expect(gap({ day: "", time: "09:00" })).toBe("no-moment");
    expect(gap({ day: DAY, time: "12:00" })).toBe("past-moment");
    expect(gap({ day: "2026-11-15", time: "09:00" })).toBe("late-moment");
    expect(gap({ day: "2026-11-12", time: "09:00" }, "2026-11-12")).toBe("moment-after-reminder");
    expect(gap({ day: "2026-11-11", time: "09:00" }, "2026-11-12")).toBeUndefined();
  });
  it("saving it again after losing the answer makes one, and changes nothing twice", async () => {
    const server: Announcement[] = [];
    const sections: Announcement["sections"] = [];
    const as = (id: string, version: number, { title, text, date }: { title: string; text: string; date: string }): Announcement =>
      ({ id, version, title, text, date, status: "draft", allSections: true, sections, pinned: false, requestConfirmation: false, attachments: [] });
    const desk = {
      create: vi.fn(async (asked: Schemas["NewAnnouncement"]) => {
        if (server[0]) throw new ApiError("conflict", 409);
        server.push(as(asked.id, 1, asked));
        throw new ApiError("offline");
      }),
      edit: vi.fn(async (id: string, asked: Schemas["AnnouncementEdit"]) => (server[0] = as(id, asked.version + 1, asked))),
      one: async () => ({ announcement: server[0]! }) as Detail,
    };
    const id = uuidv7();
    await expect(keep(desk, id, draft(), undefined)).rejects.toThrow();
    const kept = await keep(desk, id, draft({ title: "Salida al monte" }), undefined);
    expect(kept).toMatchObject({ id, version: 2, title: "Salida al monte" });
    expect(await keep(desk, id, draft({ title: "Salida al monte" }), kept)).toBe(kept);
    expect(desk.edit).toHaveBeenCalledTimes(1);
  });
});

describe("files", () => {
  const file = (type: string, size = 10) => ({ type, size });
  it("only what the server takes", () => {
    expect(mimeTypeOf(file("application/pdf"))).toBe("application/pdf");
    const code = (one: { type: string; size: number }) => {
      try {
        return mimeTypeOf(one);
      } catch (error) {
        return (error as ApiError).code;
      }
    };
    expect([code(file("image/gif")), code(file("image/png", 0)), code(file("image/png", 10 * 1024 * 1024 + 1))]).toEqual(["file-type-not-allowed", "file-empty", "file-too-large"]);
  });
  it("goes straight to the store with its headers and nothing of ours", async () => {
    const send = vi.fn<typeof fetch>(async () => new Response(null, { status: 200 }));
    const upload = { uploadUrl: "https://store.example.com/x?signature=1", method: "PUT", headers: { "Content-Type": "image/png" } } as const;
    await putFile(upload, new Blob(["x"]), send);
    expect(send.mock.calls[0]?.[1]).toMatchObject({ method: "PUT", credentials: "omit", headers: upload.headers });
    await expect(putFile(upload, new Blob(["x"]), async () => new Response(null, { status: 403 }))).rejects.toMatchObject({ code: "file-not-uploaded" });
    await expect(putFile(upload, new Blob(["x"]), () => Promise.reject(new TypeError()))).rejects.toMatchObject({ code: "offline" });
  });
});

describe("the board of the invented server", () => {
  it("each position, for whom it writes", () => {
    const seen = (persona: "group-coordinator" | "secretary" | "section-coordinator") => {
      const { writesFor: mine, announcements } = ask<Schemas["KraalAnnouncements"]>("GET", BOARD, { world: newWorld(), persona });
      return [mine.allSections, mine.sections.length, announcements.length];
    };
    expect([seen("group-coordinator"), seen("secretary"), seen("section-coordinator")]).toEqual([[true, 4, 5], [true, 4, 5], [false, 1, 0]]);
    for (const persona of ["scouter", "treasurer"] as const) expect(refusal(() => ask("GET", BOARD, { world: newWorld(), persona }))).toBe("forbidden");
    expect(refusal(() => ask("GET", item(2), { world: newWorld(), persona: "section-coordinator" }))).toBe("not-found");
  });
  it("written, published, corrected and withdrawn", () => {
    const world = newWorld();
    const id = uuidv7();
    const made = ask<Announcement>("POST", BOARD, { world, body: newAnnouncementOf(id, draft({ isForAll: false, sectionIds: new Set([troop.id]) })) });
    expect(isSameDraft(draftOf(made), draft({ isForAll: false, sectionIds: new Set([troop.id]) }))).toBe(true);
    const at = (action = "") => `${BOARD}/${id}${action}`;
    const out = ask<Announcement>("POST", at("/publish"), { world, body: { version: 1 } });
    expect(out).toMatchObject({ status: "published", pinned: true });
    expect(ask<Detail>("GET", at(), { world }).audience).toEqual({ families: 28, recipients: 38, membersNotReached: 2 });
    const corrected = ask<Announcement>("PUT", at(), { world, body: editOf(out.version, { ...draftOf(out), place: "Local" }) });
    expect(corrected.place).toBe("Local");
    expect(refusal(() => ask("PUT", at(), { world, body: editOf(corrected.version, { ...draftOf(out), isForAll: true }) }))).toBe("announcement-field-fixed");
    expect(refusal(() => ask("PUT", at(), { world, body: editOf(1, draftOf(out)) }))).toBe("announcement-changed");
    ask("POST", at("/withdraw"), { world });
    expect(refusal(() => ask("PUT", at(), { world, body: editOf(99, draftOf(out)) }))).toBe("announcement-withdrawn");
  });
  it("correcting one leaves the confirmations as they were given", () => {
    const world = newWorld();
    const { announcement } = one(2, world);
    ask("PUT", item(2), { world, body: editOf(announcement.version, { ...draftOf(announcement), text: "Otra hora." }) });
    expect(one(2, world).confirmations.every(({ changedSince }) => changedSince)).toBe(true);
  });
  it("a file is attached once it has been sent, and opened with its link", () => {
    const world = newWorld();
    const file = { id: uuidv7(), name: "Mapa.png", mimeType: "image/png", size: 10 };
    const edited = () => ask<Announcement>("PUT", item(1), { world, body: { ...editOf(1, draftOf(one(1, world).announcement)), fileIds: [file.id] } });
    expect(refusal(edited)).toBe("file-not-available");
    ask("POST", "/v1/kraal/announcement-files", { world, body: file });
    expect(edited().attachments).toEqual([file]);
    expect(ask<Schemas["FileLink"]>("GET", item(2, `/attachments/${attachmentId(1)}/link`), { world }).url).toContain(attachmentId(1));
  });
});

describe("notices", () => {
  const NOTICES = "/v1/kraal/notices";
  it("the group's coordination reads them and does not send; the secretary, neither", () => {
    const world = newWorld();
    expect(ask<Schemas["KraalNotices"]>("GET", NOTICES, { world }).notices).toHaveLength(3);
    expect(refusal(() => ask("GET", "/v1/kraal/notice-audiences", { world }))).toBe("forbidden");
    expect(refusal(() => ask("GET", NOTICES, { world, persona: "secretary" }))).toBe("forbidden");
  });
  it("one for one's own section, once", () => {
    const world = newWorld();
    const body = { id: uuidv7(), sectionId: troop.id, text: "El sábado, a las diez." };
    const send = () => ask<Schemas["KraalNotice"]>("POST", NOTICES, { world, persona: "scouter", body });
    expect([send().inProgress, send().id]).toEqual([38, body.id]);
    expect(ask<Schemas["KraalNotices"]>("GET", NOTICES, { world, persona: "scouter" }).notices).toHaveLength(4);
    expect(refusal(() => ask("POST", NOTICES, { world, persona: "scouter", body: { ...body, id: uuidv7(), sectionId: cubs.id } }))).toBe("forbidden");
    expect(ask<Schemas["KraalNotice"]>("GET", `${NOTICES}/${noticeId(2)}`, { world }).sender?.name).toBe("Alba");
  });
});

describe("the group's mailbox", () => {
  const ACCOUNT = "/v1/kraal/email-account";
  it("only what the provider sends back whole is an answer", () => {
    expect(answerIn("?code=c&state=s")).toEqual({ code: "c", state: "s" });
    expect([answerIn(""), answerIn("?error=access_denied&state=s"), answerIn("?code=c")]).toEqual([undefined, undefined, undefined]);
  });
  it("connected once with what was given, and disconnected", () => {
    const world = newWorld();
    const { authorizationUrl } = ask<Schemas["EmailAccountAuthorization"]>("POST", `${ACCOUNT}/connect`, { world, body: { provider: "google" } });
    const body = answerIn(new URL(authorizationUrl).search);
    expect(ask<Schemas["EmailAccount"]>("POST", `${ACCOUNT}/complete`, { world, body })).toMatchObject({ status: "connected", provider: "google" });
    expect(refusal(() => ask("POST", `${ACCOUNT}/complete`, { world, body }))).toBe("email-connection-expired");
    ask("DELETE", ACCOUNT, { world });
    expect(ask<Schemas["EmailAccount"]>("GET", ACCOUNT, { world }).status).toBe("none");
    expect(refusal(() => ask("GET", ACCOUNT, { world, persona: "secretary" }))).toBe("forbidden");
  });
});
