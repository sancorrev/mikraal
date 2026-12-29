import type { RenewalStepName } from "./types";

/** The addresses of 32. They only say which step, never what was answered. */
export const RENEWAL = "/renovar";
export const STEP_PLACE: Record<RenewalStepName | "summary", string> = {
  decision: `${RENEWAL}/quien`,
  data: `${RENEWAL}/datos`,
  health: `${RENEWAL}/salud`,
  documents: `${RENEWAL}/documentos`,
  consents: `${RENEWAL}/firmas`,
  summary: `${RENEWAL}/resumen`,
};
/** The address of a screen that changes something (18, 28 and 30), opened from a step. */
export const fromRenewal = (href: string, step: "datos" | "salud" | "documentos") => `${href}?renovacion=${step}`;
