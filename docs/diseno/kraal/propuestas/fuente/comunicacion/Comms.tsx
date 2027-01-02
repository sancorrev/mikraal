"use client";

import { FileText, Paperclip, Plus, Send, Smartphone, Undo2, X } from "lucide-react";
import { useState } from "react";
import type { ActivityDates } from "@/lib/activities/types";
import { DateCell, DateLeaf } from "../activities/DateMark";
import { BrandPanel } from "../BrandPanel";
import { CheckboxRow } from "../CheckboxRow";
import { ChoiceField, SelectField } from "../ChoiceField";
import { DataTable } from "../DataTable";
import { DoneNotice } from "../DoneNotice";
import { Facts } from "../Facts";
import { FamilyFrame, FamilyView } from "../FamilyView";
import { FilterSelect } from "../FilterSelect";
import { FormPanel } from "../FormPanel";
import { KraalPage } from "../frame/KraalPage";
import { Meter } from "../Meter";
import { QuietMosaic } from "../mosaic/QuietMosaic";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { DecisionForm } from "../review/DecisionForm";
import { MessageField } from "../review/MessageField";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { SectionsField } from "../SectionsField";
import { ShortField } from "../ShortField";
import { StatusChip, StatusText, type Status } from "../StatusChip";
import { Toolbar, ToolbarDivider } from "../Toolbar";
import { Button } from "../ui/button";

const HOME = "/comunicacion";
const COMMS = { label: "Comunicación", href: HOME };
const none = () => {};
const never = async () => undefined;
const SECTIONS = [{ id: "b", name: "Castores" }, { id: "c", name: "Manada" }, { id: "t", name: "Tropa" }, { id: "r", name: "Clan" }];
const on = (startDate: string) => ({ startDate, endDate: startDate }) as ActivityDates;

/** Both places in one control, as the kinds of request. */
const Where = ({ at }: { at: "board" | "notices" }) => (
  <>
    <FilterSelect label="Ver" options={[{ id: "board", label: "Tablón" }, { id: "notices", label: "Avisos de sección" }]} value={at} onChange={none} />
    <ToolbarDivider />
  </>
);
const EVERY = { id: "all", label: "Todas" };

const pinned: Status = { kind: "done", label: "En el tablón" };
const scheduled: Status = { kind: "neutral", label: "Programado", detail: "sáb 7 nov, 9:00" };
const draft: Status = { kind: "action", label: "Borrador" };
const over: Status = { kind: "note", label: "Ya pasó" };
const BOARD = [
  { id: "1", day: "2026-11-09", title: "Reunión del campamento de Navidad", who: "Manada", state: draft },
  { id: "2", day: "2026-11-14", title: "Acampada de otoño", who: "Manada y Tropa", state: pinned, asks: "Pide confirmación" },
  { id: "3", day: "2026-11-20", title: "Asamblea de familias", who: "Todo el grupo", state: pinned },
  { id: "4", day: "2026-12-12", title: "Festival de Navidad", who: "Todo el grupo", state: scheduled, asks: "Pide confirmación" },
  { id: "5", day: "2026-10-24", title: "Recogida de alimentos", who: "Todo el grupo", state: over },
];

export function BoardPage({ done }: { done?: string }) {
  return (
    <KraalPage title="Comunicación" action={{ label: "Nuevo anuncio", icon: Plus, href: `${HOME}/anuncio/nuevo` }}>
      <div className="flex flex-col gap-5 desktop:gap-4">
        <DoneNotice text={done} />
        <Toolbar>
          <Where at="board" />
          <FilterSelect label="Sección" options={[EVERY]} value="all" every="all" onChange={none} />
          <FilterSelect label="Estado" options={[{ id: "all", label: "Todos" }]} value="all" every="all" onChange={none} />
        </Toolbar>
        <DataTable
          label="Tablón" rows={BOARD} rowId={(a) => a.id} rowName={(a) => a.title} rowHref={() => `${HOME}/anuncio`} footer="5 anuncios"
          columns={[
            { id: "d", header: "Fecha", width: 8, cell: (a) => <DateCell dates={on(a.day)} /> },
            { id: "t", header: "Anuncio", width: 17, cell: (a) => <span className="text-strong">{a.title}</span> },
            { id: "w", header: "Para quién", width: 9, cell: (a) => a.who },
            { id: "c", header: "Lectura", width: 9, cell: (a) => a.asks ?? <span className="text-ink-soft">Sin pedir confirmación</span> },
            { id: "s", header: "Estado", width: 13, cell: (a) => <StatusChip {...a.state} /> },
          ]}
          inBrief={(a) => ({ lead: <DateLeaf dates={on(a.day)} />, details: [{ text: a.who }, ...(a.asks ? [{ text: a.asks }] : [])], statuses: [a.state] })}
        />
      </div>
    </KraalPage>
  );
}

