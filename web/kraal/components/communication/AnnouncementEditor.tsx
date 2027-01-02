"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { board } from "@/lib/communication";
import { announcementGap, draftOf, firstDraft, isSameDraft, rebased, type AnnouncementDraft, type MissingInAnnouncement } from "@/lib/communication/draft";
import { keep } from "@/lib/communication/keep";
import { announcementHref, editAnnouncementHref } from "@/lib/communication/routes";
import type { Announcement, AnnouncementDetail, WritesFor } from "@/lib/communication/types";
import { Overtaken } from "@/lib/requests/overtaken";
import { useAction } from "@/lib/use-action";
import { uuidv7 } from "@/lib/uuid";
import { DoneNotice } from "../DoneNotice";
import { useDraft } from "../frame/Drafts";
import { useToday } from "../frame/use-today";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { ProblemText } from "../ProblemText";
import { ReviewDialog } from "../review/ReviewDialog";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { AnnouncementView } from "./AnnouncementView";
import { WhatPanel, WhomPanel } from "./AnnouncementFields";
import { AttachmentsField } from "./AttachmentsField";
import { unlessChanged } from "./overtaken";
import { PublishForm } from "./PublishForm";

interface AnnouncementEditorProps {
  writesFor: WritesFor;
  /** Missing for a new one. */
  loaded?: Announcement;
}

/** What is written at the left and, at the right all the time, what the families will read. */
export function AnnouncementEditor({ writesFor, loaded }: AnnouncementEditorProps) {
  const t = useTexts();
  const router = useRouter();
  const today = useToday();
  const form = useRef<HTMLFormElement>(null);
  // One for each form: saving it twice, or again after losing the answer, makes one.
  const [newId] = useState(() => uuidv7());
  /** What the changes are made over. */
  const [saved, setSaved] = useState(loaded);
  const [written, setWritten] = useDraft<AnnouncementDraft>(`announcement:${saved?.id ?? "new"}`);
  const [wasKept, setWasKept] = useState(written !== undefined);
  const [missing, setMissing] = useState<MissingInAnnouncement>();
  const [said, setSaid] = useState<string>();
  const [overtaken, setOvertaken] = useState<string>();
  const [reviewing, setReviewing] = useState<AnnouncementDetail>();

  const before = saved ? draftOf(saved) : firstDraft(writesFor);
  const draft = written ?? before;
  const isPublished = saved?.status === "published";
  const isDraft = saved === undefined || saved.status === "draft";

  // A file may arrive when something else has been written since it was chosen.
  const latest = useRef(draft);
  useEffect(() => void (latest.current = draft));
  const change = (part: Partial<AnnouncementDraft>) => {
    latest.current = { ...latest.current, ...part };
    setWritten(latest.current);
    setMissing(undefined);
    setSaid(undefined);
  };
  const forget = () => {
    setWritten(undefined);
    setWasKept(false);
  };
  const upload = useAction(async (files: readonly File[]) => {
    for (const file of files) {
      const attached = await board.upload(file);
      change({ files: [...latest.current.files, attached] });
    }
  });

  /** Says what is missing and goes there. */
  function isReady(): boolean {
    const gap = announcementGap(draft, saved?.publishAt?.slice(0, 10) ?? today, saved && before);
    setMissing(gap);
    setSaid(undefined);
    if (gap) form.current?.querySelector<HTMLElement>(`[data-field="${gap.field}"] :is(input, textarea, button[role=checkbox])`)?.focus();
    return !gap;
  }

  /** From here on, what is written is what the server has. */
  const store = async () => {
    let kept: Announcement | undefined;
    await unlessChanged(t, async () => void (kept = await keep(board, newId, draft, saved)));
    forget();
    setSaved(kept);
    return kept!;
  };
  const sayIfOvertaken = (error: unknown) => {
    if (!(error instanceof Overtaken)) throw error;
    setOvertaken(error.what);
  };

  const saving = useAction(async (next: "stay" | "review" | "leave") => {
    try {
      const kept = await store();
      if (next === "leave") return router.replace(announcementHref(kept.id));
      // Reloading the page comes back to it.
      window.history.replaceState(null, "", editAnnouncementHref(kept.id));
      // How many it reaches is counted by the server over what it has.
      if (next === "review") setReviewing(await board.one(kept.id, new AbortController().signal));
      setSaid(t("board.form.saved"));
    } catch (error) {
      sayIfOvertaken(error);
    }
  });
  const isBusy = saving.isBusy || upload.isBusy;

  function save(next: "stay" | "review" | "leave") {
    if (isBusy || !isReady()) return;
    if (next === "leave" && isSameDraft(draft, before)) return setSaid(t("activities.form.noChange"));
    void saving.run(next);
  }

  /** Over how it is now: what was written here stays. If nothing can be changed any more, it is seen as it has ended up. */
  const goOn = useAction(async () => {
    const { announcement: now } = await board.one(saved?.id ?? newId, new AbortController().signal);
    setReviewing(undefined);
    setOvertaken(undefined);
    if (now.status === "withdrawn") {
      forget();
      return router.replace(announcementHref(now.id));
    }
    const theirs = draftOf(now);
    const mine = rebased(draft, before, theirs);
    // What was told to the families is as they were told.
    setWritten(now.status === "published" ? { ...mine, isForAll: theirs.isForAll, sectionIds: theirs.sectionIds, asksToConfirm: theirs.asksToConfirm } : mine);
    setSaved(now);
  });

  return (
    <form
      ref={form}
      noValidate
      className="flex flex-col gap-6 desktop:gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!overtaken) save(isDraft ? "review" : "leave");
      }}
    >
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
      <PageLayout
        actions={
          <>
            <AnnouncementView draft={draft} sections={writesFor.sections} />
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
              <>
                <Button type="submit" variant="primary" size="lg" aria-disabled={isBusy}>
                  {t(saving.isBusy ? "common.busy" : isDraft ? "board.form.review" : "activities.form.save")}
                </Button>
                {isDraft && (
                  <Button size="lg" aria-disabled={isBusy} onClick={() => save("stay")}>
                    {t("activities.form.saveDraft")}
                  </Button>
                )}
              </>
            )}
            {isPublished && <p className="text-small text-ink-soft">{t("board.form.silent")}</p>}
            <ProblemText problem={goOn.problem ?? saving.problem} />
            <DoneNotice text={said} />
          </>
        }
      >
        <WhatPanel
          draft={draft}
          onChange={change}
          missing={missing}
          files={<AttachmentsField files={draft.files} upload={upload} onRemove={(id) => change({ files: draft.files.filter((file) => file.id !== id) })} />}
        />
        <WhomPanel draft={draft} onChange={change} missing={missing} writesFor={writesFor} published={isPublished ? saved : undefined} />
      </PageLayout>
      <ReviewDialog isOpen={reviewing !== undefined} onOpenChange={() => setReviewing(undefined)}>
        {reviewing && (
          <PublishForm
            {...reviewing}
            // The form is not somewhere to come back to: it is done.
            onDone={() => router.replace(announcementHref(reviewing.announcement.id))}
            onOvertaken={() => void goOn.run()}
          />
        )}
      </ReviewDialog>
    </form>
  );
}
