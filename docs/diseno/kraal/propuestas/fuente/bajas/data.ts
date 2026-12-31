import type { Status } from "../StatusChip";
/** Invented. */
export interface Ask { id: string; name: string; full: string; section?: string; erases: boolean; out?: boolean; by: string; sent: string; until: string; left?: string; late?: boolean; state?: Status; other?: string; steps?: readonly [string, string][]; answer?: string }
export const OPEN: readonly Ask[] = [
  { id: "1", name: "Iker", full: "Iker Prieto", section: "Tropa", erases: false, by: "Beatriz Ramos", sent: "sáb 3 oct", until: "3 nov", late: true },
  { id: "2", name: "Lucía", full: "Lucía Herrero", section: "Tropa", erases: true, by: "Ana Campos", sent: "vie 9 oct", until: "9 nov", left: "Quedan 4 días", other: "Javier Herrero" },
  { id: "3", name: "Bruno", full: "Bruno Lara", erases: true, out: true, by: "Elisa Lara", sent: "lun 2 nov", until: "2 dic" },
];
export const CLOSED: readonly Ask[] = [
  { id: "4", name: "Leo", full: "Leo Castillo", section: "Manada", erases: true, by: "Paula Mena", sent: "lun 26 oct", until: "26 nov", state: { kind: "neutral", label: "Aceptada" }, answer: "Su último día es el dom 15 nov. Los datos se empiezan a borrar el lun 16.", steps: [["Aceptada por Pablo Marín", "mié 4 nov, 19:10"]] },
  { id: "5", name: "Unai", full: "Unai Soto", section: "Tropa", erases: false, by: "Leire Soto", sent: "jue 1 oct", until: "1 nov", state: { kind: "done", label: "Terminada" }, answer: "Su último día fue el sáb 31 oct.", steps: [["Terminada", "dom 1 nov, 0:00"], ["Aceptada por Marta Gil", "lun 5 oct, 20:42"]] },
  { id: "6", name: "Vega", full: "Vega Montes", section: "Colonia", erases: false, by: "Rosa Rey", sent: "mar 15 sep", until: "15 oct", state: { kind: "note", label: "Rechazada" }, answer: "«Lo hemos hablado: Vega se queda hasta Navidad.»", steps: [["Rechazada por Pablo Marín", "vie 18 sep, 18:03"]] },
];
export const titleOf = ({ erases, out, full }: Ask) => (out ? `Borrar los datos de ${full}` : erases ? `Baja y borrado de datos de ${full}` : `Baja de ${full}`);
export const shortKind = ({ erases, out }: Ask) => (out ? "Borrar los datos" : erases ? "Baja y borrado" : "Baja");
