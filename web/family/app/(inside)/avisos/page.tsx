import type { Viewport } from "next";
import { Notices } from "./Notices";

export const viewport: Viewport = { themeColor: "#6F51F6" };

export default function Page() {
  return <Notices />;
}
