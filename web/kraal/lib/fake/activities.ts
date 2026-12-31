import { addDays, clock } from "../activities/days";
import type { Schemas } from "../api/client";
import { instant, today } from "./clock";
import { fakeMembers, type FakeMember } from "./members";
import { FakeProblem, isReached, now, ok, type FakeRequest, type Operation, type Operations, type Sections } from "./operation";
import { FAKE_GROUP, FAKE_PEOPLE, FAKE_SECTIONS } from "./people";

type Activity = Schemas["KraalActivity"];
type Content = Omit<Schemas["NewActivity"], "id">;
type Signup = Schemas["KraalActivitySignup"];
type Section = Schemas["SectionSummary"];

export interface FakeActivity extends Content {
  id: string;
  version: number;
  status: Schemas["ActivityStatus"];
  organizer?: Schemas["NoticeSender"];
  publishedAt?: string;
  cancelledAt?: string;
  /** With the section always, that here everybody has. */
  signups: (Signup & { section: Section })[];
  remindedOn?: string;
  lastRemindedAt?: string;
}

const { beavers, cubs, troop, rovers } = FAKE_SECTIONS;
const EVERY_SECTION = [beavers, cubs, troop, rovers];
const HOUR = 3_600_000;
export const activityId = (n: number) => `0193f1a0-0000-7000-8000-0000000ac0${String(n).padStart(2, "0")}`;
const signupId = (activity: number, n: number) => `0193f1a0-0000-7000-8000-0000ac${String(activity).padStart(2, "0")}${String(n).padStart(4, "0")}`;
const memberId = (n: number) => `0193f1a0-0000-7000-8000-0000000d1${String(n).padStart(3, "0")}`;

const NAMES = "Hugo Marín|Vera Costa|Aitor Ruiz|Lola Vidal|Unai Soto|Alba Ferrer|Leo Navarro|Irene Pardo|Marc Oliva|Sara Benet|Pau Climent|Julia Roca|Bruno Sáez|Noa Lozano|Eric Puig|Carmen Gil|Adrián Mora|Marina Rey|Teo Blanco|Candela Rubio|Martín Peña|Olivia Ramos|Izan Cano|Elena Prats|Nil Serra|Daniela León|Jon Garay|Abril Fuentes|Nora Molina|Gael Ortega|Ainhoa Lara"
  .split("|")
  .map((whole, n) => ({ id: memberId(n), name: whole.split(" ")[0]!, surnames: whole.split(" ")[1]! }));

type Lacking = "to-sign" | "to-sign-again";
interface Going {
  sections: readonly Section[];
  count: number;
  /** What the first ones still have to sign. */
  lacking?: readonly Lacking[];
  waiting?: number;
  priced?: boolean;
  /** When the last ones signed up, in days from today. */
  last?: number;
  /** Somebody of the invented roster goes first: their record can be opened. */
  known?: Pick<FakeMember, "id" | "name" | "surnames">;
}

/** People with a place and, after them, the waiting list. */
function going(activity: number, { sections, count, lacking = [], waiting = 0, priced = false, last = -1, known }: Going): FakeActivity["signups"] {
  const requestedAt = (n: number) => `${addDays(today(), last - (n % 5))}T17:${String(10 + (n % 50)).padStart(2, "0")}:00Z`;
  const people = known ? [{ id: known.id, name: known.name, surnames: known.surnames }, ...NAMES] : NAMES;
  const place = people.slice(0, count).map((member, n): FakeActivity["signups"][number] => {
    const authorization = lacking[n] ?? "signed";
    return {
      id: signupId(activity, n),
      member,
      section: sections[n % sections.length]!,
      status: authorization === "to-sign" ? "authorization-pending" : "accepted",
      authorization,
      complete: authorization === "signed" && !priced,
      origin: authorization === "to-sign" ? "kraal" : "family",
      requestedAt: requestedAt(n),
      healthRecord: n % 11 === 4 ? "missing" : "filled",
    };
  });
  const line = NAMES.slice(28, 28 + waiting).map((member, n): FakeActivity["signups"][number] => ({
    id: signupId(activity, 1000 + n),
    member,
    section: sections[0]!,
    status: "waiting",
    complete: false,
    origin: "family",
    requestedAt: `${addDays(today(), -4 + n)}T18:00:00Z`,
    healthRecord: "filled",
  }));
  return [...place, ...line];
}

