import { RoundPage } from "@/components/rounds/RoundPage";

export default async function Page({ params }: PageProps<"/censo/renovacion/[id]">) {
  const { id } = await params;
  return <RoundPage key={id} id={id} />;
}
