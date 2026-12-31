import { Section } from "../Section";

const KEPT: readonly [string, string, boolean][] = [["Ficha, documentos, salud y actividades", "ago 2031", true], ["Firmas y quién ha consultado los datos", "ago 2031", false], ["Pagos y recibos", "nov 2032", false]];

/** What happens to each thing. Those with the same end go together: only what changes with what was asked stands out. */
export function KeptList({ erases, level }: { erases: boolean; level?: 2 }) {
  return (
    <Section level={level} title={erases ? "Qué se borra y qué se guarda" : "Qué se guarda"} note="Plazos en borrador">
      <ul className="flex flex-col divide-y divide-line">
        {KEPT.map(([what, until, goes]) => (
          <li key={what} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 first:pt-0 last:pb-0"><span>{what}</span>{erases && goes ? <span className="text-small-strong">Se borran</span> : <span className="text-small text-ink-soft tabular-nums">Hasta {until}</span>}</li>
        ))}
      </ul>
    </Section>
  );
}