const EVERYBODY = { sectionIds: [] as string[], allSections: true };
const of = (...sections: Section[]) => ({ sectionIds: sections.map(({ id }) => id), allSections: false });
const HALL = "Local del grupo";
const MARTA = { name: "Marta", surnames: "Soler" };

/** One of each kind, told from the group's today, so that there is always something coming. */
export function fakeActivities(): FakeActivity[] {
  const day = (n: number) => addDays(today(), n);
  const iker = fakeMembers().find(({ name }) => name === "Iker")!;
  const published = { version: 1, status: "published" as const, publishedAt: `${day(-20)}T18:00:00Z`, signups: [] };
  const conditions = { priceCents: 0, waitlist: "arrival" as const, offerHours: 48 };
  const meeting = (n: number, section: Section, startDate: string, startTime: string, endTime: string): FakeActivity => ({
    ...published, id: activityId(n), type: "meeting", title: `Reunión de ${section.name}`, whatToBring: "La pañoleta y ropa cómoda.",
    ...of(section), dates: { startDate, startTime, endDate: startDate, endTime }, place: HALL,
  });
  return [
    meeting(1, cubs, day(2), "11:00", "13:00"),
    meeting(2, troop, day(2), "16:30", "18:30"),
    {
      ...published, id: activityId(3), type: "outing", title: "Acampada de otoño", ...of(cubs, troop), organizer: MARTA,
      description: "Dos días en el pinar: raid por patrullas, cocina en grupo y velada junto al refugio.",
      whatToBring: "Saco de dormir, linterna, cantimplora, ropa de abrigo y la comida del sábado.",
      dates: { startDate: day(9), startTime: "09:00", endDate: day(10), endTime: "13:00" }, place: "Refugio de La Calzada",
      signUp: { ...conditions, until: day(5), priceCents: 1800, places: 40 },
      signups: going(3, { sections: [troop, cubs], count: 28, lacking: ["to-sign", "to-sign", "to-sign", "to-sign-again", "to-sign-again", "to-sign-again"], priced: true, known: iker }),
    },
    { ...published, id: activityId(4), type: "general", title: "Asamblea de familias", ...EVERYBODY, dates: { startDate: day(15), startTime: "18:30", endDate: day(15), endTime: "20:00" }, place: HALL },
    {
      ...published, id: activityId(5), type: "outing", title: "Visita al planetario", ...of(cubs), organizer: { name: "Dani", surnames: "Vega" },
      dates: { startDate: day(16), startTime: "10:00", endDate: day(16), endTime: "14:00" }, place: "Planetario municipal",
      signUp: { ...conditions, until: day(12), priceCents: 600, places: 24 },
      signups: going(5, { sections: [cubs], count: 18, lacking: ["to-sign", "to-sign"], priced: true }),
    },
    {
      ...published, id: activityId(6), type: "outing", title: "Ruta de los molinos", ...of(troop), organizer: MARTA, whatToBring: "Botas, agua y la comida.",
      dates: { startDate: day(23), startTime: "09:00", endDate: day(23), endTime: "18:00" }, place: "Molinos de Peña Alta",
      signUp: { ...conditions, until: day(19), places: 20, waitlist: "coordination" },
      signups: going(6, { sections: [troop], count: 19, waiting: 3 }),
    },
    { ...published, id: activityId(7), type: "council", title: "Consejo de grupo", ...EVERYBODY, dates: { startDate: day(27), startTime: "20:00", endDate: day(27), endTime: "22:00" }, place: HALL },
    {
      ...published, id: activityId(8), type: "general", title: "Fiesta de invierno", ...EVERYBODY,
      dates: { startDate: day(37), startTime: "17:00", endDate: day(37), endTime: "20:00" }, place: "Centro cívico",
      signUp: { ...conditions, until: day(33) }, signups: going(8, { sections: EVERY_SECTION, count: 26 }),
    },
    {
      ...published, id: activityId(9), type: "general", title: "Rastrillo solidario", ...EVERYBODY, status: "cancelled", cancelledAt: `${day(-1)}T12:00:00Z`,
      dates: { startDate: day(38), startTime: "10:00", endDate: day(38), endTime: "14:00" }, place: "Plaza del mercado",
    },
    {
      ...published, id: activityId(10), type: "camp", title: "Campamento de Navidad", ...of(cubs, troop), organizer: MARTA,
      dates: { startDate: day(51), startTime: "10:00", endDate: day(54), endTime: "17:00" }, place: "Albergue El Robledal",
      signUp: { ...conditions, until: day(35), priceCents: 6500, instalments: [{ dueDate: day(37), amountCents: 2500 }, { dueDate: day(67), amountCents: 4000 }], places: 45 },
      signups: going(10, { sections: [cubs, troop], count: 21, lacking: Array<Lacking>(9).fill("to-sign-again"), priced: true }),
    },
    { ...published, id: activityId(11), type: "camp", title: "Acampada de patrullas", ...of(troop), status: "draft", publishedAt: undefined, dates: { startDate: day(72), endDate: day(73) } },
    {
      ...published, id: activityId(12), type: "outing", title: "Salida de inicio de ronda", ...EVERYBODY, organizer: MARTA,
      dates: { startDate: day(-25), startTime: "09:30", endDate: day(-25), endTime: "18:00" }, place: "Parque del Encinar",
      signUp: { ...conditions, until: day(-28) }, signups: going(12, { sections: EVERY_SECTION, count: 24, last: -28 }),
    },
  ];
}

