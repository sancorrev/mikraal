import { Payment } from "./Payment";

export default async function Page({ params }: PageProps<"/pagos/[id]">) {
  return <Payment id={(await params).id} />;
}
