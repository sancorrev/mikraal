import type { Block, BlockAnswer, Blocks, NewConfirmation, PeriodMember, UpdatePeriod } from "./types";

/** What the person has answered and not sent, by member. */
export type Answers = Record<string, Partial<Blocks>>;

/** Those answered for all the children at once. Health is not: it is opened one by one. */
export const TOGETHER = ["data", "guardians", "documents"] as const satisfies readonly Block[];
export type TogetherBlock = (typeof TOGETHER)[number];

/** Those the account can answer for and nobody has yet. */
export const toAnswer = (period: UpdatePeriod) => period.members.filter((m) => m.canConfirm && !m.confirmation);

const lacks = (answers: Answers, block: Block) => (m: PeriodMember) => answers[m.member.id]?.[block] === undefined;
export const withoutAnswer = (members: readonly PeriodMember[], answers: Answers, block: Block) => members.filter(lacks(answers, block));

/** How many things are left, as the person counts them: a card for everybody is one, and each health record another. */
export const thingsLeft = (members: readonly PeriodMember[], answers: Answers) =>
  TOGETHER.filter((b) => members.some(lacks(answers, b))).length + withoutAnswer(members, answers, "health").length;

/** What is sent. Nothing if something is left. */
export function confirmationsOf(members: readonly PeriodMember[], answers: Answers): NewConfirmation["confirmations"] | undefined {
  if (members.length === 0 || thingsLeft(members, answers) > 0) return undefined;
  return members.map(({ member }) => ({ memberId: member.id, blocks: answers[member.id] as Blocks }));
}

/** Those who got each answer, in the order of the members. */
export function byAnswer(members: readonly PeriodMember[], answerOf: (m: PeriodMember) => BlockAnswer | undefined): { answer: BlockAnswer; members: PeriodMember[] }[] {
  return (["unchanged", "changed"] as const)
    .map((answer) => ({ answer, members: members.filter((m) => answerOf(m) === answer) }))
    .filter((g) => g.members.length > 0);
}
