import type { Viewport } from "next";
import { ChangeGroup } from "./ChangeGroup";

export const viewport: Viewport = { themeColor: "#6F51F6" };

export default function Page() {
  return <ChangeGroup />;
}
