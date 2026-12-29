import { PeriodPage } from "@/components/periods/PeriodPage";

export default async function Page({ params }: PageProps<"/censo/revisiones/[id]">) {
  const { id } = await params;
  return <PeriodPage key={id} id={id} />;
}
