import { notFound } from "next/navigation";
import { isChoice } from "@/lib/privacy/places";
import { Whose } from "./Whose";

export default async function Page({ params }: { params: Promise<{ choice: string }> }) {
  const { choice } = await params;
  if (!isChoice(choice)) notFound();
  return <Whose choice={choice} />;
}
