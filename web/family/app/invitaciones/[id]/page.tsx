import type { Viewport } from "next";
import { Invitation } from "./Invitation";

export const viewport: Viewport = { themeColor: "#6F51F6" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Invitation id={(await params).id} />;
}