// ---- Who sees and who manages

const reachOf = ({ persona }: FakeRequest) => FAKE_PEOPLE[persona].reach.activities;
const idsOf = (reach: Sections) => (reach === "all" ? EVERY_SECTION.map(({ id }) => id) : (reach ?? []));

function isSeen(request: FakeRequest, { allSections, sectionIds = [], status }: FakeActivity) {
  const reach = reachOf(request);
  if (status === "draft") return manages(request, { allSections, sectionIds });
  return reach?.sees === "all" || allSections || sectionIds.some((id) => idsOf(reach?.sees).includes(id));
}

/** All its sections, or nothing: half an activity is not anybody's. */
function manages(request: FakeRequest, { allSections, sectionIds = [] }: Pick<Content, "allSections" | "sectionIds">) {
  const reach = reachOf(request)?.manages;
  return reach === "all" || (!allSections && sectionIds.length > 0 && sectionIds.every((id) => idsOf(reach).includes(id)));
}

function onlyWhoSees(request: FakeRequest) {
  if (!reachOf(request)) throw new FakeProblem(403, "forbidden");
}

function activityOf(request: FakeRequest): FakeActivity {
  onlyWhoSees(request);
  const found = request.world.activities.find(({ id }) => id === request.id);
  if (!found || !isSeen(request, found)) throw new FakeProblem(404, "not-found");
  return found;
}

function managedOf(request: FakeRequest): FakeActivity {
  const found = activityOf(request);
  if (!manages(request, found)) throw new FakeProblem(403, "forbidden");
  return found;
}

// ---- What is said of each one

const isOver = ({ dates }: Pick<Content, "dates">) => dates.endDate < today();
const isPlaced = ({ status }: Signup) => status === "accepted" || status === "authorization-pending";
const mustSign = (signup: Signup) => isPlaced(signup) && signup.authorization !== "signed";

function summaryOf({ signups, signUp }: FakeActivity): Schemas["ActivitySignupSummary"] {
  const count = (status: Signup["status"]) => signups.filter((one) => one.status === status).length;
  const [accepted, authorizationPending, offered] = [count("accepted"), count("authorization-pending"), count("place-offered")];
  return {
    accepted,
    incomplete: signups.filter(({ status, complete }) => status === "accepted" && !complete).length,
    authorizationPending,
    toSign: signups.filter(mustSign).length,
    offered,
    waiting: count("waiting"),
    freePlaces: signUp?.places === undefined ? undefined : Math.max(0, signUp.places - accepted - authorizationPending - offered),
  };
}

function view(request: FakeRequest, activity: FakeActivity): Activity {
  const { signups: _, remindedOn: __, lastRemindedAt: ___, sectionIds = [], ...rest } = activity;
  const takes = activity.signUp !== undefined && activity.status !== "draft";
  return {
    ...rest,
    sections: EVERY_SECTION.filter(({ id }) => sectionIds.includes(id)),
    timeZone: FAKE_GROUP.timeZone,
    signups: takes ? summaryOf(activity) : undefined,
    canManage: manages(request, activity),
  };
}

const list: Operation = (request) => {
  onlyWhoSees(request);
  const [from, to, status] = ["from", "to", "status"].map((name) => request.query.get(name));
  const reach = reachOf(request)?.manages;
  return ok<Schemas["KraalActivities"]>({
    activities: request.world.activities
      .filter((one) => isSeen(request, one) && one.dates.endDate >= from! && one.dates.startDate <= to! && (!status || one.status === status))
      .sort((a, b) => a.dates.startDate.localeCompare(b.dates.startDate) || (a.dates.startTime ?? "").localeCompare(b.dates.startTime ?? ""))
      .map((one) => view(request, one)),
    managesFor: { allSections: reach === "all", sections: EVERY_SECTION.filter(({ id }) => idsOf(reach).includes(id)) },
  });
};

