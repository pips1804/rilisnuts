"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Calendar,
  ChevronDown,
  ChevronRight,
  Copy,
  CopyPlus,
  ExternalLink,
  Filter,
  FolderOpen,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { fixesLabelOf, rootCauseLabelOf } from "@/lib/case-labels";
import { LoadingBadge } from "@/components/ui/LoadingState";
import {
  deleteReleaseNote,
  fetchAppSettings,
  fetchClientsWithCounts,
  fetchDevelopers,
  fetchReleaseNotes,
} from "@/lib/queries";
import { formatGCDate, formatReleaseNoteForGC } from "@/lib/gc-formatter";
import { useAuth, useToast } from "@/components/Providers";
import type { GCFormat, NoteStatus, ReleaseNoteFull } from "@/types/app";

function getIsoDaysAgo(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function DashboardClient() {
  const searchParams = useSearchParams();
  const clientId = searchParams.get("client") || undefined;
  const paramStatus = searchParams.get("status");

  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user, isLoading: authLoading } = useAuth();
  const userId = user?.id ?? "";

  const [inlineSearch, setInlineSearch] = useState("");
  const [environment, setEnvironment] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | NoteStatus>(
    paramStatus === "draft" ? "draft" : "all"
  );
  const [devFilter, setDevFilter] = useState("all");
  const [datePreset, setDatePreset] = useState<"all" | "today" | "7d" | "30d" | "custom">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [noteToDelete, setNoteToDelete] = useState<ReleaseNoteFull | null>(null);
  const [expandedChangelogs, setExpandedChangelogs] = useState<Record<string, boolean>>({});
  const [copyMenuNoteId, setCopyMenuNoteId] = useState<string | null>(null);
  const [actionMenuNoteId, setActionMenuNoteId] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [clientSearch, setClientSearch] = useState("");
  const [clientSort, setClientSort] = useState<"notes" | "recent" | "name">("notes");

  // Sync URL status param when navigating between Dashboard, Drafts, and Client workspaces
  const effectiveStatus: "all" | NoteStatus =
    paramStatus === "draft" ? "draft" : statusFilter;
  const isDashboardMode = !clientId && paramStatus !== "draft";

  const {
    data: clients = [],
    isLoading: isLoadingClients,
    isFetching: isFetchingClients,
    isError: isClientsError,
    error: clientsError,
    refetch: refetchClients,
  } = useQuery({
    queryKey: ["clients-with-counts", userId],
    queryFn: () => fetchClientsWithCounts(userId, false),
    enabled: Boolean(userId),
  });

  const { data: summaryNotes = [], isLoading: isLoadingSummary } = useQuery({
    queryKey: ["release-notes", userId, "summary-counts"],
    queryFn: () => fetchReleaseNotes(userId, {}),
    enabled: Boolean(userId) && isDashboardMode,
  });

  const { data: developers = [] } = useQuery({
    queryKey: ["developers", userId],
    queryFn: () => fetchDevelopers(userId),
    enabled: Boolean(userId) && !isDashboardMode,
  });

  const { data: settings } = useQuery({
    queryKey: ["app-settings", userId],
    queryFn: () => fetchAppSettings(userId),
    enabled: Boolean(userId) && !isDashboardMode,
  });

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === clientId) ?? null,
    [clients, clientId]
  );

  const clientMetrics = useMemo(() => {
    const map = new Map<
      string,
      { lastReleaseDate: string | null; caseCount: number }
    >();
    for (const note of summaryNotes) {
      const noteClients = note.clients?.length ? note.clients : [note.client];
      for (const cl of noteClients) {
        const existing = map.get(cl.id) ?? {
          lastReleaseDate: null,
          caseCount: 0,
        };
        const nextDate =
          !existing.lastReleaseDate ||
          note.release_date > existing.lastReleaseDate
            ? note.release_date
            : existing.lastReleaseDate;
        map.set(cl.id, {
          lastReleaseDate: nextDate,
          caseCount: existing.caseCount + note.cases.length,
        });
      }
    }
    return map;
  }, [summaryNotes]);

  const totalNotesCount = summaryNotes.length;
  const totalCasesCount = useMemo(
    () => summaryNotes.reduce((acc, n) => acc + n.cases.length, 0),
    [summaryNotes]
  );
  const draftCount = useMemo(
    () => summaryNotes.filter((n) => n.status === "draft").length,
    [summaryNotes]
  );

  const filteredClients = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    const list = q
      ? clients.filter((c) => {
          if (c.name.toLowerCase().includes(q)) return true;
          if ((c.jo_client_name ?? "").toLowerCase().includes(q)) return true;
          if ((c.default_acu_version ?? "").toLowerCase().includes(q)) {
            return true;
          }
          return c.instances.some((inst) =>
            inst.label.toLowerCase().includes(q)
          );
        })
      : [...clients];

    list.sort((a, b) => {
      if (clientSort === "name") {
        return a.name.localeCompare(b.name);
      }
      if (clientSort === "recent") {
        const dateA = clientMetrics.get(a.id)?.lastReleaseDate ?? "";
        const dateB = clientMetrics.get(b.id)?.lastReleaseDate ?? "";
        if (dateA !== dateB) return dateB.localeCompare(dateA);
        if (b.noteCount !== a.noteCount) return b.noteCount - a.noteCount;
        return a.name.localeCompare(b.name);
      }
      // "notes"
      if (b.noteCount !== a.noteCount) return b.noteCount - a.noteCount;
      return a.name.localeCompare(b.name);
    });

    return list;
  }, [clients, clientSearch, clientSort, clientMetrics]);

  const computedDateRange = useMemo(() => {
    const today = getTodayIso();
    if (datePreset === "today") return { from: today, to: today };
    if (datePreset === "7d") return { from: getIsoDaysAgo(6), to: today };
    if (datePreset === "30d") return { from: getIsoDaysAgo(29), to: today };
    if (datePreset === "custom") return { from: dateFrom || undefined, to: dateTo || undefined };
    return { from: undefined, to: undefined };
  }, [datePreset, dateFrom, dateTo]);

  const {
    data: notes = [],
    isLoading,
    isFetching: isFetchingNotes,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: [
      "release-notes",
      userId,
      clientId ?? "all",
      effectiveStatus,
      environment,
      devFilter,
      computedDateRange.from ?? "",
      computedDateRange.to ?? "",
      inlineSearch,
    ],
    queryFn: () =>
      fetchReleaseNotes(userId, {
        clientId,
        status: effectiveStatus,
        environment,
        devName: devFilter,
        dateFrom: computedDateRange.from,
        dateTo: computedDateRange.to,
        search: inlineSearch,
      }),
    enabled: Boolean(userId) && !isDashboardMode,
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => deleteReleaseNote(userId, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["release-notes"] });
      queryClient.invalidateQueries({ queryKey: ["clients-with-counts"] });
      setNoteToDelete(null);
      toast("Release note deleted");
    },
    onError: (err) => {
      setNoteToDelete(null);
      toast(
        err instanceof Error ? err.message : "Failed to delete release note",
        "error"
      );
    },
  });

  const defaultGCFormat: GCFormat =
    (settings?.default_gc_format as GCFormat) || "viber";

  const handleCopyGC = async (note: ReleaseNoteFull, format: GCFormat = defaultGCFormat) => {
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
    setCopyMenuNoteId(null);
    toast(`Copied ${clientNames.join(" / ")} note (${format})`);
  };

  const hasActiveFilters =
    Boolean(inlineSearch.trim()) ||
    environment !== "all" ||
    effectiveStatus !== "all" ||
    devFilter !== "all" ||
    datePreset !== "all";

  const activeExtraFilterCount =
    (devFilter !== "all" ? 1 : 0) +
    (paramStatus !== "draft" && statusFilter !== "all" ? 1 : 0) +
    (environment !== "all" ? 1 : 0) +
    (datePreset !== "all" ? 1 : 0);

  const clearFilters = () => {
    setInlineSearch("");
    setEnvironment("all");
    setStatusFilter("all");
    setDevFilter("all");
    setDatePreset("all");
    setDateFrom("");
    setDateTo("");
  };

  const showDashboardLoading =
    authLoading || isLoadingClients || (isDashboardMode && isLoadingSummary);
  const showFeedLoading = authLoading || isLoading;

  if (isDashboardMode) {
    return (
      <div className="space-y-6">
        {/* Dashboard Header */}
        <section className="animate-fade-in flex flex-col justify-between gap-3 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-2">
              <p className="micro-label">Workspace // Clients Overview</p>
              {isFetchingClients && !showDashboardLoading && (
                <LoadingBadge label="Syncing..." />
              )}
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Clients Dashboard
            </h1>
            <p className="mt-1 text-xs text-[var(--fg-muted)]">
              Select a client tile to inspect its release notes, or press{" "}
              <kbd className="rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px]">
                Ctrl K
              </kbd>{" "}
              to search across all cases and report IDs.
            </p>
          </div>

          <div className="hidden flex-wrap items-center gap-2 md:flex">
            <Link
              href="/jo-ready"
              className="pressable inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)]"
            >
              <Calendar className="h-3.5 w-3.5" />
              Today&apos;s JO Ready
            </Link>
            <Link
              href="/notes/new"
              className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              New Note
            </Link>
          </div>
        </section>

        {/* Summary Strip */}
        <section className="animate-fade-up grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <p className="micro-label">Active Clients</p>
            {showDashboardLoading ? (
              <div className="skeleton-shimmer mt-2 h-7 w-12 rounded-md" />
            ) : (
              <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-[var(--fg)]">
                {clients.length}
              </p>
            )}
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <p className="micro-label">Release Notes</p>
            {showDashboardLoading ? (
              <div className="skeleton-shimmer mt-2 h-7 w-14 rounded-md" />
            ) : (
              <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-[var(--fg)]">
                {totalNotesCount}
              </p>
            )}
          </div>
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <p className="micro-label">Cases Logged</p>
            {showDashboardLoading ? (
              <div className="skeleton-shimmer mt-2 h-7 w-16 rounded-md" />
            ) : (
              <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-[var(--fg)]">
                {totalCasesCount}
              </p>
            )}
          </div>
          <Link
            href="/?status=draft"
            className="pressable group rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 hover:border-[var(--border-strong)] hover:bg-[var(--card)]"
          >
            <div className="flex items-center justify-between">
              <p className="micro-label">Drafts</p>
              <ArrowUpRight className="h-3.5 w-3.5 text-[var(--fg-subtle)] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--fg)]" />
            </div>
            {showDashboardLoading ? (
              <div className="skeleton-shimmer mt-2 h-7 w-10 rounded-md" />
            ) : (
              <p className="mt-1.5 font-mono text-2xl font-semibold tracking-tight text-[var(--fg)]">
                {draftCount}
              </p>
            )}
          </Link>
        </section>

        {/* Client Search & Sort Controls */}
        <section className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="relative min-w-0 w-full sm:min-w-[220px] sm:flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-subtle)]" />
            <input
              type="text"
              value={clientSearch}
              onChange={(e) => setClientSearch(e.target.value)}
              placeholder="Filter clients by name, JO name, Acu version, or environment..."
              className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] pr-8 pl-8 text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--border-strong)] focus:outline-none"
            />
            {clientSearch && (
              <button
                type="button"
                onClick={() => setClientSearch("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[var(--fg-subtle)] hover:text-[var(--fg)]"
                aria-label="Clear client filter"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <span className="micro-label mr-1">Sort:</span>
            <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--card)] p-0.5">
              {(
                [
                  { id: "notes", label: "Most Notes" },
                  { id: "recent", label: "Recent" },
                  { id: "name", label: "A–Z" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setClientSort(opt.id)}
                  className={`pressable rounded-md px-2.5 py-1 text-[11px] font-medium ${
                    clientSort === opt.id
                      ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Client Tiles Grid */}
        {showDashboardLoading ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <LoadingBadge label="Loading clients..." />
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[1, 2, 3, 4, 5, 6].map((skeleton) => (
                <div
                  key={skeleton}
                  className="flex h-44 flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-2">
                      <div className="skeleton-shimmer h-5 w-32 rounded-md" />
                      <div className="skeleton-shimmer h-3 w-44 rounded" />
                    </div>
                    <div className="skeleton-shimmer h-12 w-12 rounded-lg" />
                  </div>
                  <div className="flex gap-1.5">
                    <div className="skeleton-shimmer h-5 w-24 rounded" />
                    <div className="skeleton-shimmer h-5 w-16 rounded" />
                  </div>
                  <div className="skeleton-shimmer h-4 w-full rounded" />
                </div>
              ))}
            </div>
          </div>
        ) : isClientsError ? (
          <div className="animate-fade-in rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-center">
            <p className="text-sm font-medium text-red-600 dark:text-red-400">
              Failed to load clients
            </p>
            <p className="mt-1 font-mono text-xs text-[var(--fg-muted)]">
              {clientsError instanceof Error
                ? clientsError.message
                : "Unknown database error"}
            </p>
            <button
              type="button"
              onClick={() => refetchClients()}
              className="pressable mt-4 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-fg)]"
            >
              Retry
            </button>
          </div>
        ) : filteredClients.length === 0 ? (
          <div className="animate-fade-in halftone-bg rounded-2xl border border-dashed border-[var(--border-strong)] p-12 text-center">
            <FolderOpen className="mx-auto h-6 w-6 text-[var(--fg-subtle)]" />
            <p className="mt-2 text-sm font-medium text-[var(--fg)]">
              {clientSearch.trim()
                ? "No clients match your filter"
                : "No active clients configured yet"}
            </p>
            <p className="mt-1 text-xs text-[var(--fg-muted)]">
              {clientSearch.trim()
                ? "Try clearing the filter or check archived clients in Admin."
                : "Add your first client in Admin & Master Data to begin tracking release notes."}
            </p>
            <div className="mt-4 flex justify-center gap-2">
              {clientSearch.trim() ? (
                <button
                  type="button"
                  onClick={() => setClientSearch("")}
                  className="pressable rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium"
                >
                  Clear Filter
                </button>
              ) : (
                <Link
                  href="/admin"
                  className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-fg)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Manage Clients
                </Link>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filteredClients.map((client, idx) => {
              const metrics = clientMetrics.get(client.id);
              const lastDate = metrics?.lastReleaseDate ?? null;
              const caseCount = metrics?.caseCount ?? 0;

              return (
                <Link
                  key={client.id}
                  href={`/?client=${client.id}`}
                  style={{ animationDelay: `${Math.min(idx, 8) * 30}ms` }}
                  className="animate-fade-up pressable group flex flex-col justify-between rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 transition-all duration-200 hover:border-[var(--border-strong)] hover:shadow-sm"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="truncate text-base font-semibold tracking-tight text-[var(--fg)]">
                          {client.name}
                        </h2>
                        {client.jo_client_name &&
                          client.jo_client_name.trim().toLowerCase() !==
                            client.name.trim().toLowerCase() && (
                            <p className="mt-0.5 truncate text-xs text-[var(--fg-muted)]">
                              {client.jo_client_name}
                            </p>
                          )}
                      </div>

                      <div className="shrink-0 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-right transition-colors group-hover:border-[var(--border-strong)]">
                        <p className="font-mono text-base leading-none font-semibold text-[var(--fg)]">
                          {client.noteCount}
                        </p>
                        <p className="mt-0.5 font-mono text-[9px] uppercase tracking-wider text-[var(--fg-subtle)]">
                          {client.noteCount === 1 ? "Note" : "Notes"}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                      {client.default_acu_version && (
                        <span className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[10px] text-[var(--fg-muted)]">
                          {client.default_acu_version}
                        </span>
                      )}
                      {client.instances.map((inst) => (
                        <span
                          key={inst.id}
                          className="rounded border border-[var(--border)] bg-[var(--bg)] px-2 py-0.5 text-[10px] font-medium text-[var(--fg-muted)]"
                        >
                          {inst.label}
                        </span>
                      ))}
                      {!client.default_acu_version &&
                        client.instances.length === 0 && (
                          <span className="font-mono text-[10px] text-[var(--fg-subtle)]">
                            No instances linked
                          </span>
                        )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3 text-[11px] text-[var(--fg-subtle)]">
                    <div className="flex items-center gap-2 font-mono">
                      <span>
                        {lastDate
                          ? `Last: ${formatGCDate(lastDate)}`
                          : "No releases yet"}
                      </span>
                      {caseCount > 0 && (
                        <>
                          <span>·</span>
                          <span>
                            {caseCount} {caseCount === 1 ? "case" : "cases"}
                          </span>
                        </>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-0.5 font-medium text-[var(--fg-muted)] transition-colors group-hover:text-[var(--fg)]">
                      Open
                      <ArrowUpRight className="h-3 w-3 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                    </span>
                  </div>
                </Link>
              );
            })}

            {!clientSearch.trim() && (
              <Link
                href="/admin"
                style={{
                  animationDelay: `${Math.min(filteredClients.length, 8) * 30}ms`,
                }}
                className="animate-fade-up pressable halftone-bg flex min-h-[168px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border-strong)] p-5 text-center transition-colors hover:border-[var(--fg)]"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--fg)]">
                  <Plus className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[var(--fg)]">
                    Manage Clients & Instances
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--fg-subtle)]">
                    Add clients, edit URLs, or import legacy .txt notes
                  </p>
                </div>
              </Link>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header / Client Quick-Access */}
      {selectedClient ? (
        <section className="animate-fade-in halftone-bg rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div>
              <Link
                href="/"
                className="mb-2 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fg-subtle)] transition-colors hover:text-[var(--fg)]"
              >
                <ArrowLeft className="h-3 w-3" />
                Back to Clients Dashboard
              </Link>
              <p className="micro-label">Client Workspace</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight">
                  {selectedClient.name}
                </h1>
                {selectedClient.default_acu_version && (
                  <span className="rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 font-mono text-xs text-[var(--fg-muted)]">
                    {selectedClient.default_acu_version}
                  </span>
                )}
              </div>
              {selectedClient.jo_client_name && (
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  JO Name: {selectedClient.jo_client_name}
                </p>
              )}
            </div>

            <Link
              href={`/notes/new?client=${selectedClient.id}`}
              className="pressable inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              New Note for {selectedClient.name}
            </Link>
          </div>

          {selectedClient.instances.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-3.5">
              <span className="micro-label mr-1">Instances:</span>
              {selectedClient.instances.map((inst) => (
                <a
                  key={inst.id}
                  href={inst.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-xs font-medium text-[var(--fg)] transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg)]"
                  title={inst.url}
                >
                  {inst.label}
                  <ArrowUpRight className="h-3 w-3 text-[var(--fg-subtle)]" />
                </a>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="animate-fade-in flex flex-col justify-between gap-3 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end">
          <div>
            <Link
              href="/"
              className="mb-2 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fg-subtle)] transition-colors hover:text-[var(--fg)]"
            >
              <ArrowLeft className="h-3 w-3" />
              Back to Clients Dashboard
            </Link>
            <p className="micro-label">Workspace // Drafts</p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">
              Draft Release Notes
            </h1>
            <p className="mt-1 text-xs text-[var(--fg-muted)]">
              Track daily Acumatica deployments, copy Group Chat announcements, and export JO summaries.
            </p>
          </div>

          <div className="hidden items-center gap-2 md:flex">
            <Link
              href="/jo-ready"
              className="pressable inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)]"
            >
              <Calendar className="h-3.5 w-3.5" />
              Today&apos;s JO Ready
            </Link>
            <Link
              href="/notes/new"
              className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90"
            >
              <Plus className="h-3.5 w-3.5" />
              New Note
            </Link>
          </div>
        </section>
      )}

      {/* Filter Bar */}
      <section className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-3.5">
        <div className="flex items-center gap-2 md:flex-wrap md:gap-2.5">
          <div className="relative min-w-0 flex-1 md:min-w-[210px]">
            <Filter className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-subtle)]" />
            <input
              type="text"
              value={inlineSearch}
              onChange={(e) => setInlineSearch(e.target.value)}
              placeholder="Filter by Case #, Report ID, Fixes..."
              className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] pr-8 pl-8 text-xs text-[var(--fg)] placeholder:text-[var(--fg-subtle)] focus:border-[var(--border-strong)] focus:outline-none"
            />
            {inlineSearch && (
              <button
                type="button"
                onClick={() => setInlineSearch("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[var(--fg-subtle)] hover:text-[var(--fg)]"
                aria-label="Clear search filter"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((prev) => !prev)}
            className={`pressable inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium md:hidden ${
              mobileFiltersOpen || activeExtraFilterCount > 0
                ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                : "border-[var(--border)] bg-[var(--card)] text-[var(--fg-muted)]"
            }`}
            aria-expanded={mobileFiltersOpen}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filters</span>
            {activeExtraFilterCount > 0 && (
              <span className="rounded-full bg-[var(--bg)]/20 px-1.5 py-0.5 font-mono text-[10px] leading-none">
                {activeExtraFilterCount}
              </span>
            )}
          </button>

          <select
            value={devFilter}
            onChange={(e) => setDevFilter(e.target.value)}
            aria-label="Filter by Developer"
            className="hidden h-8 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs text-[var(--fg)] focus:border-[var(--border-strong)] focus:outline-none md:block"
          >
            <option value="all">All Devs</option>
            {developers.map((dev) => (
              <option key={dev.id} value={dev.name}>
                Dev: {dev.name}
              </option>
            ))}
          </select>

          {paramStatus !== "draft" && (
            <div className="hidden rounded-lg border border-[var(--border)] bg-[var(--card)] p-0.5 md:inline-flex">
              {(["all", "published", "draft"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                    statusFilter === st
                      ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                      : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          )}

          {isFetchingNotes && !showFeedLoading && (
            <LoadingBadge label="Updating..." />
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="hidden h-8 items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg)] md:inline-flex"
            >
              <X className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        {/* Active extra filter summary chips on mobile when drawer is collapsed */}
        {!mobileFiltersOpen && activeExtraFilterCount > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 md:hidden">
            {devFilter !== "all" && (
              <span className="rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 font-mono text-[10px] text-[var(--fg-muted)]">
                Dev: {devFilter}
              </span>
            )}
            {paramStatus !== "draft" && statusFilter !== "all" && (
              <span className="rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 font-mono text-[10px] capitalize text-[var(--fg-muted)]">
                {statusFilter}
              </span>
            )}
            {environment !== "all" && (
              <span className="rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 font-mono text-[10px] text-[var(--fg-muted)]">
                Env: {environment}
              </span>
            )}
            {datePreset !== "all" && (
              <span className="rounded-md border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 font-mono text-[10px] text-[var(--fg-muted)]">
                Date: {datePreset.toUpperCase()}
              </span>
            )}
            <button
              type="button"
              onClick={clearFilters}
              className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fg-muted)] underline underline-offset-2"
            >
              Reset
            </button>
          </div>
        )}

        {/* Secondary filters: collapsible on mobile, always expanded on md+ */}
        <div
          className="collapse-grid md:!grid-rows-[1fr] md:!opacity-100"
          data-open={mobileFiltersOpen ? "true" : "false"}
        >
          <div className="collapse-grid-inner space-y-2.5">
            {/* Mobile-only Dev + Status row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border)] pt-2.5 md:hidden">
              <select
                value={devFilter}
                onChange={(e) => setDevFilter(e.target.value)}
                aria-label="Filter by Developer (mobile)"
                className="h-8 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs text-[var(--fg)] focus:border-[var(--border-strong)] focus:outline-none"
              >
                <option value="all">All Devs</option>
                {developers.map((dev) => (
                  <option key={dev.id} value={dev.name}>
                    Dev: {dev.name}
                  </option>
                ))}
              </select>

              {paramStatus !== "draft" && (
                <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--card)] p-0.5">
                  {(["all", "published", "draft"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium capitalize transition-colors ${
                        statusFilter === st
                          ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="micro-label mr-1">Env:</span>
                {["all", "Prod", "Sandbox", "On Prem", "Demo"].map((env) => (
                  <button
                    key={env}
                    type="button"
                    onClick={() => setEnvironment(env)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      environment === env
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border-[var(--border)] bg-[var(--card)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                    }`}
                  >
                    {env === "all" ? "All" : env}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <span className="micro-label mr-1">Date:</span>
                {(
                  [
                    { id: "all", label: "All Time" },
                    { id: "today", label: "Today" },
                    { id: "7d", label: "7D" },
                    { id: "30d", label: "30D" },
                    { id: "custom", label: "Range" },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setDatePreset(preset.id)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                      datePreset === preset.id
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "border-[var(--border)] bg-[var(--card)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
                {datePreset === "custom" && (
                  <div className="animate-scale-in flex items-center gap-1.5">
                    <input
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      className="h-7 rounded border border-[var(--border)] bg-[var(--card)] px-2 font-mono text-[11px]"
                    />
                    <span className="text-[11px] text-[var(--fg-subtle)]">to</span>
                    <input
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      className="h-7 rounded border border-[var(--border)] bg-[var(--card)] px-2 font-mono text-[11px]"
                    />
                  </div>
                )}
              </div>
            </div>

            {hasActiveFilters && (
              <div className="flex justify-end border-t border-[var(--border)] pt-2 md:hidden">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                >
                  <X className="h-3 w-3" />
                  Reset All Filters
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Feed */}
      {showFeedLoading ? (
        <div className="space-y-4">
          <div className="flex items-center">
            <LoadingBadge label="Loading release notes..." />
          </div>
          {[1, 2, 3].map((skeleton) => (
            <div
              key={skeleton}
              className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
                <div className="flex items-center gap-2">
                  <div className="skeleton-shimmer h-6 w-20 rounded-md" />
                  <div className="skeleton-shimmer h-5 w-24 rounded-md" />
                  <div className="skeleton-shimmer h-5 w-28 rounded-md" />
                </div>
                <div className="skeleton-shimmer h-7 w-36 rounded-lg" />
              </div>
              <div className="skeleton-shimmer h-24 rounded-xl" />
            </div>
          ))}
        </div>
      ) : isError ? (
        <div className="animate-fade-in rounded-2xl border border-red-500/40 bg-red-500/10 p-6 text-center">
          <p className="text-sm font-medium text-red-600 dark:text-red-400">
            Failed to load release notes
          </p>
          <p className="mt-1 font-mono text-xs text-[var(--fg-muted)]">
            {error instanceof Error ? error.message : "Unknown database error"}
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="pressable mt-4 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-fg)]"
          >
            Retry
          </button>
        </div>
      ) : notes.length === 0 ? (
        <div className="animate-fade-in halftone-bg rounded-2xl border border-dashed border-[var(--border-strong)] p-12 text-center">
          <p className="text-sm font-medium text-[var(--fg)]">
            No release notes match the current view
          </p>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            Create a new release note or adjust your filters to inspect historical deployments.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium"
              >
                Clear Filters
              </button>
            )}
            <Link
              href={clientId ? `/notes/new?client=${clientId}` : "/notes/new"}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-fg)]"
            >
              <Plus className="h-3.5 w-3.5" />
              New Release Note
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {notes.map((note, idx) => {
            const canPromoteProd =
              note.instances.some((inst) =>
                /sandbox|demo|uat|test/i.test(inst.label)
              ) && !note.instances.some((inst) => /prod/i.test(inst.label));

            return (
            <article
              key={note.id}
              style={{ animationDelay: `${Math.min(idx, 6) * 35}ms` }}
              className="animate-fade-up rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 transition-all duration-200 hover:border-[var(--border-strong)] hover:shadow-sm sm:p-5"
            >
              {/* Card Header */}
              <div className="flex flex-col justify-between gap-3 border-b border-[var(--border)] pb-3.5 sm:pb-4 md:flex-row md:items-center">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex flex-wrap items-center gap-1">
                      {(note.clients?.length ? note.clients : [note.client]).map(
                        (cl, cIdx) => (
                          <React.Fragment key={cl.id}>
                            {cIdx > 0 && (
                              <span className="font-mono text-[11px] text-[var(--fg-subtle)]">
                                +
                              </span>
                            )}
                            <Link
                              href={`/?client=${cl.id}`}
                              className="rounded-md bg-[var(--accent)] px-2.5 py-0.5 text-xs font-semibold text-[var(--accent-fg)]"
                            >
                              {cl.name}
                            </Link>
                          </React.Fragment>
                        )
                      )}
                    </div>

                    <span className="font-mono text-xs text-[var(--fg-muted)]">
                      {formatGCDate(note.release_date)}
                    </span>

                    {note.status === "draft" && (
                      <span className="rounded border border-[var(--border-strong)] bg-[var(--surface)] px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-[var(--fg)]">
                        Draft
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {note.instances.map((inst) => (
                      <a
                        key={inst.id}
                        href={inst.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-0.5 font-medium text-[var(--fg)] hover:border-[var(--border-strong)] hover:bg-[var(--surface)]"
                        title={`Open ${inst.label}: ${inst.url}`}
                      >
                        {inst.label}
                        <ExternalLink className="h-2.5 w-2.5 text-[var(--fg-subtle)]" />
                      </a>
                    ))}

                    <span className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-mono text-[var(--fg-muted)]">
                      {note.acu_version}
                    </span>

                    <span className="font-mono text-[var(--fg-subtle)]">
                      Dev: <strong className="text-[var(--fg)]">{note.dev_name}</strong>
                    </span>
                  </div>
                </div>

                {/* Action buttons */}
                <div className="flex items-center justify-between gap-1.5 sm:justify-end">
                  <div className="flex items-center gap-1.5">
                    <div className="relative flex items-center">
                      <button
                        type="button"
                        onClick={() => {
                          setActionMenuNoteId(null);
                          handleCopyGC(note, defaultGCFormat);
                        }}
                        className="pressable inline-flex items-center gap-1.5 rounded-l-lg bg-[var(--accent)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--accent-fg)] hover:opacity-90"
                      >
                        <Copy className="h-3 w-3" />
                        Copy for GC
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActionMenuNoteId(null);
                          setCopyMenuNoteId(
                            copyMenuNoteId === note.id ? null : note.id
                          );
                        }}
                        aria-label="Choose GC format"
                        className="pressable inline-flex items-center rounded-r-lg border-l border-[var(--accent-fg)]/20 bg-[var(--accent)] px-1.5 py-1.5 text-[11px] text-[var(--accent-fg)] hover:opacity-90"
                      >
                        <ChevronDown className="h-3 w-3" />
                      </button>

                      {copyMenuNoteId === note.id && (
                        <div className="animate-scale-in absolute top-full left-0 z-20 mt-1 w-40 origin-top-left overflow-hidden rounded-lg border border-[var(--border)] bg-[var(--card)] shadow-lg sm:right-0 sm:left-auto sm:origin-top-right">
                          {(
                            [
                              { id: "viber", label: "Viber (*Bold*)" },
                              { id: "markdown", label: "Teams / TG (**Bold**)" },
                              { id: "plain", label: "Plain Text" },
                            ] as const
                          ).map((fmt) => (
                            <button
                              key={fmt.id}
                              type="button"
                              onClick={() => handleCopyGC(note, fmt.id)}
                              className="flex w-full items-center justify-between px-3 py-2 text-left text-xs text-[var(--fg)] hover:bg-[var(--surface)]"
                            >
                              <span>{fmt.label}</span>
                              {defaultGCFormat === fmt.id && (
                                <span className="font-mono text-[10px] text-[var(--fg-subtle)]">
                                  DEF
                                </span>
                              )}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <Link
                      href={`/notes/${note.id}/edit`}
                      className="pressable inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </Link>

                    {canPromoteProd && (
                      <Link
                        href={`/notes/new?duplicate=${note.id}&promote=prod`}
                        className="pressable hidden items-center gap-1 rounded-lg border border-[var(--border-strong)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--fg)] hover:border-[var(--fg)] sm:inline-flex"
                        title="Promote this Sandbox deployment to Prod for today"
                      >
                        Promote
                        <ArrowRight className="h-3 w-3" />
                        Prod
                      </Link>
                    )}

                    <Link
                      href={`/notes/new?duplicate=${note.id}`}
                      className="pressable hidden items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)] sm:inline-flex"
                      title="Duplicate note"
                    >
                      <CopyPlus className="h-3 w-3" />
                      Duplicate
                    </Link>

                    <button
                      type="button"
                      onClick={() => setNoteToDelete(note)}
                      className="pressable hidden items-center justify-center rounded-lg border border-[var(--border)] p-1.5 text-[var(--fg-subtle)] hover:border-red-500/40 hover:text-red-500 sm:inline-flex"
                      aria-label="Delete release note"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Mobile Overflow Actions Menu */}
                  <div className="relative sm:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        setCopyMenuNoteId(null);
                        setActionMenuNoteId(
                          actionMenuNoteId === note.id ? null : note.id
                        );
                      }}
                      className="pressable inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                      aria-label="More note actions"
                      aria-expanded={actionMenuNoteId === note.id}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>

                    {actionMenuNoteId === note.id && (
                      <div className="animate-scale-in absolute top-full right-0 z-20 mt-1 w-44 origin-top-right overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] py-1 shadow-lg">
                        {canPromoteProd && (
                          <Link
                            href={`/notes/new?duplicate=${note.id}&promote=prod`}
                            onClick={() => setActionMenuNoteId(null)}
                            className="flex w-full items-center gap-2 px-3 py-2 text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface)]"
                          >
                            <ArrowRight className="h-3.5 w-3.5" />
                            Promote → Prod
                          </Link>
                        )}
                        <Link
                          href={`/notes/new?duplicate=${note.id}`}
                          onClick={() => setActionMenuNoteId(null)}
                          className="flex w-full items-center gap-2 px-3 py-2 text-xs text-[var(--fg-muted)] hover:bg-[var(--surface)] hover:text-[var(--fg)]"
                        >
                          <CopyPlus className="h-3.5 w-3.5" />
                          Duplicate Note
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setActionMenuNoteId(null);
                            setNoteToDelete(note);
                          }}
                          className="flex w-full items-center gap-2 px-3 py-2 text-xs text-red-600 hover:bg-red-500/10 dark:text-red-400"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete Note
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Cases */}
              <div className="mt-4 space-y-3">
                {note.cases.map((c, idx) => (
                  <div
                    key={c.id ?? `${note.id}-case-${idx}`}
                    className="min-w-0 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className="flex min-w-0 flex-wrap items-baseline gap-2">
                        <span className="shrink-0 font-mono text-xs font-semibold text-[var(--fg)]">
                          {c.case_number}
                        </span>
                        <span className="break-words [overflow-wrap:anywhere] text-sm font-medium text-[var(--fg)]">
                          {c.title}
                        </span>
                      </div>

                      <div className="flex max-w-full flex-wrap items-center gap-1.5">
                        {c.report_id && (
                          <span className="max-w-full break-words [overflow-wrap:anywhere] rounded border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 font-mono text-[11px] text-[var(--fg-muted)]">
                            Report: {c.report_id}
                          </span>
                        )}
                        {c.report_name && (
                          <span className="max-w-full break-words [overflow-wrap:anywhere] rounded border border-[var(--border)] bg-[var(--card)] px-2 py-0.5 text-[11px] text-[var(--fg-muted)]">
                            {c.report_name}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 grid gap-2.5 text-xs leading-relaxed">
                      <div className="min-w-0">
                        <span className="micro-label mr-2">{rootCauseLabelOf(c)}</span>
                        <p className="mt-0.5 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[var(--fg-muted)]">
                          {c.root_cause}
                        </p>
                      </div>
                      <div className="min-w-0">
                        <span className="micro-label mr-2">{fixesLabelOf(c)}</span>
                        <p className="mt-0.5 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[var(--fg)]">
                          {c.fixes}
                        </p>
                      </div>
                      {c.notes && (
                        <div className="min-w-0">
                          <span className="micro-label mr-2">Notes</span>
                          <p className="mt-0.5 whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[var(--fg-muted)]">
                            {c.notes}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Optional Customization Updates */}
              {note.customizations.length > 0 && (
                <div className="mt-3 space-y-2 border-t border-[var(--border)] pt-3">
                  {note.customizations.map((cu, idx) => {
                    const key = cu.id ?? `${note.id}-cust-${idx}`;
                    const isExpanded = Boolean(expandedChangelogs[key]);
                    return (
                      <div
                        key={key}
                        className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3.5 py-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                            <span className="micro-label">Customization</span>
                            <span className="break-words [overflow-wrap:anywhere] font-medium text-[var(--fg)]">
                              {cu.customization_name}
                            </span>
                            <span className="font-mono text-[11px] text-[var(--fg-muted)]">
                              {cu.version_before ? `${cu.version_before} → ` : ""}
                              <strong className="text-[var(--fg)]">
                                {cu.version_deployed}
                              </strong>
                            </span>
                          </div>

                          {cu.changelog.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedChangelogs((prev) => ({
                                  ...prev,
                                  [key]: !prev[key],
                                }))
                              }
                              className="pressable inline-flex items-center gap-1 text-[11px] font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
                            >
                              <ChevronRight
                                className={`h-3 w-3 transition-transform duration-200 ${
                                  isExpanded ? "rotate-90" : ""
                                }`}
                              />
                              Changelog ({cu.changelog.length})
                            </button>
                          )}
                        </div>

                        {cu.changelog.length > 0 && (
                          <div
                            className="collapse-grid"
                            data-open={isExpanded ? "true" : "false"}
                            aria-hidden={!isExpanded}
                          >
                            <div className="collapse-grid-inner">
                              <div className="mt-2.5 space-y-2 border-t border-[var(--border)] pt-2.5 text-xs">
                                {cu.changelog.map((entry, cIdx) => (
                                  <div key={`${key}-log-${cIdx}`}>
                                    {entry.version && (
                                      <p className="font-mono text-[11px] font-semibold text-[var(--fg)]">
                                        v{entry.version}
                                      </p>
                                    )}
                                    <ul className="mt-1 list-disc space-y-0.5 pl-4 text-[var(--fg-muted)]">
                                      {entry.changes.map((item, bIdx) => (
                                        <li
                                          key={bIdx}
                                          className="break-words [overflow-wrap:anywhere]"
                                        >
                                          {item}
                                        </li>
                                      ))}
                                    </ul>
                                  </div>
                                ))}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={noteToDelete !== null}
        title="Delete this release note?"
        description="This permanently removes the release note, its case details, and its customization changelog entries."
        details={
          noteToDelete
            ? `${(noteToDelete.clients?.length
                ? noteToDelete.clients
                : [noteToDelete.client]
              )
                .map((c) => c.name)
                .join(" / ")} · ${formatGCDate(noteToDelete.release_date)}${
                noteToDelete.cases.length > 0
                  ? `\nCases: ${noteToDelete.cases
                      .map((c) => c.case_number)
                      .join(", ")}`
                  : ""
              }`
            : undefined
        }
        warning="This action cannot be undone."
        confirmLabel="Delete Release Note"
        destructive
        pending={deleteMutation.isPending}
        onCancel={() => setNoteToDelete(null)}
        onConfirm={() => {
          if (noteToDelete) {
            deleteMutation.mutate(noteToDelete.id);
          }
        }}
      />
    </div>
  );
}
