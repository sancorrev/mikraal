import { ME } from "../me/types";
import type { LegalDocument, RightsMember } from "./types";

/** Where one's data and privacy are. Only opaque ids in the address, never a name. */
export const PRIVACY = "/familia/privacidad";
export const COPY = `${PRIVACY}/copia`;
export const RETENTION = `${PRIVACY}/cuanto-tiempo`;
export const LEAVE = `${PRIVACY}/baja`;
export const DELETE = `${PRIVACY}/eliminar`;
export const CONFIRM_DELETE = `${DELETE}/confirmar`;
/** Outside: there is no session any more. */
export const DELETED = "/cuenta-eliminada";

export const leavePlace = (p: Pick<RightsMember, "id" | "isMe">) => `${LEAVE}/${p.isMe ? ME : encodeURIComponent(p.id)}`;
export const requestPlace = (id: string) => `${PRIVACY}/peticion/${encodeURIComponent(id)}`;

/** What is chosen first whose it is: the screens there already are. */
export const CHOICES = { dato: "data", autorizado: "consents", salud: "health" } as const;
export type Choice = keyof typeof CHOICES;
export const isChoice = (v: string): v is Choice => Object.hasOwn(CHOICES, v);
export const choicePlace = (choice: Choice) => `${PRIVACY}/de-quien/${choice}`;
export const chosenPlace: Record<Choice, (place: string) => string> = {
  dato: (place) => `/familia/${place}/datos/cambiar`,
  autorizado: (place) => `/familia/${place}/documentos`,
  salud: (place) => `/familia/${place}/salud/quien-la-ve`,
};

const TEXTS = { "aviso-legal": "notice", privacidad: "privacy", cookies: "cookies" } as const satisfies Record<string, LegalDocument>;
export type LegalPlace = keyof typeof TEXTS;
export const legalPlace = (which: LegalPlace) => `${PRIVACY}/textos/${which}`;
export const legalOf = (which: string): LegalDocument | undefined => (Object.hasOwn(TEXTS, which) ? TEXTS[which as LegalPlace] : undefined);
