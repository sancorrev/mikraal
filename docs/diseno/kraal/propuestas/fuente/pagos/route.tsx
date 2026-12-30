"use client";
import { useParams } from "next/navigation";
import { AccountPage } from "@/components/payments-proposal/AccountPage";
import { FeePage } from "@/components/payments-proposal/FeePage";
import { FeesPage } from "@/components/payments-proposal/FeesPage";
import { HomePage } from "@/components/payments-proposal/HomePage";
import { NewFeePage } from "@/components/payments-proposal/NewFeePage";
import { PaymentPage } from "@/components/payments-proposal/PaymentPage";
import { PaymentsPage } from "@/components/payments-proposal/PaymentsPage";
import { PlansPage } from "@/components/payments-proposal/PlansPage";
import { ProofsPage } from "@/components/payments-proposal/ProofsPage";

export default function Page() {
  const [what, id] = useParams<{ path?: string[] }>().path ?? [];
  if (what === "inicio") return <HomePage />;
  if (what === "justificantes") return <ProofsPage />;
  if (what === "planes") return <PlansPage />;
  if (what === "cuotas") return id === "nueva" ? <NewFeePage /> : id ? <FeePage id={id} /> : <FeesPage />;
  if (what === "cuenta") return <AccountPage />;
  if (what === "sin-cuenta") return <PaymentsPage hasAccount={false} />;
  return what ? <PaymentPage id={what} /> : <PaymentsPage />;
}
