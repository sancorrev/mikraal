import { PaymentPage } from "@/components/payments/PaymentPage";

export default async function Page({ params }: PageProps<"/pagos/[id]">) {
  const { id } = await params;
  return <PaymentPage key={id} id={id} />;
}