const one: Operation = (request) => ok(view(request, activityOf(request)));

// ---- Preparing them

const invalid = (...fields: string[]) => new FakeProblem(400, "invalid-request", { fields });

function check({ title, dates, place, signUp, type, allSections, sectionIds = [] }: Content) {
  const wrong = [
    ...(title.trim() ? [] : ["title"]),
    ...(allSections === (sectionIds.length === 0) ? [] : ["sectionIds"]),
    ...(dates.endDate < dates.startDate ? ["endDate"] : []),
    ...(signUp && type === "council" ? ["signUp"] : []),
    ...(signUp && !place?.trim() ? ["place"] : []),
    ...(signUp?.until && signUp.until > dates.startDate ? ["until"] : []),
    ...(signUp?.instalments?.length && signUp.instalments.reduce((sum, { amountCents }) => sum + amountCents, 0) !== signUp.priceCents ? ["instalments"] : []),
  ];
  if (wrong.length > 0) throw invalid(...wrong);
}

/** What a family would have to sign again: not the title, that only names it. */
const isSameAuthorized = (before: Content, after: Pick<Content, "dates" | "place"> & { details?: string }) =>
  JSON.stringify([before.dates.startDate, before.dates.startTime, before.dates.endDate, before.dates.endTime, before.place, before.signUp?.authorizationDetails]) ===
  JSON.stringify([after.dates.startDate, after.dates.startTime, after.dates.endDate, after.dates.endTime, after.place, after.details]);
const countedSignatures = ({ signups }: FakeActivity) => signups.filter((one) => isPlaced(one) && one.authorization === "signed");

const create: Operation = (request) => {
  const { id, ...content } = request.body as Schemas["NewActivity"];
  if (!manages(request, content)) throw new FakeProblem(403, "forbidden");
  const known = request.world.activities.find((one) => one.id === id);
  if (known) return ok(view(request, known));
  check(content);
  const { name, surnames } = FAKE_PEOPLE[request.persona];
  const made: FakeActivity = { ...content, id, version: 1, status: "draft", organizer: { name, surnames }, signups: [] };
  request.world.activities.push(made);
  return ok(view(request, made));
};

/** In `overtaken`, somebody else has just corrected it. */
function sameVersion({ scenario }: FakeRequest, activity: FakeActivity, version: number) {
  if (scenario === "overtaken") activity.version += 1;
  if (activity.version !== version) throw new FakeProblem(409, "activity-changed", { version: activity.version });
}
function stillOn(activity: FakeActivity) {
  if (activity.status === "cancelled") throw new FakeProblem(409, "activity-cancelled");
  if (isOver(activity) && activity.status === "published") throw new FakeProblem(409, "activity-finished");
}

/** Places that are now free go to whoever has waited the longest, if it is by order of arrival. */
function offerFreePlaces(activity: FakeActivity) {
  if (activity.signUp?.waitlist !== "arrival") return;
  for (const signup of activity.signups) {
    if ((summaryOf(activity).freePlaces ?? Infinity) === 0) return;
    if (signup.status === "waiting") offerTo(activity, signup);
  }
}
function offerTo({ signUp }: FakeActivity, signup: Signup) {
  signup.status = "place-offered";
  signup.offeredUntil = new Date(instant().getTime() + (signUp?.offerHours ?? 48) * HOUR).toISOString();
}

const edit: Operation = (request) => {
  const activity = managedOf(request);
  const { version, ...content } = request.body as Schemas["ActivityEdit"];
  stillOn(activity);
  sameVersion(request, activity, version);
  check(content);
  if (activity.status === "published") {
    const fixed = [
      ...(content.type === activity.type ? [] : ["type"]),
      ...([...(content.sectionIds ?? [])].sort().join() === [...(activity.sectionIds ?? [])].sort().join() ? [] : ["sectionIds"]),
      ...(activity.signUp && !content.signUp ? ["signUp"] : []),
    ];
    if (fixed.length > 0) throw new FakeProblem(409, "activity-field-fixed", { fields: fixed });
    const { accepted, authorizationPending, offered } = summaryOf(activity);
    const taken = accepted + authorizationPending + offered;
    if (content.signUp?.places !== undefined && content.signUp.places < taken) throw new FakeProblem(409, "activity-places-taken", { taken });
    if (!isSameAuthorized(activity, { ...content, details: content.signUp?.authorizationDetails })) {
      for (const signup of countedSignatures(activity)) Object.assign(signup, { authorization: "to-sign-again", complete: false });
    }
  }
  // What the new content does not bring is no longer there.
  Object.assign(activity, { description: undefined, whatToBring: undefined, place: undefined, signUp: undefined, sectionIds: [] }, content, { version: version + 1 });
  offerFreePlaces(activity);
  return ok(view(request, activity));
};

