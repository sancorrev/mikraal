import { addDays } from "../activities/days";
import type { Schemas } from "../api/client";
import { today } from "./clock";
import { FakeProblem, isReached, now, ok, type FakeRequest, type Operation, type Operations } from "./operation";
import { FAKE_PEOPLE, FAKE_SECTIONS } from "./people";

type Announcement = Schemas["KraalAnnouncement"];
type Attachment = Schemas["AnnouncementAttachment"];
type Notice = Schemas["KraalNotice"];
type Section = Schemas["NoticeSection"];

/** What it does not say is worked out from its day and its sections. */
export type FakeAnnouncement = Omit<Announcement, "pinned"> & Pick<Schemas["KraalAnnouncementDetail"], "confirmations"> & { read: number };
export interface FakeCommunication {
  announcements: FakeAnnouncement[];
  notices: Notice[];
  /** What has been sent and is not attached to anything yet. */
  files: Attachment[];
}

const id = (kind: string, n: number) => `0193f1a0-0000-7000-8000-0000${kind}${String(n).padStart(6, "0")}`;
export const announcementId = (n: number) => id("a7", n);
export const noticeId = (n: number) => id("a8", n);
export const attachmentId = (n: number) => id("a9", n);

const { beavers, cubs, troop, rovers } = FAKE_SECTIONS;
const PERSON = {
  marta: { name: "Marta", surnames: "Ibáñez" },
  nuria: { name: "Nuria", surnames: "Pardo" },
  alba: { name: "Alba", surnames: "Morales" },
} as const;

/** Whom each section reaches. Nobody in the clan has the app yet. */
const REACH: Readonly<Record<string, Omit<Schemas["NoticeAudience"], "section">>> = {
  [beavers.id]: { families: 16, recipients: 27, membersNotReached: 0 },
  [cubs.id]: { families: 19, recipients: 30, membersNotReached: 1 },
  [troop.id]: { families: 28, recipients: 38, membersNotReached: 2 },
  [rovers.id]: { families: 0, recipients: 0, membersNotReached: 7 },
};
const everySection = Object.values(FAKE_SECTIONS);
const reachOf = (sections: readonly Section[]) =>
  sections.map(({ id: section }) => REACH[section]!).reduce((all, one) => ({
    families: all.families + one.families,
    recipients: all.recipients + one.recipients,
    membersNotReached: all.membersNotReached + one.membersNotReached,
  }));
const audienceOf = ({ allSections, sections }: Pick<Announcement, "allSections" | "sections">) => reachOf(allSections ? everySection : sections);

const CAMP =
  "Salimos el sábado a las 9:00 desde el local y volvemos el domingo a las 13:00.\n\nHace falta saco de dormir, linterna, cantimplora y la comida del sábado. El resto la pone el grupo.\n\nSi alguien no viene, dilo a su kraal antes del miércoles.";
const WHO_CONFIRMED = ["Carmen Herrero Gil", "Sergio Campos Vela", "Julia Molina Prat", "Andrés Vidal Mora", "Paula Mena Ruiz", "Hugo Ferrer Soto", "Inés Costa Lara", "Raquel Oliva Díaz"];

