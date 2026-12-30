/** Limits of the contract. */
const MOST = 90;

/** A whole number from 0 to 90, or nothing. */
export function percentWritten(written: string): number | undefined {
  const text = written.replace("%", "").trim();
  return /^\d{1,2}$/.test(text) && Number(text) <= MOST ? Number(text) : undefined;
}

export interface MissingInDiscount {
  field: "two" | "three";
  gap: "range" | "order";
}

/** Whoever has more siblings never pays more than whoever has fewer. */
export function discountGap({ two, three }: { two: string; three: string }): MissingInDiscount | undefined {
  const [forTwo, forThree] = [percentWritten(two), percentWritten(three)];
  if (forTwo === undefined) return { field: "two", gap: "range" };
  if (forThree === undefined) return { field: "three", gap: "range" };
  return forThree < forTwo ? { field: "three", gap: "order" } : undefined;
}
