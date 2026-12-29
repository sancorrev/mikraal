import { t as text } from "@mikraal/common/i18n";
import { describe, expect, it } from "vitest";
import { NORA_CONTENT, SWIMS } from "@/lib/fake/family/health-samples";
import { changedBlocks } from "@/lib/health/changes";
import { noOf, shortAnswer, unansweredOf, type Translate } from "@/lib/health/describe";
import { cleared, contentOf, draftOf, missingIn, newMedicine, rebased, startingContent } from "@/lib/health/draft";
import { isUnanswered, questionsOf, unansweredCount } from "@/lib/health/questions";
import type { HealthContent, HealthRecord } from "@/lib/health/types";
import { SendId } from "@/lib/send-id";

const t: Translate = (key, values) => text(key, "es-ES", values);
const nora = { name: "Nora", isMe: false };
const fields = [SWIMS];
const record = { form: { fields }, suggestedContacts: [{ name: "Carla", surnames: "Molina Ruiz", relationship: "mother" }] };
const changesTo = (after: HealthContent, before = NORA_CONTENT) => changedBlocks(t, before, after, fields, nora);
const withDose = (dose: string): HealthContent => ({ ...NORA_CONTENT, medication: { answer: "yes", items: [{ ...NORA_CONTENT.medication.items[0]!, dose }] } });

describe("«no» and «sin contestar» are never confused (package 07)", () => {
  const empty = contentOf(draftOf(undefined, record), fields);
  it("a record nobody has touched has every question unanswered, and none is a «no»", () => {
    expect([empty.allergies, empty.medication, empty.diet, empty.conditions, empty.observations].map((b) => b.answer)).toEqual(Array(5).fill("unanswered"));
    expect(empty.extraFields).toEqual([{ fieldId: SWIMS.id, answer: "unanswered" }]);
  });
  it("they are told with different words", () => {
    for (const q of ["allergies", "medication", "diet", "conditions", "observations"] as const) expect(noOf(t, q, nora)).not.toBe(unansweredOf(t, q, nora));
    expect(shortAnswer(t, "conditions", NORA_CONTENT, nora)).toBe("No tiene");
    expect(shortAnswer(t, "observations", NORA_CONTENT, nora)).toBe("Sin contestar");
  });
  it("leaving a question without an answer takes away what was written in it", () => {
    const left = contentOf(cleared("allergies", draftOf(NORA_CONTENT, record)), fields);
    expect(left.allergies).toEqual({ answer: "unanswered", items: [] });
    expect(unansweredCount(left, fields)).toBe(2);
  });
  it("whether a medicine is carried has to be said: it is not «no» by default", () => {
    const draft = { ...draftOf(undefined, record), medication: { answer: "yes" as const, items: [{ ...newMedicine(), name: "Inventada" }] } };
    expect(missingIn("medication", draft, fields)).toBe("health.medication.sayCarries");
  });
});

describe("what is sent", () => {
  it("what nobody touched goes exactly as it was", () => {
    expect(contentOf(draftOf(NORA_CONTENT, record), fields)).toEqual(NORA_CONTENT);
  });
  it("nothing empty travels, and neither does what was written before choosing «no»", () => {
    const draft = draftOf(NORA_CONTENT, record);
    draft.allergies.items[0]!.reaction = "  ";
    draft.diet = { answer: "no", details: "Sin frutos secos" };
    const content = contentOf(draft, fields);
    expect(content.allergies.items[0]).not.toHaveProperty("reaction");
    expect(content.diet).toEqual({ answer: "no" });
  });
  it("the first time, the contacts start with the guardians and each one needs a phone", () => {
    const draft = draftOf(undefined, record);
    expect(draft.contacts.map((c) => c.name)).toEqual(["Carla Molina Ruiz"]);
    expect(missingIn("contacts", draft, fields)).toBe("health.contacts.noPhone");
    expect(isUnanswered("contacts", contentOf(cleared("contacts", draft), fields))).toBe(true);
  });
  it("starts from the change under review, so sending another does not lose it", () => {
    const pendingChange = { id: "c", status: "submitted", submittedAt: "", submitted: withDose("2 pastillas") } as const;
    expect(startingContent({ approved: { content: NORA_CONTENT }, pendingChange } as unknown as HealthRecord)).toBe(pendingChange.submitted);
  });
  it("the same content keeps its id, and another one has another", () => {
    const ids = new SendId();
    const first = ids.of(NORA_CONTENT);
    expect(ids.of(structuredClone(NORA_CONTENT))).toBe(first);
    expect(ids.of(withDose("2"))).not.toBe(first);
  });
});

describe("before and after", () => {
  it("a dose is told with the medicine and the field", () => {
    expect(changesTo(withDose("2 pastillas"))).toEqual([
      { question: "medication", title: "Medicación", changes: [{ item: "Antihistamínico", label: "Dosis", before: "1 pastilla", after: "2 pastillas" }] },
    ]);
  });
  it("one that comes and one that goes are told whole", () => {
    const two = { ...NORA_CONTENT, allergies: { answer: "yes" as const, items: [...NORA_CONTENT.allergies.items, { what: "Polen", action: "Lavarle los ojos" }] } };
    expect(changesTo(two)[0]!.changes).toEqual([{ item: "Polen", before: "No estaba", after: "Polen\nQué hacer: Lavarle los ojos" }]);
    expect(changesTo(NORA_CONTENT, two)[0]!.changes[0]).toMatchObject({ item: "Polen", after: "Se quita" });
  });
  it("from an answer to «no» or to nothing, with the words of the record", () => {
    const none = { ...NORA_CONTENT, allergies: { answer: "no" as const, items: [] }, conditions: { answer: "unanswered" as const } };
    expect(changesTo(none).map((b) => b.changes[0])).toEqual([
      { before: "Frutos secos", after: "No tiene alergias" },
      { label: "Cuál y qué hay que tener en cuenta", before: "No tiene ninguna", after: "Sin contestar" },
    ]);
  });
  it("the order of who is called also counts", () => {
    const turned = { ...NORA_CONTENT, emergencyContacts: [...NORA_CONTENT.emergencyContacts].reverse() };
    expect(changesTo(turned)[0]!.changes[0]!.after).toBe("1. Sergio Vidal Peña · Padre · 600 000 001\n2. Carla Molina Ruiz · Madre · 600 000 000");
  });
  it("without changes there is nothing to tell", () => expect(changesTo(structuredClone(NORA_CONTENT))).toEqual([]));
});

describe("two guardians at once", () => {
  const mine = () => {
    const draft = draftOf(NORA_CONTENT, record);
    draft.medication.items[0]!.dose = "2 pastillas";
    return draft;
  };
  const join = (now: HealthContent) => rebased(mine(), { content: NORA_CONTENT, fields }, { content: now, record });
  it("what the other one changed stays, beside what this one wrote", () => {
    const { draft, both } = join({ ...NORA_CONTENT, diet: { answer: "no" } });
    const content = contentOf(draft, fields);
    expect(content.diet).toEqual({ answer: "no" });
    expect(content.medication.items[0]!.dose).toBe("2 pastillas");
    expect(both).toEqual([]);
  });
  it("the same question changed by both is said", () => expect(join(withDose("3 pastillas")).both).toEqual(["medication"]));
});

it("the questions are mikraal's, the group's and whom to call, in that order", () => {
  expect(questionsOf(fields)).toEqual(["allergies", "medication", "diet", "conditions", "observations", `extra:${SWIMS.id}`, "contacts"]);
});
