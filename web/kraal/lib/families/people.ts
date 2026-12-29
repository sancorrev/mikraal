import type { AppState, MemberRecord, RosterMember } from "../roster/types";

/** Somebody who can have an account: a guardian, or an adult member with a record of their own. */
export interface AppPerson {
  id: string;
  name: string;
  surnames: string;
  appState: AppState;
  /** Whose record they see: their children and, if they are an adult member, themselves. */
  members: readonly RosterMember[];
  /** Only adult members: whether they have confirmed who can act for them. */
  confirmed?: boolean;
}

/** Everybody who can have an account, once each, from what the roster already says: no request for each person. */
export function peopleOf(roster: readonly RosterMember[]): AppPerson[] {
  const people = new Map<string, AppPerson>();
  const add = ({ members, ...person }: AppPerson) => {
    const known = people.get(person.id);
    people.set(person.id, { ...known, ...person, members: [...(known?.members ?? []), ...members] });
  };
  for (const member of roster) {
    const { id, name, surnames, holder, guardians } = member;
    if (holder) add({ id, name, surnames, ...holder, members: [member] });
    for (const { personId, ...guardian } of guardians) add({ id: personId, ...guardian, members: [member] });
  }
  return [...people.values()].sort((a, b) => `${a.surnames} ${a.name}`.localeCompare(`${b.surnames} ${b.name}`, "es"));
}

/** The same people, from one record. */
export const peopleOfRecord = ({ id, name, surnames, holder, guardians }: MemberRecord): Pick<AppPerson, "id" | "name" | "surnames" | "appState">[] => [
  ...(holder ? [{ id, name, surnames, appState: holder.appState }] : []),
  ...guardians.map(({ personId, ...guardian }) => ({ id: personId, name: guardian.name, surnames: guardian.surnames, appState: guardian.appState })),
];
