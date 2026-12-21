import type { Viewport } from "next";
import { FindGroup } from "./FindGroup";

export const viewport: Viewport = { themeColor: "#6F51F6" };

export default function Page() {
  return <FindGroup />;
}
