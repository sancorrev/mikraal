import { RoundDatesPage } from "@/components/rounds/RoundDatesPage";

export default async function Page({ params }: PageProps<"/censo/renovacion/[id]/fechas">) {
  const { id } = await params;
  return <RoundDatesPage key={id} id={id} />;
}