const TEXT = "Salimos el sábado 14 a las 9:00 desde el local y volvemos el domingo 15 a las 13:00.\n\nHace falta saco de dormir, linterna, cantimplora y la comida del sábado. El resto la pone el grupo.\n\nSi alguien no viene, dilo a su kraal antes del miércoles.";
const FILES = [{ name: "Lista de material", kind: "PDF, 240 KB" }, { name: "Cómo llegar", kind: "Imagen, 1,1 MB" }];
const CONFIRMED = [
  { name: "Carmen Herrero Gil", at: "Hoy, 8:42" },
  { name: "Sergio Campos Vela", at: "Ayer, 21:15" },
  { name: "Julia Molina Prat", at: "Mié 4 nov, 19:03", before: true },
  { name: "Andrés Vidal Mora", at: "Mié 4 nov, 18:50", before: true },
];

export function AnnouncementPage({ state = "published", isWithdrawing = false }: { state?: "published" | "draft"; isWithdrawing?: boolean }) {
  const [isOpen, setIsOpen] = useState(isWithdrawing);
  const isDraft = state === "draft";
  return (
    <KraalPage title="Acampada de otoño" trail={[COMMS]} action={isDraft ? { label: "Publicar", icon: Send, onSelect: none } : undefined}>
      <PageLayout
        summary={
          isDraft ? (
            <Section level={2} title="Sin publicar"><StatusText {...draft} /><p>Nadie lo ve todavía. Al publicarlo llegará a 41 familias.</p></Section>
          ) : (
            <>
              <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
                <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]"><p className="text-title tabular-nums">49</p><p>personas lo han leído</p></div>
              </BrandPanel>
              <Section level={2} title="Cómo ha llegado">
                <Facts size="lines" facts={[{ label: "Enviado a", value: "58 personas de 41 familias" }, { label: "Les ha llegado", value: "56" }, { label: "No ha llegado", value: "2. Lo tienen en la app" }, { label: "Sin nadie", value: "3 educandos no tienen a quien reciba avisos" }]} />
              </Section>
            </>
          )
        }
        actions={
          <Section level={2} title="Anuncio">
            <Facts size="lines" facts={[{ label: "Para", value: "Manada y Tropa" }, { label: "Publicado", value: isDraft ? "No" : "Mié 4 nov, 18:30, por Marta Ibáñez" }, { label: "Fijado hasta", value: "Sáb 14 nov" }, { label: "Recordatorio", value: "Jue 12 nov, 9:00" }]} />
            <Button>Editar</Button>
            <Button onClick={() => setIsOpen(true)}>{isDraft ? "Descartar borrador" : "Retirar del tablón"}</Button>
          </Section>
        }
      >
        <Section level={2} title="Lo que leen las familias">
          <Facts facts={[{ label: "Día", value: "Sáb 14 nov 2026" }, { label: "Hora", value: "A las 9:00" }, { label: "Lugar", value: "Local del grupo" }]} />
          <p className="max-w-reading-max whitespace-pre-line">{TEXT}</p>
          <ul className="flex flex-col divide-y divide-line border-t border-line">
            {FILES.map((f) => (
              <li key={f.name} className="flex items-center gap-3 py-2 last:pb-0">
                <FileText aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0 text-ink-soft" />
                <span className="min-w-0 flex-1"><span className="block text-strong">{f.name}</span><span className="text-small text-ink-soft">{f.kind}</span></span>
                <Button size="sm" variant="ghost">Abrir</Button>
              </li>
            ))}
          </ul>
        </Section>
        {!isDraft && (
          <Section level={2} title="Han confirmado que lo han leído" note="32 personas">
            <ul className="flex flex-col divide-y divide-line">
              {CONFIRMED.map((c) => (
                <li key={c.name} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2 first:pt-0">
                  <span className="text-strong">{c.name}</span>
                  <span className="text-small text-ink-soft">{c.at}{c.before && ". Antes del último cambio"}</span>
                </li>
              ))}
            </ul>
            <Button size="sm" className="self-start">Ver los 32</Button>
          </Section>
        )}
      </PageLayout>
      <ReviewDialog isOpen={isOpen} onOpenChange={setIsOpen}>
        <DecisionForm title="Retirar «Acampada de otoño»" description="Las familias dejarán de verlo, con sus adjuntos, y no saldrá el recordatorio. Los avisos que ya han recibido no se pueden borrar. No se puede deshacer." confirmLabel="Retirar del tablón" onConfirm={never} onDone={none} />
      </ReviewDialog>
    </KraalPage>
  );
}

