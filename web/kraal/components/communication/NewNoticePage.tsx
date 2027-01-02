"use client";

import { Megaphone, Smartphone } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { notices } from "@/lib/communication";
import { LENGTHS } from "@/lib/communication/draft";
import { COMMUNICATION, noticeHref, NOTICES } from "@/lib/communication/routes";
import type { NoticeAudience } from "@/lib/communication/types";
import { families, members, people } from "@/lib/counts";
import { useResource } from "@/lib/use-resource";
import { uuidv7 } from "@/lib/uuid";
import { sendsNotices } from "@/lib/workspace/speaks";
import { SelectField } from "../ChoiceField";
import { FamilyFrame, FamilyView } from "../FamilyView";
import { FormPanel } from "../FormPanel";
import { useDraft } from "../frame/Drafts";
import { useFrame } from "../frame/FrameContext";
import { KraalPage } from "../frame/KraalPage";
import { Notice } from "../Notice";
import { PageLayout } from "../PageLayout";
import { DecisionForm } from "../review/DecisionForm";
import { MessageField } from "../review/MessageField";
import { ReviewDialog } from "../review/ReviewDialog";
import { Forbidden } from "../states/Forbidden";
import { ResourceView } from "../states/ResourceView";
import { StateMessage } from "../states/StateMessage";
import { useTexts } from "../Texts";
import { Button } from "../ui/button";
import { Card } from "../ui/card";

/** A notice for the families of one's own section. */
export function NewNoticePage() {
  const t = useTexts();
  const { roles } = useFrame().workspace.person;
  return (
    <KraalPage title={t("notices.send")} trail={[{ label: t("nav.communication"), href: COMMUNICATION }, { label: t("notices.title"), href: NOTICES }]}>
      {sendsNotices(roles) ? <Loaded /> : <Forbidden />}
    </KraalPage>
  );
}

function Loaded() {
  const t = useTexts();
  const [audiences, reload] = useResource(notices.audiences);
  return (
    <ResourceView
      resource={audiences}
      onRetry={reload}
      empty={{
        when: (all) => all.length === 0,
        show: (
          <Card>
            <StateMessage icon={Megaphone} title={t("notices.noSections.title")} text={t("notices.noSections.text")} />
          </Card>
        ),
      }}
    >
      {(all) => <Writing audiences={all} />}
    </ResourceView>
  );
}

interface NoticeDraft {
  sectionId: string;
  text: string;
  /** Of this text for this section: sending it again after losing the answer sends nothing else. */
  id: string;
}

function Writing({ audiences }: { audiences: readonly NoticeAudience[] }) {
  const t = useTexts();
  const router = useRouter();
  const field = useRef<HTMLTextAreaElement>(null);
  const [written, setWritten] = useDraft<NoticeDraft>("notice");
  const [wasKept, setWasKept] = useState(written !== undefined);
  const [isMissing, setIsMissing] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const { name: sender } = useFrame().workspace.person;
  const audience = audiences.find(({ section }) => section.id === written?.sectionId) ?? audiences[0]!;
  const text = written?.text ?? "";
  const reached = families(t, audience.families);
  const change = (part: Partial<Pick<NoticeDraft, "sectionId" | "text">>) => {
    setWritten({ sectionId: audience.section.id, text, ...part, id: uuidv7() });
    setIsMissing(false);
  };
  const forget = () => {
    setWritten(undefined);
    setWasKept(false);
  };

  return (
    <div className="flex flex-col gap-5 desktop:gap-4">
      {wasKept && (
        <Notice
          action={
            <Button
              size="sm"
              onClick={() => {
                forget();
                field.current?.focus();
              }}
            >
              {t("activities.form.discard")}
            </Button>
          }
        >
          <p>{t("notices.kept")}</p>
        </Notice>
      )}
      <PageLayout
        actions={
          <>
            <FamilyView icon={Smartphone} title={t("notices.view")}>
              <div className="flex flex-col gap-1">
                <h3 className="text-label text-ink-soft">{t("notices.view.outside")}</h3>
                <FamilyFrame>
                  <p className="text-strong">{t("notices.view.push", { section: audience.section.name })}</p>
                </FamilyFrame>
              </div>
              <div className="flex flex-col gap-1">
                <h3 className="text-label text-ink-soft">{t("notices.view.inside")}</h3>
                <FamilyFrame>
                  <p className="text-strong">{audience.section.name}</p>
                  <p className="whitespace-pre-line">{text || t("notices.view.empty")}</p>
                  <p className="text-small text-ink-soft">{sender}</p>
                </FamilyFrame>
              </div>
            </FamilyView>
            {audience.families > 0 ? (
              <Button
                variant="primary"
                size="lg"
                onClick={() => {
                  setIsMissing(!text.trim());
                  if (text.trim()) setIsSending(true);
                  else field.current?.focus();
                }}
              >
                {t("notices.sendTo", { families: reached })}
              </Button>
            ) : (
              <Notice tone="attention">
                <p>{t("notices.nobody")}</p>
              </Notice>
            )}
            {audience.families > 0 && audience.membersNotReached > 0 && (
              <p className="text-small text-ink-soft">{t("comms.notReached", { members: members(t, audience.membersNotReached) })}</p>
            )}
          </>
        }
      >
        <FormPanel>
          <SelectField
            label={t("requests.section")}
            options={audiences.map(({ section }) => ({ id: section.id, label: section.name }))}
            value={audience.section.id}
            onChange={(sectionId) => change({ sectionId })}
          />
          <MessageField
            fieldRef={field}
            label={t("notices.notice")}
            rows={6}
            value={text}
            maxLength={LENGTHS.notice}
            audience={t("notices.care")}
            isRequired
            missing={isMissing ? t("notices.no-text") : undefined}
            onChange={(next) => change({ text: next })}
          />
        </FormPanel>
      </PageLayout>
      <ReviewDialog isOpen={isSending} onOpenChange={setIsSending}>
        {written && (
          <DecisionForm
            title={t("notices.confirm.title", { families: reached, section: audience.section.name })}
            description={t(audience.recipients === 1 ? "notices.confirm.text.one" : "notices.confirm.text.many", { people: people(t, audience.recipients) })}
            confirmLabel={t("notices.send")}
            onConfirm={async () => void (await notices.send({ id: written.id, sectionId: audience.section.id, text: text.trim() }))}
            onDone={() => {
              forget();
              router.replace(noticeHref(written.id));
            }}
          >
            <FamilyFrame>
              <p className="whitespace-pre-line">{text.trim()}</p>
            </FamilyFrame>
          </DecisionForm>
        )}
      </ReviewDialog>
    </div>
  );
}
