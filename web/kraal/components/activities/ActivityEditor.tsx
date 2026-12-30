"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { activities } from "@/lib/activities";
import { isClosed, taken } from "@/lib/activities/describe";
import {
  activityGap, draftOf, FIELD_OF, firstDraft, isSameDraft, lateGap, lateGapOf, rebased, takesSignUps, unsavedOf, withChange,
  type ActivityDraft, type ActivityField, type ActivityGap,
} from "@/lib/activities/draft";
import { keep } from "@/lib/activities/keep";
import { ACTIVITIES, activityHref, editActivityHref } from "@/lib/activities/routes";
import type { Activity, ManagesFor } from "@/lib/activities/types";
import { Overtaken } from "@/lib/requests/overtaken";
import { useAction } from "@/lib/use-action";
import { uuidv7 } from "@/lib/uuid";
import { DoneNotice } from "../DoneNotice";
import { useDraft } from "../frame/Drafts";
import { useToday } from "../frame/use-today";
import { Notice } from "../Notice";
import { ProblemText } from "../ProblemText";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { ActivityFields } from "./ActivityFields";
import { ActivityPreview, type PreviewSide } from "./ActivityPreview";
import { meanwhile } from "./meanwhile";
import { PublishForm } from "./PublishForm";
import { useAuthorization } from "./use-authorization";

interface ActivityEditorProps {
  managesFor: ManagesFor;
  /** Missing for a new one. */
  loaded?: Activity;
}

