import type { Viewport } from "next";
import { Sent } from "./Sent";

export const viewport: Viewport = { themeColor: "#6F51F6" };

export default function Page() {
  return <Sent />;
}
