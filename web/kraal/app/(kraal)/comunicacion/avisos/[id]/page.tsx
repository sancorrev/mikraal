import { NoticePage } from "@/components/communication/NoticePage";

export default async function Page({ params }: PageProps<"/comunicacion/avisos/[id]">) {
  const { id } = await params;
  return <NoticePage key={id} id={id} />;
}
