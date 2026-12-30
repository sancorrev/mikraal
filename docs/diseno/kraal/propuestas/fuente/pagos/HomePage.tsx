"use client";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { settings } from "@/lib/settings";
import { useResource } from "@/lib/use-resource";
import { KraalPage } from "../frame/KraalPage";
import { KeyFigures } from "../home/KeyFigures";
import { NextActivities } from "../home/NextActivities";
import { RequestsPanel } from "../home/RequestsPanel";
import { ReviewPanel } from "../home/ReviewPanel";
import { Shortcuts } from "../home/Shortcuts";
import { Section } from "../Section";
import { Foot } from "./PaymentsPage";

/** The home of today with the panel of the payments. */
export function HomePage() {
  const [places] = useResource(settings.current);
  return (
    <KraalPage title="Inicio">
      <KeyFigures places={places} />
      <div className="@container">
        <div className="grid items-start gap-5 desktop:gap-4 @min-[60rem]:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="flex min-w-0 flex-col gap-5 desktop:gap-4"><NextActivities /><RequestsPanel /></div>
          <div className="flex min-w-0 flex-col gap-5 desktop:gap-4"><PaymentsPanel /><ReviewPanel /><Shortcuts manages /></div>
        </div>
      </div>
    </KraalPage>
  );
}

/** What is still to come in and what waits for the treasury. */
function PaymentsPanel() {
  return (
    <Section level={2} title="Cuotas y pagos">
      <div className="flex flex-col gap-1">
        <p className="text-title tabular-nums">6.498 €</p>
        <p className="text-small text-ink-soft">por cobrar en 118 pagos</p>
      </div>
      <ul className="flex flex-col divide-y divide-line border-t border-line">
        {[["Justificantes por revisar", "3", "/pagos/justificantes"], ["Pagos fuera de plazo", "9", "/pagos"], ["Planes por confirmar", "2", "/pagos/planes"]].map(([label, count, href]) => (
          <li key={label} className="relative flex min-h-control items-center gap-3">
            <Link href={href!} className="flex-1 after:absolute after:inset-0">{label}</Link><span className="text-strong tabular-nums">{count}</span><ChevronRight aria-hidden="true" strokeWidth={1.75} className="size-icon-sm text-ink-soft" />
          </li>
        ))}
      </ul>
      <Foot links={[["Ver los pagos", "/pagos"]]} />
    </Section>
  );
}
