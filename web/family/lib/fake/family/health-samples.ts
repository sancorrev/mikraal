import type { HealthAccess, HealthChange, HealthContent, HealthDeclaration, HealthFormField } from "../../health/types";

/** Invented health records, those of docs/diseno/app/propuestas (27 to 29). */
const id = (n: number) => `0193f1a0-0000-7000-a000-${String(n).padStart(12, "0")}`;

/** What the server knows of somebody's health. */
export interface FakeHealth {
  approved?: { content: HealthContent; reviewedAt: string; outcome: "approved" | "adjusted" };
  /** The oldest first. */
  changes: HealthChange[];
  accesses: HealthAccess[];
  unreadable?: boolean;
}

export const SWIMS: HealthFormField = { id: id(401), label: "¿Sabe nadar?", kind: "yes-no" };

export const NORA_CONTENT: HealthContent = {
  allergies: { answer: "yes", items: [{ what: "Frutos secos", reaction: "Se le hinchan los labios", action: "Avisar a casa enseguida y llamar al 112 si le cuesta respirar" }] },
  medication: { answer: "yes", items: [{ name: "Antihistamínico", dose: "1 pastilla", schedule: "Solo si tiene una reacción", carriesIt: true }] },
  diet: { answer: "yes", details: "Sin frutos secos" },
  conditions: { answer: "no" },
  observations: { answer: "unanswered" },
  emergencyContacts: [
    { name: "Carla Molina Ruiz", phone: "600 000 000", relationship: "mother" },
    { name: "Sergio Vidal Peña", phone: "600 000 001", relationship: "father" },
  ],
  extraFields: [{ fieldId: SWIMS.id, answer: "yes" }],
};
export const MARIO_CONTENT: HealthContent = {
  ...NORA_CONTENT,
  allergies: { answer: "no", items: [] },
  medication: { answer: "no", items: [] },
  diet: { answer: "no" },
  observations: { answer: "no" },
};
export const SOFIA_CONTENT: HealthContent = {
  allergies: { answer: "no", items: [] },
  medication: { answer: "yes", items: [{ name: "Inhalador", dose: "2 inhalaciones", schedule: "Antes de hacer esfuerzo", carriesIt: true }] },
  diet: { answer: "yes", details: "Vegetariana" },
  conditions: { answer: "unanswered" },
  observations: { answer: "no" },
  emergencyContacts: [
    { name: "Ana Lara Gil", phone: "600 000 010", relationship: "mother" },
    { name: "Luis Prieto Mora", phone: "600 000 011", relationship: "father" },
  ],
};

const SLEEP = "Le cuesta dormirse la primera noche fuera de casa.";
const [medicine] = NORA_CONTENT.medication.items;
const withMedicine = (changes: Partial<NonNullable<typeof medicine>>, content = NORA_CONTENT): HealthContent => ({ ...content, medication: { answer: "yes", items: [{ ...medicine!, ...changes }] } });

/** A bigger dose and something to know. */
const pending = (submitted: HealthContent): HealthChange => ({ id: id(411), status: "submitted", submittedAt: "2026-11-05T12:00:00Z", submitted });
const OPENED: HealthAccess[] = [
  { at: "2026-11-06T17:20:00Z", name: "Lucía", surnames: "Ferrer Soto", position: "section_coordinator" },
  { at: "2026-09-14T18:05:00Z", name: "Lucía", surnames: "Ferrer Soto", position: "section_coordinator" },
  { at: "2026-09-14T17:41:00Z", name: "Andrés", surnames: "Gil Navas", position: "group_coordinator" },
];
const REVIEWED = "2026-09-14T18:10:00Z";

export const approvedHealth = (content: HealthContent): FakeHealth => ({ approved: { content, reviewedAt: REVIEWED, outcome: "approved" }, changes: [], accesses: OPENED });
export const healthInReview = (): FakeHealth => ({
  ...approvedHealth(NORA_CONTENT),
  changes: [pending({ ...withMedicine({ dose: "2 pastillas" }), observations: { answer: "yes", details: SLEEP } })],
});
export const firstHealthInReview = (): FakeHealth => ({ changes: [pending(NORA_CONTENT)], accesses: [] });
export function adjustedHealth(): FakeHealth {
  const said: HealthContent = { ...NORA_CONTENT, observations: { answer: "yes", details: SLEEP } };
  const submitted = withMedicine({ carriesIt: false }, said);
  const change: HealthChange = {
    id: id(412), status: "adjusted", submittedAt: "2026-11-05T12:00:00Z", submitted, result: said, changes: ["medication.items[0].carriesIt"],
    familyMessage: "En la última salida la llevaba en la mochila.", resolvedAt: "2026-11-09T12:00:00Z",
  };
  return { approved: { content: said, reviewedAt: "2026-11-09T12:00:00Z", outcome: "adjusted" }, changes: [change], accesses: OPENED };
}
export const rejectedHealth = (first: boolean): FakeHealth => ({
  ...(first ? { accesses: OPENED } : approvedHealth(NORA_CONTENT)),
  changes: [
    {
      id: id(413), status: "rejected", submittedAt: "2026-11-05T12:00:00Z", submitted: withMedicine({ dose: "2 pastillas" }), resolvedAt: "2026-11-09T12:00:00Z",
      familyMessage: "¿Puedes escribir cada cuántas horas la toma?",
    },
  ],
});
export const unreadableHealth = (): FakeHealth => ({ changes: [], accesses: [], unreadable: true });

const DRAFT = "BORRADOR · Texto de muestra, no es un texto legal.";
const WORDS: Record<"guardian" | "adult", string> = {
  guardian:
    "Declaro que los datos de salud de mi hijo o hija que envío son correctos y están completos según lo que sé, y que\navisaré al grupo de cualquier cambio. El grupo los usará solo para cuidar de su salud en las actividades.",
  adult: "Declaro que mis datos de salud que envío son correctos y están completos según lo que sé, y que avisaré al grupo de\ncualquier cambio. El grupo los usará solo para cuidar de mi salud en las actividades.",
};
export const declarationOf = (wording: "guardian" | "adult"): HealthDeclaration => ({
  version: "BORRADOR-1", language: "es-ES", wording, text: `${DRAFT}\n\n${WORDS[wording]}\n`, sha256: (wording === "guardian" ? "a1" : "b2").repeat(32),
});
