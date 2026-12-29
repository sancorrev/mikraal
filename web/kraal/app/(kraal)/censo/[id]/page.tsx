import { MemberPage } from "@/components/roster/MemberPage";

export default async function Page({ params }: PageProps<"/censo/[id]">) {
  const { id } = await params;
  // Another person is another page: nothing opened for one stays for the next.
  return <MemberPage key={id} id={id} />;
}
