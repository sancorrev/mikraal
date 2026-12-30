// Invented activities and sign-ups for the proposals of package 12. Design reference, not code to port.
import { useSyncExternalStore } from "react";
import { useFrame } from "@/components/frame/FrameContext";
import type { Status } from "@/components/StatusChip";

export type Kind = "meeting" | "outing" | "camp" | "general" | "council";
export type Authorization = "signed" | "to-sign" | "to-sign-again";

export interface Signup {
  id: string;
  name: string;
  section: string;
  /** `place`: it has one; `waiting` and `offered` are the waiting list. */
  status: "place" | "waiting" | "offered";
  authorization?: Authorization;
  origin: "family" | "kraal";
  on: string;
  health?: "filled" | "missing";
}

export interface SignUpTerms {
  until?: string;
  price?: number;
  places?: number;
  waitlist: "arrival" | "coordination";
  hours: number;
  details?: string;
}

export interface Activity {
  id: string;
  status: "draft" | "published" | "cancelled";
  kind: Kind;
  title: string;
  description?: string;
  bring?: string;
  /** Empty: the whole group. */
  sections: string[];
  from: string;
  fromTime?: string;
  to: string;
  toTime?: string;
  place?: string;
  organizer?: string;
  terms?: SignUpTerms;
  signups: Signup[];
}

export const TODAY = "2026-11-05";
export const SECTIONS = ["Castores", "Manada", "Tropa", "Clan"];
export const KINDS: Readonly<Record<Kind, string>> = { meeting: "Reunión", outing: "Salida", camp: "Campamento", general: "General", council: "Consejo" };

const NAMES = "Hugo Marín|Vera Costa|Aitor Ruiz|Lola Vidal|Unai Soto|Alba Ferrer|Leo Navarro|Irene Pardo|Marc Oliva|Sara Benet|Pau Climent|Julia Roca|Bruno Sáez|Noa Lozano|Eric Puig|Carmen Gil|Adrián Mora|Marina Rey|Teo Blanco|Candela Rubio|Martín Peña|Olivia Ramos|Izan Cano|Elena Prats|Nil Serra|Daniela León|Jon Garay|Abril Fuentes".split("|");
const DAYS = ["2026-11-04", "2026-11-03", "2026-11-02", "2026-11-01", "2026-10-31"];
/** People with a place; the first ones still have something to sign. */
const people = (key: string, count: number, sections: string[], pending: Authorization[]): Signup[] =>
  NAMES.slice(0, count).map((name, i) => ({
    id: `${key}-${i}`,
    name,
    section: sections[i % sections.length]!,
    status: "place",
    authorization: pending[i] ?? "signed",
    origin: pending[i] === "to-sign" ? "kraal" : "family",
    on: DAYS[i % DAYS.length]!,
    health: i % 11 === 4 ? "missing" : "filled",
  }));
const waiting = (key: string, names: string[], section: string): Signup[] =>
  names.map((name, i) => ({ id: `${key}-w${i}`, name, section, status: "waiting", origin: "family", on: DAYS[3 - i]! }));

const meeting = (id: string, section: string, from: string, times: [string, string]): Activity =>
  ({ id, status: "published", kind: "meeting", title: `Reunión de ${section}`, sections: [section], from, to: from, fromTime: times[0], toTime: times[1], place: "Local del grupo", bring: "La pañoleta y ropa cómoda.", signups: [] });

