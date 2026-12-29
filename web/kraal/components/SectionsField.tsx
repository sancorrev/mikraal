"use client";

import { useId } from "react";
import type { Choice } from "@/lib/choices";
import { toggled } from "@/lib/selection";
import { CheckboxRow } from "./CheckboxRow";
import { FilterChips } from "./FilterChips";
import { Missing } from "./Missing";
import { useTexts } from "./Texts";
import { Card } from "./ui/card";

export interface ChosenSections {
  /** Everybody, also whoever joins later in a new section. Otherwise, only the chosen ones. */
  isForAll: boolean;
  sectionIds: ReadonlySet<string>;
}

interface SectionsFieldProps extends ChosenSections {
  label: string;
  sections: readonly Choice[];
  /** What is missing, once it has been tried to send without it. */
  missing: string | undefined;
  onChange: (part: Partial<ChosenSections>) => void;
}

/** Whom something is for: the whole group, or some of its sections. */
export function SectionsField({ label, sections, isForAll, sectionIds, missing, onChange }: SectionsFieldProps) {
  const t = useTexts();
  const id = useId();
  return (
    <div data-field="sections" className="flex flex-col gap-3">
      <p className="text-strong">{label}</p>
      <FilterChips
        label={label}
        options={[{ id: "all", label: t("sections.all") }, { id: "some", label: t("sections.some") }]}
        value={isForAll ? "all" : "some"}
        onChange={(value) => onChange({ isForAll: value === "all" })}
      />
      {!isForAll && (
        <Card>
          <fieldset className="min-w-0">
            <legend className="text-strong">{t("sections.title")}</legend>
            {sections.map((section) => (
              <CheckboxRow
                key={section.id}
                label={section.name}
                isChecked={sectionIds.has(section.id)}
                isInvalid={missing !== undefined}
                describedBy={missing && `${id}-missing`}
                onChange={() => onChange({ sectionIds: toggled(sectionIds, section.id) })}
              />
            ))}
          </fieldset>
        </Card>
      )}
      <Missing id={`${id}-missing`} text={missing} />
    </div>
  );
}
