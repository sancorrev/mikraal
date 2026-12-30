"use client";

import { useId, useState } from "react";
import { SelectField } from "@/components/ChoiceField";
import { ReviewDialog } from "@/components/review/ReviewDialog";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogFooter, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { forWhom, held, inLine, placed, plural, type Activity } from "./data";

interface DecisionProps {
  title: string;
  confirm: string;
  back?: string;
  onClose: () => void;
  onConfirm: () => void;
  children: React.ReactNode;
}

function Decision({ title, confirm, back = "Volver", onClose, onConfirm, children }: DecisionProps) {
  return (
    <ReviewDialog isOpen onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogTitle>{title}</DialogTitle>
      {children}
      <DialogFooter>
        <Button size="lg" onClick={onClose}>{back}</Button>
        <Button size="lg" variant="primary" onClick={() => { onConfirm(); onClose(); }}>{confirm}</Button>
      </DialogFooter>
    </ReviewDialog>
  );
}
const Bullets = ({ items }: { items: string[] }) => <ul className="flex list-disc flex-col gap-2 pl-5">{items.map((text) => <li key={text}>{text}</li>)}</ul>;

type Asked = { onClose: () => void; activity: Activity };

export const PublishDialog = ({ activity, onClose, onConfirm }: Asked & { onConfirm: () => void }) => (
  <Decision title={`¿Publicar «${activity.title}»?`} confirm="Publicar" onClose={onClose} onConfirm={onConfirm}>
    <DialogDescription>{activity.kind === "council" ? "Solo la verá el kraal." : `La verán las familias de ${forWhom(activity)} y les llegará un aviso.`}</DialogDescription>
    <Bullets items={["Después podrás cambiar los textos, la fecha, el lugar, el precio y las plazas.", "No podrás cambiar el tipo, las secciones ni si lleva inscripción."]} />
  </Decision>
);

export const CancelDialog = ({ activity, onClose, onConfirm }: Asked & { onConfirm: () => void }) => (
  <Decision title={`¿Cancelar «${activity.title}»?`} confirm="Cancelar la actividad" back="No cancelar" onClose={onClose} onConfirm={onConfirm}>
    <DialogDescription>No se puede deshacer.</DialogDescription>
    <Bullets items={["Las familias recibirán un aviso y la verán en su calendario como cancelada.", ...(activity.terms ? [`Se quedan sin plaza ${plural(placed(activity).length, "educando", "educandos")}.`] : []), ...(activity.terms?.price ? ["mikraal no devuelve dinero. Lo que ya se haya pagado lo devuelve el grupo."] : [])]} />
  </Decision>
);

export const OfferDialog = ({ activity, name, onClose, onConfirm }: Asked & { name: string; onConfirm: () => void }) => (
  <Decision title={`¿Ofrecer la plaza a ${name}?`} confirm="Ofrecer plaza" onClose={onClose} onConfirm={onConfirm}>
    <DialogDescription>Su familia recibirá un aviso y tendrá {activity.terms?.hours} horas para firmar. Si no contesta, la plaza vuelve a quedar libre y podrás ofrecérsela a otra persona.</DialogDescription>
  </Decision>
);

/** Only the number: it is what is most often changed when a list fills up. */
export function PlacesDialog({ activity, onClose, onConfirm }: Asked & { onConfirm: (places: number) => void }) {
  const id = useId();
  const taken = held(activity).length, waiting = inLine(activity).filter((s) => s.status === "waiting").length;
  const [places, setPlaces] = useState(String(activity.terms?.places ?? ""));
  const extra = Number(places) - taken;
  return (
    <Decision title="Cambiar las plazas" confirm="Guardar" onClose={onClose} onConfirm={() => onConfirm(Number(places))}>
      <Field>
        <FieldLabel htmlFor={id}>Plazas</FieldLabel>
        <Input id={id} inputMode="numeric" value={places} onChange={(event) => setPlaces(event.target.value.replace(/\D/g, ""))} aria-describedby={`${id}-help`} />
      </Field>
      <p id={`${id}-help`} role="status" className="text-small text-ink-soft">
        {extra < 0 ? `Ya hay ${taken} ocupadas: nadie la pierde, pero no entrará nadie más.` : extra === 0 ? `Están todas ocupadas.` : waiting && activity.terms?.waitlist === "arrival" ? `Se ofrecerán ${Math.min(extra, waiting)} a quien lleva más tiempo esperando.` : `Quedarán ${extra} libres.`}
      </p>
    </Decision>
  );
}

const TROOP = ["Lucía Herrero", "Iker Prieto", "Nora Molina", "Claudia Ibáñez"];
export function SignUpDialog({ activity, onClose, onConfirm }: Asked & { onConfirm: (name: string) => void }) {
  const [name, setName] = useState(TROOP[0]!);
  return (
    <Decision title="Inscribir a alguien de Tropa" confirm="Inscribir" onClose={onClose} onConfirm={() => onConfirm(name)}>
      <SelectField label="Educando" options={TROOP.map((label) => ({ id: label, label }))} value={name} onChange={setName} />
      <DialogDescription>Le guardamos la plaza y avisamos a su familia. No contará como que va a «{activity.title}» hasta que firmen la autorización.</DialogDescription>
    </Decision>
  );
}

export const reminded = (activity: Activity, families: number) => `Hemos recordado a ${plural(families, "familia", "familias")} que falta su firma en «${activity.title}». Mañana podrás volver a hacerlo.`;