let activities: Activity[] = [
  meeting("reunion-manada", "Manada", "2026-11-07", ["11:00", "13:00"]),
  meeting("reunion-tropa", "Tropa", "2026-11-07", ["16:30", "18:30"]),
  {
    id: "acampada", status: "published", kind: "outing", title: "Acampada de otoño", sections: ["Manada", "Tropa"],
    description: "Dos días en el pinar: raid por patrullas, cocina en grupo y velada junto al refugio.",
    bring: "Saco de dormir, linterna, cantimplora, ropa de abrigo y la comida del sábado.",
    from: "2026-11-14", fromTime: "09:00", to: "2026-11-15", toTime: "13:00", place: "Refugio de La Calzada", organizer: "Marta Soler",
    terms: { until: "2026-11-10", price: 18, places: 40, waitlist: "arrival", hours: 48 },
    signups: people("a", 28, ["Tropa", "Manada"], ["to-sign", "to-sign", "to-sign", "to-sign-again", "to-sign-again", "to-sign-again"]),
  },
  { id: "asamblea", status: "published", kind: "general", title: "Asamblea de familias", sections: [], from: "2026-11-20", to: "2026-11-20", fromTime: "18:30", toTime: "20:00", place: "Local del grupo", signups: [] },
  { id: "planetario", status: "published", kind: "outing", title: "Visita al planetario", sections: ["Manada"], from: "2026-11-21", to: "2026-11-21", fromTime: "10:00", toTime: "14:00", place: "Planetario municipal", organizer: "Dani Vega", terms: { until: "2026-11-17", price: 6, places: 24, waitlist: "arrival", hours: 48 }, signups: people("p", 18, ["Manada"], ["to-sign", "to-sign"]) },
  {
    id: "molinos", status: "published", kind: "outing", title: "Ruta de los molinos", sections: ["Tropa"], bring: "Botas, agua y la comida.",
    from: "2026-11-28", to: "2026-11-28", fromTime: "09:00", toTime: "18:00", place: "Molinos de Peña Alta", organizer: "Marta Soler",
    terms: { until: "2026-11-24", places: 20, waitlist: "coordination", hours: 48 },
    signups: [...people("m", 19, ["Tropa"], []), ...waiting("m", ["Nora Molina", "Gael Ortega", "Ainhoa Lara"], "Tropa")],
  },
  { id: "consejo", status: "published", kind: "council", title: "Consejo de grupo", sections: [], from: "2026-12-02", to: "2026-12-02", fromTime: "20:00", toTime: "22:00", place: "Local del grupo", signups: [] },
  { id: "invierno", status: "published", kind: "general", title: "Fiesta de invierno", sections: [], from: "2026-12-12", to: "2026-12-12", fromTime: "17:00", toTime: "20:00", place: "Centro cívico", terms: { until: "2026-12-08", waitlist: "arrival", hours: 48 }, signups: people("i", 26, SECTIONS, []) },
  { id: "rastrillo", status: "cancelled", kind: "general", title: "Rastrillo solidario", sections: [], from: "2026-12-13", to: "2026-12-13", fromTime: "10:00", toTime: "14:00", place: "Plaza del mercado", signups: [] },
  { id: "navidad", status: "published", kind: "camp", title: "Campamento de Navidad", sections: ["Manada", "Tropa"], from: "2026-12-26", to: "2026-12-29", fromTime: "10:00", toTime: "17:00", place: "Albergue El Robledal", organizer: "Marta Soler", terms: { until: "2026-12-10", price: 65, places: 45, waitlist: "arrival", hours: 48 }, signups: people("n", 21, ["Manada", "Tropa"], Array<Authorization>(9).fill("to-sign-again")) },
  { id: "patrullas", status: "draft", kind: "camp", title: "Acampada de patrullas", sections: ["Tropa"], from: "2027-01-16", to: "2027-01-17", place: "", terms: { waitlist: "arrival", hours: 48 }, signups: [] },
];

const listeners = new Set<() => void>();
const publish = (next: Activity[]) => { activities = next; listeners.forEach((tell) => tell()); };
export const useActivities = () => useSyncExternalStore((tell) => { listeners.add(tell); return () => listeners.delete(tell); }, () => activities);
export const useActivity = (id: string) => useActivities().find((activity) => activity.id === id);
export const save = (activity: Activity) =>
  publish(activities.some(({ id }) => id === activity.id) ? activities.map((old) => (old.id === activity.id ? activity : old)) : [...activities, activity]);

/** What each position does here, as the server says in `canManage` and in what it lets them see. */
export function useViewer() {
  const { destinations } = useFrame().workspace;
  const isScouter = !destinations.includes("applications");
  return { canManage: destinations.includes("settings"), canSignUp: isScouter, sees: isScouter ? "Tropa" : undefined, seesHealth: destinations.includes("settings") || isScouter };
}

