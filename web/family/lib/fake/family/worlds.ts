import type { Right } from "../../children/types";
import type { Address, DataChange } from "../../data-changes/types";
import type { Authorization } from "../../me/types";
import type { ChangeRequest, DocumentFile, FamilyDocumentType } from "../../documents/types";
import type { SectionSummary } from "../../enrollment/types";
import type { PendingInvitation } from "../../invitations/types";
import type { Confirmation, UpdatePeriod } from "../../update-periods/types";
import type { FamilySignature } from "../../signatures/types";
import { FAKE_GROUPS } from "../groups";
import { adjustedHealth, approvedHealth, firstHealthInReview, healthInReview, MARIO_CONTENT, NORA_CONTENT, rejectedHealth, SOFIA_CONTENT, unreadableHealth, type FakeHealth } from "./health-samples";
import type { FamilyName } from "./names";

export interface FakeChild {
  id: string;
  groupId: string;
  name: string;
  surnames: string;
  birthDate: string;
  section: SectionSummary;
  inGroupSince: string;
  /** What this account can do. */
  myRights: Right[];
  address: Address;
  phone?: string;
  school?: string;
}

/** The account's own record. */
export interface FakeHolder extends FakeChild {
  authorizations: Authorization[];
}

/** What accepting it adds to the family. */
export interface FakeInvitation extends PendingInvitation {
  joins: Pick<World, "children" | "types" | "texts"> & Partial<Pick<World, "holder" | "requests" | "signatures">>;
  /** Of somebody who has not turned 18 yet. */
  notYetAdult?: boolean;
}

export interface FakeText {
  versionId: string;
  version: number;
  text: string;
}

export interface World {
  groups: { id: string; name: string }[];
  activeGroupId?: string;
  children: FakeChild[];
  holder?: FakeHolder;
  types: FamilyDocumentType[];
  requests: ChangeRequest[];
  signatures: FamilySignature[];
  texts: Record<string, FakeText>;
  /** By person, the oldest first. */
  dataChanges: Record<string, DataChange[]>;
  /** By person. Whoever is not here has never filled it in. */
  health: Record<string, FakeHealth>;
  /** Whose record this account has opened. */
  healthOpened: Set<string>;
  /** Those open now, with what was answered of each one. */
  updatePeriods: (Omit<UpdatePeriod, "members"> & { answers: Record<string, Confirmation> })[];
  invitations: FakeInvitation[];
  /** Those that cannot be accepted any more, with the code the server answers. */
  closedInvitations: Record<string, string>;
  /** The areas of the home that fail. */
  failing: string[];
  /** The day expiry dates are compared with, so the examples do not age. */
  today: string;
  /** Uploads by id, only their type and size: the bytes are not kept. */
  uploads: Map<string, { memberId: string; typeId: string; file: DocumentFile; stored: boolean }>;
}

const id = (n: number) => `0193f1a0-0000-7000-a000-${String(n).padStart(12, "0")}`;
export const NORA = id(1);
export const MARIO = id(2);
export const SOFIA = id(3);
/** Invitations that are not among the pending ones, to open them by their link. */
export const CLOSED_INVITATIONS = {
  [id(911)]: "invitation-expired",
  [id(912)]: "invitation-used",
  [id(913)]: "invitation-cancelled",
  [id(914)]: "invitation-for-another-email",
};
export const TYPES = { healthCard: id(101), identity: id(102), imageRights: id(103), groupRules: id(104) };
const [BREZO, BREZO_ALTO] = FAKE_GROUPS as [(typeof FAKE_GROUPS)[number], (typeof FAKE_GROUPS)[number]];
export const ALL: Right[] = ["view", "documents", "sign", "pay", "notices", "pickup"];
export const SERGIO_RIGHTS: Right[] = ["view", "documents", "notices", "pickup"];
const ADDRESS = { line: "Calle Inventada 1, 2.º B", postalCode: "28801", municipality: "Alcalá de Henares" };