export function fakeCommunication(): FakeCommunication {
  const day = (n: number) => addDays(today(), n);
  const one = (n: number, part: Partial<FakeAnnouncement> & Pick<Announcement, "title" | "date">): FakeAnnouncement => ({
    id: announcementId(n), version: 1, status: "published", text: "Os contamos los detalles en la reunión del sábado.", allSections: true, sections: [],
    requestConfirmation: false, author: PERSON.marta, attachments: [], confirmations: [], read: 0, ...part,
  });
  return {
    files: [],
    announcements: [
      one(1, { status: "draft", title: "Reunión del campamento de Navidad", date: day(4), allSections: false, sections: [cubs], startTime: "19:00", place: "Local del grupo" }),
      one(2, {
        version: 3, title: "Acampada de otoño", date: day(9), startTime: "09:00", place: "Local del grupo", text: CAMP, allSections: false, sections: [cubs, troop],
        requestConfirmation: true, reminderOn: day(7), publishedAt: `${day(-1)}T17:30:00Z`, read: 49,
        attachments: [
          { id: attachmentId(1), name: "Lista de material", mimeType: "application/pdf", size: 240_000 },
          { id: attachmentId(2), name: "Cómo llegar", mimeType: "image/png", size: 1_100_000 },
        ],
        confirmations: WHO_CONFIRMED.map((who, n) => {
          const [name = "", ...surnames] = who.split(" ");
          return { person: { name, surnames: surnames.join(" ") }, confirmedAt: n < 2 ? `${day(n === 0 ? 0 : -1)}T${n === 0 ? "07:42" : "20:15"}:00Z` : `${day(-1)}T${String(18 - Math.floor(n / 4))}:${50 - n * 5}:00Z`, changedSince: n > 4 };
        }),
      }),
      one(3, { title: "Asamblea de familias", date: day(15), startTime: "18:00", endTime: "20:00", place: "Salón parroquial", publishedAt: `${day(-3)}T10:00:00Z`, read: 61 }),
      one(4, { status: "scheduled", title: "Festival de Navidad", date: day(37), requestConfirmation: true, publishAt: `${day(2)}T09:00` }),
      one(5, { title: "Recogida de alimentos", date: day(-12), publishedAt: `${day(-20)}T10:00:00Z`, read: 70 }),
    ],
    notices: [
      notice(1, "El sábado quedamos a las 10:00 en la puerta del local, no en el parque. Terminamos a la misma hora.", PERSON.nuria, `${day(0)}T08:10:00Z`, { read: 21, delivered: 35, undelivered: 2, inProgress: 1 }),
      notice(2, "Traed el sábado una camiseta vieja: vamos a pintar.", PERSON.alba, `${day(-2)}T16:32:00Z`, { read: 35, delivered: 37, undelivered: 1 }),
      notice(3, "Este fin de semana no hay reunión por el puente.", PERSON.nuria, `${day(-8)}T19:05:00Z`, { read: 37, delivered: 38 }),
    ],
  };
}

const notice = (n: number, text: string, sender: Notice["sender"], sentAt: string, gone: Pick<Notice, "read" | "delivered"> & Partial<Notice>): Notice => ({
  id: noticeId(n), section: troop, text, sender, sentAt, ...REACH[troop.id]!, undelivered: 0, inProgress: 0, ...gone,
});

// ---- The board

const mine = ({ persona, world }: FakeRequest) => {
  const reach = FAKE_PEOPLE[persona].reach.board;
  if (!reach) throw new FakeProblem(403, "forbidden");
  const isMine = ({ allSections, sections }: Pick<Announcement, "allSections" | "sections">) =>
    reach === "all" || (!allSections && sections.length > 0 && sections.every((section) => reach.includes(section.id)));
  return { reach, isMine, all: world.communication.announcements.filter(isMine) };
};

const viewOf = ({ confirmations: _, read: __, ...one }: FakeAnnouncement): Announcement => ({ ...one, pinned: one.status === "published" && one.date >= today() });

const list: Operation = (request) => {
  const { reach, all } = mine(request);
  const status = request.query.get("status");
  return ok<Schemas["KraalAnnouncements"]>({
    writesFor: { allSections: reach === "all", sections: everySection.filter((section) => isReached(reach, section)) },
    announcements: all.filter((one) => !status || one.status === status).map(viewOf),
    hasMore: false,
  });
};

