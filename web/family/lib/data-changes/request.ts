import type { DataChange, DataChanges, DataField, MemberData, NewDataChange } from "./types";

/** Every field, in the order of the screen. */
export const FIELDS: readonly DataField[] = ["name", "surnames", "birthDate", "address", "phone", "school"];

/** As in the contract. */
export const MAX = { name: 100, surnames: 100, phone: 40, school: 150, line: 200, municipality: 100, province: 100, postalCode: 5 } as const;

const PHONE = /^[+0-9 ()-]{3,40}$/;
const POSTAL_CODE = /^[0-9]{5}$/;

export const openRequest = (d: DataChanges): DataChange | undefined => d.changeRequests.find((r) => r.status === "submitted");
/** The last one the group answered. */
export const lastResolved = (d: DataChanges): DataChange | undefined =>
  d.changeRequests.filter((r) => r.resolvedAt).sort((a, b) => b.resolvedAt!.localeCompare(a.resolvedAt!))[0];

const addressText = (a: MemberData["address"]) => a && [a.line, a.postalCode, a.municipality, a.province ?? ""].join("\n");
/** What a field says, to compare it. */
const textOf = (d: MemberData, field: DataField) => (field === "address" ? addressText(d.address) : d[field]) ?? "";
export const sameValue = (field: DataField, a: MemberData, b: MemberData) => textOf(a, field) === textOf(b, field);

/** `data` with the field as in `from`, also when that is nothing. */
function withField(data: MemberData, field: DataField, from: MemberData): MemberData {
  const { [field]: _, ...rest } = data;
  return from[field] === undefined ? rest : { ...rest, [field]: from[field] };
}
const only = (fields: readonly DataField[], from: MemberData) => fields.reduce<MemberData>((all, f) => withField(all, f, from), {});

const trimmed = (text: string | undefined) => (text ?? "").trim();

/** What was written, as it is sent: without spaces at the ends, and nothing instead of an empty text. */
export function clean(data: MemberData): MemberData {
  const texts = (["name", "surnames", "birthDate", "phone", "school"] as const).flatMap((f) => {
    const text = trimmed(data[f]);
    return text ? [[f, text] as const] : [];
  });
  return { ...Object.fromEntries(texts), ...(data.address ? { address: cleanAddress(data.address) } : {}) };
}
export function cleanAddress({ line, postalCode, municipality, province }: NonNullable<MemberData["address"]>) {
  const where = trimmed(province);
  return { line: trimmed(line), postalCode: trimmed(postalCode), municipality: trimmed(municipality), ...(where ? { province: where } : {}) };
}

/** The data the family has in front: what the record says and, over it, what is still under review. */
export function inFront(changes: DataChanges): MemberData {
  const open = openRequest(changes);
  return (open?.fields ?? []).reduce((data, f) => withField(data, f, open!.value), changes.current ?? {});
}

/**
 * What to send so that the record ends as `written`. A new request takes the place of the open one, so what was still
 * under review goes again. A field that ends as the record already is, is not a change.
 */
export function requestOf(changes: DataChanges, written: MemberData): Omit<NewDataChange, "id"> | undefined {
  const current = changes.current ?? {};
  const value = clean(written);
  const fields = FIELDS.filter((f) => (f !== "school" || changes.schoolAsked) && !sameValue(f, current, value));
  return fields.length > 0 ? { fields, before: only(fields, current), value: only(fields, value) } : undefined;
}

/** Whether what is written says something the group does not have yet, neither in the record nor under review. */
export const saysMore = (changes: DataChanges, written: MemberData) => FIELDS.some((f) => !sameValue(f, inFront(changes), clean(written)));

/** Between what somebody was writing over `then` and what there is `now`: theirs over the new, and what both changed. */
export function rebased(written: MemberData, then: DataChanges, now: DataChanges) {
  const [before, after] = [inFront(then), inFront(now)];
  const mine = FIELDS.filter((f) => !sameValue(f, before, clean(written)));
  const theirs = FIELDS.filter((f) => !sameValue(f, before, after));
  return { written: mine.reduce((data, f) => withField(data, f, written), after), both: mine.filter((f) => theirs.includes(f)) };
}

/** What tells that somebody else asked for something or the group answered meanwhile. */
export const stampOf = (d: DataChanges) => JSON.stringify([openRequest(d)?.id ?? null, lastResolved(d)?.id ?? null, FIELDS.map((f) => textOf(d.current ?? {}, f))]);

export type Wrong = Partial<Record<DataField, true>>;
/** What the server would refuse, only to help whoever writes. */
export function wrongIn(written: MemberData, today = new Date()): Wrong {
  const data = clean(written);
  const day = today.toISOString().slice(0, 10);
  const oldest = `${Number(day.slice(0, 4)) - 100}${day.slice(4)}`;
  return {
    ...(data.name ? {} : { name: true }),
    ...(data.surnames ? {} : { surnames: true }),
    ...(data.birthDate && data.birthDate <= day && data.birthDate > oldest ? {} : { birthDate: true }),
    ...(!data.phone || PHONE.test(data.phone) ? {} : { phone: true }),
  };
}
export const isPostalCode = (text: string) => POSTAL_CODE.test(text.trim());
