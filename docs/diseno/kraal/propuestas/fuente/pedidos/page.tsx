"use client";
import { useParams } from "next/navigation";
import { ActivityParts, NewOrderForm, OrderFormPage, OrderFormsPage, ProofOfSeveral } from "@/components/orders-proposal/Orders";

export default function Page() {
  const [what] = useParams<{ path?: string[] }>().path ?? [];
  switch (what) {
    case "uno": return <OrderFormPage />;
    case "nuevo": return <NewOrderForm />;
    case "justificante": return <ProofOfSeveral />;
    case "actividad": return <ActivityParts />;
    default: return <OrderFormsPage />;
  }
}
