import { OrderFormPage } from "@/components/orders/OrderFormPage";

export default async function Page({ params }: PageProps<"/pagos/pedidos/[id]">) {
  const { id } = await params;
  return <OrderFormPage key={id} id={id} />;
}
