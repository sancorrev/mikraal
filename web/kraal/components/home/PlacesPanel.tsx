import { overCapacity } from "@/lib/enrollments/admission";
import type { Resource } from "@/lib/resource";
import type { GroupSettings } from "@/lib/settings/types";
import { Meter } from "../Meter";
import { Section } from "../Section";
import { ResourceView } from "../states/ResourceView";
import { useTexts } from "../Texts";

interface PlacesPanelProps {
  places: Resource<GroupSettings>;
  onRetry: () => void;
}

/** How full each section is. A full one asks for nothing: it is only good to know before admitting anybody. */
export function PlacesPanel({ places, onRetry }: PlacesPanelProps) {
  const t = useTexts();
  return (
    <Section level={2} title={t("settings.places")}>
      <ResourceView resource={places} onRetry={onRetry}>
        {({ sections }) => (
          <div className="@container">
            <ul className="grid gap-x-8 gap-y-3 @min-[36rem]:grid-cols-2">
              {sections.map((places) => (
                <SectionPlaces key={places.section.id} places={places} />
              ))}
            </ul>
          </div>
        )}
      </ResourceView>
    </Section>
  );
}

function SectionPlaces({ places }: { places: GroupSettings["sections"][number] }) {
  const t = useTexts();
  const { section, taken, capacity } = places;
  return (
    <li className="flex flex-col gap-1">
      <span className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span>{section.name}</span>
        <span className="text-small text-ink-soft tabular-nums">
          {capacity === undefined ? t("home.places.noCap", { taken }) : t(overCapacity(places) ? "home.places.full" : "home.places.taken", { taken, capacity })}
        </span>
      </span>
      {capacity !== undefined && <Meter value={taken} max={capacity} />}
    </li>
  );
}
