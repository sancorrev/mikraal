import type { Viewport } from "next";
import { Suspense } from "react";
import { ProviderEntry } from "@/components/ProviderEntry";
import { FAKE_DATA } from "@/lib/config";
import { SignIn } from "./SignIn";

// The top of 02 is purple up to the very edge.
export const viewport: Viewport = { themeColor: "#6F51F6" };

export default function Page() {
  if (FAKE_DATA) return <SignIn />;
  return (
    <Suspense>
      <ProviderEntry />
    </Suspense>
  );
}
