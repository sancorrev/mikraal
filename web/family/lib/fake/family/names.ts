/**
 * Invented families to try the screens inside the app. Each account has one, in memory, and the actions change it. The
 * people and dates are those of docs/diseno/app/propuestas. Chosen at /simulador.
 */
export const FAMILIES = [
  "sin-grupo",
  "familia",
  "al-dia",
  "muchos-pendientes",
  "area-caida",
  "documentos-sin-cargar",
  "sin-permiso",
  "firmar-varios",
  "documento-al-dia",
  "caduca-pronto",
  "caducado",
  "caducado-en-revision",
  "invitacion",
  "invitacion-titular",
  "invitacion-otro-grupo",
  "varios-grupos",
  "titular",
  "titular-con-hijos",
] as const;
export type FamilyName = (typeof FAMILIES)[number];
export const isFamily = (v: unknown): v is FamilyName => (FAMILIES as readonly unknown[]).includes(v);
