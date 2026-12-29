import type { Viewport } from "next";
import { GroupProfile } from "@/app/grupos/GroupProfile";

export const viewport: Viewport = { themeColor: "#6F51F6" };

/** Where the group's link and its QR lead. */
export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  return <GroupProfile linkCode={(await params).code} />;
}
