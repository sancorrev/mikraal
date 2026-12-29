import { sameAnswer } from "./draft";
import { allergyFields, contactDetail, DETAILS, extraText, medicineFields, noOf, REACTION, said, CARRIES, titleOf, yesNo, type Person, type Translate } from "./describe";
import { fieldOf, isDetail, isList, questionsOf, type ListQuestion, type Question } from "./questions";
import type { HealthAllergy, HealthContent, HealthFormField, HealthMedicine } from "./types";

/** One thing that is not the same, with what there was and what there is. */
export interface Change {
  /** What it is about, as «Antihistamínico». */
  item?: string;
  label?: string;
  before: string;
  after: string;
}
export interface ChangedBlock {
  question: Question;
  title: string;
  changes: Change[];
}

type Item = HealthAllergy | HealthMedicine;
const nameOf = (i: Item) => ("what" in i ? i.what : i.name);

/** Everything about an allergy or a medicine, in lines, when it appears or goes as a whole. */
const linesOf = (t: Translate, i: Item, person: Person) =>
  [nameOf(i), ...("what" in i ? allergyFields(t, i, person) : medicineFields(t, i, person)).map(([label, value]) => `${label.replace(/[¿?:]/g, "")}: ${value}`)].join("\n");

/** Pairs each one with itself: by its name and, for those whose name changed, by their place among what is left. */
function pairUp(before: readonly Item[], after: readonly Item[]): [Item | undefined, Item | undefined][] {
  const left = [...before];
  const pairs = after.map((a): [Item | undefined, Item] => {
    const at = left.findIndex((b) => nameOf(b) === nameOf(a));
    return [at < 0 ? undefined : left.splice(at, 1)[0], a];
  });
  // One that goes and one that comes in the same change is a new name only if there is one of each.
  const news = pairs.filter(([b]) => !b);
  if (news.length === 1 && left.length === 1) news[0]![0] = left.pop();
  return [...pairs, ...left.map((b): [Item, undefined] => [b, undefined])];
}

function changesOfItem(t: Translate, b: Item | undefined, a: Item | undefined, person: Person): Change[] {
  if (!b && a) return [{ item: nameOf(a), before: t("health.change.notThere"), after: linesOf(t, a, person) }];
  if (b && !a) return [{ item: nameOf(b), before: linesOf(t, b, person), after: t("health.change.removed") }];
  if (!a || !b) return [];
  const item = nameOf(b);
  const differ = (label: string, x: string | undefined, y: string | undefined): Change[] =>
    x === y ? [] : [{ item, label, before: x ?? t("health.change.empty"), after: y ?? t("health.change.empty") }];
  if ("what" in a && "what" in b) {
    return [
      ...differ(t("health.allergies.what"), b.what, a.what),
      ...differ(said(t, REACTION, person), b.reaction, a.reaction),
      ...differ(t("health.allergies.action"), b.action, a.action),
    ];
  }
  if ("name" in a && "name" in b) {
    return [
      ...differ(t("health.medication.name"), b.name, a.name),
      ...differ(t("health.medication.dose"), b.dose, a.dose),
      ...differ(t("health.medication.schedule"), b.schedule, a.schedule),
      ...differ(said(t, CARRIES, person), yesNo(t, b.carriesIt ? "yes" : "no"), yesNo(t, a.carriesIt ? "yes" : "no")),
    ];
  }
  return [];
}

function changesOfList(t: Translate, q: ListQuestion, before: HealthContent, after: HealthContent, person: Person): Change[] {
  const [b, a] = [before[q], after[q]];
  const answer = ({ answer: given, items }: { answer: string; items: readonly Item[] }) =>
    given === "yes" ? items.map(nameOf).join("\n") : given === "no" ? noOf(t, q, person) : t("health.unanswered");
  if (a.answer === "yes" && b.answer === "yes") return pairUp(b.items, a.items).flatMap(([x, y]) => changesOfItem(t, x, y, person));
  if (a.answer !== "yes") return [{ before: answer(b), after: answer(a) }];
  return a.items.map((i) => ({ item: nameOf(i), before: answer(b), after: linesOf(t, i, person) }));
}

function changesOf(t: Translate, q: Question, before: HealthContent, after: HealthContent, fields: readonly HealthFormField[], person: Person): Change[] {
  if (isList(q)) return changesOfList(t, q, before, after, person);
  if (isDetail(q)) {
    const text = ({ [q]: { answer, details } }: HealthContent) => (answer === "yes" ? (details ?? "") : answer === "no" ? noOf(t, q, person) : t("health.unanswered"));
    return [{ label: t(DETAILS[q]), before: text(before), after: text(after) }];
  }
  if (q === "contacts") {
    const text = ({ emergencyContacts: list }: HealthContent) =>
      list.length === 0 ? t("health.unanswered") : list.map((c, i) => `${i + 1}. ${c.name} · ${contactDetail(t, c)}`).join("\n");
    return [{ before: text(before), after: text(after) }];
  }
  return fieldOf(q, fields) ? [{ before: extraText(t, q, before) ?? t("health.unanswered"), after: extraText(t, q, after) ?? t("health.unanswered") }] : [];
}

/** What is not the same between two contents, question by question and in the words of the screen. */
export function changedBlocks(t: Translate, before: HealthContent, after: HealthContent, fields: readonly HealthFormField[], person: Person): ChangedBlock[] {
  return questionsOf(fields)
    .filter((q) => !sameAnswer(q, before, after))
    .map((q) => ({ question: q, title: titleOf(t, q, fields), changes: changesOf(t, q, before, after, fields, person) }))
    .filter((b) => b.changes.length > 0);
}
