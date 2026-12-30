"use client";

import { Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";
import { CheckboxRow } from "@/components/CheckboxRow";
import { ChoiceField, SelectField } from "@/components/ChoiceField";
import { DoneNotice } from "@/components/DoneNotice";
import { Facts } from "@/components/Facts";
import { FamilyFrame, FamilyView } from "@/components/FamilyView";
import { FilterChips } from "@/components/FilterChips";
import { FormPanel } from "@/components/FormPanel";
import { KraalPage } from "@/components/frame/KraalPage";
import { Notice } from "@/components/Notice";
import { MessageField } from "@/components/review/MessageField";
import { SectionsField } from "@/components/SectionsField";
import { TextField } from "@/components/TextField";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { PublishDialog } from "./Dialogs";
import { authorizationText, capital, forWhom, held, hours, KINDS, money, placed, save, SECTIONS, shortDay, unsigned, useActivity, when, type Activity, type Kind, type SignUpTerms } from "./data";

const EMPTY: Activity = { id: "nueva", status: "draft", kind: "outing", title: "", sections: ["Tropa"], from: "2026-11-21", fromTime: "10:00", to: "2026-11-21", toTime: "18:00", signups: [], terms: { waitlist: "arrival", hours: 48 } };

/** What is written at the left and, at the right all the time, what the families will get of it. */
export function ActivityFormPage({ id }: { id?: string }) {
  const saved = useActivity(id ?? "");
  const router = useRouter();
  const [draft, setDraft] = useState<Activity>(saved ?? EMPTY);
  const [isPublishing, setPublishing] = useState(false);
  const [done, setDone] = useState<string>();
  const isOut = saved?.status === "published";
  const change = (part: Partial<Activity>) => { setDraft((d) => ({ ...d, ...part })); setDone(undefined); };
  const terms = draft.terms;
  const changeTerms = (part: Partial<SignUpTerms>) => change({ terms: { waitlist: "arrival", hours: 48, ...terms, ...part } });
  const signed = saved ? placed(saved).length - unsigned(saved).length : 0;
  const breaks = isOut && signed > 0 && (["from", "fromTime", "to", "toTime", "place"] as const).some((field) => draft[field] !== saved[field]) || (isOut && draft.terms?.details !== saved.terms?.details);
  const keep = () => { save({ ...draft, id: draft.id === "nueva" ? "nueva-1" : draft.id, signups: breaks ? draft.signups.map((s) => (s.authorization === "signed" ? { ...s, authorization: "to-sign-again" as const } : s)) : draft.signups }); };
  return (
    <KraalPage title={isOut ? "Editar" : saved ? saved.title : "Nueva actividad"} trail={[{ label: "Actividades", href: "/actividades" }, ...(isOut ? [{ label: saved.title, href: `/actividades/${saved.id}` }] : [])]}>
      <DoneNotice text={done} />
      <div className="@container">
        <form noValidate onSubmit={(event) => event.preventDefault()} className="grid items-start gap-6 @min-[60rem]:grid-cols-[minmax(0,1fr)_22rem] @min-[60rem]:gap-4">
          <div className="flex min-w-0 flex-col gap-6 desktop:gap-4">
            <FormPanel>
              {isOut ? (
                <div className="flex flex-col gap-3 border-b border-line pb-5 compact:gap-2">
                  <Facts facts={[{ label: "Tipo", value: KINDS[draft.kind] }, { label: "Para", value: capital(forWhom(draft)) }, { label: "Inscripción", value: terms ? "Sí" : "No" }]} />
                  <p className="text-small text-ink-soft">Esto ya no se cambia, porque está publicada.</p>
                </div>
              ) : (
                <>
                  <ChoiceField label="Tipo" help={draft.kind === "council" ? "Los consejos solo los ve el kraal." : undefined} options={(Object.keys(KINDS) as Kind[]).map((kind) => ({ id: kind, label: KINDS[kind] }))} value={draft.kind} onChange={(kind) => change({ kind, terms: kind === "council" || kind === "meeting" ? undefined : (terms ?? EMPTY.terms) })} />
                  <SectionsField label="A quién va dirigida" sections={SECTIONS.map((name) => ({ id: name, name }))} isForAll={draft.sections.length === 0} sectionIds={new Set(draft.sections)} missing={undefined} onChange={({ isForAll, sectionIds }) => change({ sections: isForAll ? [] : sectionIds ? SECTIONS.filter((name) => sectionIds.has(name)) : ["Tropa"] })} />
                </>
              )}
              <TextField label="Nombre" value={draft.title} maxLength={120} isRequired onChange={(title) => change({ title })} />
              <MessageField label="Qué haremos" audience="Lo leen las familias" rows={3} value={draft.description ?? ""} maxLength={2000} onChange={(description) => change({ description })} />
              <MessageField label="Qué llevar" rows={2} value={draft.bring ?? ""} maxLength={1000} onChange={(bring) => change({ bring })} />
            </FormPanel>
            <FormPanel>
              <h2 className="text-strong">Cuándo y dónde</h2>
              <div className="grid gap-4 tablet:grid-cols-4">
                <Moment label="Empieza" type="date" value={draft.from} onChange={(from) => change({ from, to: draft.to < from ? from : draft.to })} />
                <Moment label="Hora" type="time" value={draft.fromTime ?? ""} onChange={(fromTime) => change({ fromTime })} />
                <Moment label="Termina" type="date" value={draft.to} onChange={(to) => change({ to })} />
                <Moment label="Hora" type="time" value={draft.toTime ?? ""} onChange={(toTime) => change({ toTime })} />
              </div>
              <TextField label="Lugar" value={draft.place ?? ""} maxLength={200} onChange={(place) => change({ place })} />
            </FormPanel>
            {draft.kind !== "council" && (
              <FormPanel>
                {!isOut && <CheckboxRow label="Las familias tienen que inscribirse y firmar la autorización" isChecked={terms !== undefined} onChange={(isOn) => change({ terms: isOn ? EMPTY.terms : undefined })} />}
                {isOut && terms && <h2 className="text-strong">Inscripción</h2>}
                {terms && (
                  <>
                    <div className="grid gap-4 tablet:grid-cols-3">
                      <Moment label="Último día para inscribirse" type="date" value={terms.until ?? ""} onChange={(until) => changeTerms({ until: until || undefined })} />
                      <Moment label="Plazas" type="text" help="Vacío: sin límite" value={terms.places ? String(terms.places) : ""} onChange={(text) => changeTerms({ places: Number(text.replace(/\D/g, "")) || undefined })} />
                      <Moment label="Precio por persona, en euros" type="text" help="Vacío: sin coste" value={terms.price ? String(terms.price) : ""} onChange={(text) => changeTerms({ price: Number(text.replace(/\D/g, "")) || undefined })} />
                    </div>
                    {terms.places && (
                      <div className="grid gap-4 tablet:grid-cols-2">
                        <ChoiceField label="Cuando quede una plaza libre" help={terms.waitlist === "arrival" ? "Se ofrece sola a quien lleva más tiempo esperando." : "La coordinación elige a quién ofrecerla."} options={[{ id: "arrival", label: "Por orden de llegada" }, { id: "coordination", label: "La ofrece la coordinación" }]} value={terms.waitlist} onChange={(waitlist) => changeTerms({ waitlist })} />
                        <SelectField label="Tiempo para aceptarla" options={[24, 48, 72].map((n) => ({ id: String(n), label: `${n} horas` }))} value={String(terms.hours)} onChange={(value) => changeTerms({ hours: Number(value) })} />
                      </div>
                    )}
                    <MessageField label="Algo más que deban autorizar" audience="Se añade a la autorización: un baño, un viaje en autocar…" rows={2} value={terms.details ?? ""} maxLength={2000} onChange={(details) => changeTerms({ details: details || undefined })} />
                  </>
                )}
              </FormPanel>
            )}
            {breaks && (
              <Notice tone="attention" role="status">
                <p className="text-strong">Has cambiado algo que ya está firmado.</p>
                <p>Al guardar, las {signed} firmas que ya tienes dejan de valer y sus familias recibirán un aviso para firmar otra vez. Nadie pierde su plaza.</p>
              </Notice>
            )}
            <div className="flex flex-col gap-2 tablet:flex-row">
              {isOut
                ? <Button variant="primary" size="lg" onClick={() => { keep(); router.push(`/actividades/${saved.id}`); }}>{breaks ? "Guardar y pedir las firmas" : "Guardar"}</Button>
                : <><Button variant="primary" size="lg" onClick={() => setPublishing(true)}>Publicar</Button><Button size="lg" onClick={() => { keep(); setDone("Borrador guardado. Solo lo ve quien puede publicarlo."); }}>Guardar borrador</Button></>}
            </div>
          </div>
          <div className="@min-[60rem]:sticky @min-[60rem]:top-4"><Preview activity={draft} /></div>
        </form>
      </div>
      {isPublishing && <PublishDialog activity={{ ...draft, title: draft.title || "sin nombre" }} onClose={() => setPublishing(false)} onConfirm={() => { save({ ...draft, id: draft.id === "nueva" ? "nueva-1" : draft.id, status: "published", title: draft.title || "Actividad sin nombre" }); router.push("/actividades"); }} />}
    </KraalPage>
  );
}

function Moment({ label, help, onChange, ...input }: { label: string; help?: string; type: string; value: string; onChange: (value: string) => void }) {
  const id = useId();
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input id={id} {...input} inputMode={input.type === "text" ? "numeric" : undefined} aria-describedby={help && `${id}-help`} onChange={(event) => onChange(event.target.value)} />
      {help && <p id={`${id}-help`} className="text-small text-ink-soft">{help}</p>}
    </Field>
  );
}

