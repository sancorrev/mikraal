import type {
  ActivityAuthorization, ActivityMember, CalendarLink, FamilyActivity, FamilyCalendar, NewCalendarLink, Signup, SignupStatus, SignUpConditions,
} from "../../activities/types";
import type { HomeMember, HomePendingItem } from "../../home/types";
import { Problem } from "../server";
import { askToPay, stopAsking } from "./payments";
import { digest } from "./signatures";
import { activeChildren, myName, personWith, worldOf } from "./state";
import type { FakeActivity, FakeChild, FakeSignup, World } from "./worlds";

/** The calendar of package 12, worked out from what the invented world keeps, with the errors of the contract. */
const TIME_ZONE = "Europe/Madrid";
const FOLLOW = ["view", "sign", "pay", "notices"] as const;
const LIVE: readonly SignupStatus[] = ["accepted", "waiting", "place-offered", "authorization-pending"];
const TAKES_PLACE: readonly SignupStatus[] = ["accepted", "place-offered", "authorization-pending"];
const OFFER_ENDS = (w: World) => new Date(Date.parse(`${w.today}T17:00:00Z`) + 86_400_000).toISOString();
/** Who signs for whoever this account cannot. */
const OTHER_GUARDIAN = "Luis Herrero";
const LAST_SECOND = "T23:59:59";

function mine(w: World): FakeChild[] {
  if (!w.activeGroupId) throw new Problem(409, "no-active-group");
  const own = w.holder?.groupId === w.activeGroupId ? [w.holder] : [];
  return [...own, ...activeChildren(w).filter((c) => c.myRights.some((r) => (FOLLOW as readonly string[]).includes(r)))];
}
const isMe = (w: World, c: { id: string }) => c.id === w.holder?.id;
const liveOf = (a: FakeActivity, memberId: string) => a.signups.find((s) => s.memberId === memberId && LIVE.includes(s.status));
const isFor = (a: FakeActivity, c: FakeChild) => !a.sections || a.sections.some((s) => s.id === c.section.id);
const called = (a: FakeActivity, c: FakeChild) => isFor(a, c) || Boolean(liveOf(a, c.id));
const started = (w: World, a: FakeActivity) => w.today > a.dates.startDate;

const taken = (a: FakeActivity) => (a.signUp?.others ?? 0) + a.signups.filter((s) => TAKES_PLACE.includes(s.status)).length;
const freeOf = (a: FakeActivity) => (a.signUp?.places === undefined ? undefined : Math.max(0, a.signUp.places - taken(a)));
/** With somebody waiting, what is free is not for whoever comes now. */
const isFull = (a: FakeActivity) => freeOf(a) === 0 || Boolean(a.signUp?.someoneWaits);

function conditions(w: World, a: FakeActivity): SignUpConditions | undefined {
  if (!a.signUp) return undefined;
  const { until, priceCents, instalments, places, waitlist = "arrival" } = a.signUp;
  const closedReason = a.status === "cancelled" ? "cancelled" : started(w, a) ? "started" : until && w.today > until ? "deadline-passed" : undefined;
  const free = freeOf(a);
  return {
    open: !closedReason, ...(closedReason ? { closedReason } : {}), ...(until ? { until } : {}), priceCents, ...(instalments ? { instalments } : {}),
    ...(places === undefined ? {} : { places, freePlaces: isFull(a) ? 0 : free, waitlist }), full: isFull(a),
  };
}

const signupOf = (w: World, a: FakeActivity, s: FakeSignup, canSign: boolean): Signup => ({
  id: s.id, activityId: a.id, memberId: s.memberId, status: s.status, ...(s.authorization ? { authorization: s.authorization } : {}),
  ...(s.status === "place-offered" ? { offeredUntil: s.offeredUntil ?? OFFER_ENDS(w) } : {}),
  complete: s.status === "accepted" && s.authorization === "signed", canCancel: canSign && LIVE.includes(s.status) && !started(w, a),
});

const told = ({ id, version, type, status, title, sections, dates, place }: FakeActivity) => ({
  id, version, type, status, title, allSections: !sections, sections: sections ?? [], dates, ...(place ? { place } : {}),
});

