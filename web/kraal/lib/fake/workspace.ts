import type { WorkspaceSource } from "../workspace/types";
import { FAKE_GROUP, FAKE_PEOPLE } from "./people";
import { parsePersona, PERSONA_COOKIE, readCookie } from "./simulation";

/** Fills in what the contract does not say yet (S200): the round, the role and the destinations. */
export function withFakeGaps(source: WorkspaceSource): WorkspaceSource {
  return {
    ...source,
    async workspace(signal) {
      const known = await source.workspace(signal);
      const { role, destinations } = FAKE_PEOPLE[parsePersona(readCookie(document.cookie, PERSONA_COOKIE))];
      return {
        group: { ...known.group, round: FAKE_GROUP.round },
        person: { ...known.person, role },
        destinations,
      };
    },
  };
}
