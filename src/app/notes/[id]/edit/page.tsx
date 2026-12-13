import React, { Suspense } from "react";
import { ReleaseNoteEditor } from "@/components/editor/ReleaseNoteEditor";

async function EditNoteContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ReleaseNoteEditor noteId={id} />;
}

export default function EditReleaseNotePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="h-96 animate-pulse rounded-2xl border border-[var(--border)] bg-[var(--surface)]" />
      }
    >
      <EditNoteContent params={params} />
    </Suspense>
  );
}