export function calendar(sessionId: string | undefined, from: string | null, to: string | null, memberId?: string): FamilyCalendar {
  const w = worldOf(sessionId);
  if (!from || !to || to < from) throw new Problem(400, "invalid-data");
  const people = mine(w).filter((c) => !memberId || c.id === memberId);
  if (memberId && people.length === 0) throw new Problem(404, "not-found");
  const activities = w.activities.filter((a) => a.dates.startDate <= to && a.dates.endDate >= from && people.some((c) => called(a, c)));
  return {
    timeZone: TIME_ZONE,
    activities: activities
      .sort((x, y) => `${x.dates.startDate}${x.dates.startTime ?? ""}`.localeCompare(`${y.dates.startDate}${y.dates.startTime ?? ""}`))
      .map((a) => {
        const signUp = conditions(w, a);
        return {
          ...told(a), takesSignups: Boolean(signUp), ...(signUp ? { signUp: { open: signUp.open, ...(signUp.until ? { until: signUp.until } : {}) } } : {}),
          members: people.filter((c) => called(a, c)).map((c) => {
            const s = liveOf(a, c.id);
            return {
              id: c.id, name: c.name, isMe: isMe(w, c), canSignUp: Boolean(signUp) && c.myRights.includes("sign"),
              ...(s ? { signupStatus: s.status, ...(s.authorization ? { authorization: s.authorization } : {}) } : {}),
            };
          }),
        };
      }),
  };
}

function found(sessionId: string | undefined, id: string) {
  const w = worldOf(sessionId);
  const people = mine(w);
  const a = w.activities.find((x) => x.id === id);
  if (!a || !people.some((c) => called(a, c))) throw new Problem(404, "not-found");
  return { w, a, people };
}

export function activity(sessionId: string | undefined, id: string): FamilyActivity {
  const { w, a, people } = found(sessionId, id);
  const signUp = conditions(w, a);
  return {
    ...told(a), timeZone: TIME_ZONE, ...(a.description ? { description: a.description } : {}), ...(a.whatToBring ? { whatToBring: a.whatToBring } : {}),
    organizer: { name: "Marta", surnames: "Soler" }, ...(signUp ? { signUp } : {}),
    members: people.map((c): ActivityMember => {
      const canSign = c.myRights.includes("sign");
      const s = liveOf(a, c.id);
      const isCalled = called(a, c);
      return {
        id: c.id, name: c.name, isMe: isMe(w, c), called: isCalled, canSignUp: Boolean(signUp) && isCalled && canSign,
        ...(!isCalled ? { reason: "other-section" } : signUp && !canSign ? { reason: "missing-right" } : {}),
        whoCanSign: signUp && isCalled ? [canSign ? myName(sessionId).full : OTHER_GUARDIAN] : [], ...(s ? { signup: signupOf(w, a, s, canSign) } : {}),
      };
    }),
  };
}

const moment = (day: string, time?: string) =>
  `${new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)).replace(",", "")}${time ? `, ${time.replace(/^0/, "")}` : ""}`;

/** The backend's sample, with its line breaks: BORRADOR, not a legal text. */
function textFor(w: World, a: FakeActivity, memberId: string): { wording: ActivityAuthorization["wording"]; text: string } {
  const adult = w.holder?.id === memberId;
  const says = adult ? `Confirmo que participaré en la actividad «${a.title}» del grupo scout.` : `Autorizo a mi hijo o hija a participar en la actividad «${a.title}» del grupo scout.`;
  return {
    wording: adult ? "adult" : "guardian",
    text: `BORRADOR · Texto de muestra, no es un texto legal.

${says}

Empieza: ${moment(a.dates.startDate, a.dates.startTime)}
Termina: ${moment(a.dates.endDate, a.dates.endTime)}
Lugar: ${a.place ?? ""}

He leído la información de la actividad y avisaré al grupo, antes de que empiece, de cualquier cambio en ${adult ? "mi" : "su"} salud o en
mis datos de contacto.
`,
  };
}

export function authorization(sessionId: string | undefined, id: string, memberId: string): ActivityAuthorization {
  const { w, a, people } = found(sessionId, id);
  const member = people.find((c) => c.id === memberId);
  if (!member || !called(a, member) || !a.signUp) throw new Problem(404, "not-found");
  const shown = textFor(w, a, memberId);
  const canSign = member.myRights.includes("sign");
  return {
    activityId: a.id, versionId: a.id.replace(/^0193f1a0/, "0193f1a1"), version: 1, language: "es-ES", ...shown, sha256: digest(shown.text), memberId, memberName: member.name,
    memberSurnames: member.surnames, canSign, whoCanSign: [canSign ? myName(sessionId).full : OTHER_GUARDIAN],
  };
}

