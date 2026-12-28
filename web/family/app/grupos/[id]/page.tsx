import type { Viewport } from "next";
import { GroupProfile } from "./GroupProfile";

export const viewport: Viewport = { themeColor: "#6F51F6" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <GroupProfile id={id} />;
}
