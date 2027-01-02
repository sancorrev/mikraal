import type { Schemas } from "../api/client";
import { fakeActivities, type FakeActivity } from "./activities";
import { fakeCommunication, type FakeCommunication } from "./communication";
import { fakeDataChanges, type FakeDataChange } from "./data-changes";
import { fakeDocumentTypes, type FakeDocumentType } from "./document-types";
import { fakeReviews } from "./documents";
import { fakeEnrollments, fakeOccupancy } from "./enrollments";
import { fakeLinkRequests, type FakeLinkRequest } from "./families";
import { fakeMailbox, type FakeMailbox } from "./group-email";
import { fakeHealthChanges, fakeHealthRecords, type FakeHealthChange, type FakeHealthRecord } from "./health";
import { fakeMemberDocuments, type FakeMemberDocument } from "./member-documents";
import { fakeMembers, type FakeMember } from "./members";
import { withOrders } from "./orders";
import { fakeTreasury, type FakeTreasury } from "./payments";
import { fakePeriods, type FakePeriod } from "./periods";
import { FAKE_GROUP } from "./people";
import { fakeRights, type FakeRights } from "./rights";
import { fakeRounds, type FakeRound } from "./rounds";
import { fakeSettings, type FakeSettings } from "./settings";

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
  linkRequests: FakeLinkRequest[];
  activities: FakeActivity[];
  settings: FakeSettings;
  treasury: FakeTreasury;
  rights: FakeRights;
  communication: FakeCommunication;
  mailbox: FakeMailbox;
  rounds: FakeRound[];
  /** In `overtaken`, whether a colleague has already changed it. */
  wasOvertaken?: boolean;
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
    linkRequests: fakeLinkRequests(),
    activities: fakeActivities(),
    settings: fakeSettings(),
    treasury: withOrders(fakeTreasury()),
    rights: fakeRights(fakeMembers()),
    communication: fakeCommunication(),
    mailbox: fakeMailbox(),
    rounds: fakeRounds(),
    activeGroupId: FAKE_GROUP.id,
  };
  // The oldest one goes: this is a server for trying things, and it never stops being asked for new ones by the tests.
  if (worlds.size >= MOST) worlds.delete(worlds.keys().next().value!);
  worlds.set(id, world);
  return world;
}
