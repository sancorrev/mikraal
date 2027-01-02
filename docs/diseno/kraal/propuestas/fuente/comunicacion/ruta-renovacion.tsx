"use client";
import { useParams } from "next/navigation";
import { LeavingPage, NewRoundPage, PreviewPage, TrackingPage } from "@/components/comms-proposal/Round";

export default function Page() {
  switch ((useParams<{ path?: string[] }>().path ?? []).join("/")) {
    case "nueva": return <NewRoundPage />;
    case "revisar": return <PreviewPage />;
    case "quedarse": return <PreviewPage chosen={["d", "e"]} />;
    case "abrir": return <PreviewPage isOpening />;
    case "recordar": return <TrackingPage asking="remind" />;
    case "ampliar": return <TrackingPage asking="extend" />;
    case "no-continuan": return <LeavingPage />;
    default: return <TrackingPage />;
  }
}