const publish: Operation = (request) => {
  const activity = managedOf(request);
  if (activity.status === "published") return ok(view(request, activity));
  stillOn(activity);
  sameVersion(request, activity, (request.body as Schemas["ActivityPublication"]).version);
  const { dates, signUp } = activity;
  const late = [...(isOver(activity) ? ["endDate"] : []), ...(signUp && dates.startDate < today() ? ["startDate"] : []), ...(signUp?.until && signUp.until < today() ? ["until"] : [])];
  if (late.length > 0) throw invalid(...late);
  Object.assign(activity, { status: "published", publishedAt: now(), version: activity.version + 1 });
  return ok(view(request, activity));
};

const cancel: Operation = (request) => {
  const activity = managedOf(request);
  if (activity.status === "cancelled") return ok(view(request, activity));
  stillOn(activity);
  if (activity.status === "draft") {
    request.world.activities = request.world.activities.filter((one) => one !== activity);
  }
  return ok(view(request, Object.assign(activity, { status: "cancelled", cancelledAt: now(), version: activity.version + 1 })));
};

const spelled = (day: string, time?: string) =>
  `${new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)).replace(",", "")}${time ? `, ${clock(time)}` : ""}`;

/** The sample template of the real server: not a legal text. */
function wordings({ title, dates, place, authorizationDetails }: Schemas["UnsavedActivityAuthorization"]): Schemas["ActivityAuthorizationWordings"] {
  const said = (who: string) =>
    [
      "BORRADOR · Texto de muestra, no es un texto legal.",
      `${who} en la actividad «${title}» del grupo scout.`,
      `Empieza: ${spelled(dates.startDate, dates.startTime)}\nTermina: ${spelled(dates.endDate, dates.endTime)}\nLugar: ${place}`,
      ...(authorizationDetails ? [authorizationDetails] : []),
      "He leído la información de la actividad y avisaré al grupo, antes de que empiece, de cualquier cambio en la salud o en los datos de contacto.",
    ].join("\n\n");
  return { language: "es-ES", guardian: said("Autorizo a mi hijo o hija a participar"), adult: said("Confirmo que participo"), onBehalf: said("Autorizo a la persona a la que represento a participar") };
}

const preview: Operation = (request) => {
  onlyWhoSees(request);
  if (!reachOf(request)?.manages) throw new FakeProblem(403, "forbidden");
  const unsaved = request.body as Schemas["UnsavedActivityAuthorization"];
  const activity = unsaved.activityId ? managedOf({ ...request, id: unsaved.activityId }) : undefined;
  if (!unsaved.title.trim() || !unsaved.place.trim() || unsaved.dates.endDate < unsaved.dates.startDate) throw invalid("title");
  const isSame = !activity || activity.status !== "published" || isSameAuthorized(activity, { ...unsaved, details: unsaved.authorizationDetails });
  return ok<Schemas["UnsavedActivityAuthorizationPreview"]>({ texts: [wordings(unsaved)], signaturesToRepeat: isSame ? 0 : countedSignatures(activity!).length });
};

// ---- Who goes

const ORDER: readonly Signup["status"][] = ["authorization-pending", "accepted", "place-offered", "waiting"];
const rank = (signup: Signup) => (mustSign(signup) ? 0 : ORDER.indexOf(signup.status) + 1);

function signupView(request: FakeRequest, { healthRecord, ...signup }: FakeActivity["signups"][number]): Signup {
  return isReached(FAKE_PEOPLE[request.persona].reach.health, signup.section) ? { ...signup, healthRecord } : signup;
}

const wasRemindedToday = ({ remindedOn }: FakeActivity) => remindedOn === today();
/** Brothers and sisters are one family: here, one less than those who lack a signature. */
const familiesToSign = ({ signups }: FakeActivity) => {
  const lacking = signups.filter(mustSign).length;
  return lacking > 1 ? lacking - 1 : lacking;
};

