import { Form } from "./Form";

export default async function Page({ params }: PageProps<"/pagos/pedidos/[id]">) {
  return <Form id={(await params).id} />;
}
