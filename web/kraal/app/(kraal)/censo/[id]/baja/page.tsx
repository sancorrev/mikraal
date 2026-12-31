import { WithdrawPage } from "@/components/rights-requests/WithdrawPage";

export default async function Page({ params }: PageProps<"/censo/[id]/baja">) {
  const { id } = await params;
  return <WithdrawPage key={id} id={id} />;
}