const CHILDREN: FakeChild[] = [
  { id: NORA, groupId: BREZO.id, name: "Nora", surnames: "Vidal Molina", birthDate: "2014-05-14", section: { id: id(11), name: "Tropa", type: "troop" }, inGroupSince: "2026–27", myRights: ALL, address: ADDRESS, phone: "600 000 002", school: "CEIP Inventado" },
  { id: MARIO, groupId: BREZO.id, name: "Mario", surnames: "Vidal Molina", birthDate: "2018-02-02", section: { id: id(12), name: "Manada", type: "cubs" }, inGroupSince: "2026–27", myRights: ALL, address: ADDRESS, school: "CEIP Inventado" },
];

const LEO: FakeChild = {
  id: id(4), groupId: BREZO_ALTO.id, name: "Leo", surnames: "Vidal Molina", birthDate: "2018-01-20", section: { id: id(13), name: "Colonia", type: "beavers" },
  inGroupSince: "2026–27", myRights: ALL, address: ADDRESS,
};

const HOLDER: FakeHolder = {
  id: SOFIA, groupId: BREZO.id, name: "Sofía", surnames: "Prieto Lara", birthDate: "2007-03-08", section: { id: id(14), name: "Clan", type: "rovers" }, inGroupSince: "2018–19",
  myRights: ALL, address: { line: "Calle Inventada 7, 1.º A", postalCode: "28801", municipality: "Alcalá de Henares" },
  authorizations: [
    { personId: id(23), name: "Ana", surnames: "Lara Gil", relationship: "mother", rights: ALL },
    { personId: id(24), name: "Luis", surnames: "Prieto Mora", relationship: "father", rights: ["view", "notices"], confirmedAt: "2026-11-03T17:00:00Z" },
  ],
};

const TYPE_LIST: FamilyDocumentType[] = [
  { id: TYPES.healthCard, name: "Tarjeta sanitaria", explanation: "Foto de la tarjeta sanitaria por las dos caras. La necesitamos para las salidas y los campamentos.", documentClass: "provide", category: "medical", validity: "expiry-date", mandatory: true, requiresSignature: false },
  { id: TYPES.identity, name: "Documento de identidad", explanation: "DNI, NIE o pasaporte. Lo necesitamos para el seguro.", documentClass: "provide", category: "administrative", validity: "permanent", mandatory: true, requiresSignature: false },
  { id: TYPES.imageRights, name: "Derechos de imagen", explanation: "Si autorizas que aparezca en las fotos y vídeos que el grupo publica de sus actividades.", documentClass: "read-and-sign", category: "administrative", validity: "round", mandatory: true, requiresSignature: true, answerKind: "yes-no" },
  { id: TYPES.groupRules, name: "Normas del grupo", explanation: "Las normas de convivencia del grupo para esta ronda. Léelas y firma que las conoces.", documentClass: "read-and-sign", category: "administrative", validity: "round", mandatory: true, requiresSignature: true, answerKind: "acknowledge" },
];

/** The samples of the backend, with its line breaks: BORRADOR, not legal texts. */
const TEXTS: Record<string, FakeText> = {
  [TYPES.imageRights]: {
    versionId: id(203),
    version: 1,
    text: `BORRADOR · Texto de muestra, no es un texto legal.

Autorizo que mi hijo o hija aparezca en las fotografías y vídeos que el grupo scout toma durante sus actividades
de esta ronda, y que el grupo los publique en sus canales (web, redes sociales y boletines) para dar a conocer
lo que hace. No se publicarán nombres ni datos que permitan localizarlo.

Esta autorización vale para la ronda en curso. Puedes cambiar tu respuesta en cualquier momento desde la app.
`,
  },
  [TYPES.groupRules]: {
    versionId: id(204),
    version: 1,
    text: `BORRADOR · Texto de muestra, no es un texto legal.

He leído las normas de convivencia del grupo scout para esta ronda y las he comentado con mi hijo o hija: el
respeto a las personas y a la naturaleza, la puntualidad en las actividades y el aviso con antelación cuando no
pueda asistir.
`,
  },
};

const pages = (n: number, count: number): DocumentFile[] =>
  Array.from({ length: count }, (_, i) => ({ id: id(n * 10 + i), name: `pagina-${i + 1}.jpg`, mimeType: "image/jpeg", size: 48_000 }));

