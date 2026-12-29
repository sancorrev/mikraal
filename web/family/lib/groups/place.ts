/** Which group is being looked at: by its public id, or by the link or QR it gave, which also opens one that is not in the search. */
export type GroupRef = { groupId: string } | { linkCode: string };

/** Its page (07). */
export const groupPlace = (ref: GroupRef) =>
  "linkCode" in ref ? `/enlaces/${encodeURIComponent(ref.linkCode)}` : `/grupos/${encodeURIComponent(ref.groupId)}`;

/** «Pedir plaza»: the group, and the link it was reached with, which the application needs if the group is not in the search. */
export const applyPlace = (groupId: string, ref: GroupRef) =>
  `/solicitud/nueva?${new URLSearchParams({ grupo: groupId, ...("linkCode" in ref ? { enlace: ref.linkCode } : {}) })}`;

/** The one in the address of «Pedir plaza». */
export function refOf(query: URLSearchParams): GroupRef | undefined {
  const linkCode = query.get("enlace");
  const groupId = query.get("grupo");
  return linkCode ? { linkCode } : groupId ? { groupId } : undefined;
}
