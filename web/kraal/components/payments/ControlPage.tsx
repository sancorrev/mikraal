"use client";

import { Download, Search, UsersRound } from "lucide-react";
import { usePathname } from "next/navigation";
import { useCallback, useState } from "react";
import { choicesOf, EVERY, type Option } from "@/lib/choices";
import type { Locale, Translate } from "@/lib/i18n";
import { euros } from "@/lib/money";
import { control, payments } from "@/lib/payments";
import { boardState, markChoices, paidOf, partHeader, peopleOf, rowState, toMark } from "@/lib/payments/control";
import { nameOf, percentOf } from "@/lib/payments/describe";
import { LENGTHS } from "@/lib/payments/fee-draft";
import { CONTROL, controlHref, payerHref, PAYMENTS } from "@/lib/payments/routes";
import { BOARD_STATES, type BoardQuery, type BoardRow, type BoardState, type PaymentBoard } from "@/lib/payments/types";
import { saveFile } from "@/lib/save-file";
import { inView, type Selection } from "@/lib/selection";
import { useAction } from "@/lib/use-action";
import { useResource } from "@/lib/use-resource";
import { useSettled } from "@/lib/use-settled";
import { ChoiceFilter } from "../ChoiceFilter";
import { DataTable, type Column, type RowInBrief } from "../DataTable";
import { FilterSelect } from "../FilterSelect";
import { KraalPage } from "../frame/KraalPage";
import { Meter } from "../Meter";
import { ProblemText } from "../ProblemText";
import { ReviewDialog } from "../review/ReviewDialog";
import { SearchField } from "../SearchField";
import { Section } from "../Section";
import type { SelectionDone } from "../SelectionDock";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { StatusChip } from "../StatusChip";
import { useTexts, useTextsLocale } from "../Texts";
import { Toolbar } from "../Toolbar";
import { Avatar } from "../ui/avatar";
import { Button } from "../ui/button";
import { Card } from "../ui/card";
import { MarkPaid } from "./MarkPaid";

const loadSections = async (signal: AbortSignal) => choicesOf((await payments.members(signal)).map(({ section }) => section));

/** The spreadsheet that keeps itself: a row for each person, a column for each part, and what is paid marked in it. */
export function ControlPage() {
  const t = useTexts();
  const locale = useTextsLocale();
  // What is looked at is in the address, so that coming back from somebody's payments leads to the same.
  const path = usePathname();
  const sourceId = path.startsWith(`${CONTROL}/`) ? path.slice(CONTROL.length + 1) : undefined;
  const [sectionId, setSectionId] = useState<string>(EVERY);
  const [state, setState] = useState<BoardState | typeof EVERY>(EVERY);
  const [written, setWritten] = useState("");
  const search = useSettled(written).trim();
  const [selected, setSelected] = useState<Selection>(new Set());
  const [isMarking, setIsMarking] = useState(false);
  const [done, setDone] = useState<SelectionDone>();

  const query: BoardQuery = {
    ...(sourceId ? { sourceId } : {}),
    ...(sectionId !== EVERY ? { sectionId } : {}),
    ...(state !== EVERY ? { state } : {}),
    ...(search ? { search } : {}),
  };
  const asked = JSON.stringify(query);
  const [board, reload] = useResource(useCallback((signal: AbortSignal) => control.board(JSON.parse(asked) as BoardQuery, signal), [asked]));
  const [sections] = useResource(loadSections);
  const isNarrowed = sectionId !== EVERY || state !== EVERY || search !== "";

  const select = (next: Selection) => {
    setSelected(next);
    setDone(undefined);
  };
  const look = (id: string) => {
    window.history.replaceState(null, "", controlHref(id === EVERY ? undefined : id));
    select(new Set());
  };

  return (
    <KraalPage title={t("control.title")} trail={[{ label: t("nav.payments"), href: PAYMENTS }]}>
      <ResourceView resource={board} onRetry={reload}>
        {(data) => {
          const chosen = data.rows.filter(({ member }) => selected.has(member.id));
          const what = data.source?.title ?? t("control.everything");
          return (
            <>
              <Collected board={data} title={what} />
              <Toolbar>
                <SearchField label={t("control.search")} value={written} onChange={(text) => setWritten(text.slice(0, LENGTHS.search))} className="compact:w-[15rem]" />
                <FilterSelect
                  label={t("control.what")}
                  options={[{ id: EVERY, label: t("control.everything") }, ...data.sources.map(({ id, title }) => ({ id, label: title }))]}
                  value={sourceId ?? EVERY}
                  every={EVERY}
                  onChange={look}
                />
                <ChoiceFilter label={t("control.section")} every={t("requests.everySection")} choices={sections.status === "ready" ? sections.data : []} value={sectionId} onChange={setSectionId} />
                <FilterSelect label={t("control.state")} options={stateOptions(t)} value={state} every={EVERY} onChange={setState} />
                {data.rows.length > 0 && <DownloadBoard query={query} what={what} />}
              </Toolbar>
              <BoardTable
                board={data}
                isNarrowed={isNarrowed}
                selected={selected}
                onSelect={select}
                done={done}
                onMark={() => setIsMarking(true)}
              />
              <ReviewDialog isOpen={isMarking} onOpenChange={setIsMarking}>
                <MarkPaid
                  whose={t("control.whose", { people: peopleOf(t, chosen, locale), what })}
                  choices={markChoices(t, chosen, data.parts, locale)}
                  hasProofs={chosen.some((row) => row.payments.some(({ status }) => status === "in-review"))}
                  isOfSeveral={chosen.filter((row) => toMark(row).length > 0).length > 1}
                  onDone={(text) => {
                    setIsMarking(false);
                    setSelected(new Set());
                    setDone({ text, onClose: () => setDone(undefined) });
                    reload();
                  }}
                />
              </ReviewDialog>
            </>
          );
        }}
      </ResourceView>
    </KraalPage>
  );
}

