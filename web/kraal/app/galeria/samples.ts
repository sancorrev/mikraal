import type { TrayItem } from "@/components/review/ReviewTray";
import type { ComparedField } from "@/components/review/ChangeComparison";
import type { Status } from "@/components/StatusChip";
import type { Routes } from "@/lib/navigation/destinations";

/** Invented data for the gallery. The names are those of the design's images; the sections, the group's (S45). */

export const SAMPLE_ROUTES: Routes = {
  applications: "/galeria/marco/solicitudes",
  roster: "/galeria/marco/censo",
  families: "/galeria/marco/familias",
  documents: "/galeria/marco/documentos",
  communication: "/galeria/marco/comunicacion",
  activities: "/galeria/marco/actividades",
  payments: "/galeria/marco/pagos",
  settings: "/galeria/marco/ajustes",
};

export interface SampleMember {
  id: string;
  name: string;
  age: string;
  section: "Castores" | "Manada" | "Tropa" | "Esculta" | "Clan";
  guardians: string;
  documents: Status;
  app: Status;
}

const upToDate: Status = { kind: "done", label: "4 de 4" };
const active = (label: string): Status => ({ kind: "done", label });

export const SAMPLE_MEMBERS: readonly SampleMember[] = [
  { id: "m1", name: "Lucía Herrero", age: "2014 · 12 años", section: "Tropa", guardians: "Ana Campos, Javier Herrero", documents: { kind: "action", label: "3 de 4", detail: "documento de identidad caducado" }, app: active("2 tutores activos") },
  { id: "m2", name: "Mario Herrero", age: "2017 · 9 años", section: "Manada", guardians: "Ana Campos, Javier Herrero", documents: upToDate, app: active("2 tutores activos") },
  { id: "m3", name: "Daniel Ortega", age: "2011 · 15 años", section: "Esculta", guardians: "Rosa Sanz", documents: { kind: "action", label: "2 de 4", detail: "falta la autorización anual" }, app: active("Activa") },
  { id: "m4", name: "Carmen Vega", age: "2019 · 7 años", section: "Castores", guardians: "Luis Vega, Marina Luque", documents: upToDate, app: active("2 tutores activos") },
  { id: "m5", name: "Iker Prieto", age: "2013 · 13 años", section: "Tropa", guardians: "Beatriz Ramos", documents: { kind: "neutral", label: "En revisión" }, app: active("Activa") },
  { id: "m6", name: "Sofía Navarro", age: "2008 · 18 años", section: "Clan", guardians: "Mayor de edad", documents: upToDate, app: active("Cuenta propia") },
  { id: "m7", name: "Leo Castillo", age: "2016 · 10 años", section: "Manada", guardians: "Paula Mena", documents: { kind: "action", label: "3 de 4", detail: "faltan los derechos de imagen" }, app: { kind: "neutral", label: "Invitación enviada" } },
  { id: "m8", name: "Alba Morales", age: "2012 · 14 años", section: "Tropa", guardians: "Jorge Morales, Elisa Rey", documents: upToDate, app: active("2 tutores activos") },
];

export interface SampleRequest extends TrayItem {
  sentBy: string;
  fields: readonly ComparedField[];
}

export const SAMPLE_REQUESTS: readonly SampleRequest[] = [
  {
    id: "r1",
    title: "Lucía Herrero",
    subtitle: "Tropa · Datos",
    when: "mié 28 oct",
    sentBy: "Ana Campos",
    fields: [
      { id: "address", label: "Domicilio", current: "Calle del Olmo 4, Segovia", proposed: "Avenida del Acueducto 21, Segovia" },
      { id: "phone", label: "Teléfono", current: "600 000 101", proposed: "600 000 101" },
      { id: "school", label: "Colegio", proposed: "CEIP Los Fresnos" },
    ],
  },
  {
    id: "r2",
    title: "Iker Prieto",
    subtitle: "Tropa · Datos",
    when: "vie 30 oct",
    sentBy: "Beatriz Ramos",
    fields: [
      { id: "surnames", label: "Apellidos", current: "Prieto Ramos", proposed: "Prieto Ramos-Vidal" },
      { id: "phone", label: "Teléfono", current: "600 000 105" },
    ],
  },
  {
    id: "r3",
    title: "Carmen Vega",
    subtitle: "Castores · Datos",
    when: "lun 2 nov",
    sentBy: "Marina Luque",
    fields: [{ id: "address", label: "Domicilio", current: "Plaza Mayor 2, Segovia", proposed: "Calle Real 15, 3.º B, Segovia" }],
  },
];
