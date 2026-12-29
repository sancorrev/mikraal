"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { NotAllowed } from "@/components/inside/NotAllowed";
import { useOpenedReview } from "@/components/inside/ReviewProvider";
import { SentPage } from "@/components/inside/SentPage";
import { Loading, LoadFailed } from "@/components/inside/states";
import { useLoaded } from "@/components/inside/useLoaded";
import { useWayOut, type WayOut } from "@/components/inside/useSteps";
import { useLocale, useT } from "@/components/Locale";
import { SquareLink } from "@/components/ui";
import { dataChangesApi } from "@/lib/data-changes/client";
import { FIELDS } from "@/lib/data-changes/request";
import type { DataField } from "@/lib/data-changes/types";
import { joinNames } from "@/lib/people";
import { whoseOf } from "@/lib/whose";
import { DataForm } from "./DataForm";
import u from "@/components/inside/inside.module.css";

const isField = (text: string | null): text is DataField => FIELDS.includes(text as DataField);

/** 30 · Asking to change somebody's data. What is written stays in memory and is lost on leaving, which it warns about. */
export function ChangeData({ place }: { place: string }) {
  const out = useWayOut(`/familia/${place}`);
  const review = useOpenedReview();
  /** Whose changes were sent. */
  const [sent, setSent] = useState<string[]>();
  if (sent) return <Sent names={sent} toReview={review !== undefined} onSee={() => out.go(review?.href ?? `/familia/${place}`)} />;
  const onSent = (people: { id: string; name: string }[], isMe: boolean) => {
    review?.changed("data", people.map((p) => p.id));
    setSent(isMe ? [] : people.map((p) => p.name));
  };
  return <Loaded place={place} out={out} onSent={onSent} />;
}

function Loaded({ place, out, onSent }: { place: string; out: WayOut; onSent: (people: { id: string; name: string }[], isMe: boolean) => void }) {
  const t = useT();
  const query = useSearchParams();
  const back = `/familia/${place}`;
  // It does not change by itself under somebody who is writing: it is compared just before sending.
  const { data, error, loading, reload } = useLoaded(place, async () => {
    const whose = await whoseOf(place);
    return { whose, changes: whose.myRights.includes("documents") ? await dataChangesApi.of(place) : undefined };
  });
  if (data && !data.whose.myRights.includes("documents")) {
    return <NotAllowed title={t("data.notAllowed")} help={t("data.notAllowed.help", { name: data.whose.name })} back={back} />;
  }
  if (!data?.changes) {
    return (
      <main className={u.page}>
        <div className={u.closeOnly}><SquareLink href={back} label={t("common.back")} /></div>
        {error === undefined || loading ? <Loading /> : <LoadFailed error={error} retry={reload} messages={{ "not-found": "child.notFound", "not-a-holder": "child.notFound" }} />}
      </main>
    );
  }
  // «Corregir el teléfono», from the answer of the group: it starts from what was asked for.
  const field = query.get("dato");
  const asked = data.changes.changeRequests.find((r) => r.id === query.get("corregir"));
  return <DataForm whose={data.whose} loaded={data.changes} fix={isField(field) && asked ? { field, value: asked.value } : undefined} out={out} onSent={onSent} />;
}

function Sent({ names, toReview, onSee }: { names: string[]; toReview: boolean; onSee: () => void }) {
  const t = useT();
  const locale = useLocale();
  return (
    <SentPage
      who={names.length > 0 ? t("data.of", { list: joinNames(locale, names) }) : t("data.ofMe")}
      title={t("health.sent")}
      help={t("data.sent.help")}
      points={[{ icon: "clock", text: t("data.sent.meanwhile") }]}
      button={t(toReview ? "review.back" : "health.sent.see")}
      onButton={onSee}
    />
  );
}