let sequence = 300;
function request(memberId: string, documentTypeId: string, r: Omit<ChangeRequest, "id" | "memberId" | "documentTypeId" | "submitted"> & { files?: number; expiresOn?: string }): ChangeRequest {
  const { files = 2, expiresOn, ...rest } = r;
  const n = sequence++;
  const submitted = { files: pages(n, files), ...(expiresOn ? { expiresOn } : {}) };
  return { id: id(n), memberId, documentTypeId, submitted, ...(r.status === "approved" ? { result: submitted } : {}), ...rest };
}

const signed = (memberId: string, documentTypeId: string, answer: FamilySignature["answer"]): FamilySignature => ({
  id: id(sequence++), memberId, documentTypeId, textVersion: 1, language: "es-ES", answer, capacity: memberId === SOFIA ? "holder" : "guardian",
  signedBy: memberId === SOFIA ? "Sofía Prieto Lara" : "Carla Molina Ruiz", signedByMe: true, signedAt: "2026-09-14T16:20:00Z", roundName: "2026–27",
});

const REASON = "El reverso sale borroso y no se lee la fecha. ¿Puedes repetir esa foto?";
const rejected = () => request(NORA, TYPES.healthCard, { status: "rejected", submittedAt: "2026-11-08T17:10:00Z", resolvedAt: "2026-11-10T18:30:00Z", familyMessage: REASON, expiresOn: "2028-06-30" });
const identityOf = (member: string) => request(member, TYPES.identity, { status: "approved", submittedAt: "2026-09-10T10:00:00Z", resolvedAt: "2026-09-12T10:00:00Z", files: 1 });
const marioInReview = () => request(MARIO, TYPES.healthCard, { status: "submitted", submittedAt: "2026-11-05T12:00:00Z", expiresOn: "2028-01-31" });
const approvedCard = (member: string) => request(member, TYPES.healthCard, { status: "approved", submittedAt: "2026-11-14T12:00:00Z", resolvedAt: "2026-11-16T12:00:00Z", expiresOn: "2028-06-30" });
const oldCard = () => request(NORA, TYPES.healthCard, { status: "approved", submittedAt: "2024-11-30T12:00:00Z", resolvedAt: "2024-12-02T12:00:00Z", expiresOn: "2026-11-30" });

const noraSigned = () => [signed(NORA, TYPES.imageRights, "yes"), signed(NORA, TYPES.groupRules, "signed")];
const marioSigned = () => [signed(MARIO, TYPES.imageRights, "yes"), signed(MARIO, TYPES.groupRules, "signed")];

const empty = (): World => ({
  groups: [], children: [], types: [], requests: [], signatures: [], texts: {}, dataChanges: {}, health: {}, healthOpened: new Set(), updatePeriods: [], invitations: [], closedInvitations: { ...CLOSED_INVITATIONS }, failing: [], today: "2026-11-16", uploads: new Map(),
});
const inBrezo = (changes: Partial<World>): World => ({
  ...empty(),
  groups: [{ id: BREZO.id, name: BREZO.name }],
  children: structuredClone(CHILDREN),
  types: TYPE_LIST,
  texts: structuredClone(TEXTS),
  ...changes,
});
/** The family of 15 to 20: one rejected and three up to date of Nora; of Mario, one in review and two to do. */
const usual = (changes: Partial<World> = {}) =>
  inBrezo({
    requests: [rejected(), identityOf(NORA), marioInReview()],
    signatures: [...noraSigned(), signed(MARIO, TYPES.groupRules, "signed")],
    ...changes,
  });

/** Sofía's: only the image rights are missing. */
const ownRecord = (): Pick<World, "holder" | "requests" | "signatures"> => ({
  holder: structuredClone(HOLDER),
  requests: [approvedCard(SOFIA), identityOf(SOFIA)],
  signatures: [signed(SOFIA, TYPES.groupRules, "signed")],
});
const documentsOfGroup = () => ({ types: TYPE_LIST, texts: structuredClone(TEXTS) });
const invitation = (n: number, group: (typeof FAKE_GROUPS)[number], people: FakeChild[], changes: Partial<FakeInvitation> = {}): FakeInvitation => ({
  id: id(n), groupId: group.id, groupName: group.name, type: "guardian", people: people.map((c) => ({ personId: c.id, name: c.name, surnames: c.surnames })),
  expiresIn: "2099-11-24T11:00:00Z", joins: { ...documentsOfGroup(), children: structuredClone(people) }, ...changes,
});