function checkText(sessionId: string | undefined, a: FakeActivity, memberId: string, body: Record<string, unknown>) {
  const now = authorization(sessionId, a.id, memberId);
  if (body.versionId !== now.versionId) throw new Problem(409, "text-version-outdated");
  if (body.sha256 !== now.sha256 || body.wording !== now.wording || body.language !== now.language) throw new Problem(400, "text-mismatch");
}

function checkOpen(w: World, a: FakeActivity) {
  if (a.status === "cancelled") throw new Problem(409, "activity-cancelled");
  if (!conditions(w, a)?.open) throw new Problem(409, "activity-signup-closed");
}

type Item = { id: string; memberId: string };
const isItem = (v: unknown): v is Item => Boolean(v && typeof v === "object" && typeof (v as Item).id === "string" && typeof (v as Item).memberId === "string");

/** signUpForActivity: all or nothing. */
export function signUp(sessionId: string | undefined, id: string, body: Record<string, unknown>): { signups: Signup[] } {
  const { w, a } = found(sessionId, id);
  const items = Array.isArray(body.items) ? body.items.filter(isItem) : [];
  if (items.length === 0) throw new Problem(400, "invalid-data");
  for (const { memberId } of items) personWith(w, memberId, "sign");
  const already = items.map((i) => a.signups.find((s) => s.id === i.id));
  if (!already.every(Boolean)) {
    checkOpen(w, a);
    for (const { memberId } of items) {
      if (liveOf(a, memberId)) throw new Problem(409, "already-signed-up");
      checkText(sessionId, a, memberId, body);
    }
    const free = freeOf(a);
    if (isFull(a) || (free !== undefined && free < items.length)) throw new Problem(409, "activity-full");
    for (const item of items) {
      a.signups.push({ ...item, status: "accepted", authorization: "signed" });
      askToPay(w, a, item.memberId);
    }
  }
  return { signups: items.map((i) => signupOf(w, a, a.signups.find((s) => s.id === i.id)!, true)) };
}

export function joinWaitlist(sessionId: string | undefined, id: string, body: Record<string, unknown>): Signup {
  const { w, a } = found(sessionId, id);
  if (!isItem(body)) throw new Problem(400, "invalid-data");
  personWith(w, body.memberId, "sign");
  let s = a.signups.find((x) => x.id === body.id);
  if (!s) {
    checkOpen(w, a);
    if (liveOf(a, body.memberId)) throw new Problem(409, "already-signed-up");
    if (!isFull(a)) throw new Problem(409, "activity-not-full");
    s = { id: body.id, memberId: body.memberId, status: "waiting" };
    a.signups.push(s);
  }
  return signupOf(w, a, s, true);
}

function signup(sessionId: string | undefined, id: string) {
  const w = worldOf(sessionId);
  const a = w.activities.find((x) => x.signups.some((s) => s.id === id));
  const s = a?.signups.find((x) => x.id === id);
  if (!a || !s) throw new Problem(404, "not-found");
  personWith(w, s.memberId, "sign");
  return { w, a, s };
}

export function authorize(sessionId: string | undefined, id: string, body: Record<string, unknown>): Signup {
  const { w, a, s } = signup(sessionId, id);
  if (typeof body.id !== "string") throw new Problem(400, "invalid-data");
  if (s.signatureId !== body.id) {
    if (s.status === "expired") throw new Problem(409, "activity-offer-expired");
    if (s.status !== "place-offered" && s.status !== "authorization-pending" && s.authorization !== "to-sign-again") throw new Problem(409, "activity-signup-not-open");
    checkText(sessionId, a, s.memberId, body);
    if (s.status !== "accepted") askToPay(w, a, s.memberId);
    Object.assign(s, { status: "accepted", authorization: "signed", signatureId: body.id });
  }
  return signupOf(w, a, s, true);
}

