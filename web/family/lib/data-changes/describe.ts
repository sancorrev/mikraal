import type { Locale, MessageKey } from "@mikraal/common/i18n";
import { longDay } from "../dates";
import type { DataChange, DataField, MemberData } from "./types";

type T = (key: MessageKey) => string;

export const FIELD_TITLE: Record<DataField, MessageKey> = {
  name: "data.name",
  surnames: "data.surnames",
  birthDate: "child.birth",
  address: "child.address",
  phone: "child.phone",
  school: "child.school",
};
export const FIX: Record<DataField, MessageKey> = {
  name: "data.fix.name",
  surnames: "data.fix.surnames",
  birthDate: "data.fix.birthDate",
  address: "data.fix.address",
  phone: "data.fix.phone",
  school: "data.fix.school",
};

/** What the group answered, or that it has not. */
export const ANSWER: Record<DataChange["status"], MessageKey> = {
  submitted: "health.sentChange",
  approved: "data.approved",
  adjusted: "data.partly",
  rejected: "data.rejected",
  withdrawn: "health.sentChange",
};

/** «Calle Inventada 1, 2.º B» and, below, «28801 Alcalá de Henares». */
export const addressLines = (a: NonNullable<MemberData["address"]>) => `${a.line}\n${a.postalCode} ${a.municipality}${a.province ? `, ${a.province}` : ""}`;

/** What a field says, or nothing if it is empty. */
export function valueOf(locale: Locale, field: DataField, data: MemberData): string | undefined {
  if (field === "address") return data.address && addressLines(data.address);
  if (field === "birthDate") return data.birthDate && longDay(locale, data.birthDate);
  // A phone never breaks over two lines.
  return field === "phone" ? data.phone?.replaceAll(" ", "\u00a0") : data[field];
}
export const valueText = (t: T, locale: Locale, field: DataField, data: MemberData) => valueOf(locale, field, data) ?? t("data.nothing");
