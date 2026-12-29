import { describe, expect, it, vi } from "vitest";
import { createKraalApi, type Schemas } from "@/lib/api/client";
import { createTransport, type Send } from "@/lib/api/transport";
import { FAKE_HEALTH_FORM, fakeHealthChanges, fakeHealthRecords } from "@/lib/fake/health";
import { adjustedContent, adjustmentGap, adjustmentOf, startingContent, withAnswer, withExtra } from "@/lib/health/adjustment";
import { apiHealth } from "@/lib/health/api-source";
import { answerOf, blockChange, blocksOf, type BlockId, type ExtraBlock } from "@/lib/health/blocks";
import { readBlock } from "@/lib/health/describe";
import type { HealthContent } from "@/lib/health/types";
import { catalogue, type Translate } from "@/lib/i18n";
import { ask, newWorld, refusal } from "./contract";

const { fields } = FAKE_HEALTH_FORM;
const [SWIMS, SLEEPS] = fields.map(({ id }): ExtraBlock => `extra:${id}`) as [ExtraBlock, ExtraBlock];
const OLD: ExtraBlock = "extra:0193f1a0-0000-7000-8000-0000000effff";
const before = fakeHealthRecords()[0]!.approved.content;
const [whole, first, short] = fakeHealthChanges().map(({ submitted }) => submitted) as [HealthContent, HealthContent, HealthContent];
const t: Translate = (key, values) => catalogue.text(key, "es-ES", values);
const PATH = "/v1/kraal/health-change-requests";

describe("reading a health record", () => {
  it("«No» and unanswered are never the same", () => {
    expect(answerOf(whole, "diet")).toBe("no");
    expect(answerOf(before, "conditions")).toBe("unanswered");
    expect(blockChange(before, whole, "conditions")).toBe("added");
    expect(blockChange(whole, before, "conditions")).toBe("removed");
    expect(answerOf(whole, SLEEPS)).toBe("unanswered");
    expect(answerOf({ ...whole, emergencyContacts: [] }, "emergencyContacts")).toBe("unanswered");
  });
  it("tells what changes from what does not, whatever the order of the fields", () => {
    const changed = blocksOf(fields, before, whole).filter((block) => blockChange(before, whole, block) !== "same");
    expect(changed).toEqual(["medication", "conditions", "emergencyContacts"]);
    expect(blockChange({ ...before, diet: { answer: "yes", details: "x" } }, { ...before, diet: { details: "x", answer: "yes" } }, "diet")).toBe("same");
  });
  it("shows the words of the family, and the answer to a question that is no longer asked with its own name", () => {
    expect(readBlock(t, whole, "medication", fields).entries[1]).toEqual({
      title: "Calmazul",
      facts: [{ label: "Dosis", value: "5 ml" }, { label: "¿La lleva encima?", value: "Sí" }],
    });
    expect(readBlock(t, whole, "emergencyContacts", fields).entries[0]!.facts).toContainEqual({ label: "Parentesco", value: "Madre" });
    const old = withExtra(whole, OLD, { answer: "yes" });
    expect(blocksOf(fields, old)).toContain(OLD);
    expect(readBlock(t, old, OLD, fields)).toMatchObject({ label: "Una pregunta que el grupo ya no hace", answer: "yes" });
    expect(readBlock(t, whole, SWIMS, fields).label).toBe("¿Sabe nadar?");
  });
});

describe("adjusting a health record", () => {
  const start = startingContent(whole, fields);
  const gap = (draft: HealthContent) => adjustmentGap(whole, draft, fields);
  it("needs a real correction: the message alone is not one", () => {
    expect(gap(start)).toEqual({ kind: "no-change" });
    expect(gap({ ...start, diet: { answer: "yes", details: " Sin lactosa " } })).toBeUndefined();
  });
  it("asks for what goes with a «yes»", () => {
    const missing: [HealthContent, string, BlockId][] = [
      [{ ...start, allergies: { answer: "yes", items: [] } }, "no-items", "allergies"],
      [withAnswer({ ...start, allergies: { answer: "no", items: [] } }, "allergies", "yes"), "no-what", "allergies"],
      [{ ...start, medication: { answer: "yes", items: [{ name: " ", carriesIt: true }] } }, "no-medicine", "medication"],
      [withAnswer(start, "diet", "yes"), "no-details", "diet"],
      [{ ...start, emergencyContacts: [{ name: "Ana", phone: "1" }] }, "no-contact", "emergencyContacts"],
    ];
    for (const [draft, kind, block] of missing) expect(gap(draft)).toEqual({ kind, block });
  });
  it("sends what was not touched exactly as the family wrote it, and the rest without empty things", () => {
    const spaced: HealthContent = { ...whole, observations: { answer: "yes", details: "  Tal cual.  " } };
    const draft = withAnswer({ ...spaced, medication: { answer: "yes", items: [{ name: " Calmazul ", dose: " ", carriesIt: true }] } }, "conditions", "unanswered");
    const sent = adjustedContent(spaced, draft, fields);
    expect(sent.observations.details).toBe("  Tal cual.  ");
    expect(sent.medication.items).toEqual([{ name: "Calmazul", carriesIt: true }]);
    expect(sent.conditions).toEqual({ answer: "unanswered" });
    expect(sent.extraFields).toEqual(whole.extraFields);
  });
  it("leaves nothing written behind a «no», and a text left empty is unanswered", () => {
    expect(withAnswer(start, "medication", "no").medication).toEqual({ answer: "no", items: [] });
    expect(withAnswer({ ...start, diet: { answer: "yes", details: "x" } }, "diet", "no").diet).toEqual({ answer: "no" });
    const slept = withExtra(start, SLEEPS, { text: "Bien" });
    expect(adjustedContent(whole, slept, fields).extraFields).toHaveLength(2);
    expect(adjustedContent({ ...whole, extraFields: slept.extraFields }, withExtra(slept, SLEEPS, { text: " " }), fields).extraFields).toEqual(whole.extraFields);
  });
  it("leaves out the answers to questions that are no longer asked, which is not a correction by itself", () => {
    const old = withExtra(whole, OLD, { answer: "yes" });
    expect(adjustmentGap(old, startingContent(old, fields), fields)).toEqual({ kind: "no-change" });
    const sent = adjustmentOf(old, withAnswer(startingContent(old, fields), "diet", "unanswered"), fields, "  Hablado por teléfono. ");
    expect(sent.content.extraFields?.map(({ fieldId }) => fieldId)).toEqual([fields[0]!.id]);
    expect(sent.familyMessage).toBe("Hablado por teléfono.");
  });
});

