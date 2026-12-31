"use client";
import { useParams } from "next/navigation";
import { BalancePage, ControlPage, PaymentsHome, PersonPage } from "@/components/control-proposal/Control";

export default function Page() {
  const path = (useParams<{ path?: string[] }>().path ?? []).join("/");
  switch (path) {
    case "control": return <ControlPage />;
    case "control/varios": return <ControlPage chosen={["c", "f"]} />;
    case "control/marcar": return <ControlPage chosen={["c", "f"]} isMarking />;
    case "persona": return <PersonPage />;
    case "persona/deshacer": return <PersonPage isUndoing />;
    case "cuadre": return <BalancePage />;
    case "cuadre/bien": return <BalancePage isRight />;
    case "cuadre/apuntar": return <BalancePage isNoting />;
    default: return <PaymentsHome />;
  }
}
