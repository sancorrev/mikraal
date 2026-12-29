import type { MemberRecord } from "../roster/types";
import type { Invitation } from "./types";

/** How many are invited together. Few on purpose: each address has to be looked at, and each one is a door to a child's record. */
export const INVITE_AT_MOST = 20;
/** Of an address. */
export const EMAIL_LENGTH = 254;

/** The last one somebody was sent, however it ended. */
export const lastInvitation = (invitations: readonly Invitation[], personId: string): Invitation | undefined =>
  invitations.filter((one) => one.personId === personId).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];

/** The one that still opens the door. */
export const openInvitation = (invitations: readonly Invitation[], personId: string): Invitation | undefined =>
  invitations.find((one) => one.personId === personId && one.status === "submitted");

/** Only to help whoever writes: something on each side of a single «@», and a dot after it. The server decides. */
export const isEmail = (written: string) => /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(written.trim());

const plain = (email: string) => email.trim().toLowerCase();

/** The addresses written for more than one person: it is usually a mistake. */
export const repeatedEmails = (written: readonly string[]): string[] => {
  const all = written.map(plain).filter(Boolean);
  return [...new Set(all.filter((one, at) => all.indexOf(one) !== at))];
};

/** The invitations of several records, once each. A record only has them for whoever manages families. */
export const invitationsIn = (records: readonly MemberRecord[]): Invitation[] => [
  ...new Map(records.flatMap(({ invitations = [] }) => invitations).map((one) => [one.id, one])).values(),
];