function announcementOf(request: FakeRequest) {
  const found = mine(request).all.find((one) => one.id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  return found;
}

const one: Operation = (request) => {
  const found = announcementOf(request);
  const audience = audienceOf(found);
  const undelivered = found.publishedAt ? 2 : 0;
  return ok<Schemas["KraalAnnouncementDetail"]>({
    announcement: viewOf(found),
    audience,
    followUp: {
      delivered: found.publishedAt ? audience.recipients - undelivered : 0,
      undelivered,
      inProgress: 0,
      read: found.read,
      confirmed: found.confirmations.length,
    },
    confirmations: found.confirmations,
  });
};

type Content = Omit<Schemas["NewAnnouncement"], "id">;
function contentOf(request: FakeRequest, { allSections, sectionIds = [], fileIds = [], requestConfirmation, ...written }: Content, before?: FakeAnnouncement) {
  const appears = before?.publishAt?.slice(0, 10) ?? today();
  const sections = everySection.filter((section) => sectionIds.includes(section.id));
  const wrong = [
    ...(allSections === sections.length > 0 ? ["sectionIds"] : []),
    ...(written.date < appears && written.date !== before?.date ? ["date"] : []),
    ...(written.endTime && (!written.startTime || written.endTime <= written.startTime) ? ["endTime"] : []),
    ...(written.reminderOn && (written.reminderOn > written.date || (written.reminderOn <= appears && written.reminderOn !== before?.reminderOn)) ? ["reminderOn"] : []),
  ];
  if (wrong.length > 0) throw new FakeProblem(400, "invalid-request", { fields: wrong });
  if (!mine(request).isMine({ allSections, sections })) throw new FakeProblem(403, "forbidden");
  const known = [...(before?.attachments ?? []), ...request.world.communication.files];
  const attachments = fileIds.map((file) => {
    const found = known.find((each) => each.id === file);
    if (!found) throw new FakeProblem(409, "file-not-available");
    return found;
  });
  return { ...written, allSections, sections, attachments, requestConfirmation: requestConfirmation ?? false };
}

const authorOf = ({ persona }: FakeRequest) => {
  const { name, surnames } = FAKE_PEOPLE[persona];
  return { name, surnames };
};

const create: Operation = (request) => {
  const { id: asId, ...written } = request.body as Schemas["NewAnnouncement"];
  const { announcements } = request.world.communication;
  const known = announcements.find((each) => each.id === asId);
  if (known) return ok(viewOf(known));
  const made: FakeAnnouncement = { ...contentOf(request, written), id: asId, version: 1, status: "draft", author: authorOf(request), confirmations: [], read: 0 };
  announcements.unshift(made);
  return ok(viewOf(made));
};

/** In `overtaken`, a colleague has just moved it to another place. */
function unchanged(request: FakeRequest, version: number) {
  const found = announcementOf(request);
  if (request.scenario === "overtaken" && !request.world.wasOvertaken) {
    request.world.wasOvertaken = true;
    Object.assign(found, { place: "Parque del Acueducto", version: found.version + 1 });
  }
  if (found.status === "withdrawn") throw new FakeProblem(409, "announcement-withdrawn");
  if (found.version !== version) throw new FakeProblem(409, "announcement-changed", { version: found.version });
  return found;
}

const edit: Operation = (request) => {
  const { version, ...written } = request.body as Schemas["AnnouncementEdit"];
  const found = unchanged(request, version);
  const content = contentOf(request, written, found);
  const ids = (sections: readonly Section[]) => sections.map((section) => section.id).sort().join();
  const isFixed = found.status === "published";
  if (isFixed && (content.allSections !== found.allSections || ids(content.sections) !== ids(found.sections) || content.requestConfirmation !== found.requestConfirmation)) {
    throw new FakeProblem(409, "announcement-field-fixed", { fields: ["sectionIds"] });
  }
  Object.assign(found, { startTime: undefined, endTime: undefined, place: undefined, reminderOn: undefined }, content, { version: version + 1 });
  found.confirmations = found.confirmations.map((each) => ({ ...each, changedSince: true }));
  return ok(viewOf(found));
};

const publish: Operation = (request) => {
  const { version, publishAt } = request.body as Schemas["AnnouncementPublication"];
  const found = unchanged(request, version);
  const appears = publishAt?.slice(0, 10) ?? today();
  const wrong = [...(found.date < appears ? ["date"] : []), ...(found.reminderOn && found.reminderOn <= appears ? ["reminderOn"] : []), ...(appears < today() ? ["publishAt"] : [])];
  if (wrong.length > 0) throw new FakeProblem(400, "invalid-request", { fields: wrong });
  Object.assign(found, publishAt ? { status: "scheduled", publishAt } : { status: "published", publishAt: undefined, publishedAt: now() }, { version: version + 1 });
  return ok(viewOf(found));
};

const withdraw: Operation = (request) => {
  const found = announcementOf(request);
  if (found.status !== "withdrawn") Object.assign(found, { status: "withdrawn", publishAt: undefined, withdrawnAt: now(), version: found.version + 1 });
  return ok(viewOf(found));
};

const upload: Operation = (request) => {
  mine(request);
  const { id: asId, mimeType, size, name = "archivo" } = request.body as Schemas["NewAnnouncementFile"];
  request.world.communication.files.push({ id: asId, name, mimeType: mimeType as Attachment["mimeType"], size });
  return ok<Schemas["AnnouncementFileUpload"]>({
    id: asId,
    uploadUrl: `${request.origin}/fake/v1/announcement-store/${asId}`,
    method: "PUT",
    headers: { "Content-Type": mimeType },
    expiresAt: new Date(Date.now() + 300_000).toISOString(),
  });
};
/** There is no store here: what comes is dropped. */
const store: Operation = () => ({ status: 200 });

const fileLink: Operation = (request) => {
  if (!announcementOf(request).attachments.some((file) => file.id === request.subId)) throw new FakeProblem(404, "not-found");
  return ok<Schemas["FileLink"]>({ url: `${request.origin}/v1/files/content?token=${request.subId}`, expiresAt: new Date(Date.now() + 300_000).toISOString() });
};
export const attachmentOf = ({ world }: FakeRequest, file: string) => world.communication.announcements.flatMap(({ attachments }) => attachments).find((each) => each.id === file);

// ---- What the sections send

const readable = ({ persona, world }: FakeRequest) => {
  const reach = FAKE_PEOPLE[persona].reach.notices;
  if (!reach) throw new FakeProblem(403, "forbidden");
  return world.communication.notices.filter(({ section }) => reach.reads === "all" || reach.reads.includes(section.id));
};
const sendsTo = ({ persona }: FakeRequest) => {
  const sends = FAKE_PEOPLE[persona].reach.notices?.sends;
  if (!sends) throw new FakeProblem(403, "forbidden");
  return everySection.filter((section) => sends.includes(section.id));
};

const notices: Operation = (request) => ok<Schemas["KraalNotices"]>({ notices: readable(request), hasMore: false });
const oneNotice: Operation = (request) => {
  const found = readable(request).find((each) => each.id === request.id);
  if (!found) throw new FakeProblem(404, "not-found");
  return ok<Notice>(found);
};
const audiences: Operation = (request) => ok<Schemas["NoticeAudiences"]>({ sections: sendsTo(request).map((section) => ({ section, ...REACH[section.id]! })) });
const send: Operation = (request) => {
  const { id: asId, sectionId, text } = request.body as Schemas["NewNotice"];
  const section = sendsTo(request).find((each) => each.id === sectionId);
  if (!section) throw new FakeProblem(403, "forbidden");
  const sent = request.world.communication.notices;
  const known = sent.find((each) => each.id === asId);
  if (known) return ok(known);
  const reach = REACH[section.id]!;
  if (reach.recipients === 0) throw new FakeProblem(409, "notice-without-recipients");
  const made: Notice = { id: asId, section, text, sender: authorOf(request), sentAt: now(), ...reach, delivered: 0, undelivered: 0, inProgress: reach.recipients, read: 0 };
  sent.unshift(made);
  return ok(made);
};

export const communicationOperations: Operations = {
  "GET /v1/kraal/announcements": list,
  "POST /v1/kraal/announcements": create,
  "GET /v1/kraal/announcements/{id}": one,
  "PUT /v1/kraal/announcements/{id}": edit,
  "POST /v1/kraal/announcements/{id}/publish": publish,
  "POST /v1/kraal/announcements/{id}/withdraw": withdraw,
  "GET /v1/kraal/announcements/{id}/attachments/{id}/link": fileLink,
  "POST /v1/kraal/announcement-files": upload,
  "PUT /v1/announcement-store/{id}": store,
  "GET /v1/kraal/notices": notices,
  "POST /v1/kraal/notices": send,
  "GET /v1/kraal/notices/{id}": oneNotice,
  "GET /v1/kraal/notice-audiences": audiences,
};
