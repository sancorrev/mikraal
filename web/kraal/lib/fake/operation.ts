import type { Schemas } from "../api/client";
import type { PersonaId, Scenario } from "./simulation";
import type { World } from "./world";

/** What every operation of the fake server is made of. Each area has its own file, and `server.ts` gathers them. */

export interface FakeRequest {
  persona: PersonaId;
  scenario: Scenario;
  world: World;
  /** The `{id}` of the path. */
  id: string;
  /** The second one, in the paths that have two. */
  subId: string;
  query: URLSearchParams;
  body: unknown;
  origin: string;
}

/** What an operation answers with. `scenario` changes how the server goes on from here: a session opens or closes. */
export type FakeAnswer = { status?: number; body?: unknown; bytes?: Uint8Array<ArrayBuffer>; type?: string; scenario?: Scenario };

export class FakeProblem extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly details: Readonly<Record<string, unknown>> = {},
  ) {
    super(code);
  }
}

export type Operation = (request: FakeRequest) => FakeAnswer;
export const ok = <T>(body: T): FakeAnswer => ({ body });
export const now = () => new Date().toISOString();
/** By method and path, with `{id}` where it has one. */
export type Operations = Readonly<Record<string, Operation>>;

/** What a position reaches: nothing, some sections or the whole group. */
export type Sections = "all" | readonly string[] | undefined;
export const isReached = (reach: Sections, section: Schemas["SectionSummary"] | undefined) =>
  reach === "all" || (section !== undefined && (reach?.includes(section.id) ?? false));

/** Two people deciding at once: only the first counts. In `overtaken`, somebody else has just done it. */
export const ALREADY_RESOLVED = "change-request-already-resolved";
