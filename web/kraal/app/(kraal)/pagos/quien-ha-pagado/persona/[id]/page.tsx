import { PayerPage } from "@/components/payments/PayerPage";

export default async function Page({ params }: PageProps<"/pagos/quien-ha-pagado/persona/[id]">) {
  const { id } = await params;
  return <PayerPage key={id} id={id} />;
}
