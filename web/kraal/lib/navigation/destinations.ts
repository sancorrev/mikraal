import type { LucideIcon } from "lucide-react";
import { Calendar, FileText, House, Inbox, Mail, Megaphone, Settings, Users, Wallet } from "lucide-react";
import type { MessageKey } from "../i18n";

/** The destinations of docs/diseno/guia-web-kraal.md, in its order. All but «home» are the server's. */
export const DESTINATION_IDS = [
  "home",
  "applications",
  "roster",
  "families",
  "documents",
  "communication",
  "activities",
  "payments",
  "settings",
] as const;
export type DestinationId = (typeof DESTINATION_IDS)[number];

interface Look {
  label: MessageKey;
  icon: LucideIcon;
  /** The group's settings go apart, at the end, as in the design. */
  place: "main" | "end";
}

const LOOKS: Readonly<Record<DestinationId, Look>> = {
  home: { label: "nav.home", icon: House, place: "main" },
  applications: { label: "nav.applications", icon: Inbox, place: "main" },
  roster: { label: "nav.roster", icon: Users, place: "main" },
  families: { label: "nav.families", icon: Mail, place: "main" },
  documents: { label: "nav.documents", icon: FileText, place: "main" },
  communication: { label: "nav.communication", icon: Megaphone, place: "main" },
  activities: { label: "nav.activities", icon: Calendar, place: "main" },
  payments: { label: "nav.payments", icon: Wallet, place: "main" },
  settings: { label: "nav.settings", icon: Settings, place: "end" },
};

/** Where each built destination lives. One that is not here has no screen yet, so it is not offered. */
export type Routes = Readonly<Partial<Record<DestinationId, `/${string}`>>>;

export interface Destination extends Look {
  id: DestinationId;
  href: string;
}

/**
 * What a person's navigation shows: the destinations the server allows them (it decides, here nothing is worked
 * out from their role) that also have a screen.
 */
export function visibleDestinations(routes: Routes, allowed: readonly string[]): Destination[] {
  return DESTINATION_IDS.flatMap((id) => {
    const href = routes[id];
    return href && allowed.includes(id) ? [{ id, href, ...LOOKS[id] }] : [];
  });
}

/** Whether a path is inside a destination: `/censo/0193…` is in `/censo`, `/censos` is not. */
export const isInside = (path: string, href: string) => path === href || path.startsWith(`${href}/`);
