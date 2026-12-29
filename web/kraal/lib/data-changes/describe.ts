import type { Translate } from "../i18n";
import type { Address, DataField, MemberData } from "./types";

export const fieldName = (t: Translate, field: DataField) => t(`data.${field}`);

/** «Paseo de los Tilos 8, 28045 Madrid». */
export const addressText = ({ line, postalCode, municipality, province }: Address) =>
  `${line}, ${postalCode} ${municipality}${province ? ` (${province})` : ""}`;

/** A value as it is read. Nothing if there is none. */
export function fieldText(data: MemberData, field: DataField, day: (date: string) => string): string | undefined {
  if (field === "address") return data.address && addressText(data.address);
  if (field === "birthDate") return data.birthDate && day(data.birthDate);
  return data[field];
}
