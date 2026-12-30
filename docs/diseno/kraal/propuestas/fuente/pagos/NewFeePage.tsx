"use client";
import { Calculator, Plus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckboxRow } from "../CheckboxRow";
import { FormPanel } from "../FormPanel";
import { KraalPage } from "../frame/KraalPage";
import { FamilyFrame, FamilyView } from "../FamilyView";
import { PageLayout } from "../PageLayout";
import { SectionsField } from "../SectionsField";
import { Button } from "../ui/button";
import { Field, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import { euros, split } from "./data";

const SECTIONS = ["Castores", "Manada", "Tropa", "Clan"].map((name) => ({ id: name, name }));
const day = (iso: string) => (iso ? new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(iso)) : "Sin fecha");

export function NewFeePage() {
  const router = useRouter();
  const [title, setTitle] = useState("Cuota de ronda");
  const [price, setPrice] = useState("200");
  const [dates, setDates] = useState(["2026-11-15", "2027-01-31", "2027-04-30"]);
  const [whom, setWhom] = useState({ isForAll: true, sectionIds: new Set<string>() as ReadonlySet<string> });
  const [discount, setDiscount] = useState(true);
  const cents = Math.round(Number(price.replace(",", ".")) * 100) || 0;
  const cases = discount ? ([["Sin hermanos", 0], ["Dos hermanos", 10], ["Tres o más", 20]] as const) : ([["Cada educando", 0]] as const);
  return (
    <KraalPage title="Nueva cuota" trail={[{ label: "Pagos", href: "/pagos" }, { label: "Cuotas", href: "/pagos/cuotas" }]}>
      <PageLayout
        actions={
          <>
          <FamilyView icon={Calculator} title="Lo que pagará cada educando">
            <FamilyFrame>
              <div className="flex flex-col divide-y divide-line">
                {cases.map(([name, percent]) => {
                  const total = cents - Math.round((cents * percent) / 100);
                  return (
                    <div key={name} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                      <p className="flex justify-between gap-3 text-strong"><span>{name}</span><span className="tabular-nums">{euros(total)}</span></p>
                      {dates.length > 1 && <ul className="text-small text-ink-soft tabular-nums">{split(total, dates.length).map((part, i) => <li key={i} className="flex justify-between gap-3"><span>{day(dates[i]!)}</span><span>{euros(part)}</span></li>)}</ul>}
                    </div>
                  );
                })}
              </div>
            </FamilyFrame>
            <p className="text-small text-ink-soft">Se pide a 52 educandos al crearla. A quien entre después se le propone un plan, con los plazos que no hayan vencido.</p>
          </FamilyView>
          <Button variant="primary" size="lg" onClick={() => router.push("/pagos/cuotas")}>Crear y pedir a 52 educandos</Button>
          <Button size="lg" onClick={() => router.push("/pagos/cuotas")}>Cancelar</Button>
          </>
        }
      >
        <FormPanel>
          <div className="grid gap-4 tablet:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            <Field><FieldLabel htmlFor="t">Concepto</FieldLabel><Input id="t" value={title} onChange={(e) => setTitle(e.target.value)} autoComplete="off" /></Field>
            <Field><FieldLabel htmlFor="p">Importe total, en euros</FieldLabel><Input id="p" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} autoComplete="off" /></Field>
          </div>
          <SectionsField label="A quién se pide" sections={SECTIONS} {...whom} missing={undefined} onChange={(part) => setWhom({ ...whom, ...part })} />
        </FormPanel>
        <FormPanel>
          <fieldset className="flex min-w-0 flex-col gap-3">
            <legend className="mb-3 text-strong">{dates.length === 1 ? "Un pago" : `${dates.length} plazos`}</legend>
            {dates.map((value, i) => (
              <div key={i} className="flex flex-wrap items-end gap-x-2">
                <Field className="max-tablet:grow max-tablet:basis-48 tablet:w-60"><FieldLabel htmlFor={`d${i}`}>{dates.length === 1 ? "Fecha límite" : `Plazo ${i + 1}, hasta`}</FieldLabel><Input id={`d${i}`} type="date" value={value} onChange={(e) => setDates(dates.map((d, n) => (n === i ? e.target.value : d)))} /></Field>
                <span className="flex min-h-control min-w-20 items-center text-strong tabular-nums">{euros(split(cents, dates.length)[i]!)}</span>
                {dates.length > 1 && <Button variant="ghost" size="icon" aria-label={`Quitar el plazo ${i + 1}`} onClick={() => setDates(dates.filter((_, n) => n !== i))}><X aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" /></Button>}
              </div>
            ))}
            <Button size="sm" className="self-start compact:min-h-button" onClick={() => setDates([...dates, ""])}><Plus aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />Añadir un plazo</Button>
          </fieldset>
          <CheckboxRow label="Aplicar el descuento por hermanos (10 % con dos, 20 % con tres o más)" isChecked={discount} onChange={setDiscount} />
        </FormPanel>
      </PageLayout>
    </KraalPage>
  );
}
