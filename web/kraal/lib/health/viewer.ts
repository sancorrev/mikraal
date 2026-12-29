import type { Resource } from "../resource";
import { openAreas } from "../requests/areas";
import type { Role, Summary } from "../workspace/types";

/**
 * Whether opening somebody's health record can be offered. The contract does not say it of each member, and trying it
 * would write down a refused attempt, so it is put together from what the server does say: that this person reviews
 * health, and which sections they coordinate. Both have to agree. It only decides what is offered: the server decides
 * again when it is opened.
 */
export type HealthOffer = "offered" | "not-offered" | "unknown";

const reaches = ({ role, section }: Role, sectionId: string | undefined) =>
  role === "group_coordinator" || (role === "section_coordinator" && section !== undefined && section.id === sectionId);

export function healthOffer(summary: Resource<Summary>, roles: readonly Role[], sectionId: string | undefined): HealthOffer {
  if (!roles.some((role) => reaches(role, sectionId))) return "not-offered";
  if (summary.status !== "ready") return "unknown";
  return openAreas(summary.data).some(({ key }) => key === "health") ? "offered" : "not-offered";
}
