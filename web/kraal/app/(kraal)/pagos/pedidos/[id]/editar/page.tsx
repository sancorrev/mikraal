import { EditOrderFormPage } from "@/components/orders/EditOrderFormPage";

export default async function Page({ params }: PageProps<"/pagos/pedidos/[id]/editar">) {
  const { id } = await params;
  return <EditOrderFormPage key={id} id={id} />;
}
