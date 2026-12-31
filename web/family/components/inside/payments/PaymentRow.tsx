"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useLocale } from "@/components/Locale";
import { price } from "@/lib/activities/describe";
import { amountOf, type PaymentTone } from "@/lib/payments/describe";
import { paymentPlace } from "@/lib/payments/places";
import type { FamilyPayment } from "@/lib/payments/types";
import a from "../activities/activities.module.css";
import p from "./payments.module.css";

/** A payment in a list. Its background says whether it waits for the family, and always in words too. */
export function PaymentRow({ payment, tone, children }: { payment: FamilyPayment; tone?: PaymentTone; children: ReactNode }) {
  const locale = useLocale();
  return (
    <li>
      <Link href={paymentPlace(payment.id)} className={[a.activity, p.payment, tone ? a[tone] : ""].join(" ")}>
        <span className={a.text}>
          <span className={a.title}>{payment.title}</span>
          {children}
        </span>
        <span className={p.amount}>{price(locale, amountOf(payment))}</span>
      </Link>
    </li>
  );
}
