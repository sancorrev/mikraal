import { Section } from "@/components/Section";
import type { Places } from "./board";
import { Meter } from "./Meter";
import { TEXTS } from "./texts";

/** How full each section is. A full one asks for nothing: it is only good to know before admitting anybody. */
export function PlacesPanel({ places }: { places: readonly Places[] }) {
  return (
    <Section level={2} title={TEXTS.places}>
      <ul className="flex flex-col gap-3">
        {places.map(({ section, taken, cap }) => (
          <li key={section} className="flex flex-col gap-1">
            <span className="flex flex-wrap items-baseline justify-between gap-x-4">
              <span>{section}</span>
              <span className="text-small text-ink-soft tabular-nums">
                {cap === undefined ? `${taken} · ${TEXTS.noCap}` : `${TEXTS.outOf(taken, cap)}${taken >= cap ? ` · ${TEXTS.full}` : ""}`}
              </span>
            </span>
            {cap !== undefined && <Meter value={taken} max={cap} />}
          </li>
        ))}
      </ul>
    </Section>
  );
}
