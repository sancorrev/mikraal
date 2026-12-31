"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { PrivacyForm, Waiting } from "@/components/inside/privacy/pieces";
import { useLoaded } from "@/components/inside/useLoaded";
import { useT } from "@/components/Locale";
import { ApiError } from "@/lib/http";
import { ME } from "@/lib/me/types";
import { privacyApi } from "@/lib/privacy/client";
import { LEAVE, PRIVACY, requestPlace } from "@/lib/privacy/places";
import { AskToLeave } from "../AskToLeave";

const load = async (place: string) => {
  const privacy = await privacyApi.view();
  const person = privacy.people.find((p) => (place === ME ? p.isMe : p.id === place));
  if (!person) throw new ApiError("not-found", 404);
  return { privacy, person };
};

/** 46 · For whoever was chosen. With one already open, that one; without the right, the list, which says who has it. */
export function LeaveOne({ place }: { place: string }) {
  const t = useT();
  const router = useRouter();
  const loaded = useLoaded(place, () => load(place));
  const { data } = loaded;
  const elsewhere = data?.person.openRequestId ? requestPlace(data.person.openRequestId) : data && !data.person.canAsk ? LEAVE : undefined;
  useEffect(() => {
    if (elsewhere) router.replace(elsewhere);
  }, [elsewhere, router]);
  if (data && !elsewhere) return <AskToLeave {...data} />;
  return <PrivacyForm back={{ href: PRIVACY, name: t("privacy.title") }} busy><Waiting loaded={loaded} messages={{ "not-found": "leave.nobody" }} /></PrivacyForm>;
}
