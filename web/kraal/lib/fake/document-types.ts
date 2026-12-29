import type { Schemas } from "../api/client";
import { HEALTH_CARD, IDENTITY } from "./documents";
import { FakeProblem, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { FAKE_PEOPLE, FAKE_SECTIONS } from "./people";

type DocumentType = Schemas["DocumentType"];
type TextVersion = Schemas["TextVersion"];

export interface FakeDocumentType extends Omit<DocumentType, "currentTextVersion"> {
  /** The newest first. */
  texts: TextVersion[];
}

const id = (n: number) => `0193f1a0-0000-7000-8000-0000000d0${String(n).padStart(3, "0")}`;
export const IMAGE_RIGHTS = { id: id(82), name: "Derechos de imagen", category: "administrative" } as const;
export const GROUP_RULES = { id: id(83), name: "Normas del grupo", category: "administrative" } as const;

const DRAFT = "BORRADOR";
const sample = (text: string) => `${DRAFT} · Texto de muestra, no es un texto legal.\n\n${text}`;

const version = (typeId: string, n: number, publishedAt: string, requiresNewSignature: boolean, about: string): TextVersion => ({
  id: id(900 + n),
  documentTypeId: typeId,
  version: n,
  requiresNewSignature,
  publishedAt,
  texts: [
    {
      language: "es-ES",
      guardian: sample(`Autorizo que mi hijo o hija aparezca en ${about}.\n\nPuedes cambiar tu respuesta en cualquier momento desde la app.`),
      adult: sample(`Autorizo aparecer en ${about}.\n\nPuedo cambiar mi respuesta en cualquier momento desde la app.`),
      onBehalf: sample(`En nombre de la persona educanda, mayor de edad, autorizo que aparezca en ${about}.`),
    },
  ],
});

type Sample = Pick<FakeDocumentType, "id" | "name" | "category" | "explanation" | "documentClass" | "reviewer" | "validity"> & Partial<FakeDocumentType>;
const type = (part: Sample): FakeDocumentType => ({
  appliesTo: { allSections: true },
  requiresSignature: part.documentClass === "read-and-sign",
  mandatory: true,
  archived: false,
  version: 1,
  texts: [],
  ...part,
});

/** One of each kind: delivered, medical, a consent with two versions, one to be signed without a text, and an archived one. */
export const fakeDocumentTypes = (): FakeDocumentType[] => [
  type({ ...HEALTH_CARD, documentClass: "provide", reviewer: "section_coordinator", validity: "expiry-date", explanation: "Foto de la tarjeta sanitaria por las dos caras. La necesitamos para las salidas." }),
  type({ ...IDENTITY, documentClass: "provide", reviewer: "secretary", validity: "permanent", mandatory: false, explanation: "DNI, NIE o pasaporte. Lo necesitamos para el seguro." }),
  type({
    ...IMAGE_RIGHTS,
    documentClass: "read-and-sign",
    answerKind: "yes-no",
    reviewer: "secretary",
    validity: "round",
    explanation: "Si autorizas que aparezca en las fotos y vídeos que el grupo publica.",
    texts: [
      version(IMAGE_RIGHTS.id, 2, "2026-10-01T09:30:00Z", true, "las fotografías y vídeos que el grupo publica en su web y sus boletines"),
      version(IMAGE_RIGHTS.id, 1, "2026-09-05T17:00:00Z", false, "las fotografías del grupo"),
    ],
  }),
  type({ ...GROUP_RULES, documentClass: "read-and-sign", answerKind: "acknowledge", reviewer: "secretary", validity: "round", explanation: "Las normas de convivencia del grupo para esta ronda." }),
  type({
    id: id(84),
    name: "Autorización de transporte",
    category: "administrative",
    documentClass: "provide",
    reviewer: "secretary",
    validity: "round",
    explanation: "Permiso para viajar en los coches de las familias.",
    appliesTo: { allSections: false, sectionIds: [FAKE_SECTIONS.troop.id] },
    archived: true,
  }),
];

const view = ({ texts, ...one }: FakeDocumentType): DocumentType => ({ ...one, currentTextVersion: texts[0]?.version });

function onlyWhoSeesThem({ persona }: FakeRequest) {
  if (!FAKE_PEOPLE[persona].destinations.includes("documents")) throw new FakeProblem(403, "forbidden");
}
function onlyWhoManages({ persona }: FakeRequest) {
  if (!FAKE_PEOPLE[persona].destinations.includes("families")) throw new FakeProblem(403, "forbidden");
}

function typeOf(request: FakeRequest): FakeDocumentType {
  const found = request.world.documentTypes.find((one) => one.id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  return found;
}

const list: Operation = (request) => {
  onlyWhoSeesThem(request);
  const withArchived = request.query.get("archived") === "true";
  return ok<Schemas["DocumentTypes"]>({
    types: request.world.documentTypes
      .filter(({ archived }) => withArchived || !archived)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map(view),
  });
};

function checkReviewer(category: DocumentType["category"], reviewer: DocumentType["reviewer"]) {
  if (category === "medical" && reviewer === "secretary") throw new FakeProblem(400, "reviewer-not-allowed");
}

const create: Operation = (request) => {
  onlyWhoManages(request);
  const body = request.body as Schemas["NewDocumentType"];
  const { documentTypes } = request.world;
  const known = documentTypes.find((one) => one.id === body.id);
  if (known) return ok(view(known));
  checkReviewer(body.category, body.reviewer);
  const created = type(body);
  documentTypes.push(created);
  return ok(view(created));
};

const change: Operation = (request) => {
  onlyWhoManages(request);
  const found = typeOf(request);
  const body = request.body as Schemas["DocumentTypeChange"];
  checkReviewer(found.category, body.reviewer ?? found.reviewer);
  return ok(view(Object.assign(found, body, { version: found.version + 1 })));
};

const versions: Operation = (request) => {
  onlyWhoSeesThem(request);
  return ok<Schemas["TextVersions"]>({ versions: typeOf(request).texts });
};

const reachesRovers = ({ appliesTo: { allSections, sectionIds } }: FakeDocumentType) =>
  allSections || (sectionIds?.includes(FAKE_SECTIONS.rovers.id) ?? false);

const publish: Operation = (request) => {
  onlyWhoManages(request);
  const found = typeOf(request);
  const { id: textId, texts, requiresNewSignature = false } = request.body as Schemas["NewTextVersion"];
  const known = found.texts.find((one) => one.id === textId);
  if (known) return ok(known);
  if (found.documentClass !== "read-and-sign") throw new FakeProblem(409, "not-read-and-sign");
  if (found.archived) throw new FakeProblem(409, "document-type-archived");
  const isMissing = !texts.some(({ language }) => language === "es-ES") || (reachesRovers(found) && texts.some(({ adult, onBehalf }) => !adult || !onBehalf));
  if (isMissing) throw new FakeProblem(400, "wording-missing");
  // As in production: the samples cannot be published.
  if (JSON.stringify(texts).toUpperCase().includes(DRAFT)) throw new FakeProblem(400, "draft-text-not-allowed");
  const published: TextVersion = { id: textId, documentTypeId: found.id, version: (found.texts[0]?.version ?? 0) + 1, requiresNewSignature, publishedAt: now(), texts };
  found.texts.unshift(published);
  return ok(published);
};

export const documentTypeOperations: Operations = {
  "GET /v1/kraal/document-types": list,
  "POST /v1/kraal/document-types": create,
  "PATCH /v1/kraal/document-types/{id}": change,
  "GET /v1/kraal/document-types/{id}/versions": versions,
  "POST /v1/kraal/document-types/{id}/versions": publish,
};