/* ---- how things are said ---- */
const format = (options: Intl.DateTimeFormatOptions) => (date: string) => new Intl.DateTimeFormat("es-ES", { ...options, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`)).replaceAll(".", "").replace(",", "");
export const shortDay = format({ weekday: "short", day: "numeric", month: "short" });
export const longDay = format({ weekday: "long", day: "numeric", month: "long", year: "numeric" });
export const weekday = format({ weekday: "short" });
export const monthName = format({ month: "short" });
export const dayNumber = (date: string) => Number(date.slice(8));
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
export const list = (names: readonly string[]) => new Intl.ListFormat("es-ES", { type: "conjunction" }).format(names);
export const forWhom = ({ sections }: Pick<Activity, "sections">) => (sections.length ? list(sections) : "todo el grupo");
export const money = (price: number | undefined) => (price ? `${price} €` : "Sin coste");
export const when = ({ from, to }: Pick<Activity, "from" | "to">) => {
  if (from === to) return capital(shortDay(from));
  const isSameMonth = from.slice(0, 7) === to.slice(0, 7);
  return `${capital(isSameMonth ? `${weekday(from)} ${dayNumber(from)}` : shortDay(from))} a ${shortDay(to)}`;
};
export const hours = ({ from, to, fromTime, toTime }: Activity) =>
  !fromTime ? "Todo el día" : from === to ? `De ${clock(fromTime)} a ${clock(toTime ?? "")}` : `Sale ${weekday(from)} a las ${clock(fromTime)} y vuelve ${weekday(to)} a las ${clock(toTime ?? "")}`;
export const clock = (time: string) => time.replace(/^0/, "");

/** What a list says of each one. Only whoever manages it can do something about it: for the rest it waits. */
export function howItGoes(activity: Activity, canManage: boolean): Status | undefined {
  const { status, terms } = activity;
  const pending = canManage ? "action" : "neutral";
  if (status === "draft") return { kind: "neutral", label: "Borrador" };
  if (status === "cancelled") return { kind: "note", label: "Cancelada" };
  if (!terms) return undefined;
  if (hasPlaceToOffer(activity)) return { kind: pending, label: "Plaza por ofrecer" };
  const left = unsigned(activity).length;
  return left ? { kind: pending, label: `${plural(left, "firma", "firmas")} por llegar` } : { kind: "done", label: "Todo firmado" };
}
export const hasPlaceToOffer = (activity: Activity) =>
  activity.terms?.waitlist === "coordination" && activity.signups.some(({ status }) => status === "waiting") && held(activity).length < (activity.terms.places ?? Infinity);

export const placed = ({ signups }: Activity) => signups.filter(({ status }) => status === "place");
/** Those no one else can take: with a place, or offered and still to be accepted. */
export const held = ({ signups }: Activity) => signups.filter(({ status }) => status !== "waiting");
export const unsigned = ({ signups }: Activity) => signups.filter(({ authorization }) => authorization && authorization !== "signed");
export const inLine = ({ signups }: Activity) => signups.filter(({ status }) => status !== "place");
/** Brothers and sisters are one family: here, one less than those who lack a signature. */
export const familiesOf = (signups: readonly Signup[]) => Math.max(1, signups.length - 1);
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** The sample template of the server (S395). */
export const authorizationText = (a: Activity) => [
  "BORRADOR · Texto de muestra, no es un texto legal.",
  `Autorizo a mi hijo o hija a participar en la actividad «${a.title || "sin título"}» del grupo scout.`,
  `Empieza: ${longDay(a.from)}${a.fromTime ? `, ${clock(a.fromTime)}` : ""}\nTermina: ${longDay(a.to)}${a.toTime ? `, ${clock(a.toTime)}` : ""}\nLugar: ${a.place || "sin decidir"}`,
  ...(a.terms?.details ? [a.terms.details] : []),
  "He leído la información de la actividad y avisaré al grupo, antes de que empiece, de cualquier cambio en su salud o en mis datos de contacto.",
];
