"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpDown,
  BookOpen,
  CalendarCheck2,
  CalendarRange,
  Check,
  Clock,
  Copy,
  Download,
  GripVertical,
  Lock,
  Plus,
  RotateCcw,
  Save,
  Trash2,
} from "lucide-react";
import {
  fetchJODailyLog,
  fetchReleaseNotes,
  saveJODailyLog,
} from "@/lib/queries";
import {
  buildJODescriptionBlock,
  buildJORowsFromNotes,
  calculateHours,
  ensureFixedDailyJORows,
  formatDateRangeAsCSV,
  formatDateRangeAsMarkdown,
  formatDateRangeAsTSV,
  formatJORowsAsTSV,
  formatTimeSlotLabel,
  getLunchWindow,
  isFixedJORow,
  isLunchJORow,
  JO_TIME_SLOT_OPTIONS,
  reorderJORows,
  resolveLunchOverlapsAndSort,
  sortJORowsByTime,
} from "@/lib/jo-formatter";
import { formatGCDate } from "@/lib/gc-formatter";
import { useAuth, useToast } from "@/components/Providers";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { LoadingBadge } from "@/components/ui/LoadingState";
import {
  SERVICE_NATURE_OPTIONS,
  SERVICE_TYPE_OPTIONS,
  type JORow,
  type ServiceNature,
  type ServiceType,
} from "@/types/app";

function getIsoOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function getMondayOfWeekIso(): string {
  const d = new Date();
  const day = d.getDay(); // 0 = Sun
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

function getFirstOfMonthIso(): string {
  const d = new Date();
  d.setDate(1);
  return d.toISOString().slice(0, 10);
}

function createCustomRowId(): string {
  return `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function JOReadyClient() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user, isLoading: authLoading } = useAuth();
  const userId = user?.id ?? "";
  const [viewMode, setViewMode] = useState<"daily" | "range">("daily");
  const [selectedDate, setSelectedDate] = useState(() => getIsoOffset(0));
  const [rowsByDate, setRowsByDate] = useState<Record<string, JORow[]>>({});
  const [descriptionByDate, setDescriptionByDate] = useState<Record<string, string>>({});
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [rowToDelete, setRowToDelete] = useState<JORow | null>(null);
  const [draggingRowId, setDraggingRowId] = useState<string | null>(null);
  const [dragOverRowId, setDragOverRowId] = useState<string | null>(null);
  const [dragOverPosition, setDragOverPosition] = useState<
    "above" | "below" | null
  >(null);
  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Range Export State
  const [rangeFrom, setRangeFrom] = useState(() => getMondayOfWeekIso());
  const [rangeTo, setRangeTo] = useState(() => getIsoOffset(0));

  const { data: allNotes = [] } = useQuery({
    queryKey: ["release-notes", userId, "jo-recent-dates"],
    queryFn: () => fetchReleaseNotes(userId, {}),
    enabled: Boolean(userId),
  });

  const {
    data: dayNotes = [],
    isLoading,
    isFetching: isFetchingDay,
  } = useQuery({
    queryKey: ["release-notes", userId, "jo-day", selectedDate],
    queryFn: () =>
      fetchReleaseNotes(userId, {
        dateFrom: selectedDate,
        dateTo: selectedDate,
      }),
    enabled: Boolean(userId) && viewMode === "daily",
  });

  const { data: savedDailyLog, isLoading: loadingSavedLog } = useQuery({
    queryKey: ["jo-daily-log", userId, selectedDate],
    queryFn: () => fetchJODailyLog(userId, selectedDate),
    enabled: Boolean(userId) && viewMode === "daily",
  });

  const {
    data: rangeNotes = [],
    isLoading: loadingRange,
    isFetching: isFetchingRange,
  } = useQuery({
    queryKey: ["release-notes", userId, "jo-range", rangeFrom, rangeTo],
    queryFn: () =>
      fetchReleaseNotes(userId, {
        dateFrom: rangeFrom || undefined,
        dateTo: rangeTo || undefined,
      }),
    enabled: Boolean(userId) && viewMode === "range",
  });

  const showDailyLoading = authLoading || isLoading || loadingSavedLog;
  const showRangeLoading = authLoading || loadingRange;

  const saveLogMutation = useMutation({
    mutationFn: ({
      logDate,
      rowsToSave,
      descriptionToSave,
    }: {
      logDate: string;
      rowsToSave: JORow[];
      descriptionToSave: string;
    }) => saveJODailyLog(userId, logDate, rowsToSave, descriptionToSave),
    onSuccess: (saved) => {
      queryClient.setQueryData(
        ["jo-daily-log", userId, saved.log_date],
        saved
      );
    },
    onError: (err) => {
      toast(
        err instanceof Error ? err.message : "Failed to save JO log",
        "error"
      );
    },
  });

  // Recent unique dates that actually have release notes
  const recentDatesWithNotes = useMemo(() => {
    const unique = Array.from(new Set(allNotes.map((n) => n.release_date)));
    return unique.slice(0, 6);
  }, [allNotes]);

  const generatedRows = useMemo(
    () =>
      resolveLunchOverlapsAndSort(
        ensureFixedDailyJORows(buildJORowsFromNotes(dayNotes))
      ).rows,
    [dayNotes]
  );

  const hasSavedLog = Boolean(
    savedDailyLog &&
      (savedDailyLog.rows.length > 0 || savedDailyLog.description.trim() !== "")
  );

  const savedRows = useMemo(
    () =>
      hasSavedLog
        ? resolveLunchOverlapsAndSort(
            ensureFixedDailyJORows(savedDailyLog!.rows)
          ).rows
        : [],
    [hasSavedLog, savedDailyLog]
  );

  const rows =
    rowsByDate[selectedDate] ?? (hasSavedLog ? savedRows : generatedRows);

  const lunchWindow = useMemo(() => getLunchWindow(rows), [rows]);

  const joDescription =
    descriptionByDate[selectedDate] ??
    (hasSavedLog
      ? savedDailyLog!.description
      : buildJODescriptionBlock(rows, dayNotes));

  const scheduleAutoSave = (
    targetDate: string,
    nextRows: JORow[],
    nextDesc: string
  ) => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
    }
    autoSaveTimerRef.current = setTimeout(() => {
      saveLogMutation.mutate({
        logDate: targetDate,
        rowsToSave: nextRows,
        descriptionToSave: nextDesc,
      });
    }, 700);
  };

  const totalHours = useMemo(
    () =>
      Math.round(
        rows
          .filter((r) => r.included)
          .reduce((acc, r) => acc + (r.hours || 0), 0) * 100
      ) / 100,
    [rows]
  );

  const setCurrentRows = (updater: (prev: JORow[]) => JORow[]) => {
    const nextRows = updater(rows);
    const nextDesc =
      descriptionByDate[selectedDate] ??
      (hasSavedLog
        ? savedDailyLog!.description
        : buildJODescriptionBlock(nextRows, dayNotes));
    setRowsByDate((prev) => ({ ...prev, [selectedDate]: nextRows }));
    scheduleAutoSave(selectedDate, nextRows, nextDesc);
  };

  const updateRow = (rowId: string, patch: Partial<JORow>) => {
    const isTimeUpdate =
      patch.startTime !== undefined || patch.endTime !== undefined;

    if (!isTimeUpdate) {
      setCurrentRows((prev) =>
        prev.map((row) => (row.id === rowId ? { ...row, ...patch } : row))
      );
      return;
    }

    const updatedRows = rows.map((row) => {
      if (row.id !== rowId) return row;
      const merged = { ...row, ...patch };
      if (
        patch.startTime !== undefined &&
        merged.endTime &&
        merged.endTime <= patch.startTime
      ) {
        merged.endTime = "";
      }
      merged.hours = calculateHours(merged.startTime, merged.endTime);
      return merged;
    });

    const result = resolveLunchOverlapsAndSort(updatedRows);
    setCurrentRows(() => result.rows);

    if (result.splitCount > 0) {
      toast(
        `Split task around Lunch (${formatTimeSlotLabel(lunchWindow.start)} – ${formatTimeSlotLabel(lunchWindow.end)}) and sorted by time`,
        "info"
      );
    } else if (result.shiftedCount > 0) {
      toast("Adjusted time outside Lunch Break and sorted by time", "info");
    }
  };

  const addCustomRow = () => {
    const id = createCustomRowId();
    setCurrentRows((prev) => [
      ...prev,
      {
        id,
        included: true,
        clientId: null,
        clientName: "",
        serviceNature: "Support",
        serviceType: "Development",
        workDescription: "",
        startTime: "",
        endTime: "",
        hours: 0,
        noteIds: [],
        caseNumbers: [],
      },
    ]);
  };

  const clearDragState = () => {
    setDraggingRowId(null);
    setDragOverRowId(null);
    setDragOverPosition(null);
  };

  const handleCopyText = async (text: string, label: string) => {
    if (!text.trim()) {
      toast("Nothing to copy", "error");
      return;
    }
    await navigator.clipboard.writeText(text);
    toast(`Copied ${label}`);
  };

  const handleResetFromNotes = () => {
    setRowsByDate((prev) => {
      const next = { ...prev };
      delete next[selectedDate];
      return next;
    });
    setDescriptionByDate((prev) => {
      const next = { ...prev };
      delete next[selectedDate];
      return next;
    });
    saveLogMutation.mutate({
      logDate: selectedDate,
      rowsToSave: [],
      descriptionToSave: "",
    });
    setConfirmResetOpen(false);
    toast("Reset JO table and description from release notes", "info");
  };

  const handleDownloadCSV = () => {
    const csv = formatDateRangeAsCSV(rangeNotes);
    if (!csv) return;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `release-notes-${rangeFrom || "all"}-to-${rangeTo || "all"}.csv`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    toast("Downloaded CSV export");
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-5 sm:flex-row sm:items-end">
        <div>
          <p className="micro-label">End-of-Day Timesheet // JO Export</p>
          <h1 className="mt-1 flex items-center gap-2 text-2xl font-semibold tracking-tight">
            <CalendarCheck2 className="h-5 w-5" />
            JO Ready Converter & Reports
          </h1>
          <p className="mt-1 text-xs text-[var(--fg-muted)]">
            Persistent daily JO timesheet builder plus Weekly / Monthly accomplishment exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("daily")}
              className={`pressable inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                viewMode === "daily"
                  ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
              }`}
            >
              <CalendarCheck2 className="h-3.5 w-3.5" />
              Daily JO Builder
            </button>
            <button
              type="button"
              onClick={() => setViewMode("range")}
              className={`pressable inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                viewMode === "range"
                  ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
              }`}
            >
              <CalendarRange className="h-3.5 w-3.5" />
              Range Export
            </button>
          </div>
        </div>
      </section>

      {viewMode === "range" ? (
        <div className="animate-fade-up space-y-5">
          <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="micro-label">Weekly / Monthly Export</p>
                <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                  Aggregate deployments across a date range for status updates or timesheet billing.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setRangeFrom(getMondayOfWeekIso());
                    setRangeTo(getIsoOffset(0));
                  }}
                  className="pressable rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium hover:border-[var(--border-strong)]"
                >
                  This Week
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRangeFrom(getIsoOffset(-6));
                    setRangeTo(getIsoOffset(0));
                  }}
                  className="pressable rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium hover:border-[var(--border-strong)]"
                >
                  Last 7D
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRangeFrom(getFirstOfMonthIso());
                    setRangeTo(getIsoOffset(0));
                  }}
                  className="pressable rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium hover:border-[var(--border-strong)]"
                >
                  This Month
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRangeFrom(getIsoOffset(-29));
                    setRangeTo(getIsoOffset(0));
                  }}
                  className="pressable rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium hover:border-[var(--border-strong)]"
                >
                  Last 30D
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <label className="text-xs text-[var(--fg-muted)]">From</label>
                <input
                  type="date"
                  value={rangeFrom}
                  onChange={(e) => setRangeFrom(e.target.value)}
                  className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-xs"
                />
                <label className="text-xs text-[var(--fg-muted)]">To</label>
                <input
                  type="date"
                  value={rangeTo}
                  onChange={(e) => setRangeTo(e.target.value)}
                  className="h-8 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 font-mono text-xs"
                />
                <span className="ml-2 font-mono text-xs text-[var(--fg-subtle)]">
                  {rangeNotes.length} note(s) ·{" "}
                  {rangeNotes.reduce((acc, n) => acc + n.cases.length, 0)} case(s)
                </span>
                {isFetchingRange && !showRangeLoading && (
                  <LoadingBadge label="Updating..." />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      formatDateRangeAsMarkdown(rangeNotes),
                      "Markdown accomplishment summary"
                    )
                  }
                  className="pressable inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy Markdown
                </button>
                <button
                  type="button"
                  onClick={() =>
                    handleCopyText(
                      formatDateRangeAsTSV(rangeNotes),
                      "Range TSV for Excel/Sheets"
                    )
                  }
                  className="pressable inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Copy TSV
                </button>
                <button
                  type="button"
                  disabled={rangeNotes.length === 0}
                  onClick={handleDownloadCSV}
                  className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-fg)] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download CSV
                </button>
              </div>
            </div>
          </section>

          {showRangeLoading ? (
            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
              <LoadingBadge label="Loading release notes for range..." />
              <div className="skeleton-shimmer h-40 rounded-xl" />
            </div>
          ) : rangeNotes.length === 0 ? (
            <div className="halftone-bg rounded-2xl border border-dashed border-[var(--border-strong)] p-10 text-center text-xs text-[var(--fg-muted)]">
              No release notes recorded between {formatGCDate(rangeFrom)} and{" "}
              {formatGCDate(rangeTo)}.
            </div>
          ) : (
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
              <p className="micro-label mb-3">Markdown Summary Preview</p>
              <pre className="max-h-[55vh] overflow-auto rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[var(--fg)]">
                {formatDateRangeAsMarkdown(rangeNotes)}
              </pre>
            </section>
          )}
        </div>
      ) : (
        <>
          {/* Daily Date Controls & Save Status */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDate(getIsoOffset(0))}
                className={`pressable rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                  selectedDate === getIsoOffset(0)
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "border-[var(--border)] bg-[var(--card)] text-[var(--fg-muted)]"
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setSelectedDate(getIsoOffset(-1))}
                className={`pressable rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                  selectedDate === getIsoOffset(-1)
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                    : "border-[var(--border)] bg-[var(--card)] text-[var(--fg-muted)]"
                }`}
              >
                Yesterday
              </button>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                aria-label="Select JO Date"
                className="h-8 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 font-mono text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isFetchingDay && !showDailyLoading && (
                <LoadingBadge label="Syncing..." />
              )}
              {saveLogMutation.isPending ? (
                <span className="font-mono text-[11px] text-[var(--fg-subtle)]">
                  Saving...
                </span>
              ) : hasSavedLog ? (
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[var(--fg-muted)]">
                  <Check className="h-3 w-3" />
                  Saved to cloud
                </span>
              ) : (
                <span className="font-mono text-[11px] text-[var(--fg-subtle)]">
                  Auto-generated
                </span>
              )}
              <Link
                href="/guide#jo-ready"
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[11px] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                title="Saving your JO log is optional — read how JO Ready works"
              >
                <BookOpen className="h-3 w-3" />
                Saving is optional
              </Link>
              <button
                type="button"
                disabled={saveLogMutation.isPending}
                onClick={() =>
                  saveLogMutation.mutate(
                    {
                      logDate: selectedDate,
                      rowsToSave: rows,
                      descriptionToSave: joDescription,
                    },
                    {
                      onSuccess: () => toast("Saved JO timesheet for today"),
                    }
                  )
                }
                className="pressable inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 py-1.5 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)] disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" />
                Save JO Log
              </button>
            </div>
          </div>

      {/* Recent Active Dates */}
      {recentDatesWithNotes.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="micro-label mr-1">Recent Dates With Notes:</span>
          {recentDatesWithNotes.map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setSelectedDate(d)}
              className={`rounded-md border px-2 py-0.5 font-mono text-[11px] transition-colors ${
                selectedDate === d
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
              }`}
            >
              {formatGCDate(d)}
            </button>
          ))}
        </div>
      )}

      {/* Editable JO Table & Output */}
      <div key={selectedDate} className="animate-fade-up space-y-6">
        <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="micro-label">01 — Project Time Information Rows</p>
              <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                Drag handles to reorder rows and pick 30-minute time slots for{" "}
                {formatGCDate(selectedDate)}.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentRows((prev) => sortJORowsByTime(prev))}
                className="pressable inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium hover:border-[var(--border-strong)]"
                title="Sort rows chronologically by Start Time"
              >
                <ArrowUpDown className="h-3 w-3" />
                Sort by Time
              </button>
              <button
                type="button"
                onClick={addCustomRow}
                className="pressable inline-flex items-center gap-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-1.5 text-[11px] font-medium hover:border-[var(--border-strong)]"
              >
                <Plus className="h-3 w-3" />
                Custom Row
              </button>
            </div>
          </div>

        {showDailyLoading ? (
          <div className="space-y-3 py-2">
            <LoadingBadge label="Loading JO timesheet..." />
            <div className="skeleton-shimmer h-36 rounded-xl border border-[var(--border)]" />
          </div>
        ) : (
          <div className="space-y-3">
            {dayNotes.length === 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--surface)] px-3.5 py-2.5 text-xs">
                <span className="text-[var(--fg-muted)]">
                  No release notes recorded on {formatGCDate(selectedDate)} —
                  showing fixed daily rows.
                </span>
                <Link
                  href="/notes/new"
                  className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-fg)] hover:opacity-90"
                >
                  <Plus className="h-3 w-3" />
                  New Release Note
                </Link>
              </div>
            )}

            <div className="overflow-x-auto rounded-xl border border-[var(--border)]">
              <table className="w-full min-w-[780px] border-collapse text-left text-xs lg:min-w-0 lg:table-fixed">
                <thead className="border-b border-[var(--border)] bg-[var(--surface)]">
                  <tr>
                    <th
                      className="w-7 px-1 py-2 text-center"
                      aria-label="Reorder row"
                    />
                    <th className="w-8 px-1 py-2 text-center font-mono text-[10px] uppercase whitespace-nowrap text-[var(--fg-subtle)]">
                      Inc
                    </th>
                    <th className="w-[92px] px-1 py-2 font-mono text-[10px] uppercase whitespace-nowrap text-[var(--fg-subtle)]">
                      Nature
                    </th>
                    <th className="w-[122px] px-1 py-2 font-mono text-[10px] uppercase whitespace-nowrap text-[var(--fg-subtle)]">
                      Type
                    </th>
                    <th className="w-[116px] px-1 py-2 font-mono text-[10px] uppercase whitespace-nowrap text-[var(--fg-subtle)]">
                      Client
                    </th>
                    <th className="px-1.5 py-2 font-mono text-[10px] uppercase whitespace-nowrap text-[var(--fg-subtle)]">
                      Work Description
                    </th>
                    <th className="w-[90px] px-1 py-2 font-mono text-[10px] uppercase whitespace-nowrap text-[var(--fg-subtle)]">
                      Start
                    </th>
                    <th className="w-[90px] px-1 py-2 font-mono text-[10px] uppercase whitespace-nowrap text-[var(--fg-subtle)]">
                      End
                    </th>
                    <th className="w-[44px] px-1.5 py-2 text-right font-mono text-[10px] uppercase whitespace-nowrap text-[var(--fg-subtle)]">
                      Hrs
                    </th>
                    <th className="w-[60px] px-1.5 py-2 text-right font-mono text-[10px] uppercase whitespace-nowrap text-[var(--fg-subtle)]">
                      Copy
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {rows.map((row, rowIndex) => {
                    const fixed = isFixedJORow(row);
                    const isLunchRow = isLunchJORow(row);
                    const isDragging = draggingRowId === row.id;
                    const isDropTarget =
                      dragOverRowId === row.id && draggingRowId !== row.id;
                    const dropBorderClass = isDropTarget
                      ? dragOverPosition === "above"
                        ? "border-t-2 border-t-[var(--accent)]"
                        : "border-b-2 border-b-[var(--accent)]"
                      : "";

                    const hasCustomStart =
                      Boolean(row.startTime) &&
                      !JO_TIME_SLOT_OPTIONS.some(
                        (opt) => opt.value === row.startTime
                      );
                    const hasCustomEnd =
                      Boolean(row.endTime) &&
                      !JO_TIME_SLOT_OPTIONS.some(
                        (opt) => opt.value === row.endTime
                      );

                    return (
                      <tr
                        key={row.id}
                        onDragOver={(e) => {
                          if (!draggingRowId || draggingRowId === row.id) {
                            return;
                          }
                          e.preventDefault();
                          e.dataTransfer.dropEffect = "move";
                          const rect = e.currentTarget.getBoundingClientRect();
                          const pos =
                            e.clientY < rect.top + rect.height / 2
                              ? "above"
                              : "below";
                          setDragOverRowId(row.id);
                          setDragOverPosition(pos);
                        }}
                        onDragLeave={(e) => {
                          if (
                            !e.currentTarget.contains(e.relatedTarget as Node) &&
                            dragOverRowId === row.id
                          ) {
                            setDragOverRowId(null);
                            setDragOverPosition(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          const sourceId =
                            draggingRowId ||
                            e.dataTransfer.getData("text/plain");
                          const pos = dragOverPosition ?? "below";
                          clearDragState();
                          if (!sourceId || sourceId === row.id) return;
                          const fromIndex = rows.findIndex(
                            (r) => r.id === sourceId
                          );
                          const toIndex = rows.findIndex(
                            (r) => r.id === row.id
                          );
                          if (fromIndex === -1 || toIndex === -1) return;
                          let finalToIndex = toIndex;
                          if (fromIndex < toIndex && pos === "above") {
                            finalToIndex = toIndex - 1;
                          } else if (fromIndex > toIndex && pos === "below") {
                            finalToIndex = toIndex + 1;
                          }
                          setCurrentRows((prev) =>
                            reorderJORows(prev, fromIndex, finalToIndex)
                          );
                        }}
                        onDragEnd={clearDragState}
                        className={`${
                          isDragging
                            ? "opacity-40"
                            : !row.included
                              ? "opacity-55"
                              : ""
                        } ${dropBorderClass}`}
                      >
                        <td className="px-1 py-1.5 text-center">
                          <button
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              setDraggingRowId(row.id);
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", row.id);
                              const trEl = e.currentTarget.closest("tr");
                              if (trEl) {
                                e.dataTransfer.setDragImage(trEl, 24, 18);
                              }
                            }}
                            onDragEnd={clearDragState}
                            onKeyDown={(e) => {
                              if (e.key === "ArrowUp" && rowIndex > 0) {
                                e.preventDefault();
                                setCurrentRows((prev) =>
                                  reorderJORows(prev, rowIndex, rowIndex - 1)
                                );
                              } else if (
                                e.key === "ArrowDown" &&
                                rowIndex < rows.length - 1
                              ) {
                                e.preventDefault();
                                setCurrentRows((prev) =>
                                  reorderJORows(prev, rowIndex, rowIndex + 1)
                                );
                              }
                            }}
                            className="inline-flex h-7 w-5 cursor-grab items-center justify-center rounded text-[var(--fg-subtle)] hover:bg-[var(--surface)] hover:text-[var(--fg)] active:cursor-grabbing"
                            title="Drag to reorder row (or press Up/Down arrows)"
                            aria-label={`Reorder ${row.clientName || "row"} ${rowIndex + 1}`}
                          >
                            <GripVertical className="h-3.5 w-3.5" />
                          </button>
                        </td>
                        <td className="px-1 py-1.5 text-center">
                          <input
                            type="checkbox"
                            checked={row.included}
                            onChange={(e) =>
                              updateRow(row.id, { included: e.target.checked })
                            }
                            aria-label={`Include ${row.clientName}`}
                          />
                        </td>
                        <td className="px-1 py-1.5">
                          <select
                            value={row.serviceNature}
                            onChange={(e) =>
                              updateRow(row.id, {
                                serviceNature: e.target.value as ServiceNature,
                              })
                            }
                            aria-label={`Service Nature for ${row.clientName || "row"}`}
                            className="h-7 w-full rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 text-[11px]"
                          >
                            {SERVICE_NATURE_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-1 py-1.5">
                          <select
                            value={row.serviceType}
                            onChange={(e) =>
                              updateRow(row.id, {
                                serviceType: e.target.value as ServiceType,
                              })
                            }
                            aria-label={`Service Type for ${row.clientName || "row"}`}
                            className="h-7 w-full rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 text-[11px]"
                          >
                            {SERVICE_TYPE_OPTIONS.map((opt) => (
                              <option key={opt} value={opt}>
                                {opt}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-1 py-1.5">
                          <input
                            type="text"
                            value={row.clientName}
                            onChange={(e) =>
                              updateRow(row.id, { clientName: e.target.value })
                            }
                            placeholder="Client Name"
                            aria-label={`Client Name for row ${rowIndex + 1}`}
                            className="h-7 w-full rounded border border-[var(--border)] bg-[var(--surface)] px-1.5 text-[11px] font-medium"
                          />
                        </td>
                        <td className="px-1.5 py-1.5">
                          <input
                            type="text"
                            value={row.workDescription}
                            onChange={(e) =>
                              updateRow(row.id, {
                                workDescription: e.target.value,
                              })
                            }
                            placeholder="Short work summary..."
                            aria-label={`Work description for ${row.clientName || "row"}`}
                            className="h-7 w-full rounded border border-[var(--border)] bg-[var(--surface)] px-2 text-[11px]"
                          />
                        </td>
                        <td className="px-1 py-1.5">
                          <select
                            value={row.startTime}
                            onChange={(e) =>
                              updateRow(row.id, { startTime: e.target.value })
                            }
                            aria-label={`Start time for ${row.clientName || "row"}`}
                            className="h-7 w-full rounded border border-[var(--border)] bg-[var(--surface)] px-1 font-mono text-[11px]"
                          >
                            <option value="">--:--</option>
                            {hasCustomStart && (
                              <option value={row.startTime}>
                                {formatTimeSlotLabel(row.startTime)}
                              </option>
                            )}
                            {JO_TIME_SLOT_OPTIONS.map((opt) => {
                              const isInsideLunch =
                                !isLunchRow &&
                                opt.value >= lunchWindow.start &&
                                opt.value < lunchWindow.end;
                              const disabled =
                                isInsideLunch && opt.value !== row.startTime;
                              return (
                                <option
                                  key={opt.value}
                                  value={opt.value}
                                  disabled={disabled}
                                >
                                  {isInsideLunch
                                    ? `${opt.label} (Lunch)`
                                    : opt.label}
                                </option>
                              );
                            })}
                          </select>
                        </td>
                        <td className="px-1 py-1.5">
                          <select
                            value={row.endTime}
                            onChange={(e) =>
                              updateRow(row.id, { endTime: e.target.value })
                            }
                            aria-label={`End time for ${row.clientName || "row"}`}
                            className="h-7 w-full rounded border border-[var(--border)] bg-[var(--surface)] px-1 font-mono text-[11px]"
                          >
                            <option value="">--:--</option>
                            {hasCustomEnd && (
                              <option value={row.endTime}>
                                {formatTimeSlotLabel(row.endTime)}
                              </option>
                            )}
                            {JO_TIME_SLOT_OPTIONS.map((opt) => {
                              const isBeforeOrEqualStart =
                                Boolean(row.startTime) &&
                                opt.value <= row.startTime;
                              const isInsideLunch =
                                opt.value > lunchWindow.start &&
                                opt.value < lunchWindow.end;
                              const isLunchEndForMorningTask =
                                Boolean(row.startTime) &&
                                row.startTime < lunchWindow.start &&
                                opt.value === lunchWindow.end;
                              const disabled =
                                opt.value !== row.endTime &&
                                (isBeforeOrEqualStart ||
                                  (!isLunchRow &&
                                    (isInsideLunch ||
                                      isLunchEndForMorningTask)));
                              return (
                                <option
                                  key={opt.value}
                                  value={opt.value}
                                  disabled={disabled}
                                >
                                  {!isLunchRow && isInsideLunch
                                    ? `${opt.label} (Lunch)`
                                    : opt.label}
                                </option>
                              );
                            })}
                          </select>
                        </td>
                        <td className="px-1.5 py-1.5 text-right font-mono text-[11px] font-medium">
                          {row.hours > 0
                            ? row.hours.toFixed(2).replace(/\.00$/, "")
                            : "—"}
                        </td>
                        <td className="px-1.5 py-1.5 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(
                                  row.workDescription,
                                  "work description"
                                )
                              }
                              className="rounded border border-[var(--border)] p-1 text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                              title="Copy Work Description"
                            >
                              <Copy className="h-3 w-3" />
                            </button>
                            {fixed ? (
                              <span
                                className="inline-flex h-6 w-6 items-center justify-center rounded border border-[var(--border)]/60 text-[var(--fg-subtle)]"
                                title="Fixed daily row — uncheck Inc to exclude"
                                aria-label="Fixed daily row"
                              >
                                <Lock className="h-3 w-3" />
                              </span>
                            ) : (
                              row.noteIds.length === 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const hasContent = Boolean(
                                      row.clientName.trim() ||
                                        row.workDescription.trim() ||
                                        row.startTime ||
                                        row.endTime
                                    );
                                    if (!hasContent) {
                                      setCurrentRows((prev) =>
                                        prev.filter(
                                          (item) => item.id !== row.id
                                        )
                                      );
                                      return;
                                    }
                                    setRowToDelete(row);
                                  }}
                                  className="rounded border border-[var(--border)] p-1 text-[var(--fg-subtle)] hover:text-red-500"
                                  title="Remove custom row"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              )
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot className="border-t border-[var(--border)] bg-[var(--surface)]">
                  <tr>
                    <td
                      colSpan={8}
                      className="px-2 py-2 text-right font-medium text-[var(--fg-muted)]"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5" />
                        Total Planned Hours (Included Rows)
                      </span>
                    </td>
                    <td className="px-1.5 py-2 text-right font-mono font-semibold text-[var(--fg)]">
                      {totalHours > 0
                        ? totalHours.toFixed(2).replace(/\.00$/, "")
                        : "0"}
                    </td>
                    <td className="px-1.5 py-2 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(
                            formatJORowsAsTSV(rows),
                            "JO table (TSV)"
                          )
                        }
                        className="rounded border border-[var(--border)] bg-[var(--card)] px-2 py-1 text-[10px] font-medium hover:border-[var(--border-strong)]"
                      >
                        TSV
                      </button>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </section>

      {/* Job Order Description Block */}
      <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="micro-label">02 — Job Order Description (Detailed Block)</p>
            <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
              Editable before copying — tweaks here won&apos;t alter your saved release notes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (
                  hasSavedLog ||
                  rowsByDate[selectedDate] ||
                  descriptionByDate[selectedDate] !== undefined
                ) {
                  setConfirmResetOpen(true);
                } else {
                  handleResetFromNotes();
                }
              }}
              className="pressable inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] px-3 py-1.5 text-xs font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset from Notes
            </button>

            <button
              type="button"
              onClick={() =>
                handleCopyText(joDescription, "Job Order Description")
              }
              className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy JO Description
            </button>
          </div>
        </div>

        <textarea
          rows={10}
          value={joDescription}
          onChange={(e) => {
            const val = e.target.value;
            setDescriptionByDate((prev) => ({ ...prev, [selectedDate]: val }));
            scheduleAutoSave(selectedDate, rows, val);
          }}
          placeholder="Select a date with release notes to auto-generate the Job Order Description block..."
          className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 font-mono text-xs leading-relaxed text-[var(--fg)] focus:border-[var(--border-strong)] focus:outline-none"
        />
      </section>
      </div>
        </>
      )}

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset custom JO edits for this date?"
        description={`Discard saved custom rows, time slots, and edited descriptions for ${formatGCDate(selectedDate)} and regenerate directly from your release notes.`}
        confirmLabel="Reset to Notes"
        destructive
        pending={saveLogMutation.isPending}
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={handleResetFromNotes}
      />

      <ConfirmDialog
        open={rowToDelete !== null}
        title="Remove custom JO row?"
        description="Remove this custom timesheet row from today's JO log."
        details={
          rowToDelete
            ? `${rowToDelete.clientName || "Custom"} — ${rowToDelete.workDescription || "(No description)"}`
            : undefined
        }
        confirmLabel="Remove Row"
        destructive
        onCancel={() => setRowToDelete(null)}
        onConfirm={() => {
          if (rowToDelete) {
            setCurrentRows((prev) =>
              prev.filter((item) => item.id !== rowToDelete.id)
            );
          }
          setRowToDelete(null);
        }}
      />
    </div>
  );
}