/** The examples of 30: a phone under review, and an answer that approves a part. */
const NEW_ADDRESS = { line: "Calle Nueva 8, 3.º C", postalCode: "28802", municipality: "Alcalá de Henares" };
const phoneInReview = (): DataChange => ({
  id: id(501), status: "submitted", fields: ["phone"], before: { phone: "600 000 002" }, value: { phone: "600 000 003" }, decisions: [], submittedAt: "2026-11-05T12:00:00Z", submittedBy: { name: "Carla", isMe: true },
});
const answered = (decisions: DataChange["decisions"], status: DataChange["status"]): DataChange => ({
  id: id(502), status, fields: ["address", "phone"], before: { address: ADDRESS, phone: "600 000 002" }, value: { address: NEW_ADDRESS, phone: "600 000 03" },
  decisions, submittedAt: "2026-11-05T12:00:00Z", submittedBy: { name: "Carla", isMe: false }, resolvedAt: "2026-11-09T12:00:00Z",
});
const PHONE_REJECTED = { field: "phone", decision: "reject", reason: "Falta una cifra. ¿Puedes revisarlo?" } as const;
const withAnswer = (decisions: DataChange["decisions"], status: DataChange["status"]) =>
  usual({
    children: structuredClone(CHILDREN).map((c) => (c.id === NORA && decisions.some((d) => d.field === "address" && d.decision === "approve") ? { ...c, address: NEW_ADDRESS } : c)),
    dataChanges: { [NORA]: [answered(decisions, status)] },
  });

/** The examples of 31: Mario's card expires soon, and Sergio may have answered already. */
const SERGIO_ANSWER: Confirmation = {
  blocks: { data: "unchanged", guardians: "unchanged", documents: "unchanged", health: "unchanged" }, confirmedAt: "2026-11-14T11:00:00Z", confirmedBy: { name: "Sergio", isMe: false },
};
const underReview = (...answered: string[]): Pick<World, "updatePeriods"> => ({
  updatePeriods: [{
    id: id(601), message: "Antes del campamento de invierno, necesitamos los datos al día.", deadline: "2026-11-20", openedAt: "2026-11-09T09:00:00Z",
    answers: Object.fromEntries(answered.map((m) => [m, structuredClone(SERGIO_ANSWER)])),
  }],
});
const reviewing = (...answered: string[]) =>
  inBrezo({
    requests: [approvedCard(NORA), identityOf(NORA), { ...oldCard(), memberId: MARIO }, identityOf(MARIO)],
    signatures: [...noraSigned(), ...marioSigned()],
    health: { [NORA]: approvedHealth(NORA_CONTENT), [MARIO]: approvedHealth({ ...MARIO_CONTENT, diet: { answer: "yes", details: "No come carne" } }) },
    ...underReview(...answered),
  });