export function cancel(sessionId: string | undefined, id: string): Signup {
  const { w, a, s } = signup(sessionId, id);
  if (LIVE.includes(s.status)) {
    if (started(w, a)) throw new Problem(409, "activity-signup-closed");
    s.status = s.status === "authorization-pending" ? "declined" : "cancelled";
    stopAsking(w, a.id, s.memberId);
  }
  return signupOf(w, a, s, true);
}

// --- The link to another calendar (38) ---

export function calendarLink(sessionId: string | undefined): CalendarLink {
  const w = worldOf(sessionId);
  if (mine(w).length === 0) throw new Problem(403, "forbidden");
  return w.calendarLink ? { active: true, createdAt: w.calendarLink } : { active: false };
}
export function createCalendarLink(sessionId: string | undefined, origin: string): NewCalendarLink {
  calendarLink(sessionId);
  const w = worldOf(sessionId);
  w.calendarLink = `${w.today}T18:30:00Z`;
  // No calendar answers there: it only looks like the real one.
  return { url: `${origin}/v1/calendars/7Qm2xEjemploInventado4kP9.ics`, createdAt: w.calendarLink };
}
export function revokeCalendarLink(sessionId: string | undefined) {
  calendarLink(sessionId);
  worldOf(sessionId).calendarLink = undefined;
}

// --- The home, and what the group does meanwhile ---

const KIND = (s: FakeSignup) =>
  s.status === "place-offered" ? "activity-place-offered" : s.status === "authorization-pending" ? "activity-to-sign" : s.status === "accepted" && s.authorization === "to-sign-again" ? "activity-to-sign-again" : undefined;

/** What the home says is pending of the activities, joining the same thing of several children. */
export function activitiesToAnswer(sessionId: string | undefined, memberId?: string): HomePendingItem[] {
  const w = worldOf(sessionId);
  if (!w.activeGroupId) return [];
  const rows = new Map<string, HomePendingItem>();
  for (const a of w.activities.filter((x) => x.status !== "cancelled" && !started(w, x))) {
    for (const c of mine(w).filter((x) => (!memberId || x.id === memberId) && x.myRights.includes("sign"))) {
      const s = liveOf(a, c.id);
      const kind = s && KIND(s);
      if (!s || !kind) continue;
      const member: HomeMember = { id: c.id, name: c.name, isMe: isMe(w, c) };
      const same = rows.get(`${kind}/${a.id}/${member.isMe}`);
      if (same) {
        same.members.push(member);
        same.target.memberIds.push(c.id);
        continue;
      }
      const deadline = kind === "activity-place-offered" ? (s.offeredUntil ?? OFFER_ENDS(w)).slice(0, 10) : kind === "activity-to-sign-again" ? a.dates.startDate : a.dates.endDate;
      rows.set(`${kind}/${a.id}/${member.isMe}`, {
        kind, members: [member], reference: { id: a.id, name: a.title }, deadline, overdue: false, mandatory: false, since: null,
        target: { screen: "activity", memberIds: [c.id], referenceId: a.id, forMe: member.isMe },
      });
    }
  }
  return [...rows.values()];
}

/** What the group, or time, does while the family reads: leaves fewer places, changes the place, cancels it, closes it, or an offer ends. */
export function activityMeanwhile(sessionId: string | undefined, said: { id?: unknown; free?: unknown; place?: unknown; cancel?: unknown; close?: unknown; expire?: unknown }) {
  const w = worldOf(sessionId);
  const a = w.activities.find((x) => x.id === said.id);
  if (!a) throw new Problem(404, "not-found");
  a.version++;
  if (typeof said.free === "number" && a.signUp?.places !== undefined) a.signUp.others = a.signUp.places - said.free - a.signups.filter((s) => TAKES_PLACE.includes(s.status)).length;
  if (typeof said.place === "string") {
    a.place = said.place;
    for (const s of a.signups) if (s.status === "accepted") s.authorization = "to-sign-again";
  }
  if (said.cancel) {
    a.status = "cancelled";
    for (const s of a.signups) if (LIVE.includes(s.status)) s.status = "cancelled";
  }
  if (said.close && a.signUp) a.signUp.until = new Date(Date.parse(`${w.today}${LAST_SECOND}Z`) - 86_400_000).toISOString().slice(0, 10);
  if (said.expire) for (const s of a.signups) if (s.status === "place-offered") s.status = "expired";
}
