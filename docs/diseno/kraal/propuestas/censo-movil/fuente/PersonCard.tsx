import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/cn";
import { FactText } from "./FactText";
import { appOf, documentsOf, fullName, guardiansOf, sectionOf, type Fact, type PersonProps } from "./person";

/** Proposal B. Pressing the card opens it; the box, always in its corner, chooses. */
export function PersonCard({ member, href, isSelected, isAsked, onToggle, look = "rest" }: PersonProps) {
  const name = fullName(member);
  const documents = documentsOf(member);
  return (
    <li
      className={cn(
        "group/card relative overflow-hidden rounded-card border border-line bg-surface shadow-panel transition-state has-[a:active]:bg-muted",
        look === "pressed" && "bg-muted",
        isSelected && "border-brand ring-1 ring-brand",
      )}
    >
      <div className="flex gap-3 p-4 pb-3">
        <Avatar name={name} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Link
            href={href}
            className={cn(
              "text-strong wrap-anywhere after:absolute after:inset-0 after:rounded-card after:content-['']",
              onToggle && "mr-12",
              "focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-focus",
              look === "focus" && "after:outline-3 after:-outline-offset-3 after:outline-focus",
            )}
          >
            {name}
            <ChevronRight aria-hidden="true" strokeWidth={2} className="ml-1 inline size-icon-sm align-[-0.125em] text-ink-soft" />
          </Link>
          <span className="text-small text-ink-soft wrap-anywhere">
            {sectionOf(member)} · {guardiansOf(member)}
          </span>
          {isAsked && <FactText kind="neutral" label="Documento recién pedido" />}
          {member.refusedConsents?.map(({ documentTypeId, name: consent }) => (
            <FactText key={documentTypeId} kind="note" label={`No autoriza: ${consent}`} />
          ))}
        </div>
      </div>
      {onToggle && (
        <Checkbox checked={isSelected} aria-label={`Seleccionar a ${name}`} onCheckedChange={onToggle} className="absolute top-1 right-2" />
      )}
      {/* The line between them is the background in view. With bigger text, one under the other. */}
      <dl className="flex flex-wrap gap-px border-t border-line bg-line">
        {documents && <FactCell term="Documentación" fact={documents} isPressed={look === "pressed"} className="flex-[2_1_8rem]" />}
        <FactCell term="App de familias" fact={appOf(member)} isPressed={look === "pressed"} className="flex-[3_1_11rem]" />
      </dl>
    </li>
  );
}

/** Only what asks for something has a background. */
function FactCell({ term, fact: { kind, label }, isPressed, className }: { term: string; fact: Fact; isPressed: boolean; className: string }) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 px-4 py-2 transition-state", kind === "action" ? "bg-attention" : isPressed ? "bg-muted" : "bg-surface group-has-[a:active]/card:bg-muted", className)}>
      <dt className={cn("text-label", kind === "action" ? "text-attention-ink" : "text-ink-soft")}>{term}</dt>
      <dd>
        <FactText kind={kind} label={label} />
      </dd>
    </div>
  );
}