const signups: Operation = (request) => {
  const activity = activityOf(request);
  const sees = FAKE_PEOPLE[request.persona].reach.roster;
  return ok<Schemas["KraalActivitySignups"]>({
    summary: summaryOf(activity),
    signups: activity.signups
      .filter(({ section }) => isReached(sees, section))
      .sort((a, b) => rank(a) - rank(b))
      .map((signup) => signupView(request, signup)),
    reminder: manages(request, activity)
      ? { families: wasRemindedToday(activity) ? 0 : familiesToSign(activity), lastRemindedAt: activity.lastRemindedAt }
      : undefined,
  });
};

function candidatesOf(request: FakeRequest, activity: FakeActivity): FakeMember[] {
  const signs = reachOf(request)?.signsUp;
  if (activity.status !== "published" || !activity.signUp || isOver(activity)) return [];
  return request.world.members.filter(
    ({ id, section }) =>
      isReached(signs, section) &&
      (activity.allSections || activity.sectionIds?.includes(section?.id ?? "")) &&
      !activity.signups.some(({ member }) => member.id === id),
  );
}

const candidates: Operation = (request) =>
  ok<Schemas["ActivitySignupCandidates"]>({
    members: candidatesOf(request, activityOf(request))
      .map(({ id, name, surnames, section }) => ({ id, name, surnames, section: section! }))
      .sort((a, b) => a.surnames.localeCompare(b.surnames, "es")),
  });

const signUpOnTheSpot: Operation = (request) => {
  const activity = activityOf(request);
  const { id, memberId: wanted } = request.body as Schemas["NewActivitySignup"];
  const known = activity.signups.find((one) => one.id === id);
  if (known) return ok(signupView(request, known));
  if (activity.status === "cancelled") throw new FakeProblem(409, "activity-cancelled");
  if (isOver(activity)) throw new FakeProblem(409, "activity-finished");
  if (activity.signups.some(({ member }) => member.id === wanted)) throw new FakeProblem(409, "already-signed-up");
  const found = candidatesOf(request, activity).find((one) => one.id === wanted);
  if (!found) throw new FakeProblem(403, "forbidden");
  if (request.scenario === "overtaken" || summaryOf(activity).freePlaces === 0) throw new FakeProblem(409, "activity-full");
  const { name, surnames, section } = found;
  const made: FakeActivity["signups"][number] = {
    id, member: { id: wanted, name, surnames }, section: section!, status: "authorization-pending", authorization: "to-sign",
    complete: false, origin: "kraal", requestedAt: now(), healthRecord: "filled",
  };
  activity.signups.unshift(made);
  return ok(signupView(request, made));
};

/** The table only knows one `{id}`: the second one of the path comes in `subId`. */
const offer: Operation = (request) => {
  const activity = managedOf(request);
  stillOn(activity);
  const signup = activity.signups.find(({ id }) => id === request.subId);
  if (!signup) throw new FakeProblem(404, "not-found");
  if (signup.status === "place-offered") return ok(signupView(request, signup));
  if (request.scenario === "overtaken") signup.status = "cancelled";
  if (signup.status !== "waiting") throw new FakeProblem(409, "activity-signup-not-open", { signupStatus: signup.status });
  if (summaryOf(activity).freePlaces === 0) throw new FakeProblem(409, "activity-full");
  offerTo(activity, signup);
  return ok(signupView(request, signup));
};

const remind: Operation = (request) => {
  const activity = managedOf(request);
  stillOn(activity);
  const families = familiesToSign(activity);
  const already = wasRemindedToday(activity);
  if (!already && families > 0) Object.assign(activity, { remindedOn: today(), lastRemindedAt: now() });
  return ok<Schemas["ActivityReminderResult"]>({ reminded: already ? 0 : families, alreadyRemindedToday: already ? families : 0 });
};

export const activityOperations: Operations = {
  "GET /v1/kraal/activities": list,
  "POST /v1/kraal/activities": create,
  "POST /v1/kraal/activities/authorization-preview": preview,
  "GET /v1/kraal/activities/{id}": one,
  "PUT /v1/kraal/activities/{id}": edit,
  "POST /v1/kraal/activities/{id}/publish": publish,
  "POST /v1/kraal/activities/{id}/cancel": cancel,
  "GET /v1/kraal/activities/{id}/signups": signups,
  "GET /v1/kraal/activities/{id}/signup-candidates": candidates,
  "POST /v1/kraal/activities/{id}/signups": signUpOnTheSpot,
  "POST /v1/kraal/activities/{id}/signups/{id}/offer": offer,
  "POST /v1/kraal/activities/{id}/remind": remind,
};
