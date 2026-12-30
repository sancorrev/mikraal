"use client";

import { useId } from "react";
import type { Choice } from "@/lib/choices";
import { withSection, type ChosenSections } from "@/lib/sections";
import { CheckboxRow } from "./CheckboxRow";
import { Missing } from "./Missing";
import { useTexts } from "./Texts";

interface SectionsFieldProps extends ChosenSections {
  label: string;
  sections: readonly Choice[];
  /** What is missing, once it has been tried to send without it. */
  missing: string | undefined;
  /** Whoever only has some sections cannot choose everybody. */
  canBeForAll?: boolean;
  onChange: (part: Partial<ChosenSections>) => void;
}

/** Whom something is for: one box for each section, and one that gathers them all. */
export function SectionsField({ label, sections, isForAll, sectionIds, missing, canBeForAll = true, onChange }: SectionsFieldProps) {
  const t = useTexts();
  const id = useId();
  const invalid = { isInvalid: missing !== undefined, describedBy: missing && `${id}-missing` };
  const everyId = sections.map((section) => section.id);
  return (
    <fieldset data-field="sections" className="min-w-0">
      <legend className="text-strong">{label}</legend>
      {canBeForAll && (
        <CheckboxRow
          label={t("sections.all")}
          isChecked={isForAll || (sectionIds.size > 0 && "indeterminate")}
          {...invalid}
          onChange={(isAll) => onChange({ isForAll: isAll, sectionIds: new Set() })}
        />
      )}
      <div className="grid compact:grid-cols-[repeat(auto-fill,minmax(min(10rem,100%),1fr))] compact:gap-x-4">
        {sections.map((section) => (
          <CheckboxRow
            key={section.id}
            label={section.name}
            isChecked={isForAll || sectionIds.has(section.id)}
            {...invalid}
            onChange={() => onChange(withSection({ isForAll, sectionIds }, section.id, everyId, canBeForAll))}
          />
        ))}
      </div>
      <Missing id={`${id}-missing`} text={missing} />
    </fieldset>
  );
}
