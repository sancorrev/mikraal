"use client";
import { useParams } from "next/navigation";
import { AccountDeleted, DeleteAccount } from "@/components/privacy-proposal/DeleteAccount";
import { Copy } from "@/components/privacy-proposal/Copy";
import { Hub } from "@/components/privacy-proposal/Hub";
import { Leave, LeaveSent, LeaveWho } from "@/components/privacy-proposal/Leave";
import { LegalText } from "@/components/privacy-proposal/LegalText";
import { Request } from "@/components/privacy-proposal/Request";
import { Retention } from "@/components/privacy-proposal/Retention";
import { Whose } from "@/components/privacy-proposal/Whose";

export default function Page() {
  const [what = "", state = ""] = useParams<{ path?: string[] }>().path ?? [];
  switch (what) {
    case "de-quien": return <Whose />;
    case "copia": return <Copy state={state} />;
    case "cuanto-tiempo": return <Retention />;
    case "quien-se-va": return <LeaveWho />;
    case "irse": return <Leave out={state === "fuera"} />;
    case "enviada": return <LeaveSent />;
    case "peticion": return <Request state={state} />;
    case "eliminar": return <DeleteAccount state={state} />;
    case "eliminada": return <AccountDeleted />;
    case "aviso-legal": return <LegalText />;
    default: return <Hub waiting={what === "con-peticion"} />;
  }
}
