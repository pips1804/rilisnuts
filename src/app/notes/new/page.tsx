import React, { Suspense } from "react";
import { ReleaseNoteEditor } from "@/components/editor/ReleaseNoteEditor";

export default function NewReleaseNotePage() {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
      }
    >
      <ReleaseNoteEditor />
    </Suspense>
  );
}