export function NewAnnouncementPage({ isPublishing = false, isLater = false }: { isPublishing?: boolean; isLater?: boolean }) {
  const [isOpen, setIsOpen] = useState(isPublishing);
  const [when, setWhen] = useState<"now" | "later">(isLater ? "later" : "now");
  return (
    <KraalPage title="Nuevo anuncio" trail={[COMMS]}>
      <PageLayout
        actions={
          <>
            <FamilyView icon={Smartphone} title="Cómo lo verá la familia">
              <FamilyFrame>
                <div><p className="text-strong">Acampada de otoño</p><p className="text-small text-ink-soft">Manada y Tropa</p></div>
                <p>Sáb 14 nov 2026, a las 9:00<br />Local del grupo</p>
                <p className="whitespace-pre-line">{TEXT}</p>
                <p className="flex items-center gap-2"><Paperclip aria-hidden="true" strokeWidth={1.75} className="size-icon-sm text-ink-soft" />Lista de material</p>
                <p className="text-strong">Confirmar que lo he leído</p>
              </FamilyFrame>
              <p className="text-small text-ink-soft">El móvil y el correo solo dicen que hay un anuncio nuevo. Se lee en la app.</p>
            </FamilyView>
            <Button variant="primary" size="lg" onClick={() => setIsOpen(true)}>Revisar y publicar</Button>
            <Button size="lg">Guardar borrador</Button>
          </>
        }
      >
        <FormPanel>
          <ShortField field="t" label="Título" value="Acampada de otoño" missing={undefined} onChange={none} />
          <div className="grid gap-4 tablet:grid-cols-[2fr_1fr_1fr]">
            <ShortField field="d" type="date" label="Día" value="2026-11-14" help="Queda fijado arriba hasta ese día" missing={undefined} onChange={none} />
            <ShortField field="s" type="time" label="Empieza (opcional)" value="09:00" missing={undefined} onChange={none} />
            <ShortField field="e" type="time" label="Acaba (opcional)" value="" missing={undefined} onChange={none} />
          </div>
          <ShortField field="p" label="Lugar (opcional)" value="Local del grupo" missing={undefined} onChange={none} />
          <MessageField label="Texto" rows={7} value={TEXT} maxLength={4000} audience="No pongas datos de salud ni nombres de educandos" onChange={none} />
          <div className="flex flex-col gap-2">
            <p className="text-strong">Adjuntos</p>
            <p className="flex items-center gap-3 border-b border-line pb-2"><FileText aria-hidden="true" strokeWidth={1.75} className="size-icon-md shrink-0 text-ink-soft" /><span className="min-w-0 flex-1">Lista de material <span className="text-small text-ink-soft">PDF, 240 KB</span></span><Button size="icon" variant="ghost" aria-label="Quitar Lista de material"><X aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" /></Button></p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2"><Button size="sm"><Plus aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />Añadir archivo</Button><span className="text-small text-ink-soft">PDF, JPG o PNG. Hasta 5, de 10 MB cada uno</span></div>
          </div>
        </FormPanel>
        <FormPanel>
          <SectionsField label="Para quién" sections={SECTIONS} isForAll={false} sectionIds={new Set(["c", "t"])} missing={undefined} onChange={none} />
          <div className="flex flex-col"><CheckboxRow label="Pedir que confirmen que lo han leído" isChecked onChange={none} /><p className="text-small text-ink-soft">Verás quién lo ha confirmado. No es una firma.</p></div>
          <div className="tablet:max-w-[16rem]"><ShortField field="r" type="date" label="Recordarlo el día (opcional)" value="2026-11-12" help="Una sola vez, a las 9:00" missing={undefined} onChange={none} /></div>
        </FormPanel>
      </PageLayout>
      <ReviewDialog isOpen={isOpen} onOpenChange={setIsOpen}>
        <DecisionForm title="Publicar «Acampada de otoño»" description="Llegará a 58 personas de 41 familias, de Manada y Tropa." confirmLabel={when === "now" ? "Publicar ahora" : "Programar"} onConfirm={never} onDone={none}>
          <div className="flex flex-col gap-4">
            <ChoiceField label="Cuándo" options={[{ id: "now", label: "Ahora" }, { id: "later", label: "Otro día" }]} value={when} onChange={setWhen} />
            {when === "later" && <div className="grid gap-4 tablet:grid-cols-2"><ShortField field="pd" type="date" label="Día" value="2026-11-07" missing={undefined} onChange={none} /><ShortField field="ph" type="time" label="Hora del grupo" value="09:00" missing={undefined} onChange={none} /></div>}
            <p className="text-small text-ink-soft">Después podrás corregir el texto, la fecha y los adjuntos, pero no para quién es ni si pide confirmación. Corregirlo no avisa otra vez.</p>
            <p className="text-small text-ink-soft">3 educandos no tienen a nadie que reciba avisos.</p>
          </div>
        </DecisionForm>
      </ReviewDialog>
    </KraalPage>
  );
}

