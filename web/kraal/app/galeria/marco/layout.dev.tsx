"use client";

import { KraalFrame } from "@/components/frame/KraalFrame";
import { workspaceSource } from "@/lib/workspace";
import { SAMPLE_ROUTES } from "../samples";

/** The real frame, with sample screens in place of the ones other packages will build. */
export default function SampleFrameLayout({ children }: { children: React.ReactNode }) {
  return (
    <KraalFrame source={workspaceSource} routes={SAMPLE_ROUTES}>
      {children}
    </KraalFrame>
  );
}
