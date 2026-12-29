import type { Schemas } from "../api/client";
import { fakeDataChanges, type FakeDataChange } from "./data-changes";
import { fakeDocumentTypes, type FakeDocumentType } from "./document-types";
import { fakeReviews } from "./documents";
import { fakeEnrollments, fakeOccupancy } from "./enrollments";
import { fakeHealthChanges, fakeHealthRecords, type FakeHealthChange, type FakeHealthRecord } from "./health";
import { fakeMemberDocuments, type FakeMemberDocument } from "./member-documents";
import { fakeMembers, type FakeMember } from "./members";
import { fakePeriods, type FakePeriod } from "./periods";
import { FAKE_GROUP } from "./people";

/** What the fake server remembers of one browser: what has been decided in it, and nothing of any other. */
export interface World {
  enrollments: Schemas["KraalEnrollment"][];
  occupancy: Schemas["SectionOccupancy"][];
  reviews: Schemas["ChangeRequestReview"][];
  documentTypes: FakeDocumentType[];
  members: FakeMember[];
  memberDocuments: FakeMemberDocument[];
  dataChanges: FakeDataChange[];
  healthRecords: FakeHealthRecord[];
  healthChanges: FakeHealthChange[];
  periods: FakePeriod[];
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
    documentTypes: fakeDocumentTypes(),
    members: fakeMembers(),
    memberDocuments: fakeMemberDocuments(),
    dataChanges: fakeDataChanges(),
    healthRecords: fakeHealthRecords(),
    healthChanges: fakeHealthChanges(),
    periods: fakePeriods(),
    activeGroupId: FAKE_GROUP.id,
  };
  // The oldest one goes: this is a server for trying things, and it never stops being asked for new ones by the tests.
  if (worlds.size >= MOST) worlds.delete(worlds.keys().next().value!);
  worlds.set(id, world);
  return world;
}