/** The two things a family gets: the activity, as in its app, and the text it will sign. */
export function Preview({ activity }: { activity: Activity }) {
  const [side, setSide] = useState<"activity" | "authorization">("activity");
  const { terms } = activity;
  if (activity.kind === "council") return <Notice><p>Las familias no verán nada de esto.</p></Notice>;
  return (
    <FamilyView icon={Smartphone} title="Así lo verán las familias">
      {terms && <FilterChips look="answer" label="Qué ver" options={[{ id: "activity", label: "La actividad" }, { id: "authorization", label: "La autorización" }]} value={side} onChange={setSide} />}
      {terms && side === "authorization" ? (
        <FamilyFrame>{authorizationText(activity).map((text) => <p key={text} className="whitespace-pre-line">{text}</p>)}</FamilyFrame>
      ) : (
        <FamilyFrame top={
          <div className="flex flex-col gap-2 bg-brand p-4 pt-6 text-on-brand">
            <p className="text-title">{activity.title || "Sin nombre"}</p>
            <p className="text-heading">{when(activity)}</p>
            <p>{activity.kind === "general" ? `Para ${forWhom(activity)}` : `${KINDS[activity.kind]} de ${forWhom(activity)}`}</p>
          </div>
        }>
          <Facts facts={[{ label: "Horario", value: hours(activity) }, { label: "Lugar", value: activity.place || "Sin decidir" }]} />
          {terms && <Facts size="narrow" facts={[{ label: "Precio", value: money(terms.price) }, ...(terms.until ? [{ label: "Plazo hasta", value: shortDay(terms.until) }] : []), ...(terms.places ? [{ label: "Plazas", value: `Quedan ${terms.places - held(activity).length}` }] : [])]} />}
          {activity.description && <p>{activity.description}</p>}
          {activity.bring && <Facts facts={[{ label: "Qué llevar", value: activity.bring }]} />}
          {!terms && <p className="text-strong">No hace falta inscribirse.</p>}
        </FamilyFrame>
      )}
    </FamilyView>
  );
}