/** What is written at the left and, at the right all the time, what the families will get of it. */
export function ActivityEditor({ managesFor, loaded }: ActivityEditorProps) {
  const t = useTexts();
  const router = useRouter();
  const today = useToday();
  const form = useRef<HTMLFormElement>(null);
  // One for each form: saving it twice, or again after losing the answer, makes one.
  const [newId] = useState(() => uuidv7());
  /** What the changes are made over. */
  const [saved, setSaved] = useState(loaded);
  const [written, setWritten] = useDraft<ActivityDraft>(`activity:${saved?.id ?? "new"}`);
  const [wasKept, setWasKept] = useState(written !== undefined);
  const [gap, setGap] = useState<ActivityGap>();
  const [said, setSaid] = useState<string>();
  const [overtaken, setOvertaken] = useState<string>();
  /** The signatures the server has just said that would stop counting, when the page did not know yet. */
  const [toRepeat, setToRepeat] = useState<number>();
  const [side, setSide] = useState<PreviewSide>("activity");
  const [asking, setAsking] = useState<"publish" | "discard">();

  const before = saved ? draftOf(saved) : firstDraft(managesFor);
  const draft = written ?? before;
  const published = saved?.status === "published" ? saved : undefined;
  const held = published?.signups ? taken(published.signups) : 0;
  const unsaved = unsavedOf(draft, saved?.id);
  const [authorization, reloadAuthorization] = useAuthorization(published?.signUp || side === "authorization" ? unsaved : undefined);
  const known = published && unsaved && authorization.status === "ready" ? authorization.data.signaturesToRepeat : 0;
  const repeated = toRepeat ?? known;

  const forget = () => {
    setWritten(undefined);
    setWasKept(false);
  };
  const change = (part: Partial<ActivityDraft>) => {
    setWritten(withChange(draft, part));
    setGap(undefined);
    setSaid(undefined);
    setToRepeat(undefined);
  };
  const missingIn = (field: ActivityField) => (gap && FIELD_OF[gap] === field ? t(`activities.form.${gap}`, { count: held }) : undefined);

  /** Says what is missing and goes there. */
  function isReady(late?: ActivityGap): boolean {
    const missing = activityGap(draft, held) ?? late;
    setGap(missing);
    setSaid(undefined);
    if (!missing) return true;
    form.current?.querySelector<HTMLElement>(`[data-field="${FIELD_OF[missing]}"] :is(input, textarea, button[role=checkbox])`)?.focus();
    return false;
  }

  /** From here on, what is written is what the server has. */
  const store = async () => {
    let kept: Activity | undefined;
    await meanwhile(t, async () => void (kept = await keep(activities, newId, draft, saved)), { "activity-changed": "activities.form.overtaken" });
    forget();
    setSaved(kept);
    return kept!;
  };

  const saving = useAction(async () => {
    try {
      if (published && unsaved) {
        const { signaturesToRepeat } = await activities.preview(unsaved, new AbortController().signal);
        // It is said before it is done: the next time it is pressed, it is known.
        if (signaturesToRepeat > repeated) return setToRepeat(signaturesToRepeat);
      }
      const kept = await store();
      if (published) return router.replace(activityHref(kept.id));
      setSaid(t("activities.form.saved"));
      // Reloading the page comes back to it.
      window.history.replaceState(null, "", editActivityHref(kept.id));
    } catch (error) {
      if (!(error instanceof Overtaken)) throw error;
      setOvertaken(error.what);
    }
  });

  function save() {
    if (!isReady(published && lateGapOf(draft, before, today))) return;
    if (published && isSameDraft(draft, before)) return setSaid(t("activities.form.noChange"));
    void saving.run();
  }

  /** Over how it is now. If nothing can be changed any more, it is seen as it has ended up. */
  const goOn = useAction(async () => {
    const now = await activities.one(saved?.id ?? newId, new AbortController().signal);
    setAsking(undefined);
    setOvertaken(undefined);
    if (isClosed(now, today)) {
      forget();
      return router.replace(activityHref(now.id));
    }
    setWritten(rebased(draft, saved ?? now, now));
    setSaved(now);
  });

  return (
    <div className="flex flex-col gap-6 desktop:gap-4">
      {wasKept && (
        <Notice
          action={
            <Button
              size="sm"
              onClick={() => {
                forget();
                form.current?.querySelector<HTMLElement>("input")?.focus();
              }}
            >
              {t("activities.form.discard")}
            </Button>
          }
        >
          <p>{t("activities.form.kept")}</p>
        </Notice>
      )}
      <div className="@container">
        <form
          ref={form}
          noValidate
          className="grid items-start gap-6 @min-[60rem]:grid-cols-[minmax(0,1fr)_22rem] @min-[60rem]:gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            if (published) save();
            else if (isReady(lateGap(draft, today))) setAsking("publish");
          }}
        >
          <div className="flex min-w-0 flex-col gap-6 desktop:gap-4">
            <ActivityFields draft={draft} onChange={change} missingIn={missingIn} managesFor={managesFor} published={published} />
            <div role="status" className="empty:absolute">
              {repeated > 0 && (
                <Notice tone="attention">
                  <p className="text-strong">{t("activities.form.repeat.title")}</p>
                  <p>{repeated === 1 ? t("activities.form.repeat.one") : t("activities.form.repeat.many", { count: repeated })}</p>
                </Notice>
              )}
            </div>
            {published && published.type !== "council" && <p className="text-small text-ink-soft">{t(tells(published, draft))}</p>}
            {overtaken ? (
              <Notice
                role="alert"
                tone="attention"
                action={
                  <Button size="sm" aria-disabled={goOn.isBusy} onClick={() => void goOn.run()}>
                    {t("review.continue")}
                  </Button>
                }
              >
                <p>{overtaken}</p>
              </Notice>
            ) : (
              <div className="flex flex-col gap-2 tablet:flex-row tablet:flex-wrap">
                {published ? (
                  <Button type="submit" variant="primary" size="lg" aria-disabled={saving.isBusy}>
                    {saving.isBusy ? t("common.busy") : t(repeated > 0 ? "activities.form.saveAndAsk" : "activities.form.save")}
                  </Button>
                ) : (
                  <>
                    <Button type="submit" variant="primary" size="lg">
                      {t("activities.form.publish")}
                    </Button>
                    <Button size="lg" aria-disabled={saving.isBusy} onClick={save}>
                      {saving.isBusy ? t("common.busy") : t("activities.form.saveDraft")}
                    </Button>
                    {saved && (
                      <Button variant="ghost" size="lg" className="text-ink-soft hover:text-ink tablet:ml-auto" onClick={() => setAsking("discard")}>
                        {t("activities.discard")}
                      </Button>
                    )}
                  </>
                )}
              </div>
            )}
            <ProblemText problem={goOn.problem ?? saving.problem} />
            <DoneNotice text={said} />
          </div>
          <div className="@min-[60rem]:sticky @min-[60rem]:top-4">
            <ActivityPreview
              draft={draft}
              managesFor={managesFor}
              saved={saved}
              side={side}
              onSide={setSide}
              authorization={unsaved && { resource: authorization, reload: reloadAuthorization }}
            />
          </div>
        </form>
      </div>
      <ReviewDialog isOpen={asking !== undefined} onOpenChange={() => setAsking(undefined)}>
        {asking === "publish" && (
          <PublishForm
            draft={draft}
            managesFor={managesFor}
            onConfirm={async () => {
              const { id, version } = await store();
              await meanwhile(t, () => activities.publish(id, version));
            }}
            // The form is not somewhere to come back to: it is done.
            onDone={() => router.replace(activityHref(saved?.id ?? newId))}
            onOvertaken={() => void goOn.run()}
          />
        )}
        {asking === "discard" && saved && (
          <DecisionForm
            title={t("activities.discard.title", { title: saved.title })}
            description={t("activities.discard.text")}
            confirmLabel={t("activities.discard")}
            onConfirm={async () => {
              await meanwhile(t, () => activities.cancel(saved.id));
              forget();
            }}
            onDone={() => router.replace(ACTIVITIES)}
            onOvertaken={() => void goOn.run()}
          />
        )}
      </ReviewDialog>
    </div>
  );
}

/** Whom saving it tells, before doing it. */
const tells = (published: Activity, draft: ActivityDraft) =>
  published.signUp ? "activities.form.tells" : takesSignUps(draft) ? "activities.form.tells.signUp" : "activities.form.tells.noSignUp";
