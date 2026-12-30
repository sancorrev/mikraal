// Invented payments for the proposal of package 13. Design reference, not code to port.
import type { Status } from "@/components/StatusChip";

export const euros = (cents: number) =>
  new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", useGrouping: "always", minimumFractionDigits: cents % 100 === 0 ? 0 : 2 } as unknown as Intl.NumberFormatOptions).format(cents / 100);

export type State = "pending" | "overdue" | "in-review" | "rejected" | "paid" | "refund" | "cancelled";
export interface Payment {
  id: string;
  name: string;
  section: string;
  title: string;
  part?: string;
  cents: number;
  due: string;
  state: State;
  reference: string;
}
const p = (id: string, name: string, section: string, title: string, part: string | undefined, cents: number, due: string, state: State, reference: string): Payment => ({ id, name, section, title, part, cents, due, state, reference });
export const PAYMENTS: readonly Payment[] = [
  p("1", "Nora Molina", "Tropa", "Cuota de ronda", "1 de 3", 5400, "15 nov", "in-review", "CUT26-LHC-7QD"),
  p("2", "Hugo Marín", "Tropa", "Cuota de ronda", "1 de 3", 6000, "15 nov", "in-review", "CUT26-M4T-2PK"),
  p("3", "Vera Costa", "Manada", "Acampada de otoño", undefined, 1800, "10 nov", "in-review", "ACA26-9FX-R3B"),
  p("4", "Aitor Ruiz", "Tropa", "Fular de la sección", undefined, 900, "30 oct", "overdue", "FUL26-T7K-4WN"),
  p("5", "Lola Vidal", "Manada", "Matrícula", undefined, 2500, "15 oct", "overdue", "MAT26-C8Q-H5J"),
  p("6", "Unai Soto", "Tropa", "Salida al planetario", undefined, 1200, "24 oct", "refund", "SAL26-V6D-3XE"),
  p("7", "Alba Ferrer", "Manada", "Acampada de otoño", undefined, 1800, "10 nov", "rejected", "ACA26-K2M-8GT"),
  p("8", "Mario Molina", "Manada", "Cuota de ronda", "1 de 3", 5400, "15 nov", "pending", "CUT26-P9R-5ZC"),
  p("9", "Leo Navarro", "Tropa", "Cuota de ronda", "1 de 3", 6000, "15 nov", "pending", "CUT26-E3H-6YV"),
  p("10", "Irene Pardo", "Manada", "Cuota de ronda", "1 de 3", 6000, "15 nov", "pending", "CUT26-W5N-9KA"),
  p("11", "Marc Oliva", "Tropa", "Cuota de ronda", "1 de 3", 4800, "15 nov", "pending", "CUT26-D7B-2MS"),
  p("12", "Sara Benet", "Manada", "Matrícula", undefined, 2500, "15 oct", "paid", "MAT26-X4G-7LP"),
  p("13", "Julia Roca", "Manada", "Matrícula", undefined, 2500, "15 oct", "paid", "MAT26-R8U-4DF"),
  p("14", "Bruno Sáez", "Tropa", "Cuota de ronda", "1 de 3", 6000, "15 nov", "pending", "CUT26-Y6J-3QH"),
];
export const STATES: Readonly<Record<State, Status>> = {
  "in-review": { kind: "action", label: "Por revisar" },
  overdue: { kind: "action", label: "Fuera de plazo" },
  refund: { kind: "action", label: "Por devolver" },
  pending: { kind: "neutral", label: "Pendiente" },
  rejected: { kind: "neutral", label: "Falta justificante" },
  paid: { kind: "done", label: "Pagado" },
  cancelled: { kind: "note", label: "Anulado" },
};
export const FEES = [
  { id: "1", title: "Cuota de ronda", cents: 18000, whom: "Todas las secciones", parts: "3 plazos", members: 52, asked: 882000, paid: 264600, discount: true, active: true },
  { id: "2", title: "Matrícula", cents: 2500, whom: "Todas las secciones", parts: "Un pago", members: 52, asked: 130000, paid: 125000, discount: false, active: true },
  { id: "3", title: "Fular de la sección", cents: 900, whom: "Manada y Tropa", parts: "Un pago", members: 14, asked: 12600, paid: 11700, discount: false, active: false },
] as const;
export type Fee = (typeof FEES)[number];
export const IBAN = "ES91 2100 0418 4502 0005 1332";
export const HOLDER = "Grupo Scout Brezo 214";

/** The cents left over go in the first parts, as the server does. */
export function split(cents: number, parts: number): number[] {
  const each = Math.floor(cents / parts);
  return Array.from({ length: parts }, (_, i) => each + (i < cents - each * parts ? 1 : 0));
}
