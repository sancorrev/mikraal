/** As FamilyHome and its parts in contracts/generated/family.yaml (package 09). What is pending is decided there. */
export interface HomeMember {
  /** Null for the child of an enrollment, who is not a member yet. */
  id: string | null;
  /** Null in an enrollment draft whose name is not written yet. */
  name: string | null;
  isMe: boolean;
}

export interface HomeReference {
  /** The document type, the enrollment application, the announcement or the activity. */
  id: string;
  name: string;
}

export interface HomeTarget {
  /** document, signature, enrollment, health, data-change, update-period, renewal, announcement or activity; more may come. */
  screen: string;
  memberIds: string[];
  referenceId?: string | null;
  /** The account's own record. */
  forMe: boolean;
}

export interface HomePendingItem {
  /** document-missing, document-expired, document-rejected, signature-pending…; more may come. */
  kind: string;
  members: HomeMember[];
  reference?: HomeReference | null;
  /** A day, in the group's time zone. */
  deadline?: string | null;
  overdue: boolean;
  mandatory: boolean;
  since?: string | null;
  target: HomeTarget;
}

export interface HomeInReview {
  kind: string;
  members: HomeMember[];
  reference?: HomeReference | null;
  since: string;
  target: HomeTarget;
}

/** What the group says (package 11). */
export interface HomeBoard {
  /** The soonest ones, three at most. */
  pinned: { id: string; title: string; date: string; read: boolean }[];
  pinnedTotal: number;
  unreadAnnouncements: number;
  unreadNotices: number;
}

export interface FamilyHome {
  greetingName: string | null;
  group?: { id: string; name: string } | null;
  people: { id: string; name: string; isMe: boolean }[];
  showSelector: boolean;
  selectedMemberId?: string | null;
  pending: { total: number; items: HomePendingItem[] };
  inGroupHands: HomeInReview[];
  /** Nothing without a group, or if it failed: never zeros that are not known. */
  board?: HomeBoard | null;
  /** Every area answered. */
  complete: boolean;
  /** The areas that failed. */
  unavailable: string[];
  upToDate: boolean;
  generatedAt: string;
}

export interface Home {
  /** Everybody's, or one person's. Errors are `ApiError`: offline, server, not-found. */
  view(memberId?: string): Promise<FamilyHome>;
}
