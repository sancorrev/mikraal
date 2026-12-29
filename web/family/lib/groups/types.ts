/** As GroupPublicProfile and GroupsFound in contracts/generated/family.yaml. Only public data of the group. */
export type SectionType = "squirrels" | "beavers" | "cubs" | "troop" | "ventures" | "rovers";

export interface GroupPublicProfile {
  id: string;
  name: string;
  town: string;
  enrollmentOpen: boolean;
  roundName?: string;
  sections: { type: SectionType; name: string; minAge: number; maxAge: number }[];
}

export interface GroupsFound {
  groups: GroupPublicProfile[];
  page: number;
  hasMore: boolean;
}

/** Finding a group (package 04). Errors are `ApiError`: offline, server, not-found, too-many-requests. */
export interface Groups {
  /** From 3 letters, ignoring accents and case. */
  search(text: string, page?: number): Promise<GroupsFound>;
  profile(id: string): Promise<GroupPublicProfile>;
  /** The group behind its link or QR. not-found when the group has renewed it. */
  openLink(code: string): Promise<GroupPublicProfile>;
}
