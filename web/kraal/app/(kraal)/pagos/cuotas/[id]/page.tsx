import { FeePage } from "@/components/payments/FeePage";

export default async function Page({ params }: PageProps<"/pagos/cuotas/[id]">) {
  const { id } = await params;
  return <FeePage key={id} id={id} />;
}
