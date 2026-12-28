import type { Schemas } from "../api/client";
import { fakeReviews } from "./documents";
import { fakeEnrollments, fakeOccupancy } from "./enrollments";
import { FAKE_GROUP } from "./people";

/** What the fake server remembers of one browser: what has been decided in it, and nothing of any other. */
export interface World {
  enrollments: Schemas["KraalEnrollment"][];
  occupancy: Schemas["SectionOccupancy"][];
  reviews: Schemas["ChangeRequestReview"][];
  activeGroupId?: string;
  returnTo?: string;
}

const MOST = 200;
const worlds = new Map<string, World>();

export function worldOf(id: string): World {
  const known = worlds.get(id);
  if (known) return known;
  const world: World = {
    enrollments: fakeEnrollments(),
    occupancy: fakeOccupancy(),
    reviews: fakeReviews(),
    activeGroupId: FAKE_GROUP.id,
  };
  // The oldest one goes: this is a server for trying things, and it never stops being asked for new ones by the tests.
  if (worlds.size >= MOST) worlds.delete(worlds.keys().next().value!);
  worlds.set(id, world);
  return world;
}