const WORLDS: Record<FamilyName, () => World> = {
  "sin-grupo": empty,
  familia: usual,
  "al-dia": () => inBrezo({ requests: [approvedCard(NORA), identityOf(NORA), marioInReview(), identityOf(MARIO)], signatures: [...noraSigned(), ...marioSigned()] }),
  "muchos-pendientes": () => inBrezo({ requests: [rejected()], signatures: [signed(NORA, TYPES.imageRights, "yes")] }),
  "area-caida": () => usual({ failing: ["enrollments"] }),
  "documentos-sin-cargar": () => usual({ failing: ["documents"] }),
  // As Sergio sees it: he cannot sign for Nora, and of Mario he only receives the notices.
  "sin-permiso": () => usual({ children: CHILDREN.map((c) => ({ ...c, myRights: c.id === NORA ? SERGIO_RIGHTS : ["notices"] })) }),
  "firmar-varios": () => inBrezo({ requests: [approvedCard(NORA), identityOf(NORA), approvedCard(MARIO), identityOf(MARIO)] }),
  "documento-al-dia": () => usual({ requests: [rejected(), approvedCard(NORA), identityOf(NORA), marioInReview()] }),
  "caduca-pronto": () => usual({ requests: [oldCard(), identityOf(NORA), marioInReview()] }),
  caducado: () => usual({ requests: [oldCard(), identityOf(NORA), marioInReview()], today: "2026-12-01" }),
  "caducado-en-revision": () =>
    usual({
      requests: [oldCard(), request(NORA, TYPES.healthCard, { status: "submitted", submittedAt: "2026-12-01T12:00:00Z", expiresOn: "2030-11-30" }), identityOf(NORA)],
      today: "2026-12-02",
    }),
  "salud-rellenada": () => usual({ health: { [NORA]: approvedHealth(NORA_CONTENT), [MARIO]: approvedHealth(MARIO_CONTENT) } }),
  "salud-en-revision": () => usual({ health: { [NORA]: healthInReview(), [MARIO]: firstHealthInReview() } }),
  "salud-ajustada": () => usual({ health: { [NORA]: adjustedHealth() } }),
  "salud-rechazada": () => usual({ health: { [NORA]: rejectedHealth(false), [MARIO]: rejectedHealth(true) } }),
  "salud-ilegible": () => usual({ health: { [NORA]: unreadableHealth() } }),
  // He sees Nora's and does not change it; of Mario's he cannot see anything.
  "salud-solo-ver": () =>
    usual({ children: CHILDREN.map((c) => ({ ...c, myRights: c.id === NORA ? ["view", "notices"] : ["notices"] })), health: { [NORA]: approvedHealth(NORA_CONTENT), [MARIO]: approvedHealth(MARIO_CONTENT) } }),
  "datos-en-revision": () => usual({ dataChanges: { [NORA]: [phoneInReview()] } }),
  "datos-en-parte": () => withAnswer([{ field: "address", decision: "approve" }, PHONE_REJECTED], "adjusted"),
  "datos-rechazados": () => withAnswer([{ field: "address", decision: "reject", reason: "¿Es el domicilio de los dos? Dínoslo." }, PHONE_REJECTED], "rejected"),
  "datos-aprobados": () => withAnswer([{ field: "address", decision: "approve" }, { field: "phone", decision: "approve" }], "approved"),
  revision: () => reviewing(),
  "revision-de-uno": () => reviewing(NORA),
  "revision-respondida": () => reviewing(NORA, MARIO),
  "revision-sin-permiso": () => ({ ...reviewing(), children: CHILDREN.map((c) => ({ ...c, myRights: ["view", "notices"] })) }),
  "revision-titular": () => ({ ...WORLDS.titular(), ...underReview() }),
  // Nobody has filled in Nora's health record yet.
  "revision-sin-ficha": () => {
    const world = reviewing();
    delete world.health[NORA];
    return world;
  },
  invitacion: () => ({ ...empty(), invitations: [invitation(901, BREZO, CHILDREN)] }),
  "invitacion-titular": () => ({
    ...empty(),
    invitations: [
      invitation(902, BREZO, [HOLDER], { type: "holder", joins: { ...documentsOfGroup(), children: [], ...ownRecord() } }),
      invitation(903, BREZO_ALTO, [HOLDER], { type: "holder", notYetAdult: true }),
    ],
  }),
  "invitacion-otro-grupo": () => usual({ invitations: [invitation(904, BREZO_ALTO, [LEO])] }),
  "varios-grupos": () => {
    const world = usual();
    world.groups.push({ id: BREZO_ALTO.id, name: BREZO_ALTO.name });
    world.children[1]!.groupId = BREZO_ALTO.id;
    return world;
  },
  titular: () => inBrezo({ children: [], ...ownRecord(), health: { [SOFIA]: approvedHealth(SOFIA_CONTENT) } }),
  "titular-con-hijos": () => {
    const mine = ownRecord();
    const world = usual({ holder: mine.holder });
    world.requests.push(...mine.requests);
    world.signatures.push(...mine.signatures);
    return world;
  },
};

export const createWorld = (name: FamilyName) => WORLDS[name]();
