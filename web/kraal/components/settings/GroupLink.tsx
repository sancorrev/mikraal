"use client";

import { Copy, Download } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { moment } from "@/lib/dates";
import { Overtaken } from "@/lib/requests/overtaken";
import { saveFile } from "@/lib/save-file";
import { settings } from "@/lib/settings";
import { drawQr, qrImage } from "@/lib/settings/qr";
import type { GroupSettings } from "@/lib/settings/types";
import { useAction } from "@/lib/use-action";
import { DoneNotice } from "../DoneNotice";
import { useFrame } from "../frame/FrameContext";
import { ProblemText } from "../ProblemText";
import { DecisionForm } from "../review/DecisionForm";
import { ReviewDialog } from "../review/ReviewDialog";
import { Section } from "../Section";
import { useTexts, useTextsLocale } from "../Texts";
import { Button } from "../ui/button";

interface GroupLinkProps {
  link: GroupSettings["link"];
  onRenewed: (latest: GroupSettings) => void;
  onOvertaken: (latest: GroupSettings) => void;
}

/** What the group gives to the families: the link, and the same in a QR for the posters. */
export function GroupLink({ link, onRenewed, onOvertaken }: GroupLinkProps) {
  const t = useTexts();
  const locale = useTextsLocale();
  const { timeZone } = useFrame().workspace.group;
  const [copied, setCopied] = useState<{ url: string; text: string }>();
  const [isRenewing, setIsRenewing] = useState(false);
  const latest = useRef<GroupSettings>(undefined);
  const download = useAction(async () => saveFile(await qrImage(link.url), t("link.file")));
  const draw = useCallback(
    (canvas: HTMLCanvasElement | null) => {
      if (canvas) drawQr(canvas, link.url, 480);
    },
    [link.url],
  );

  async function copy() {
    // The browser can refuse it: the link is in view to be copied by hand.
    const isCopied = await navigator.clipboard.writeText(link.url).then(() => true, () => false);
    setCopied({ url: link.url, text: t(isCopied ? "link.copied" : "link.notCopied") });
  }

  /** Renewing twice makes two: if a colleague has just done it, their link may be on its way to the printer. */
  async function renew() {
    const now = await settings.current();
    latest.current = now;
    if (now.link.code !== link.code) throw new Overtaken(t("link.overtaken"));
    latest.current = await settings.renewLink();
  }

  const settle = (next: (latest: GroupSettings) => void) => {
    setIsRenewing(false);
    if (latest.current) next(latest.current);
  };

  return (
    <Section level={2} title={t("link.title")}>
      <p>{t("link.text")}</p>
      <p className="text-strong wrap-anywhere">{link.url}</p>
      <p className="text-small text-ink-soft">{t("link.since", { date: moment(link.createdAt, timeZone, locale) })}</p>
      <canvas ref={draw} role="img" aria-label={t("link.qr")} className="w-full rounded-card border border-line tablet:w-1/2" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => void copy()}>
          <Copy aria-hidden="true" strokeWidth={1.75} className="size-icon-md compact:size-icon-sm" />
          {t("link.copy")}
        </Button>
        <Button size="sm" aria-disabled={download.isBusy} onClick={() => void download.run()}>
          <Download aria-hidden="true" strokeWidth={1.75} className="size-icon-md compact:size-icon-sm" />
          {t("link.download")}
        </Button>
        <Button size="sm" onClick={() => setIsRenewing(true)}>{t("link.renew")}</Button>
      </div>
      {/* What was copied before renewing is no longer the link. */}
      <DoneNotice text={copied?.url === link.url ? copied.text : undefined} />
      <ProblemText problem={download.problem} />
      <ReviewDialog isOpen={isRenewing} onOpenChange={setIsRenewing}>
        <DecisionForm
          title={t("link.renew.title")}
          description={t("link.renew.text")}
          confirmLabel={t("link.renew.confirm")}
          onConfirm={renew}
          onDone={() => settle(onRenewed)}
          onOvertaken={() => settle(onOvertaken)}
        />
      </ReviewDialog>
    </Section>
  );
}
