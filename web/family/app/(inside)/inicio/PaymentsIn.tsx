"use client";

import { AreaFailed, Row, Section, Title } from "@/components/inside/pieces";
import { useLoaded } from "@/components/inside/useLoaded";
import { useLocale, useT } from "@/components/Locale";
import { price } from "@/lib/activities/describe";
import { ApiError } from "@/lib/http";
import { paymentsApi } from "@/lib/payments/client";
import { isEmpty, owedNow, sumOf } from "@/lib/payments/describe";
import { PAYMENTS } from "@/lib/payments/places";
import type { PaymentsOverview } from "@/lib/payments/types";
import type { Amounts } from "./rows";
import p from "@/components/inside/payments/payments.module.css";
import u from "@/components/inside/inside.module.css";

/** How much there is to pay. It is asked for apart, as the next activities. Whoever does not pay for somebody has none, and it is not a failure. */
export function usePayments(person: string | undefined) {
  return useLoaded(`payments/${person ?? "all"}`, async (): Promise<{ person?: string; overview?: PaymentsOverview }> => {
    try {
      return { person, overview: await paymentsApi.overview(person) };
    } catch (e) {
      if (e instanceof ApiError && (e.code === "missing-right" || e.code === "not-found")) return { person };
      throw e;
    }
  }, { watch: true });
}
export type LoadedPayments = ReturnType<typeof usePayments>;

const mine = ({ data }: LoadedPayments, person: string | undefined) => (data && data.person === person ? data : undefined);

export const amountsOf = (of: LoadedPayments, person: string | undefined): Amounts =>
  new Map(mine(of, person)?.overview?.toPay.map((x) => [x.id, x.amountCents]));

/** 39 · «Pagos», the way in. Nothing if the group has never asked for anything; `known`, if the home already says that they failed. */
export function PaymentsIn({ of, person, known }: { of: LoadedPayments; person?: string; known: boolean }) {
  const t = useT();
  const locale = useLocale();
  const found = mine(of, person);
  if (!found) {
    if (of.error === undefined || known) return null;
    return <AreaFailed title={t("home.areaFailed", { area: t("home.area.payments") })} retry={of.reload} busy={of.loading} />;
  }
  const { overview } = found;
  if (!overview || isEmpty(overview)) return null;
  const owes = overview.toPay.length > 0;
  return (
    <Section title={t("payments.title")}>
      <Row
        href={PAYMENTS}
        className={p.balance}
        over={owes ? t("payments.toPay") : undefined}
        title={owes ? <Title as="span" size={34}>{price(locale, sumOf(owedNow(overview.toPay)))}</Title> : t("payments.homeUpToDate")}
        detail={owes ? undefined : t("payments.homeUpToDateHelp")}
      />
    </Section>
  );
}