const stateOptions = (t: Translate): Option<BoardState | typeof EVERY>[] => [EVERY, ...BOARD_STATES].map((id) => ({ id: id as BoardState, label: t(`control.state.${id as BoardState}`) }));

/** Of everybody, whatever is being looked for. */
function Collected({ board, title }: { board: PaymentBoard; title: string }) {
  const t = useTexts();
  const locale = useTextsLocale();
  if (board.people === 0) return null;
  return (
    <Section level={2} title={title} note={t("fees.percent", { percent: percentOf(board) })}>
      <p>
        <span className="text-heading tabular-nums">{euros(board.paidCents, locale)}</span>{" "}
        <span className="text-ink-soft tabular-nums">{t("fees.collected.outOf", { asked: euros(board.askedCents, locale) })}</span>
      </p>
      <Meter value={board.paidCents} max={board.askedCents} tone="settled" />
    </Section>
  );
}

function DownloadBoard({ query, what }: { query: BoardQuery; what: string }) {
  const t = useTexts();
  const [isDone, setIsDone] = useState(false);
  const { isBusy, problem, run } = useAction(async () => {
    setIsDone(false);
    saveFile(await control.file(query), t("control.file", { what }));
    setIsDone(true);
  });
  return (
    <>
      <Button size="sm" variant="ghost" aria-disabled={isBusy} onClick={() => void run()}>
        <Download aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />
        {t(isBusy ? "common.busy" : "control.download")}
      </Button>
      <p role="status" className="basis-full text-small text-ink-soft empty:hidden">{isDone && t("control.downloaded")}</p>
      <ProblemText problem={problem} />
    </>
  );
}

interface BoardTableProps {
  board: PaymentBoard;
  isNarrowed: boolean;
  selected: Selection;
  onSelect: (selection: Selection) => void;
  done: SelectionDone | undefined;
  onMark: () => void;
}

function BoardTable({ board, isNarrowed, selected, onSelect, done, onMark }: BoardTableProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { rows, people } = board;
  const count = rows.length < people ? t("control.count.part", { count: rows.length, people }) : people === 1 ? t("control.count.one") : t("control.count.many", { count: people });
  const ids = rows.map(({ member }) => member.id);
  return (
    <>
      <p role="status" className="sr-only">{count}</p>
      <DataTable
        label={t("control.title")}
        rows={rows}
        columns={columns(t, locale, board)}
        rowId={({ member }) => member.id}
        rowName={({ member }) => nameOf(member)}
        rowHref={({ member }) => payerHref(member.id)}
        inBrief={(row) => inBrief(t, locale, row)}
        selection={{
          selected,
          onChange: onSelect,
          done,
          countLabel: (n) => (n === 1 ? t("control.selected.one") : t("control.selected.many", { count: n })),
          actions: (chosen, main) => (
            <Button size="sm" variant={main} aria-disabled={chosen.length === 0} onClick={() => inView(selected, ids).length > 0 && onMark()}>
              {t("control.mark")}
            </Button>
          ),
        }}
        footer={count}
        empty={
          <Card>
            {isNarrowed ? (
              <StateMessage icon={Search} title={t("control.none.title")} text={t("control.none.text")} />
            ) : (
              <StateMessage icon={UsersRound} title={t("control.empty.title")} text={t("control.empty.text")} />
            )}
          </Card>
        }
      />
    </>
  );
}

const whereOf = (t: Translate, { member, inGroup }: BoardRow) => (inGroup ? (member.section?.name ?? t("roster.noSection")) : t("control.gone"));

function inBrief(t: Translate, locale: Locale, row: BoardRow): RowInBrief {
  return {
    lead: <Avatar name={nameOf(row.member)} />,
    aside: whereOf(t, row),
    details: [
      ...(row.payments.length > 1 ? [{ text: paidOf(t, row) }] : []),
      ...(row.leftCents > 0 ? [{ text: t("control.leftAmount", { amount: euros(row.leftCents, locale) }) }] : []),
    ],
    statuses: [rowState(t, row)],
  };
}

function columns(t: Translate, locale: Locale, { parts }: PaymentBoard): Column<BoardRow>[] {
  const what: Column<BoardRow>[] =
    parts.length > 0
      ? parts.map((part) => ({
          id: `part-${part.position}`,
          header: partHeader(t, part, parts.length, locale),
          width: 9.5,
          cell: ({ payments: all }) => {
            const payment = all.find(({ position }) => position === part.position);
            return payment ? <StatusChip {...boardState(t, payment)} /> : <span className="text-small text-ink-soft">{t("control.notAsked")}</span>;
          },
        }))
      : [
          { id: "paid", header: t("control.paid"), width: 8, cell: (row) => <span className="tabular-nums">{paidOf(t, row, "control.paidCount")}</span> },
          { id: "state", header: t("control.state"), width: 9.5, cell: (row) => <StatusChip {...rowState(t, row)} /> },
        ];
  return [
    {
      id: "member",
      header: t("control.person"),
      width: 13,
      cell: ({ member }) => (
        <span className="flex items-center gap-3 compact:gap-2">
          <Avatar name={nameOf(member)} />
          <span className="text-strong">{nameOf(member)}</span>
        </span>
      ),
    },
    { id: "section", header: t("control.section"), width: 7, cell: (row) => <span className={row.inGroup ? undefined : "text-ink-soft"}>{whereOf(t, row)}</span> },
    ...what,
    { id: "left", header: t("control.left"), width: 5.5, cell: ({ leftCents }) => <span className="tabular-nums">{euros(leftCents, locale)}</span> },
  ];
}
