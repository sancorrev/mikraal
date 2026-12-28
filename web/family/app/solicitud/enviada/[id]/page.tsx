import type { Viewport } from "next";
import { Sent } from "../Sent";

export const viewport: Viewport = { themeColor: "#6F51F6" };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  return <Sent id={(await params).id} />;
}
