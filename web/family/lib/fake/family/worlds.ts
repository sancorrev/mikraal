import type { FamilyPayment, PaymentAccount, PaymentDetail, PaymentProof } from "../../payments/types";
import type { ActivityDates, ActivityType, SignupAuthorization, SignupStatus } from "../../activities/types";
import type { Right } from "../../children/types";
import type { Address, DataChange } from "../../data-changes/types";
import type { Authorization } from "../../me/types";
import type { ChangeRequest, DocumentFile, FamilyDocumentType } from "../../documents/types";
import type { SectionSummary } from "../../enrollment/types";
import type { PendingInvitation } from "../../invitations/types";
import type { AnnouncementCalendar, FamilyAnnouncement, FamilyNotice } from "../../notices/types";
import { TOPICS, type Permission, type Preference } from "../../notifications/types";
import type { ConsentAnswer, FamilyRenewal, RenewalActor, RenewalAnswer, RenewalStep, SavedStep } from "../../renewal/types";
import type { DataExport, RightsRequest } from "../../privacy/types";
import type { Confirmation, UpdatePeriod } from "../../update-periods/types";
import type { Order, OrderForm } from "../../orders/types";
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

/** The renewal of somebody, as it is kept. The rest is worked out. */
export interface FakeRenewing {
  version: number;
  steps: Partial<Record<SavedStep, RenewalStep>>;
  /** By document type. */
  consents: Record<string, { answer: ConsentAnswer; by: RenewalActor }>;
  signatureIds: string[];
  /** Another section in the new round. */
  to?: SectionSummary;
  completedBy?: RenewalActor;
  withdrawn?: boolean;
}

export interface FakeRenewal extends Omit<FamilyRenewal, "members" | "texts"> {
  members: Record<string, FakeRenewing>;
  /** The version of each text in the new round. */
  versions: Record<string, string>;
  /** Texts that may be left without an answer. */
  optional?: string[];
}

/** A notice of a section, as it is kept. Who it reaches is worked out. */
export interface FakeNotice extends Omit<FamilyNotice, "members"> {}
/** An announcement of the board. Without sections, for the whole group. */
export interface FakeAnnouncement extends Pick<FamilyAnnouncement, "id" | "version" | "title" | "text" | "date" | "publishedAt" | "attachments" | "read" | "confirmationRequested">, Pick<AnnouncementCalendar, "startsAt" | "endsAt" | "place"> {
  sections?: SectionSummary[];
  confirmed?: { version: number; at: string };
}

/** An activity of the group, as it is kept. Without sections, for the whole group; without `signUp`, nobody signs up. */
export interface FakeActivity {
  id: string;
  version: number;
  type: ActivityType;
  status: "published" | "cancelled";
  title: string;
  sections?: SectionSummary[];
  dates: ActivityDates;
  place?: string;
  description?: string;
  whatToBring?: string;
  /** `others`, the places other families have. */
  signUp?: { until?: string; priceCents: number; instalments?: { dueDate: string; amountCents: number }[]; places?: number; others?: number; waitlist?: "arrival" | "coordination"; someoneWaits?: boolean };
  signups: FakeSignup[];
}
export interface FakeSignup {
  id: string;
  memberId: string;
  status: SignupStatus;
  authorization?: SignupAuthorization;
  offeredUntil?: string;
  signatureId?: string;
}

/** A payment of package 13, with the round it is of. */
export interface FakePayment extends Omit<FamilyPayment, "member" | "overdue" | "sentAt">, Pick<PaymentDetail, "reference" | "baseCents" | "siblingDiscountCents" | "proofs" | "receipt"> {
  memberId: string;
  round: { id: string; name: string };
}

/** What the group offers to order, with what was ordered by person. The payment is another one of `payments`. */
export interface FakeOrderForm extends Omit<OrderForm, "members" | "open"> {
  closed?: boolean;
  /** The sections it is for; without them, all. */
  sections?: SectionSummary[];
  orders: (Pick<Order, "id" | "version" | "lines" | "paymentId" | "delivered" | "placedAt"> & { memberId: string })[];
}

