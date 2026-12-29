import type { DataField, FieldDecision } from "./types";

/** Limit of the contract for the reason of a field. */
export const REASON_LENGTH = 500;

export const approveAll = (fields: readonly DataField[]): FieldDecision[] => fields.map((field) => ({ field, decision: "approve" }));

/** The same reason in every field: the family reads it next to each one. */
export const rejectAll = (fields: readonly DataField[], reason: string): FieldDecision[] =>
  fields.map((field) => ({ field, decision: "reject", reason }));

/** The fields that are not approved, with what is written of why. The others are. */
export type Rejections = Readonly<Partial<Record<DataField, string>>>;

export const isRejected = (rejections: Rejections, field: DataField) => rejections[field] !== undefined;

export function withDecision(rejections: Rejections, field: DataField, isApproved: boolean): Rejections {
  const { [field]: reason = "", ...others } = rejections;
  return isApproved ? others : { ...others, [field]: reason };
}

export type PartGap = { kind: "all-approved" } | { kind: "none-approved" } | { kind: "no-reason"; field: DataField };

/** What is missing to approve a part. All or nothing are other answers, with their own button. */
export function partGap(fields: readonly DataField[], rejections: Rejections): PartGap | undefined {
  const rejected = fields.filter((field) => isRejected(rejections, field));
  if (rejected.length === 0) return { kind: "all-approved" };
  if (rejected.length === fields.length) return { kind: "none-approved" };
  const field = rejected.find((one) => !rejections[one]?.trim());
  return field && { kind: "no-reason", field };
}

export const partOf = (fields: readonly DataField[], rejections: Rejections): FieldDecision[] =>
  fields.map((field) => {
    const reason = rejections[field];
    return reason === undefined ? { field, decision: "approve" } : { field, decision: "reject", reason: reason.trim() };
  });
