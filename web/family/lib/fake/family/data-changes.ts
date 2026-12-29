import type { DataChange, DataChanges, DataField, MemberData } from "../../data-changes/types";
import { Problem } from "../server";
import { childWith, holderOf, myName, worldOf } from "./state";
import type { FakeChild, World } from "./worlds";

/** The fake data changes of package 08. */
const FIELDS: DataField[] = ["name", "surnames", "birthDate", "address", "phone", "school"];
const CLEARABLE: DataField[] = ["address", "phone", "school"];

export const openChangeOf = (w: World, person: FakeChild) => w.dataChanges[person.id]?.find((c) => c.status === "submitted");
const pick = (from: MemberData, fields: readonly DataField[]): MemberData => Object.fromEntries(fields.filter((f) => from[f] !== undefined).map((f) => [f, from[f]]));

/** listChildDataChanges and listMyDataChanges */
export function dataChanges(sessionId: string | undefined, memberId?: string): DataChanges {
  const w = worldOf(sessionId);
  const person = memberId === undefined ? holderOf(w) : childWith(w, memberId, "view", "documents");
  const requests = (w.dataChanges[person.id] ?? []).filter((c) => c.status !== "withdrawn").reverse();
  return { changeRequests: requests.sort((a, b) => Number(b.status === "submitted") - Number(a.status === "submitted")), current: pick(person, FIELDS), schoolAsked: true };
}

/** submitChildDataChange and submitMyDataChange: another one takes the place of the open one. */
export function sendDataChange(sessionId: string | undefined, body: Record<string, unknown>, memberId?: string): DataChange {
  const w = worldOf(sessionId);
  const person = memberId === undefined ? holderOf(w) : childWith(w, memberId, "documents");
  const { id, fields, before, value } = body as { id?: string; fields?: DataField[]; before?: MemberData; value?: MemberData };
  if (!id || !before || !value || !fields?.length || new Set(fields).size !== fields.length) throw new Problem(400, "invalid-request");
  if (!fields.every((f) => isValid(f, value) && JSON.stringify(value[f]) !== JSON.stringify(before[f]))) throw new Problem(400, "invalid-request");
  const all = (w.dataChanges[person.id] ??= []);
  const again = all.find((c) => c.id === id);
  if (again) return again;
  for (const c of all) if (c.status === "submitted") c.status = "withdrawn";
  const change: DataChange = {
    id, status: "submitted", fields, before: pick(before, fields), value: pick(value, fields), decisions: [], submittedAt: new Date().toISOString(),
    submittedBy: { name: myName(sessionId).name, isMe: true },
  };
  all.push(change);
  return change;
}

function isValid(field: DataField, value: MemberData): boolean {
  if (!FIELDS.includes(field)) return false;
  if (value[field] === undefined) return CLEARABLE.includes(field);
  if (field === "address") return Boolean(value.address!.line && /^[0-9]{5}$/.test(value.address!.postalCode) && value.address!.municipality);
  if (field === "phone") return /^[+0-9 ()-]{3,40}$/.test(value.phone!);
  return value[field]!.trim() !== "";
}