const NOTICES = [
  { id: "1", text: "El sábado quedamos a las 10:00 en la puerta del local, no en el parque. Terminamos a la misma hora.", section: "Tropa", by: "Nuria Pardo", at: "Hoy, 18:10", read: 21, to: 38 },
  { id: "2", text: "Traed el sábado una camiseta vieja: vamos a pintar.", section: "Tropa", by: "Alba Morales", at: "Mar 3 nov, 17:32", read: 35, to: 38 },
  { id: "3", text: "Este fin de semana no hay reunión por el puente.", section: "Tropa", by: "Nuria Pardo", at: "Mié 28 oct, 20:05", read: 37, to: 38 },
];

export function NoticesPage({ done, canSend = true }: { done?: string; canSend?: boolean }) {
  return (
    <KraalPage title="Comunicación" action={canSend ? { label: "Enviar aviso", icon: Send, href: `${HOME}/aviso/nuevo` } : undefined}>
      <div className="flex flex-col gap-5 desktop:gap-4">
        <DoneNotice text={done} />
        <Toolbar><Where at="notices" /></Toolbar>
        <DataTable
          label="Avisos de sección" rows={NOTICES} rowId={(n) => n.id} rowName={(n) => `${n.section}, ${n.at.toLowerCase()}`} rowHref={() => `${HOME}/aviso`} footer="3 avisos"
          columns={[
            { id: "t", header: "Aviso", width: 24, cell: (n) => <span className="line-clamp-1">{n.text}</span> },
            { id: "s", header: "Sección", width: 6, cell: (n) => n.section },
            { id: "b", header: "Enviado", width: 11, cell: (n) => <><span className="block">{n.at}</span><span className="block text-small text-ink-soft">{n.by}</span></> },
            { id: "r", header: "Leído", width: 9, cell: (n) => <span className="flex max-w-[10rem] flex-col gap-1"><span className="tabular-nums">{n.read} de {n.to}</span><Meter value={n.read} max={n.to} tone="settled" /></span> },
          ]}
          inBrief={(n) => ({ aside: undefined, details: [{ text: n.text }, { text: `${n.by}. Leído por ${n.read} de ${n.to}` }], statuses: [] })}
        />
      </div>
    </KraalPage>
  );
}