describe("the invented server, as the contract says", () => {
  const [id] = fakeHealthChanges().map((one) => one.id);
  it("the list has nothing about health, and is empty for whoever reviews none", () => {
    const { changeRequests } = ask<Schemas["HealthChangeInbox"]>("GET", PATH, { world: newWorld() });
    expect(changeRequests).toHaveLength(3);
    expect(JSON.stringify(changeRequests)).not.toMatch(/Macadamias|Respirolina|Calmazul|celiaquía|Esguince/);
    expect(ask<Schemas["HealthChangeInbox"]>("GET", PATH, { world: newWorld(), persona: "secretary" }).changeRequests).toEqual([]);
    expect(refusal(() => ask("GET", `${PATH}/${id}`, { world: newWorld(), persona: "secretary" }))).toBe("forbidden");
  });
  it("opens it, adjusts it and rejects it once", () => {
    const world = newWorld();
    expect(ask("GET", `${PATH}/${id}`, { world })).toMatchObject({ changes: ["medication", "conditions", "emergencyContacts"], canResolve: true });
    ask("GET", "/v1/kraal/health-form", { world });
    const body = adjustmentOf(whole, withAnswer(startingContent(whole, fields), "medication", "no"), fields, "Quedamos en esto.");
    expect(ask("POST", `${PATH}/${id}/adjust`, { world, body })).toMatchObject({ status: "adjusted", result: { medication: { answer: "no" } } });
    expect(refusal(() => ask("POST", `${PATH}/${id}/reject`, { world, body: { familyMessage: "No." } }))).toBe("change-request-already-resolved");
  });
  it("a first record has nothing to be compared with", () => {
    const second = fakeHealthChanges()[1]!.id;
    const change = ask<Schemas["KraalHealthChange"]>("GET", `${PATH}/${second}`, { world: newWorld() });
    expect(change.current).toBeUndefined();
    expect(change.submitted).toEqual(first);
    expect(short.conditions.answer).toBe("yes");
  });
});

describe("opening a change", () => {
  const api = (send: Send) => apiHealth(createKraalApi(createTransport({ send, wait: () => Promise.resolve() }), "https://kraal.example.com"));
  const asked = (send: ReturnType<typeof vi.fn<Send>>) => send.mock.calls.map(([request]) => new URL(request.url).pathname);
  const never = new AbortController().signal;
  it("is one reading, even if it fails", async () => {
    const send = vi.fn<Send>(async (request) =>
      request.url.includes("health-form") ? Response.json({ fields }) : Response.json({ code: "unavailable" }, { status: 503 }),
    );
    await expect(api(send).open("0193", never)).rejects.toMatchObject({ code: "unavailable" });
    expect(asked(send)).toEqual(["/v1/kraal/health-form", `${PATH}/0193`]);
  });
  it("does not happen if the questions of the group cannot be read", async () => {
    const send = vi.fn<Send>(async () => Response.json({ code: "forbidden" }, { status: 403 }));
    await expect(api(send).open("0193", never)).rejects.toMatchObject({ code: "forbidden" });
    expect(asked(send)).toEqual(["/v1/kraal/health-form"]);
  });
  it("the answers give nothing of its content back", async () => {
    const send = vi.fn<Send>(async () => Response.json({ submitted: whole }));
    expect(await api(send).approve("0193")).toBeUndefined();
    expect(await api(send).adjust("0193", { content: whole })).toBeUndefined();
    expect(await api(send).reject("0193", "No.")).toBeUndefined();
  });
});
