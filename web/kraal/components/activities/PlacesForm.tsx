import { useId, useRef, useState } from "react";
import { activities } from "@/lib/activities";
import { taken } from "@/lib/activities/describe";
import { isPlaces, withPlaces } from "@/lib/activities/draft";
import type { Activity } from "@/lib/activities/types";
import type { Translate } from "@/lib/i18n";
import { Missing } from "../Missing";
import { DecisionForm } from "../review/DecisionForm";
import { useTexts } from "../Texts";
import { Field, FieldLabel } from "../ui/field";
import { Input } from "../ui/input";
import type { DecidingProps } from "./AskedDialog";
import { meanwhile } from "./meanwhile";

/** Only the number: it is what is most often changed when a list fills up. */
export function PlacesForm({ activity, onDone, onOvertaken }: DecidingProps) {
  const t = useTexts();
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [places, setPlaces] = useState(String(activity.signUp?.places ?? ""));
  const [gap, setGap] = useState<string>();
  const what = whatFollows(t, activity, places);

  function save() {
    if (what.isWrong) {
      setGap(what.text);
      field.current?.focus();
      return undefined;
    }
    return meanwhile(t, () => activities.edit(activity.id, withPlaces(activity, places)));
  }

  return (
    <DecisionForm
      title={t("activities.places.title")}
      description={t("activities.places.text")}
      confirmLabel={t("activities.places.save")}
      onConfirm={save}
      onDone={() => onDone(whatIsDone(t, places))}
      onOvertaken={onOvertaken}
    >
      <Field>
        <FieldLabel htmlFor={id}>{t("activities.places")}</FieldLabel>
        <Input
          ref={field}
          id={id}
          inputMode="numeric"
          autoComplete="off"
          maxLength={4}
          value={places}
          aria-invalid={gap ? true : undefined}
          aria-describedby={gap ? `${id}-gap` : `${id}-help`}
          onChange={(event) => {
            setPlaces(event.target.value);
            setGap(undefined);
          }}
        />
      </Field>
      <Missing id={`${id}-gap`} text={gap} />
      <p id={`${id}-help`} role="status" className="text-small text-ink-soft empty:hidden">
        {!gap && what.text}
      </p>
    </DecisionForm>
  );
}

function whatIsDone(t: Translate, places: string) {
  if (!places.trim()) return t("activities.places.done.noLimit");
  const count = Number(places);
  return count === 1 ? t("activities.places.done.one") : t("activities.places.done.many", { count });
}

/** What happens with that number, before saving it; or why it cannot be. */
function whatFollows(t: Translate, { signUp, signups }: Activity, places: string): { text: string; isWrong?: true } {
  if (!places.trim()) return { text: t("activities.places.noLimit") };
  if (!isPlaces(places)) return { text: t("activities.form.not-places"), isWrong: true };
  const [held, waiting] = signups ? [taken(signups), signups.waiting] : [0, 0];
  const free = Number(places) - held;
  if (free < 0) return { text: held === 1 ? t("activities.places.fewer.one") : t("activities.places.fewer.many", { count: held }), isWrong: true };
  if (free === 0) return { text: t("activities.places.same") };
  if (signUp?.waitlist === "arrival" && waiting > 0) {
    const offered = Math.min(free, waiting);
    return { text: offered === 1 ? t("activities.places.offered.one") : t("activities.places.offered.many", { count: offered }) };
  }
  return { text: free === 1 ? t("activities.places.free.one") : t("activities.places.free.many", { count: free }) };
}
