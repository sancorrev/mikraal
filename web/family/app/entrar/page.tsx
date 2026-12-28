import type { Viewport } from "next";
import { SignIn } from "./SignIn";

// The top of 02 is purple up to the very edge.
export const viewport: Viewport = { themeColor: "#6F51F6" };

export default function Page() {
  return <SignIn />;
}
