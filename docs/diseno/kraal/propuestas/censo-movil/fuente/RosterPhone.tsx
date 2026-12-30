"use client";

import { Search } from "lucide-react";
import { useId, useState } from "react";
import { ChoiceFilter } from "@/components/ChoiceFilter";
import { FilterToggle } from "@/components/FilterToggle";
import { useFrame } from "@/components/frame/FrameContext";
import { KraalPage } from "@/components/frame/KraalPage";
import { CurrentPeriod } from "@/components/periods/CurrentPeriod";
import { AskDocument } from "@/components/roster/AskDocument";
import { SearchField } from "@/components/SearchField";
import { ResourceView } from "@/components/states/ResourceView";
import { StateMessage } from "@/components/states/StateMessage";
import { Toolbar } from "@/components/Toolbar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { choicesOf, EVERY, inUse } from "@/lib/choices";
import { cn } from "@/lib/cn";
import { ROUTES } from "@/lib/navigation/routes";
import { periods } from "@/lib/periods";
import { NEW_PERIOD } from "@/lib/periods/routes";
import { roster } from "@/lib/roster";
import { canAsk } from "@/lib/roster/asking";
import { isNamed } from "@/lib/roster/search";
import type { RosterMember } from "@/lib/roster/types";
import { allState, allToggled, inView, toggled, type Selection } from "@/lib/selection";
import { useResource } from "@/lib/use-resource";
import { PersonCard } from "./PersonCard";
import { PersonRow } from "./PersonRow";
import { SelectionDock } from "./SelectionDock";

/** How the prototype opens: which proposal, and who is already chosen (by their place in the list). */
export interface Start {
  proposal: "list" | "cards";
  isChoosing?: boolean;
  chosen?: readonly number[];
}

export function RosterPhone({ start }: { start: Start }) {
  const [members, reload] = useResource(roster.members);
  const [reviews] = useResource(periods.list);
  const canReview = reviews.status === "ready";
  return (
    <KraalPage title="Censo" action={canReview ? { label: "Pedir que revisen sus datos", href: NEW_PERIOD } : undefined}>
      {canReview && <CurrentPeriod all={reviews.data} />}
      <ResourceView resource={members} onRetry={reload}>
        {(all) => <Members all={all} start={start} onChanged={reload} />}
      </ResourceView>
    </KraalPage>
  );
}

const isPending = ({ pendingDocuments = 0 }: RosterMember) => pendingDocuments > 0;

function Members({ all, start, onChanged }: { all: readonly RosterMember[]; start: Start; onChanged: () => void }) {
  const { proposal } = start;
  const isList = proposal === "list";
  const { summary } = useFrame();
  const mayAsk = canAsk(summary);
  const [written, setWritten] = useState("");
  const [section, setSection] = useState(EVERY);
  const [isOnlyPending, setIsOnlyPending] = useState(false);
  const [selected, setSelected] = useState<Selection>(() => new Set(start.chosen?.map((at) => all[at]!.id)));
  const [isInMode, setIsInMode] = useState(start.isChoosing ?? false);
  const [asked, setAsked] = useState<Selection>(new Set());
  const [done, setDone] = useState(false);

  const sections = choicesOf(all.map((member) => member.section));
  const only = inUse(section, sections);
  const shown = all.filter((member) => (only === EVERY || member.section?.id === only) && (!isOnlyPending || isPending(member)) && isNamed(member, written));
  const ids = shown.map(({ id }) => id);
  const chosen = inView(selected, ids);
  // In the list there is a moment for choosing; with the cards, it is having chosen somebody.
  const isChoosing = mayAsk && (isList ? isInMode : chosen.length > 0);

  const choose = (next: Selection) => {
    setSelected(next);
    setDone(false);
  };
  const leave = () => {
    setSelected(new Set());
    setIsInMode(false);
  };
  const count = shown.length === 1 ? "1 educando" : `${shown.length} educandos`;
  const selectAll = <SelectAll state={allState(selected, ids)} onChange={() => choose(allToggled(selected, ids))} isAtEnd={!isList} />;
  const people = shown.map((member) => {
    const props = {
      member,
      href: `${ROUTES.roster}/${member.id}`,
      isSelected: selected.has(member.id),
      isAsked: asked.has(member.id),
      onToggle: mayAsk ? () => choose(toggled(selected, member.id)) : undefined,
    };
    return isList ? <PersonRow key={member.id} {...props} isChoosing={isChoosing} /> : <PersonCard key={member.id} {...props} />;
  });

  return (
    <div className={cn("flex flex-col gap-4", (isChoosing || done) && "pb-12")}>
      <Toolbar>
        <SearchField label="Buscar por nombre" value={written} onChange={setWritten} />
        <ChoiceFilter label="Sección" every="Todas" choices={sections} value={only} onChange={setSection} />
        <FilterToggle label="Documentación pendiente" count={all.filter(isPending).length} isOn={isOnlyPending} onChange={setIsOnlyPending} />
      </Toolbar>
      {shown.length === 0 ? (
        <Card>
          <StateMessage icon={Search} title="Nadie coincide" text="Prueba con otro nombre o con todas las secciones." />
        </Card>
      ) : isList ? (
        <div className="rounded-card border border-line bg-surface shadow-panel">
          <div className="flex min-h-control flex-wrap items-center justify-between border-b border-line pr-1">
            {isChoosing ? selectAll : <p className="pl-4 text-small text-ink-soft">{count}</p>}
            {mayAsk && (
              <Button variant="ghost" size="sm" onClick={() => (isInMode ? leave() : (setIsInMode(true), setDone(false)))} className="px-3">
                {isInMode ? "Cancelar" : "Seleccionar"}
              </Button>
            )}
          </div>
          <ul aria-label="Educandos">{people}</ul>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <div className="flex min-h-control flex-wrap items-center justify-between">
            <p className="text-small text-ink-soft">{count}</p>
            {mayAsk && selectAll}
          </div>
          <ul aria-label="Educandos" className="flex flex-col gap-3">
            {people}
          </ul>
        </div>
      )}
      <SelectionDock
        proposal={proposal}
        done={done && !isChoosing ? { text: "Documento pedido. Las familias ya lo ven como pendiente.", onClose: () => setDone(false) } : undefined}
        choosing={
          isChoosing
            ? {
                count: chosen.length,
                leaveLabel: isList ? "Dejar de seleccionar" : "Quitar la selección",
                onLeave: leave,
                action:
                  chosen.length === 0 ? (
                    <Button size="sm" aria-disabled="true">
                      Pedir documento
                    </Button>
                  ) : (
                    <AskDocument
                      members={shown.filter(({ id }) => selected.has(id))}
                      onAsked={() => {
                        setAsked(new Set([...asked, ...chosen]));
                        leave();
                        setDone(true);
                        onChanged();
                      }}
                      onOvertaken={onChanged}
                    />
                  ),
              }
            : undefined
        }
      />
    </div>
  );
}

function SelectAll({ state, onChange, isAtEnd }: { state: boolean | "indeterminate"; onChange: () => void; isAtEnd: boolean }) {
  const id = useId();
  return (
    <span className={cn("flex items-center", isAtEnd ? "flex-row-reverse pr-2" : "pl-3")}>
      <Checkbox checked={state} aria-labelledby={id} onCheckedChange={onChange} />
      <span id={id} aria-hidden="true" onClick={onChange} className="cursor-pointer py-2 text-small">
        Seleccionar todo
      </span>
    </span>
  );
}
