import type { SectionSummary } from "../enrollment/types";

/** As FamilyUpdatePeriods and UpdateConfirmation in contracts/generated/family.yaml (package 08). */
export type BlockAnswer = "unchanged" | "changed";
export type Block = "data" | "guardians" | "documents" | "health";
export type Blocks = Record<Block, BlockAnswer>;
/** Of health, once kept: the server says so when it was left as it was with nothing filled in. It is never sent. */
export type HealthBlockAnswer = BlockAnswer | "not-filled";
export type KeptBlocks = Omit<Blocks, "health"> & { health: HealthBlockAnswer };

export interface Confirmation {
  /** Without health for whoever cannot see it. */
  blocks: Omit<KeptBlocks, "health"> & Partial<Pick<KeptBlocks, "health">>;
  confirmedAt: string;
  confirmedBy: { name: string; isMe: boolean };
}

export interface PeriodMember {
  member: { id: string; name: string; surnames: string; section?: SectionSummary };
  /** The account's own record. */
  isMe: boolean;
  /** Whether the account can answer for them. */
  canConfirm: boolean;
  /** Whether the account has opened their health record since the period began: without it, it cannot say it is the same. */
  healthOpened: boolean;
  /** One for everybody: whoever answers first. */
  confirmation?: Confirmation;
}

export interface UpdatePeriod {
  id: string;
  /** Written by the group. */
  message: string;
  /** ISO day, the last one. */
  deadline: string;
  openedAt: string;
  members: PeriodMember[];
}

export interface NewConfirmation {
  /** UUIDv7 made by the app: sending again with it never answers twice. */
  id: string;
  confirmations: { memberId: string; blocks: Blocks }[];
}

/** The reviews a group asks for. Errors of `confirm`: update-already-confirmed, update-period-closed, health-record-not-opened. */
export interface UpdatePeriods {
  /** The open one with that id, or nothing. */
  open(id: string): Promise<UpdatePeriod | undefined>;
  confirm(id: string, confirmation: NewConfirmation): Promise<UpdatePeriod>;
}
