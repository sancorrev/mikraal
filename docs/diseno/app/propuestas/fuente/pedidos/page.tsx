"use client";
import { useParams } from "next/navigation";
import { Form, Ordered, Ordering, PaymentsWith, PayParts } from "@/components/orders-proposal/Orders";

export default function Page() {
  const [what, state] = useParams<{ path?: string[] }>().path ?? [];
  switch (what) {
    case "pedido": return <Form state={state} />;
    case "pedir": return <Ordering state={state} />;
    case "hecho": return <Ordered />;
    case "plazos": return <PayParts state={state} />;
    default: return <PaymentsWith />;
  }
}
