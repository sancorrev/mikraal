import { notFound } from "next/navigation";
import { ChooseDocument, ChooseWhose } from "./Choose";

/** Whose data or which document changes: in the address, in Spanish as all of them. */
export default async function Page({ params }: { params: Promise<{ periodId: string; block: string }> }) {
  const { periodId, block } = await params;
  if (block === "datos") return <ChooseWhose periodId={periodId} />;
  if (block === "documentos") return <ChooseDocument periodId={periodId} />;
  notFound();
}