/** A copy, and when the invented server finishes it: never, for the one that is to be seen being prepared. */
export type FakeExport = DataExport & { readyFrom?: number };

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
  /** The one open in the active group. */
  renewal?: FakeRenewal;
  notices: FakeNotice[];
  announcements: FakeAnnouncement[];
  activities: FakeActivity[];
  payments: FakePayment[];
  orderForms: FakeOrderForm[];
  /** Where the group wants to be paid, if it has said so. */
  groupAccount?: PaymentAccount;
  /** Proofs on their way, only their size: the bytes are not kept. */
  proofUploads: Map<string, { paymentId: string; alsoPays: string[]; size: number; stored: boolean }>;
  /** When the link to have the calendar elsewhere was made, if there is one. */
  calendarLink?: string;
  /** What the invented phone lets do, and what the person answers when it asks (34). */
  phone: Permission;
  phoneAnswer: Permission;
  devices: Set<string>;
  preferences: Preference[];
  invitations: FakeInvitation[];
  exports: FakeExport[];
  rightsRequests: RightsRequest[];
  /** By person, the last day of whoever has left or is leaving. */
  lastDays: Record<string, string>;
  /** For whom nobody else answers. */
  alone: string[];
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

/** Without a choice saved, everything is on. */
const PREFERENCES: Preference[] = TOPICS.map((type) => ({ type, push: true, email: true, canSilence: type === "reminders" }));
/** 34: the ones of the example. */
const CHOSEN = PREFERENCES.map((p) => (p.type === "reminders" ? { ...p, push: false, email: false } : p.type === "membership" ? { ...p, push: false } : p));
const noticesByPush = PREFERENCES.map((p) => (p.type === "notices" ? { ...p, email: false } : p));
const empty = (): World => ({
  groups: [], children: [], types: [], requests: [], signatures: [], texts: {}, dataChanges: {}, health: {}, healthOpened: new Set(), updatePeriods: [], notices: [], announcements: [], activities: [], payments: [], orderForms: [], proofUploads: new Map(), invitations: [], exports: [], rightsRequests: [], lastDays: {}, alone: [], closedInvitations: { ...CLOSED_INVITATIONS }, failing: [], today: "2026-11-16", uploads: new Map(),
  phone: "no-key", phoneAnswer: "allowed", devices: new Set(), preferences: PREFERENCES.map((p) => ({ ...p })),
});
const inBrezo = (changes: Partial<World>): World => ({
  ...empty(),
  groups: [{ id: BREZO.id, name: BREZO.name }],
  groupAccount: { ...ACCOUNT },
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

/** The examples of 32: Mario's card expires soon and he goes up to another section or not, and Sergio may have done a part. */
type By = readonly [name: string, day: string, capacity?: RenewalActor["capacity"]];
const by = ([name, day, capacity = "guardian"]: By, me: string): RenewalActor => ({ name, isMe: name === me, capacity, at: `2027-09-${day}T17:00:00Z` });
const ANSWER_OF: Record<SavedStep, RenewalAnswer> = { decision: "continues", data: "unchanged", health: "unchanged", documents: "reviewed" };
function renewingOf(done: Partial<Record<SavedStep | "consents", By>>, me: string): FakeRenewing {
  const { consents, ...steps } = done;
  const saved = Object.entries(steps).map(([step, who]): [string, RenewalStep] => [step, { answer: ANSWER_OF[step as SavedStep], by: by(who, me) }]);
  const signedBy = consents && by(consents, me);
  return {
    version: Object.keys(done).length,
    steps: Object.fromEntries(saved),
    consents: signedBy ? { [TYPES.groupRules]: { answer: "signed", by: signedBy }, [TYPES.imageRights]: { answer: "yes", by: signedBy } } : {},
    signatureIds: [],
  };
}
const openRenewal = (members: Record<string, FakeRenewing>): FakeRenewal => ({
  roundId: id(701), roundName: "2027–28", validFrom: "2027-10-01", validTo: "2028-09-30", deadline: "2027-09-30", open: true, members, versions: { [TYPES.imageRights]: id(213), [TYPES.groupRules]: id(214) },
});
type Done = Parameters<typeof renewingOf>[0];
const renewing = (nora: Done = {}, mario: Done = nora, me = "Carla") => {
  const world = reviewing();
  world.updatePeriods = [];
  // Only so that the card is about to expire: nothing else is compared with this day.
  world.today = "2027-11-05";
  world.requests = [approvedCard(NORA), identityOf(NORA), { ...oldCard(), memberId: MARIO, submitted: { files: [], expiresOn: "2027-11-30" }, result: { files: [], expiresOn: "2027-11-30" } }, identityOf(MARIO)];
  world.renewal = openRenewal({ [NORA]: renewingOf(nora, me), [MARIO]: renewingOf(mario, me) });
  return world;
};
const ALL_DONE: Done = { decision: ["Carla", "05"], data: ["Sergio", "06"], health: ["Sergio", "06"], documents: ["Carla", "07"], consents: ["Carla", "07"] };
/** Everything said, and Mario has a new address under review. */
const toFinish = () => {
  const world = renewing(ALL_DONE);
  const moved = answered([], "submitted");
  delete moved.resolvedAt;
  Object.assign(moved, { fields: ["address"], before: { address: ADDRESS }, value: { address: NEW_ADDRESS }, submittedBy: { name: "Sergio", isMe: false } });
  world.dataChanges = { [MARIO]: [moved] };
  world.renewal!.members[MARIO]!.steps.data = { answer: "changed", changeRequestId: moved.id, by: by(["Sergio", "06"], "Carla") };
  world.renewal!.members[MARIO]!.steps.documents!.answer = "later";
  return world;
};

/** The examples of 33. */
const [TROPA, MANADA] = [CHILDREN[0]!.section, CHILDREN[1]!.section];
const CAMP = id(701);
const troopNotice = (): FakeNotice => ({
  id: id(711), section: TROPA, sender: { name: "Lucía", surnames: "Prado Gil" }, sentAt: "2026-11-05T17:10:00Z", read: false,
  text: "El sábado quedamos a las 10:00 en la puerta del local, no en el parque.\n\nVamos a montar las patrullas nuevas, así que conviene llegar a la hora. Terminamos a las 13:00, en el mismo sitio.",
});
const cubsNotice = (): FakeNotice => ({
  id: id(712), section: MANADA, sender: { name: "Iván", surnames: "Soto Rey" }, sentAt: "2026-11-03T16:32:00Z", read: true,
  text: "Buscamos cajas de cartón grandes para la reunión del sábado. Si tenéis alguna en casa, traedla doblada.",
});
const camp = (changes: Partial<FakeAnnouncement> = {}): FakeAnnouncement => ({
  id: CAMP, version: 1, title: "Acampada de otoño", sections: [TROPA, MANADA], date: "2026-11-14", publishedAt: "2026-11-04T18:00:00Z", read: false, confirmationRequested: true,
  text: "Salimos el sábado 14 a las 9:00 desde el local y volvemos el domingo 15 a las 13:00.\n\nHace falta saco de dormir, linterna, cantimplora y la comida del sábado. El resto la pone el grupo.\n\nSi alguien no viene, dilo a su kraal antes del miércoles.",
  attachments: [
    { id: id(721), name: "Lista de material", mimeType: "application/pdf", size: 240_000 },
    { id: id(722), name: "Cómo llegar", mimeType: "image/jpeg", size: 1_100_000 },
  ],
  ...changes,
});
const assembly = (): FakeAnnouncement => ({
  id: id(702), version: 1, title: "Asamblea de familias", text: "Repasaremos las cuentas de la ronda y el calendario hasta el verano.", date: "2026-11-20",
  startsAt: "2026-11-20T17:30:00Z", endsAt: "2026-11-20T19:00:00Z", place: "Local del grupo", publishedAt: "2026-11-02T18:00:00Z", attachments: [], read: true, confirmationRequested: false,
});
const past = (n: number): FakeAnnouncement => ({
  id: id(730 + n), version: 1, title: n === 0 ? "Inicio de ronda" : `Reunión ${n}`, text: "Gracias por venir.", date: `2026-10-${String(24 - n).padStart(2, "0")}`,
  publishedAt: "2026-09-10T18:00:00Z", attachments: [], read: n !== 1, confirmationRequested: false,
});
const DAY_OF_NOTICES = "2026-11-05";
const noticed = (changes: Partial<World> = {}) =>
  usual({
    requests: [rejected(), identityOf(NORA), identityOf(MARIO), approvedCard(MARIO)], dataChanges: { [NORA]: [phoneInReview()] }, today: DAY_OF_NOTICES,
    notices: [troopNotice(), cubsNotice()], announcements: [camp(), assembly(), past(0), past(1)], ...changes,
  });

/** The examples of 35 to 38, on the same day. */
export const ACTIVITIES = { cubs: id(751), troop: id(752), outing: id(753), assembly: id(754), planetarium: id(755), route: id(756), party: id(757), sale: id(758), christmas: id(759) };
const MARIO_TOO = [NORA, MARIO];
let signupNumber = 0;
const signup = (memberId: string, status: SignupStatus = "accepted", authorization: SignupAuthorization | undefined = status === "accepted" ? "signed" : undefined): FakeSignup => ({
  id: id(770 + (signupNumber++ % 100)), memberId, status, ...(authorization ? { authorization } : {}),
});
const activity = (a: Omit<FakeActivity, "version" | "status" | "signups"> & Partial<Pick<FakeActivity, "status" | "signups">>): FakeActivity => ({ version: 1, status: "published", signups: [], ...a });
const oneDay = (day: string, startTime: string, endTime?: string): ActivityDates => ({ startDate: day, startTime, endDate: day, ...(endTime ? { endTime } : {}) });

const outing = (changes: Partial<FakeActivity> = {}) => activity({
  id: ACTIVITIES.outing, type: "outing", title: "Acampada de otoño", sections: [MANADA, TROPA], place: "Refugio de La Calzada",
  dates: { startDate: "2026-11-14", startTime: "09:00", endDate: "2026-11-15", endTime: "13:00" },
  description: "Dos días en el pinar: raid por patrullas, cocina en grupo y velada junto al refugio.",
  whatToBring: "Saco de dormir, linterna, cantimplora, ropa de abrigo y la comida del sábado.",
  signUp: { until: "2026-11-10", priceCents: 1800, places: 40, others: 28 }, ...changes,
});
const route = (signups: FakeSignup[], others = 20): FakeActivity => activity({
  id: ACTIVITIES.route, type: "outing", title: "Ruta de los molinos", sections: [TROPA], place: "Molinos de Peña Alta", dates: oneDay("2026-11-28", "09:00", "18:00"), whatToBring: "Botas, agua y la comida.",
  signUp: { until: "2026-11-24", priceCents: 0, places: 20, others }, signups,
});
const meetings = () => [
  activity({ id: ACTIVITIES.cubs, type: "meeting", title: "Reunión de Manada", sections: [MANADA], place: "Local del grupo", dates: oneDay("2026-11-07", "11:00", "13:00") }),
  activity({ id: ACTIVITIES.troop, type: "meeting", title: "Reunión de Tropa", sections: [TROPA], place: "Local del grupo", dates: oneDay("2026-11-07", "16:30", "18:30"), whatToBring: "La pañoleta y ropa cómoda." }),
];
const planned = (): FakeActivity[] => [
  ...meetings(),
  outing(),
  activity({ id: ACTIVITIES.assembly, type: "general", title: "Asamblea de familias", place: "Local del grupo", dates: oneDay("2026-11-20", "18:30") }),
  activity({
    id: ACTIVITIES.planetarium, type: "outing", title: "Visita al planetario", sections: [MANADA], place: "Planetario municipal", dates: oneDay("2026-11-21", "10:00", "14:00"),
    signUp: { until: "2026-11-04", priceCents: 600, places: 24, others: 20 }, signups: [signup(MARIO, "authorization-pending", "to-sign")],
  }),
  route([signup(NORA, "place-offered", "to-sign")], 19),
  activity({
    id: ACTIVITIES.party, type: "general", title: "Fiesta de invierno", place: "Polideportivo del barrio", dates: oneDay("2026-12-12", "17:00"), signUp: { priceCents: 0 }, signups: MARIO_TOO.map((m) => signup(m)),
  }),
  activity({ id: ACTIVITIES.sale, type: "general", status: "cancelled", title: "Rastrillo solidario", place: "Plaza del mercado", dates: oneDay("2026-12-13", "10:00", "14:00") }),
  activity({
    id: ACTIVITIES.christmas, type: "camp", title: "Campamento de Navidad", sections: [MANADA, TROPA], place: "Albergue El Robledal",
    dates: { startDate: "2026-12-26", startTime: "10:00", endDate: "2026-12-29", endTime: "17:00" }, signUp: { until: "2026-12-10", priceCents: 6500, places: 50, others: 30 },
    signups: MARIO_TOO.map((m) => signup(m, "accepted", "to-sign-again")),
  }),
];
/** Nothing else pending, so that what the activities ask for is what is seen. */
const active = (activities: FakeActivity[], changes: Partial<World> = {}) =>
  inBrezo({
    requests: [approvedCard(NORA), identityOf(NORA), approvedCard(MARIO), identityOf(MARIO)], signatures: [...noraSigned(), ...marioSigned()], today: DAY_OF_NOTICES, activities, ...changes,
  });
/** With the outing in a state of its own, and the rest of the month as it is. */
const withOuting = (changes: Partial<FakeActivity>, world: Partial<World> = {}) => active(planned().map((a) => (a.id === ACTIVITIES.outing ? outing(changes) : a)), world);
const withRoute = (signups: FakeSignup[]) => active(planned().map((a) => (a.id === ACTIVITIES.route ? route(signups) : a)));

/** The examples of 39 to 42. */
export const PAYMENT = { nora: id(801), mario: id(802), outing: id(803), scarf: id(804), enrolNora: id(805), enrolMario: id(806), past: id(807) };
const [THIS_ROUND, LAST_ROUND] = [{ id: id(821), name: "2026–27" }, { id: id(822), name: "2025–26" }];
const ACCOUNT: PaymentAccount = { id: id(831), holder: "Grupo Scout Brezo 214", iban: "ES9121000418450200051332", since: "2025-09-01T10:00:00Z", changed: false };
const payment = (p: Pick<FakePayment, "id" | "memberId" | "title" | "amountCents" | "dueDate" | "reference"> & Partial<FakePayment>): FakePayment => ({
  kind: "fee", status: "pending", baseCents: p.amountCents, siblingDiscountCents: 0, proofs: [], round: THIS_ROUND, ...p,
});
const feeOf = (memberId: string, changes: Partial<FakePayment> = {}) => payment({
  id: memberId === MARIO ? PAYMENT.mario : PAYMENT.nora, memberId, title: "Cuota de ronda", instalment: { position: 1, of: 3 }, amountCents: 5400, baseCents: 6000, siblingDiscountCents: 600,
  dueDate: "2026-11-15", reference: memberId === MARIO ? "CUT26-9KD-2WX" : "CUT26-LHC-7QD", ...changes,
});
const outingOf = (memberId: string, changes: Partial<FakePayment> = {}) => payment({
  id: PAYMENT.outing, memberId, kind: "activity", activityId: ACTIVITIES.outing, title: "Acampada de otoño", amountCents: 1800, dueDate: "2026-11-10", reference: "ACA26-M3W-8R5", ...changes,
});
const proofSent = (n: number, changes: Partial<PaymentProof> = {}): PaymentProof => ({ id: id(840 + n), status: "sent", sentAt: "2026-11-03T18:20:00Z", sentByMe: true, ...changes });
const scarf = (changes: Partial<PaymentProof> = {}) => payment({
  id: PAYMENT.scarf, memberId: MARIO, kind: "individual", title: "Fular de la sección", amountCents: 900, dueDate: "2026-11-20", reference: "FUL26-4TN-6HB", status: "in-review", proofs: [proofSent(1, changes)],
});
const paid = (paymentId: string, memberId: string, title: string, amountCents: number, day: string, number: string, round = THIS_ROUND) => payment({
  id: paymentId, memberId, title, amountCents, dueDate: day, reference: "MAT26-7PQ-3ZC", status: "paid", paidAt: `${day}T16:00:00Z`, receipt: { number, issuedAt: `${day}T16:00:00Z` }, round,
});
const settled = () => [
  paid(PAYMENT.enrolNora, NORA, "Matrícula", 2500, "2026-10-14", "2026-0007"),
  paid(PAYMENT.enrolMario, MARIO, "Matrícula", 2500, "2026-10-14", "2026-0008"),
  paid(PAYMENT.past, NORA, "Cuota de ronda", 15000, "2025-11-12", "2025-0031", LAST_ROUND),
];
const REPEAT = "No se ve la fecha de la transferencia. ¿Puedes mandarlo en PDF?";
/** With a place in the outing, so that its payment has where to come from. */
const paying = (payments: FakePayment[], changes: Partial<World> = {}) =>
  active(planned().filter((a) => a.id !== ACTIVITIES.route && a.id !== ACTIVITIES.planetarium && a.id !== ACTIVITIES.christmas).map((a) => (a.id === ACTIVITIES.outing ? outing({ signups: [signup(NORA)] }) : a)), {
    payments, ...changes,
  });
const allToPay = () => [outingOf(NORA), feeOf(NORA), feeOf(MARIO), scarf(), ...settled()];

/** Nora has paid the first part of her fee, and Mario has a place in a camp that is paid in two. */
const inParts = () => {
  const camp = planned().find((a) => a.id === ACTIVITIES.christmas)!;
  const instalments = [{ dueDate: "2026-11-25", amountCents: 4000 }, { dueDate: "2026-12-10", amountCents: 8000 }];
  const part = (n: number, position: number, more: Partial<FakePayment> = {}) =>
    feeOf(NORA, { id: id(860 + n), instalment: { position, of: 3 }, amountCents: 6500, baseCents: 6500, siblingDiscountCents: 0, reference: `CUT26-3HD-9P${n}`, ...more });
  const ofCamp = (n: number) =>
    payment({ id: id(870 + n), memberId: MARIO, kind: "activity", activityId: camp.id, title: camp.title, instalment: { position: n, of: 2 }, reference: `CAM26-4KM-7R${n}`, ...instalments[n - 1]! });
  return active([...meetings(), { ...camp, signUp: { ...camp.signUp!, priceCents: 12000, instalments }, signups: [signup(MARIO)] }], {
    payments: [
      part(2, 2, { dueDate: "2027-01-31" }), part(3, 3, { dueDate: "2027-04-30" }), ofCamp(1), ofCamp(2),
      part(1, 1, { status: "paid", paidAt: "2026-10-20T16:00:00Z", receipt: { number: "2026-0011", issuedAt: "2026-10-20T16:00:00Z" } }),
    ],
  });
};

/** The examples of 49 to 51. */
export const ORDERS = { uniform: id(901), shirts: id(902) };
const [FLEECE, SHIRT, SCARF] = [
  { id: id(911), name: "Polar del grupo", priceCents: 2500, sizes: ["8-10", "10-12", "S", "M", "L", "XL"] }, { id: id(912), name: "Camisa de uniforme", priceCents: 2200, sizes: ["8-10", "10-12", "S", "M", "L"] },
  { id: id(913), name: "Pañoleta", priceCents: 600, sizes: [] },
];
const uniform = (more: Partial<FakeOrderForm> = {}): FakeOrderForm => ({
  id: ORDERS.uniform, title: "Uniforme y polar", description: "Si pides ahora, llega antes del campamento de Navidad. La camisa es obligatoria en los desfiles; el polar, no.",
  orderBy: "2026-11-20", payBy: "2026-11-30", items: [FLEECE, SHIRT, SCARF], orders: [], ...more,
});
/** Another one each time: what a session does with it is not seen in the others. */
const noraOrder = (): FakeOrderForm["orders"][number] => ({
  id: id(921), memberId: NORA, version: 1, paymentId: id(922), delivered: false, placedAt: "2026-11-04T18:00:00Z",
  lines: [{ itemId: FLEECE.id, name: FLEECE.name, size: "M", quantity: 1, priceCents: 2500 }, { itemId: SCARF.id, name: SCARF.name, quantity: 2, priceCents: 600 }],
});
const orderPaid = (more: Partial<FakePayment> = {}) => payment({
  id: noraOrder().paymentId, memberId: NORA, kind: "order", orderFormId: ORDERS.uniform, title: "Uniforme y polar", amountCents: 3700, dueDate: "2026-11-30", reference: "PED26-T4M-8XC", ...more,
});

/** The examples of 43 to 48. */
const NORA_ASKED = { id: NORA, name: "Nora", surnames: "Vidal Molina", isMe: false };
const askedFor = (r: Partial<RightsRequest> = {}): RightsRequest => ({
  id: id(951), kind: "withdrawal", status: "submitted", member: NORA_ASKED, submittedAt: "2026-11-05T18:30:00Z", submittedByMe: true, answerBy: "2026-12-05", canCancel: true, ...r,
});
const answeredTo = (r: Partial<RightsRequest>) => askedFor({ canCancel: false, resolvedAt: "2026-11-12T18:00:00Z", ...r });
const copyMade = (c: Partial<FakeExport>): FakeExport => ({
  id: id(961), status: "ready", requestedAt: "2026-11-05T18:28:00Z", readyAt: "2026-11-05T18:30:00Z", expiresAt: "2026-11-08T18:30:00Z", size: 17_300_000, ...c,
});
const onlySergioSigns = () => CHILDREN.map((c) => (c.id === MARIO ? { ...c, myRights: SERGIO_RIGHTS } : c));
/** Nothing else pending. */
const calm = (changes: Partial<World> = {}) => active([], { today: "2026-11-05", ...changes });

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
  renovacion: () => renewing(),
  "renovacion-a-medias": () => renewing({ decision: ["Carla", "05"], data: ["Sergio", "06"], health: ["Sergio", "06"] }, { decision: ["Carla", "05"], data: ["Sergio", "06"] }),
  "renovacion-otro": () => renewing({ decision: ["Sergio", "05"], data: ["Sergio", "06"] }),
  "renovacion-firmas": () => renewing({ ...ALL_DONE, consents: undefined }),
  "renovacion-resumen": toFinish,
  // As Sergio sees it: he does everything but signing.
  "renovacion-sin-firma": () => {
    const mine: Done = { decision: ["Sergio", "05"], data: ["Sergio", "06"], health: ["Sergio", "06"], documents: ["Sergio", "06"] };
    const world = renewing(mine, mine, "Sergio");
    return { ...world, children: CHILDREN.map((c) => ({ ...c, myRights: SERGIO_RIGHTS })) };
  },
  "renovacion-terminada": () => {
    const world = toFinish();
    for (const m of Object.values(world.renewal!.members)) m.completedBy = by(["Sergio", "08"], "Carla");
    return world;
  },
  "renovacion-no-continua": () => {
    const world = renewing({ decision: ["Carla", "05"] });
    for (const m of Object.values(world.renewal!.members)) m.steps.decision!.answer = "not-continuing";
    return world;
  },
  "renovacion-sin-permiso": () => ({ ...renewing(), children: CHILDREN.map((c) => ({ ...c, myRights: ["view", "notices"] })) }),
  "renovacion-cerrada": () => {
    const world = renewing({ decision: ["Carla", "05"] });
    world.renewal!.open = false;
    return world;
  },
  "renovacion-titular": () => ({ ...WORLDS.titular(), renewal: openRenewal({ [SOFIA]: renewingOf({}, "Sofía") }) }),
  "renovacion-titular-a-medias": () => ({
    ...WORLDS.titular(), renewal: openRenewal({ [SOFIA]: renewingOf({ decision: ["Ana", "06", "on-behalf"], data: ["Ana", "06", "on-behalf"] }, "Sofía") }),
  }),
  avisos: () => noticed(),
  "avisos-confirmado": () => noticed({ announcements: [camp({ read: true, confirmed: { version: 1, at: "2026-11-05T18:42:00Z" } }), assembly()] }),
  "avisos-cambiado": () => noticed({ announcements: [camp({ version: 2, read: true, confirmed: { version: 1, at: "2026-11-05T18:42:00Z" } }), assembly()] }),
  "avisos-vacio": () => noticed({ notices: [], announcements: [] }),
  "avisos-de-uno": () => noticed({ notices: [troopNotice()], announcements: [] }),
  "avisos-muchos": () => noticed({
    notices: Array.from({ length: 60 }, (_, n) => ({ ...cubsNotice(), id: id(1000 + n), sentAt: new Date(Date.parse("2026-11-03T16:32:00Z") - n * 86_400_000).toISOString(), text: `Aviso número ${n + 1}.` })),
    announcements: [],
  }),
  "avisos-sin-permiso": () => noticed({ children: CHILDREN.map((c) => ({ ...c, myRights: ["view", "documents"] })) }),
  "movil-sin-activar": () => noticed({ phone: "off" }),
  "movil-dice-no": () => noticed({ phone: "off", phoneAnswer: "denied" }),
  "movil-con-preferencias": () => noticed({ phone: "off", preferences: CHOSEN.map((p) => ({ ...p })) }),
  "movil-bloqueado": () => noticed({ phone: "denied" }),
  "movil-iphone": () => noticed({ phone: "iphone" }),
  "movil-no-puede": () => noticed({ phone: "unsupported" }),
  "movil-sin-correo": () => noticed({ phone: "off", preferences: noticesByPush.map((p) => ({ ...p })) }),
  "avisos-titular": () => ({
    ...WORLDS.titular(), today: DAY_OF_NOTICES, announcements: [camp({ sections: undefined }), assembly()],
    notices: [{ ...troopNotice(), section: HOLDER.section, text: "El viernes nos vemos en el local a las 19:00 para preparar el raid." }],
  }),
  actividades: () => active(planned()),
  "actividades-con-plaza": () => withOuting({ signups: [signup(NORA)] }),
  "actividades-los-dos": () => withOuting({ signups: [signup(NORA), signup(MARIO)] }),
  "actividades-completa": () => withRoute([]),
  "actividades-los-dos-esperan": () => withOuting({ signUp: { until: "2026-11-10", priceCents: 1800, places: 40, others: 40 } }),
  "actividades-en-espera": () => withRoute([signup(NORA, "waiting")]),
  "actividades-cerradas": () => withOuting({}, { today: "2026-11-11" }),
  "actividades-sin-permiso": () => withOuting({}, { children: [{ ...CHILDREN[0]!, myRights: SERGIO_RIGHTS }] }),
  "actividades-vacio": () => active([]),
  "actividades-de-uno": () => active([planned()[1]!]),
  // The holder is also a guardian of the others: each one signs a different text.
  "actividades-titular": () => ({
    ...WORLDS.titular(), today: DAY_OF_NOTICES,
    activities: [outing({ sections: [HOLDER.section] }), { ...route([signup(SOFIA, "place-offered", "to-sign")], 19), sections: [HOLDER.section] }, ...planned().filter((a) => a.id === ACTIVITIES.assembly)],
  }),
  "actividades-titular-con-hijos": () => active([outing({ sections: undefined })], { holder: structuredClone(HOLDER) }),
  pagos: () => paying(allToPay()),
  "pagos-atencion": () =>
    paying([
      feeOf(NORA, { dueDate: "2026-11-01" }),
      outingOf(NORA, { status: "rejected", proofs: [proofSent(2, { status: "rejected", familyMessage: REPEAT })] }),
      feeOf(MARIO), ...settled(),
    ]),
  "pagos-al-dia": () => paying([scarf(), ...settled()]),
  "pagos-cuenta-cambiada": () => paying(allToPay(), { groupAccount: { ...ACCOUNT, id: id(832), iban: "ES7921000813610123456789", since: "2026-11-02T10:00:00Z", changed: true } }),
  "pagos-sin-cuenta": () => paying(allToPay(), { groupAccount: undefined }),
  // Sergio sent the proof of the scarf.
  "pagos-de-otra-persona": () => paying([feeOf(NORA), scarf({ sentByMe: false }), ...settled()]),
  "pagos-sin-permiso": () => paying(allToPay(), { children: CHILDREN.map((c) => ({ ...c, myRights: SERGIO_RIGHTS })) }),
  plazos: inParts,
  pedidos: () => paying([feeOf(NORA)], { orderForms: [uniform()] }),
  "pedido-hecho": () => paying([feeOf(NORA), orderPaid()], { orderForms: [uniform({ orders: [noraOrder()] })] }),
  "pedido-terminado": () =>
    paying([orderPaid({ status: "paid", paidAt: "2026-10-28T16:00:00Z", receipt: { number: "2026-0040", issuedAt: "2026-10-28T16:00:00Z" } })], {
      orderForms: [uniform({ orderBy: "2026-10-20", payBy: "2026-10-30", orders: [noraOrder()] })],
    }),
  "pedidos-titular": () => ({ ...WORLDS.titular(), today: DAY_OF_NOTICES, orderForms: [uniform()], groupAccount: { ...ACCOUNT } }),
  "pagos-titular": () => ({ ...WORLDS.titular(), today: DAY_OF_NOTICES, payments: [feeOf(SOFIA, { baseCents: 5400, siblingDiscountCents: 0 })], groupAccount: { ...ACCOUNT } }),
  privacidad: () => calm(),
  "privacidad-sin-permiso": () => calm({ children: onlySergioSigns() }),
  "privacidad-peticion": () => calm({ rightsRequests: [askedFor()] }),
  "privacidad-peticion-otro": () =>
    calm({ children: onlySergioSigns(), rightsRequests: [askedFor({ member: { ...NORA_ASKED, id: MARIO, name: "Mario" }, submittedByMe: false, submittedByName: "Sergio", canCancel: false })] }),
  "privacidad-aceptada": () => calm({ today: "2026-11-13", lastDays: { [NORA]: "2026-11-15" }, rightsRequests: [answeredTo({ kind: "erasure", status: "accepted", lastDay: "2026-11-15" })] }),
  "privacidad-rechazada": () =>
    calm({ today: "2026-11-13", rightsRequests: [answeredTo({ status: "rejected", reason: "Hemos hablado con las dos familias y Nora se queda hasta junio. Si cambiáis de idea, volved a pedirlo y lo hacemos." })] }),
  "privacidad-terminada": () =>
    calm({ lastDays: { [NORA]: "2026-06-30" }, rightsRequests: [answeredTo({ status: "completed", submittedAt: "2026-06-10T18:30:00Z", answerBy: "2026-07-10", resolvedAt: "2026-06-12T18:00:00Z", lastDay: "2026-06-30" })] }),
  "privacidad-copia-preparando": () => calm({ exports: [copyMade({ status: "preparing", readyAt: undefined, expiresAt: undefined, size: undefined })] }),
  "privacidad-copia-lista": () => calm({ exports: [copyMade({})] }),
  "privacidad-copia-incompleta": () => calm({ exports: [copyMade({ size: 200_000_000, filesLeftOut: 3 })] }),
  "privacidad-copia-caducada": () => calm({ exports: [copyMade({ status: "expired", requestedAt: "2026-11-02T18:28:00Z", readyAt: "2026-11-02T18:30:00Z", expiresAt: "2026-11-05T18:30:00Z", size: undefined })] }),
  "privacidad-copia-error": () => calm({ exports: [copyMade({ status: "failed", readyAt: undefined, expiresAt: undefined, size: undefined })] }),
  "privacidad-unico-tutor": () => calm({ alone: [MARIO] }),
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