export function NewNoticePage({ isSending = false }: { isSending?: boolean }) {
  const [isOpen, setIsOpen] = useState(isSending);
  const text = NOTICES[0]!.text;
  return (
    <KraalPage title="Enviar aviso" trail={[COMMS]}>
      <PageLayout
        actions={
          <>
            <FamilyView icon={Smartphone} title="Qué recibe la familia">
              <div className="flex flex-col gap-1"><h3 className="text-label text-ink-soft">En el móvil y en el correo</h3><FamilyFrame><p className="text-strong">Tropa · Nuevo aviso</p></FamilyFrame></div>
              <div className="flex flex-col gap-1"><h3 className="text-label text-ink-soft">Al abrir la app</h3><FamilyFrame><p className="text-strong">Tropa</p><p>{text}</p><p className="text-small text-ink-soft">Nuria Pardo</p></FamilyFrame></div>
            </FamilyView>
            <Button variant="primary" size="lg" onClick={() => setIsOpen(true)}>Enviar a 28 familias</Button>
            <p className="text-small text-ink-soft">2 educandos no tienen a nadie que reciba avisos.</p>
          </>
        }
      >
        <FormPanel>
          <SelectField label="Sección" options={[{ id: "t", label: "Tropa" }, { id: "c", label: "Manada" }]} value="t" onChange={none} />
          <MessageField label="Aviso" rows={6} value={text} maxLength={2000} audience="No pongas datos de salud ni nombres de educandos: lo leen todas las familias" onChange={none} />
        </FormPanel>
      </PageLayout>
      <ReviewDialog isOpen={isOpen} onOpenChange={setIsOpen}>
        <DecisionForm title="Enviar a 28 familias de Tropa" description="Lo recibirán ahora mismo 38 personas. Después no se puede cambiar ni retirar." confirmLabel="Enviar aviso" onConfirm={never} onDone={none}>
          <FamilyFrame><p>{text}</p></FamilyFrame>
        </DecisionForm>
      </ReviewDialog>
    </KraalPage>
  );
}

export function NoticePage() {
  return (
    <KraalPage title="Aviso de Tropa" trail={[COMMS, { label: "Avisos de sección", href: `${HOME}/avisos` }]}>
      <PageLayout
        summary={
          <>
            <BrandPanel ornament={<QuietMosaic className="absolute inset-y-0 right-0 h-full w-[36%]" />}>
              <div className="flex min-h-[5rem] flex-col justify-end pr-[40%]"><p className="text-title tabular-nums">21 de 38</p><p>personas lo han leído</p></div>
            </BrandPanel>
            <Section level={2} title="Cómo ha llegado">
              <Facts size="lines" facts={[{ label: "Enviado a", value: "28 familias" }, { label: "Les ha llegado", value: "35" }, { label: "Enviándose", value: "1" }, { label: "No ha llegado", value: "2. Lo tienen en la app" }, { label: "Sin nadie", value: "2 educandos" }]} />
            </Section>
          </>
        }
      >
        <Section level={2} title="Nuria Pardo" note="Hoy, 18:10"><p className="max-w-reading-max">{NOTICES[0]!.text}</p></Section>
        <Notice><p>Un aviso enviado no se puede cambiar. Si hay un error, envía otro.</p></Notice>
      </PageLayout>
    </KraalPage>
  );
}

/** In the settings, next to the link of the group. */
export function GroupEmail({ state }: { state: "none" | "connected" | "disconnected" }) {
  return (
    <Section level={2} title="Correo del grupo">
      {state === "none" && (
        <>
          <p>Los correos a las familias salen ahora de la dirección de mikraal. Conecta la cuenta del grupo para que salgan de la vuestra.</p>
          <div className="flex flex-wrap gap-2"><Button>Conectar con Google</Button><Button>Conectar con Microsoft</Button></div>
          <p className="text-small text-ink-soft">mikraal solo podrá enviar. No podrá leer vuestro correo.</p>
        </>
      )}
      {state === "connected" && (
        <>
          <StatusText kind="done" label="Conectado" />
          <Facts size="lines" facts={[{ label: "Cuenta", value: "familias@brezo214.example" }, { label: "Con", value: "Google" }, { label: "Desde", value: "12 oct 2026" }]} />
          <Button className="self-start"><Undo2 aria-hidden="true" strokeWidth={1.75} className="size-icon-sm" />Desconectar</Button>
        </>
      )}
      {state === "disconnected" && (
        <>
          <StatusText kind="action" label="Google ha dejado de aceptar la cuenta" />
          <p>Desde el 3 nov, los correos salen de la dirección de mikraal. A las familias les siguen llegando.</p>
          <Button className="self-start">Volver a conectar</Button>
        </>
      )}
    </Section>
  );
}
