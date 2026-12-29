import type { GroupPublicProfile } from "../groups/types";

/** Invented groups. Names and towns are examples; none is a real group. */
const SECTIONS: GroupPublicProfile["sections"] = [
  { type: "squirrels", name: "Ardillas", minAge: 4, maxAge: 5 },
  { type: "beavers", name: "Castores", minAge: 6, maxAge: 7 },
  { type: "cubs", name: "Manada", minAge: 8, maxAge: 11 },
  { type: "troop", name: "Tropa", minAge: 12, maxAge: 14 },
  { type: "ventures", name: "Esculta", minAge: 15, maxAge: 16 },
  { type: "rovers", name: "Clan", minAge: 17, maxAge: 21 },
];

export const FAKE_GROUPS: (GroupPublicProfile & { searchable: boolean; linkCode?: string })[] = [
  { id: "0193f1a0-0000-7000-8000-000000000214", name: "Grupo Scout Brezo 214", town: "Madrid", enrollmentOpen: true, roundName: "2026–27", sections: SECTIONS, searchable: true },
  { id: "0193f1a0-0000-7000-8000-000000000061", name: "Grupo Scout Brezo Alto 61", town: "Segovia", enrollmentOpen: false, sections: SECTIONS.slice(1, 5), searchable: true },
  { id: "0193f1a0-0000-7000-8000-000000000008", name: "Grupo Scout Teide 8", town: "Santa Cruz de Tenerife", enrollmentOpen: true, roundName: "2026–27", sections: SECTIONS.slice(1), searchable: true },
  { id: "0193f1a0-0000-7000-8000-000000000012", name: "Agrupament Escolta Pins 12", town: "Sabadell", enrollmentOpen: true, roundName: "2026–27", sections: SECTIONS.slice(1, 5), searchable: true },
  { id: "0193f1a0-0000-7000-8000-000000000033", name: "Grupo Scout Águilas 33", town: "Ávila", enrollmentOpen: true, roundName: "2026–27", sections: SECTIONS.slice(2), searchable: true },
  // Only through its link: it never appears in a search.
  { id: "0193f1a0-0000-7000-8000-000000000099", name: "Grupo Scout Retama 99", town: "Madrid", enrollmentOpen: true, roundName: "2026–27", sections: SECTIONS, searchable: false, linkCode: "Retama_enlace-Inventado" },
];

const fold = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

const visible = ({ searchable: _, linkCode: __, ...group }: (typeof FAKE_GROUPS)[number]): GroupPublicProfile => group;

export function searchGroups(text: string) {
  const q = fold(text);
  return FAKE_GROUPS.filter((g) => g.searchable && (fold(g.name).includes(q) || fold(g.town).includes(q))).map(visible);
}

export function groupProfile(id: string) {
  const group = FAKE_GROUPS.find((g) => g.id === id && g.searchable);
  return group ? visible(group) : undefined;
}

/** openGroupLink */
export function groupOfLink(code: string) {
  const group = FAKE_GROUPS.find((g) => g.linkCode === code);
  return group ? visible(group) : undefined;
}
