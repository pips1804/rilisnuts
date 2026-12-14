"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Search, Copy, ArrowUpRight, X, FileText } from "lucide-react";
import { fetchAppSettings, fetchReleaseNotes } from "@/lib/queries";
import { formatGCDate, formatReleaseNoteForGC } from "@/lib/gc-formatter";
import { fixesLabelOf, rootCauseLabelOf } from "@/lib/case-labels";
import { useAuth, useToast } from "@/components/Providers";
import { LoadingBadge, LoadingSpinner } from "@/components/ui/LoadingState";
import type { GCFormat, ReleaseNoteFull } from "@/types/app";

interface CommandSearchProps {
  open: boolean;
  onClose: () => void;
}

export function CommandSearch({ open, onClose }: CommandSearchProps) {
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const { user } = useAuth();
  const userId = user?.id ?? "";

  const {
    data: notes = [],
    isLoading,
    isFetching,
  } = useQuery({
    queryKey: ["release-notes", userId, "all-search"],
    queryFn: () => fetchReleaseNotes(userId, {}),
    enabled: Boolean(userId) && open,
  });

  const { data: settings } = useQuery({
    queryKey: ["app-settings", userId],
    queryFn: () => fetchAppSettings(userId),
    enabled: Boolean(userId) && open,
  });

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => inputRef.current?.focus(), 40);
    return () => clearTimeout(timer);
  }, [open]);

  const handleClose = () => {
    onClose();
    setTimeout(() => setQuery(""), 180);
  };

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return notes.slice(0, 8);

    return notes
      .filter((note) => {
        if (
          (note.clients?.length ? note.clients : [note.client]).some(
            (cl) =>
              cl.name.toLowerCase().includes(q) ||
              (cl.jo_client_name ?? "").toLowerCase().includes(q)
          )
        ) {
          return true;
        }
        if (note.acu_version.toLowerCase().includes(q)) return true;
        if (note.dev_name.toLowerCase().includes(q)) return true;
        if (
          note.instances.some(
            (i) =>
              i.label.toLowerCase().includes(q) || i.url.toLowerCase().includes(q)
          )
        ) {
          return true;
        }
        if (
          note.cases.some(
            (c) =>
              c.case_number.toLowerCase().includes(q) ||
              c.title.toLowerCase().includes(q) ||
              c.root_cause.toLowerCase().includes(q) ||
              c.fixes.toLowerCase().includes(q) ||
              (c.report_id ?? "").toLowerCase().includes(q) ||
              (c.report_name ?? "").toLowerCase().includes(q)
          )
        ) {
          return true;
        }
        if (
          note.customizations.some(
            (cu) =>
              cu.customization_name.toLowerCase().includes(q) ||
              cu.version_deployed.toLowerCase().includes(q)
          )
        ) {
          return true;
        }
        return false;
      })
      .slice(0, 15);
  }, [notes, query]);

  const handleCopyGC = async (note: ReleaseNoteFull) => {
    const format = (settings?.default_gc_format as GCFormat) || "viber";
    const clientNames = (note.clients?.length ? note.clients : [note.client]).map(
      (c) => c.name
    );
    const text = formatReleaseNoteForGC(
      {
        clientName: note.client.name,
        clientNames,
        acuVersion: note.acu_version,
        instances: note.instances,
        releaseDate: note.release_date,
        devName: note.dev_name,
        cases: note.cases,
        customizations: note.customizations,
      },
      format
    );
    await navigator.clipboard.writeText(text);
    toast(`Copied ${clientNames.join(" / ")} GC note (${format})`);
  };

  return (
    <div
      className={`motion-overlay fixed inset-0 z-50 flex items-start justify-center bg-black/50 p-4 pt-16 backdrop-blur-[2px] transition-all duration-200 md:pt-24 ${
        open
          ? "pointer-events-auto visible opacity-100"
          : "pointer-events-none invisible opacity-0"
      }`}
      onClick={handleClose}
      role="dialog"
      aria-modal="true"
      aria-hidden={!open}
      aria-label="Global release notes search"
    >
      <div
        className={`motion-overlay w-full max-w-2xl overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] shadow-2xl transition-all duration-200 ease-out ${
          open
            ? "translate-y-0 scale-100 opacity-100"
            : "translate-y-2 scale-[0.97] opacity-0"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-4 py-3">
          {isFetching && !isLoading ? (
            <LoadingSpinner className="h-4 w-4 shrink-0 text-[var(--fg-muted)]" />
          ) : (
            <Search className="h-4 w-4 shrink-0 text-[var(--fg-subtle)]" />
          )}
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search Case #, Report ID, Root Cause, Fixes..."
            className="min-w-0 flex-1 bg-transparent text-sm text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleClose}
            className="pressable hidden rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--fg-subtle)] hover:text-[var(--fg)] sm:inline-block"
          >
            ESC
          </button>
          <button
            type="button"
            onClick={handleClose}
            className="pressable text-[var(--fg-subtle)] hover:text-[var(--fg)] md:hidden"
            aria-label="Close search"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[65vh] overflow-y-auto divide-y divide-[var(--border)]">
          {isLoading ? (
            <div className="space-y-3 p-4">
              <LoadingBadge label="Searching knowledge base..." />
              <div className="skeleton-shimmer h-16 rounded-xl" />
              <div className="skeleton-shimmer h-16 rounded-xl" />
            </div>
          ) : matches.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium text-[var(--fg)]">No matching notes found</p>
              <p className="mt-1 text-xs text-[var(--fg-subtle)]">
                Try searching by case number (e.g. CASE008231), report ID, or keyword.
              </p>
            </div>
          ) : (
            matches.map((note) => {
              const firstCase = note.cases[0];
              return (
                <div
                  key={note.id}
                  className="flex flex-col gap-2 px-4 py-3 transition-colors hover:bg-[var(--surface)]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[11px] font-medium">
                        {(note.clients?.length ? note.clients : [note.client])
                          .map((c) => c.name)
                          .join(" / ")}
                      </span>
                      <span className="font-mono text-xs text-[var(--fg-subtle)]">
                        {formatGCDate(note.release_date)}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--fg-subtle)]">
                        {note.acu_version}
                      </span>
                      {note.status === "draft" && (
                        <span className="rounded border border-[var(--border-strong)] px-1.5 py-0.5 font-mono text-[10px] uppercase">
                          Draft
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopyGC(note)}
                        className="pressable inline-flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                      >
                        <Copy className="h-3 w-3" />
                        GC
                      </button>
                      <Link
                        href={`/notes/${note.id}/edit`}
                        onClick={handleClose}
                        className="pressable inline-flex items-center gap-1 rounded bg-[var(--accent)] px-2 py-1 text-[11px] font-medium text-[var(--accent-fg)]"
                      >
                        Open
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>

                  {note.cases.map((c, idx) => (
                    <div
                      key={c.id ?? `${note.id}-${idx}`}
                      className="rounded-lg border border-[var(--border)] bg-[var(--bg)] p-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <FileText className="h-3 w-3 shrink-0 text-[var(--fg-subtle)]" />
                        <span className="shrink-0 font-mono text-xs font-semibold text-[var(--fg)]">
                          {c.case_number}
                        </span>
                        <span className="break-words [overflow-wrap:anywhere] text-xs font-medium text-[var(--fg)]">
                          {c.title}
                        </span>
                        {c.report_id && (
                          <span className="ml-auto font-mono text-[11px] text-[var(--fg-subtle)]">
                            {c.report_id}
                          </span>
                        )}
                      </div>
                      <p className="mt-1.5 line-clamp-2 break-words [overflow-wrap:anywhere] text-xs text-[var(--fg-muted)]">
                        <span className="font-medium text-[var(--fg)]">{rootCauseLabelOf(c)}:</span>{" "}
                        {c.root_cause}
                      </p>
                      <p className="mt-0.5 line-clamp-2 break-words [overflow-wrap:anywhere] text-xs text-[var(--fg-muted)]">
                        <span className="font-medium text-[var(--fg)]">{fixesLabelOf(c)}:</span>{" "}
                        {c.fixes}
                      </p>
                    </div>
                  ))}
                  {!firstCase && (
                    <p className="text-xs text-[var(--fg-subtle)]">No cases attached</p>
                  )}
                </div>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-[11px] text-[var(--fg-subtle)]">
          <span>
            {matches.length} {matches.length === 1 ? "result" : "results"}
          </span>
          <span className="font-mono">Personal Knowledge Base</span>
        </div>
      </div>
    </div>
  );
}
