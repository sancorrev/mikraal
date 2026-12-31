import { Ordering } from "./Ordering";

export default async function Page({ params }: PageProps<"/pagos/pedidos/[id]/pedir/[memberId]">) {
  const { id, memberId } = await params;
  // Another person is another order: nothing of the one before stays.
  return <Ordering key={memberId} id={id} memberId={memberId} />;
}
