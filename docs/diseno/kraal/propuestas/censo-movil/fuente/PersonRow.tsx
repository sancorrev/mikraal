import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { Avatar } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/cn";
import { FactText } from "./FactText";
import { fullName, guardiansOf, sectionOf, toSay, type PersonProps } from "./person";

/** The whole row is what is pressed: its control grows over it. */
const WHOLE = "after:absolute after:inset-0 after:content-['']";
const FOCUS = "focus-visible:outline-none focus-visible:after:outline-3 focus-visible:after:-outline-offset-3 focus-visible:after:outline-focus";
const RING = "after:outline-3 after:-outline-offset-3 after:outline-focus";

/** Proposal A. While choosing, the box takes the place of the initials: nothing else moves. */
export function PersonRow({ member, href, isSelected, isAsked, onToggle, isChoosing, look = "rest" }: PersonProps & { isChoosing: boolean }) {
  const name = fullName(member);
  return (
    <li
      className={cn(
        "relative flex gap-3 border-t border-line py-3 pr-3 pl-4 transition-state first:border-t-0 has-[a:active]:bg-muted",
        look === "pressed" && "bg-muted",
        isChoosing && isSelected && "bg-brand-soft",
      )}
    >
      {isChoosing ? (
        <span className="flex size-avatar shrink-0 items-center justify-center">
          <Checkbox
            checked={isSelected}
            aria-label={`Seleccionar a ${name}`}
            onCheckedChange={onToggle}
            className={cn(WHOLE, FOCUS)}
          />
        </span>
      ) : (
        <Avatar name={name} />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="flex flex-wrap items-baseline justify-between gap-x-3">
          {isChoosing ? (
            <span className="min-w-0 text-strong wrap-anywhere">{name}</span>
          ) : (
            <Link href={href} className={cn("min-w-0 text-strong wrap-anywhere", WHOLE, FOCUS, look === "focus" && RING)}>
              {name}
            </Link>
          )}
          <span className="text-small text-ink-soft">{sectionOf(member)}</span>
        </span>
        <span className="text-small text-ink-soft wrap-anywhere">{guardiansOf(member)}</span>
        {toSay(member, isAsked).map((fact) => (
          <FactText key={fact.label} {...fact} />
        ))}
        {member.refusedConsents?.map(({ documentTypeId, name: consent }) => (
          <FactText key={documentTypeId} kind="note" label={`No autoriza: ${consent}`} />
        ))}
      </div>
      <ChevronRight aria-hidden="true" strokeWidth={1.75} className={cn("size-icon-md shrink-0 self-center text-ink-soft", isChoosing && "invisible")} />
    </li>
  );
}
