import type { Viewport } from "next";
import { Home } from "./Home";

export const viewport: Viewport = { themeColor: "#6F51F6" };

export default function Page() {
  return <Home />;
}
