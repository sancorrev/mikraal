import { PROOFS } from "../payments/routes";
import type { Resource } from "../resource";
import { roundHref } from "../rounds/routes";
import type { Summary } from "../workspace/types";

/** The parts of «Solicitudes» that have a screen, by their key in the summary and in the order they are attended. */
export const REQUEST_AREAS = {
  enrollments: "/solicitudes/inscripciones",
  waitlist: "/solicitudes/lista-de-espera",
  documents: "/solicitudes/documentos",
  health: "/solicitudes/salud",
  "data-changes": "/solicitudes/datos",
  "link-requests": "/solicitudes/vinculos",
  "rights-requests": "/solicitudes/bajas",
} as const;
export type RequestArea = keyof typeof REQUEST_AREAS;

export const isRequestArea = (key: string): key is RequestArea => Object.hasOwn(REQUEST_AREAS, key);

/** Where what waits in an area is attended: also what is not a request, like the proofs of the payments or who does not go on. */
export function attendedAt({ key, inbox }: Pick<Summary["areas"][number], "key" | "inbox">): string | undefined {
  if (isRequestArea(key)) return REQUEST_AREAS[key];
  if (key === "payments") return PROOFS;
  const { roundId } = inbox.filter;
  return key === "renewal-not-continuing" && roundId ? roundHref(roundId) : undefined;
}

export interface OpenArea {
  key: RequestArea;
  href: string;
  /** Missing when the server could not count them. */
  count?: number;
  /** When the one that has waited longest was sent. */
  oldestSince?: string;
}

/** The ones this person decides, as the server says: also those it could not count, which are not «nothing». */
export function openAreas({ areas, unavailable }: Summary): OpenArea[] {
  return (Object.keys(REQUEST_AREAS) as RequestArea[]).flatMap((key) => {
    const area = areas.find((one) => one.key === key);
    if (!area && !unavailable.includes(key)) return [];
    return [{ key, href: REQUEST_AREAS[key], count: area?.count, oldestSince: area?.oldestSince ?? undefined }];
  });
}

/** How many wait in the areas with a screen. Unknown until the server has answered. */
export const waitingRequests = (summary: Resource<Summary>): number | undefined =>
  summary.status === "ready" ? openAreas(summary.data).reduce((sum, { count = 0 }) => sum + count, 0) : undefined;

/** When the one that has waited longest of all was sent, if there is any. */
export const oldestWaiting = (areas: readonly OpenArea[]): string | undefined =>
  areas
    .flatMap(({ oldestSince }) => oldestSince ?? [])
    .sort((a, b) => Date.parse(a) - Date.parse(b))
    .at(0);
