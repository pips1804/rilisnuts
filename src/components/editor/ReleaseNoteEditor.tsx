"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpRight,
  BookmarkPlus,
  BookOpen,
  Check,
  Copy,
  Layers,
  Plus,
  Save,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  createNoteSnippet,
  fetchAcumaticaVersions,
  fetchAppSettings,
  fetchClientsWithCounts,
  fetchDevelopers,
  fetchLatestCustomizationVersion,
  fetchNoteSnippets,
  fetchReleaseNoteById,
  findDuplicateCases,
  saveReleaseNote,
  searchSimilarCases,
} from "@/lib/queries";
import { formatGCDate, formatReleaseNoteForGC } from "@/lib/gc-formatter";
import { parseCaseHeaderInput } from "@/lib/legacy-parser";
import {
  DEFAULT_FIXES_LABEL,
  DEFAULT_ROOT_CAUSE_LABEL,
  fixesLabelOf,
  rootCauseLabelOf,
  type FixesLabel,
  type RootCauseLabel,
} from "@/lib/case-labels";
import { useAuth, useToast } from "@/components/Providers";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { LoadingBadge } from "@/components/ui/LoadingState";
import {
  SERVICE_NATURE_OPTIONS,
  SERVICE_TYPE_OPTIONS,
  type AcumaticaVersionRow,
  type AppSettingsRow,
  type ChangelogEntry,
  type ClientWithInstances,
  type CustomizationUpdateItem,
  type DeveloperRow,
  type GCFormat,
  type NoteStatus,
  type ReleaseNoteCaseItem,
  type ReleaseNoteFull,
} from "@/types/app";

interface CaseFormState extends ReleaseNoteCaseItem {
  _showReport?: boolean;
  _showNotes?: boolean;
  _showJoMeta?: boolean;
}

const ROOT_CAUSE_LABEL_OPTIONS: ReadonlyArray<{
  value: RootCauseLabel;
  short: string;
}> = [
  { value: "Root Cause", short: "Root Cause" },
  { value: "Task Description", short: "Task Description" },
  { value: "Root Cause / Task Description", short: "Both" },
];

const FIXES_LABEL_OPTIONS: ReadonlyArray<{ value: FixesLabel; short: string }> = [
  { value: "Fixes", short: "Fixes" },
  { value: "Solution", short: "Solution" },
  { value: "Fixes / Solution", short: "Both" },
];

/** Compact segmented control used to pick the wording of a case section. */
function FieldLabelPicker<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: ReadonlyArray<{ value: T; short: string }>;
  onChange: (next: T) => void;
  ariaLabel: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            title={opt.value}
            onClick={() => onChange(opt.value)}
            className={`pressable rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors ${
              active
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
            }`}
          >
            {opt.short}
          </button>
        );
      })}
    </div>
  );
}

interface CustomizationFormState {
  customization_name: string;
  version_before: string;
  version_deployed: string;
  changelog: Array<{ version: string; changesText: string }>;
}

const DRAFT_STORAGE_KEY_PREFIX = "acu_rn_draft_new_v1";

function CaseDuplicateBanner({
  userId,
  caseNumber,
  excludeNoteId,
  onApplyFix,
}: {
  userId: string;
  caseNumber: string;
  excludeNoteId?: string;
  onApplyFix: (match: {
    rootCause: string;
    fixes: string;
    rootCauseLabel?: string | null;
    fixesLabel?: string | null;
  }) => void;
}) {
  const [dismissedFor, setDismissedFor] = useState<string | null>(null);
  const normalized = caseNumber.trim();
  const enabled =
    Boolean(userId) && normalized.length >= 4 && dismissedFor !== normalized;

  const { data: matches = [] } = useQuery({
    queryKey: ["duplicate-cases", userId, normalized, excludeNoteId ?? ""],
    queryFn: () => findDuplicateCases(userId, normalized, excludeNoteId),
    enabled,
    staleTime: 60_000,
  });

  if (!enabled || matches.length === 0) return null;

  const latest = matches[0];
  return (
    <div className="animate-fade-up flex flex-col gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 text-xs sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-medium text-amber-800 dark:text-amber-200">
          {latest.caseNumber} already deployed to{" "}
          <strong>{latest.clientNames.join(" / ")}</strong>
          {latest.instanceLabels.length > 0
            ? ` (${latest.instanceLabels.join(", ")})`
            : ""}{" "}
          on <span className="font-mono">{formatGCDate(latest.releaseDate)}</span>
        </p>
        <p className="mt-0.5 line-clamp-1 text-[11px] text-amber-700/90 dark:text-amber-300/90">
          {fixesLabelOf({ fixes_label: latest.fixesLabel })}: {latest.fixes}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => onApplyFix(latest)}
          className="pressable rounded-md border border-amber-600/30 bg-[var(--card)] px-2.5 py-1 text-[11px] font-medium text-[var(--fg)] hover:border-[var(--border-strong)]"
        >
          Use Past Details
        </button>
        <Link
          href={`/notes/${latest.releaseNoteId}/edit`}
          target="_blank"
          className="pressable inline-flex items-center gap-1 rounded-md border border-amber-600/30 bg-[var(--card)] px-2 py-1 text-[11px] font-medium text-[var(--fg)]"
        >
          View
          <ArrowUpRight className="h-3 w-3" />
        </Link>
        <button
          type="button"
          onClick={() => setDismissedFor(normalized)}
          className="px-1.5 py-1 text-[11px] text-amber-800/70 hover:text-amber-900 dark:text-amber-200/70"
          aria-label="Dismiss duplicate notice"
        >
          ×
        </button>
      </div>
    </div>
  );
}

function createEmptyCase(
  sortOrder: number,
  labels?: { root_cause_label?: string | null; fixes_label?: string | null }
): CaseFormState {
  return {
    case_number: "",
    title: "",
    root_cause: "",
    fixes: "",
    // New cases inherit the wording chosen on the previous case.
    root_cause_label: labels
      ? rootCauseLabelOf(labels)
      : DEFAULT_ROOT_CAUSE_LABEL,
    fixes_label: labels ? fixesLabelOf(labels) : DEFAULT_FIXES_LABEL,
    report_id: "",
    report_name: "",
    notes: "",
    service_nature: "Support",
    service_type: "Development",
    sort_order: sortOrder,
    _showReport: false,
    _showNotes: false,
    _showJoMeta: false,
  };
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function ReleaseNoteEditor({ noteId }: { noteId?: string }) {
  const searchParams = useSearchParams();
  const preselectedClientId = searchParams.get("client") || "";
  const duplicateId = searchParams.get("duplicate") || "";
  const promoteMode = searchParams.get("promote") || "";
  const sourceNoteId = noteId || duplicateId || undefined;
  const { user, isLoading: authLoading } = useAuth();
  const userId = user?.id ?? "";

  const { data: clients = [], isLoading: loadingClients } = useQuery({
    queryKey: ["clients-with-counts", userId],
    queryFn: () => fetchClientsWithCounts(userId, false),
    enabled: Boolean(userId),
  });

  const { data: versions = [], isLoading: loadingVersions } = useQuery({
    queryKey: ["acumatica-versions", userId],
    queryFn: () => fetchAcumaticaVersions(userId),
    enabled: Boolean(userId),
  });

  const { data: developers = [] } = useQuery({
    queryKey: ["developers", userId],
    queryFn: () => fetchDevelopers(userId),
    enabled: Boolean(userId),
  });

  const { data: settings, isLoading: loadingSettings } = useQuery({
    queryKey: ["app-settings", userId],
    queryFn: () => fetchAppSettings(userId),
    enabled: Boolean(userId),
  });

  const { data: existingNote, isLoading: loadingNote } = useQuery({
    queryKey: ["release-note", userId, sourceNoteId],
    queryFn: () => fetchReleaseNoteById(userId, sourceNoteId!),
    enabled: Boolean(userId) && Boolean(sourceNoteId),
  });

  const isBootstrapping =
    authLoading ||
    !userId ||
    loadingClients ||
    loadingVersions ||
    loadingSettings ||
    (Boolean(sourceNoteId) && loadingNote);

  if (isBootstrapping) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <LoadingBadge label="Loading editor..." />
        </div>
        <div className="skeleton-shimmer h-10 w-56 rounded-lg" />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="skeleton-shimmer h-96 rounded-2xl border border-[var(--border)] lg:col-span-7" />
          <div className="skeleton-shimmer h-80 rounded-2xl border border-[var(--border)] lg:col-span-5" />
        </div>
      </div>
    );
  }

  const formKey = `${userId}:${noteId ?? "new"}:${duplicateId || "none"}:${promoteMode || "none"}:${preselectedClientId || "none"}:${existingNote?.updated_at ?? "fresh"}`;

  return (
    <ReleaseNoteEditorForm
      key={formKey}
      userId={userId}
      noteId={noteId}
      duplicateId={duplicateId}
      promoteMode={promoteMode}
      preselectedClientId={preselectedClientId}
      existingNote={existingNote ?? null}
      clients={clients}
      versions={versions}
      developers={developers}
      settings={settings}
    />
  );
}

interface EditorFormProps {
  userId: string;
  noteId?: string;
  duplicateId: string;
  promoteMode: string;
  preselectedClientId: string;
  existingNote: ReleaseNoteFull | null;
  clients: ClientWithInstances[];
  versions: AcumaticaVersionRow[];
  developers: DeveloperRow[];
  settings?: AppSettingsRow;
}

function ReleaseNoteEditorForm({
  userId,
  noteId,
  duplicateId,
  promoteMode,
  preselectedClientId,
  existingNote,
  clients,
  versions,
  developers,
  settings,
}: EditorFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const draftStorageKey = `${DRAFT_STORAGE_KEY_PREFIX}_${userId}`;

  const initialClient = existingNote
    ? existingNote.client_id
    : preselectedClientId;
  const matchedInitialClient = clients.find((c) => c.id === initialClient);
  const defaultVersion =
    versions.find((v) => v.is_default)?.version ?? "";

  const [clientId, setClientId] = useState(initialClient);
  const [additionalClientIds, setAdditionalClientIds] = useState<string[]>(() =>
    existingNote && existingNote.clients?.length > 1
      ? existingNote.clients
          .map((c) => c.id)
          .filter((id) => id !== existingNote.client_id)
      : []
  );
  const [acuVersion, setAcuVersion] = useState(() =>
    existingNote
      ? existingNote.acu_version
      : matchedInitialClient?.default_acu_version || defaultVersion
  );
  const [instanceIds, setInstanceIds] = useState<string[]>(() => {
    if (!existingNote) return [];
    if (!duplicateId) {
      return existingNote.instances.map((inst) => inst.id);
    }
    if (promoteMode === "prod") {
      const targetClientIds = new Set(
        (existingNote.clients?.length
          ? existingNote.clients
          : [existingNote.client]
        ).map((c) => c.id)
      );
      const seenUrls = new Set<string>();
      const prodIds: string[] = [];
      for (const c of clients) {
        if (!targetClientIds.has(c.id)) continue;
        for (const inst of c.instances) {
          if (!/prod/i.test(inst.label)) continue;
          const normUrl = inst.url.trim().replace(/\/+$/, "").toLowerCase();
          if (!seenUrls.has(normUrl)) {
            seenUrls.add(normUrl);
            prodIds.push(inst.id);
          }
        }
      }
      return prodIds;
    }
    return [];
  });
  const [releaseDate, setReleaseDate] = useState(() =>
    existingNote && !duplicateId ? existingNote.release_date : getTodayIso()
  );
  const [devName, setDevName] = useState(() =>
    existingNote ? existingNote.dev_name : settings?.default_dev_name || "JP"
  );
  const [cases, setCases] = useState<CaseFormState[]>(() =>
    existingNote && existingNote.cases.length > 0
      ? existingNote.cases.map((c, idx) => ({
          ...c,
          root_cause_label: rootCauseLabelOf(c),
          fixes_label: fixesLabelOf(c),
          sort_order: idx,
          _showReport: Boolean(c.report_id || c.report_name),
          _showNotes: Boolean(c.notes),
          _showJoMeta: Boolean(c.service_nature || c.service_type),
        }))
      : [createEmptyCase(0)]
  );
  const [customizations, setCustomizations] = useState<CustomizationFormState[]>(
    () =>
      existingNote
        ? existingNote.customizations.map((cu) => ({
            customization_name: cu.customization_name,
            version_before: duplicateId
              ? cu.version_deployed
              : cu.version_before || "",
            version_deployed: duplicateId ? "" : cu.version_deployed,
            changelog: (cu.changelog || []).map((entry) => ({
              version: entry.version,
              changesText: entry.changes.join("\n"),
            })),
          }))
        : []
  );
  const [gcFormat, setGcFormat] = useState<GCFormat>(
    () => (settings?.default_gc_format as GCFormat) || "viber"
  );
  const [mobileTab, setMobileTab] = useState<"form" | "preview">("form");
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [copiedRecently, setCopiedRecently] = useState(false);
  const [savedLocalDraft, setSavedLocalDraft] = useState<string | null>(() => {
    if (noteId || duplicateId || typeof window === "undefined") return null;
    try {
      return localStorage.getItem(draftStorageKey);
    } catch {
      return null;
    }
  });
  const [showSimilarKB, setShowSimilarKB] = useState(false);
  const [savingSnippetIdx, setSavingSnippetIdx] = useState<number | null>(null);
  const [snippetLabelDraft, setSnippetLabelDraft] = useState("");
  const [pendingRemove, setPendingRemove] = useState<
    | { kind: "case"; index: number; label: string }
    | { kind: "customization"; index: number; label: string }
    | { kind: "discard-draft" }
    | { kind: "leave-editor" }
    | null
  >(null);
  const [hasEdited, setHasEdited] = useState(false);

  const backHref = clientId ? `/?client=${clientId}` : "/";

  const hasUnsavedWork =
    hasEdited ||
    (!noteId &&
      Boolean(
        duplicateId ||
          cases.some(
            (c) =>
              c.case_number.trim() ||
              c.title.trim() ||
              c.root_cause.trim() ||
              c.fixes.trim()
          )
      ));

  const { data: noteSnippets = [] } = useQuery({
    queryKey: ["note-snippets", userId],
    queryFn: () => fetchNoteSnippets(userId),
    enabled: Boolean(userId),
  });

  const saveSnippetMutation = useMutation({
    mutationFn: (data: { label: string; root_cause: string; fixes: string }) =>
      createNoteSnippet(userId, data),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["note-snippets"] });
      setSavingSnippetIdx(null);
      setSnippetLabelDraft("");
      toast(`Saved snippet "${created.label}"`);
    },
    onError: (err) =>
      toast(
        err instanceof Error ? err.message : "Failed to save snippet",
        "error"
      ),
  });

  // Persist new-note form state locally as user types (scoped per userId)
  useEffect(() => {
    if (noteId || duplicateId) return;
    const hasContent =
      Boolean(clientId) ||
      cases.some(
        (c) =>
          c.case_number.trim() ||
          c.title.trim() ||
          c.root_cause.trim() ||
          c.fixes.trim()
      );
    if (!hasContent) return;

    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          draftStorageKey,
          JSON.stringify({
            clientId,
            additionalClientIds,
            acuVersion,
            instanceIds,
            releaseDate,
            devName,
            cases,
            customizations,
          })
        );
      } catch {
        // Ignore quota errors
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [
    noteId,
    duplicateId,
    draftStorageKey,
    clientId,
    additionalClientIds,
    acuVersion,
    instanceIds,
    releaseDate,
    devName,
    cases,
    customizations,
  ]);

  const restoreLocalDraft = () => {
    if (!savedLocalDraft) return;
    try {
      const parsed = JSON.parse(savedLocalDraft);
      if (parsed.clientId) setClientId(parsed.clientId);
      if (Array.isArray(parsed.additionalClientIds)) {
        setAdditionalClientIds(parsed.additionalClientIds);
      }
      if (parsed.acuVersion) setAcuVersion(parsed.acuVersion);
      if (Array.isArray(parsed.instanceIds)) setInstanceIds(parsed.instanceIds);
      if (parsed.releaseDate) setReleaseDate(parsed.releaseDate);
      if (parsed.devName) setDevName(parsed.devName);
      if (Array.isArray(parsed.cases) && parsed.cases.length > 0) {
        setCases(parsed.cases);
      }
      if (Array.isArray(parsed.customizations)) {
        setCustomizations(parsed.customizations);
      }
      setSavedLocalDraft(null);
      toast("Restored local draft");
    } catch {
      setSavedLocalDraft(null);
    }
  };

  const clearLocalDraft = () => {
    try {
      localStorage.removeItem(draftStorageKey);
    } catch {
      // ignore
    }
    setSavedLocalDraft(null);
  };

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === clientId) ?? null,
    [clients, clientId]
  );

  const selectedClients = useMemo(() => {
    const ids = [clientId, ...additionalClientIds].filter(Boolean);
    return ids
      .map((id) => clients.find((c) => c.id === id))
      .filter((c): c is ClientWithInstances => Boolean(c));
  }, [clients, clientId, additionalClientIds]);

  const availableInstances = useMemo(() => {
    const seenUrls = new Set<string>();
    const list: ClientWithInstances["instances"] = [];
    for (const c of selectedClients) {
      for (const inst of c.instances) {
        const normUrl = inst.url.trim().replace(/\/+$/, "").toLowerCase();
        if (!seenUrls.has(normUrl)) {
          seenUrls.add(normUrl);
          list.push(inst);
        }
      }
    }
    return list;
  }, [selectedClients]);

  const selectedInstances = useMemo(() => {
    return availableInstances.filter((inst) => instanceIds.includes(inst.id));
  }, [availableInstances, instanceIds]);

  const handleClientChange = (nextClientId: string) => {
    setHasEdited(true);
    setClientId(nextClientId);
    setAdditionalClientIds((prev) => prev.filter((id) => id !== nextClientId));
    setInstanceIds([]);
    const found = clients.find((c) => c.id === nextClientId);
    if (found?.default_acu_version) {
      setAcuVersion(found.default_acu_version);
    } else {
      const defaultVer = versions.find((v) => v.is_default)?.version;
      if (defaultVer && !acuVersion) setAcuVersion(defaultVer);
    }
    setValidationErrors((prev) => {
      const next = { ...prev };
      delete next.clientId;
      return next;
    });
  };

  const toggleInstance = (id: string) => {
    setHasEdited(true);
    setInstanceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Similar Past Issues query based on active first case title/root cause
  const kbQuery = useMemo(() => {
    const first = cases[0];
    return [first?.title, first?.root_cause].filter(Boolean).join(" ").trim();
  }, [cases]);

  const { data: similarCases = [] } = useQuery({
    queryKey: ["similar-cases", userId, kbQuery, noteId ?? ""],
    queryFn: () => searchSimilarCases(userId, kbQuery, noteId),
    enabled: showSimilarKB && kbQuery.length >= 3,
  });

  // Live GC Preview text
  const gcPreviewText = useMemo(() => {
    const formattedCustomizations: CustomizationUpdateItem[] = customizations
      .filter((cu) => cu.customization_name.trim() || cu.version_deployed.trim())
      .map((cu, idx) => ({
        customization_name: cu.customization_name,
        version_before: cu.version_before,
        version_deployed: cu.version_deployed,
        changelog: cu.changelog
          .map((entry): ChangelogEntry => ({
            version: entry.version.trim(),
            changes: entry.changesText
              .split("\n")
              .map((line) => line.replace(/^[-*]\s*/, "").trim())
              .filter(Boolean),
          }))
          .filter((entry) => entry.version || entry.changes.length > 0),
        sort_order: idx,
      }));

    return formatReleaseNoteForGC(
      {
        clientName: selectedClient?.name || "Client",
        clientNames: selectedClients.map((c) => c.name),
        acuVersion: acuVersion || "—",
        instances: selectedInstances,
        releaseDate,
        devName: devName || "JP",
        cases: cases.map((c, idx) => ({ ...c, sort_order: idx })),
        customizations: formattedCustomizations,
      },
      gcFormat
    );
  }, [
    selectedClient,
    selectedClients,
    acuVersion,
    selectedInstances,
    releaseDate,
    devName,
    cases,
    customizations,
    gcFormat,
  ]);

  const validateForm = (): boolean => {
    const errs: Record<string, string> = {};
    if (!clientId) errs.clientId = "Select a client";
    if (!acuVersion.trim()) errs.acuVersion = "Acu Version is required";
    if (!releaseDate) errs.releaseDate = "Release date is required";
    if (!devName.trim()) errs.devName = "Developer is required";

    cases.forEach((c, idx) => {
      if (!c.case_number.trim()) {
        errs[`case_${idx}_case_number`] = "Case number is required";
      }
      if (!c.title.trim()) {
        errs[`case_${idx}_title`] = "Case title is required";
      }
      if (!c.root_cause.trim()) {
        errs[`case_${idx}_root_cause`] = `${rootCauseLabelOf(c)} is strictly required`;
      }
      if (!c.fixes.trim()) {
        errs[`case_${idx}_fixes`] = `${fixesLabelOf(c)} is strictly required`;
      }
    });

    setValidationErrors(errs);
    if (Object.keys(errs).length > 0) {
      toast("Please fill all required fields on every case.", "error");
      return false;
    }
    return true;
  };

  const saveMutation = useMutation({
    mutationFn: async (opts: { status: NoteStatus; copyAfter: boolean }) => {
      const formattedCustomizations: CustomizationUpdateItem[] = customizations
        .filter((cu) => cu.customization_name.trim() && cu.version_deployed.trim())
        .map((cu, idx) => ({
          customization_name: cu.customization_name.trim(),
          version_before: cu.version_before.trim() || null,
          version_deployed: cu.version_deployed.trim(),
          changelog: cu.changelog
            .map((entry): ChangelogEntry => ({
              version: entry.version.trim(),
              changes: entry.changesText
                .split("\n")
                .map((line) => line.replace(/^[-*]\s*/, "").trim())
                .filter(Boolean),
            }))
            .filter((entry) => entry.version || entry.changes.length > 0),
          sort_order: idx,
        }));

      const savedId = await saveReleaseNote(userId, {
        id: noteId,
        client_id: clientId,
        additional_client_ids: additionalClientIds,
        acu_version: acuVersion.trim(),
        release_date: releaseDate,
        dev_name: devName.trim(),
        status: opts.status,
        instance_ids: instanceIds,
        cases: cases.map((c, idx) => ({
          case_number: c.case_number.trim(),
          title: c.title.trim(),
          root_cause: c.root_cause.trim(),
          fixes: c.fixes.trim(),
          root_cause_label: rootCauseLabelOf(c),
          fixes_label: fixesLabelOf(c),
          report_id: c.report_id?.trim() || null,
          report_name: c.report_name?.trim() || null,
          notes: c.notes?.trim() || null,
          service_nature: c.service_nature || "Support",
          service_type: c.service_type || "Development",
          sort_order: idx,
        })),
        customizations: formattedCustomizations,
      });

      if (opts.copyAfter) {
        await navigator.clipboard.writeText(gcPreviewText);
      }

      return { savedId, opts };
    },
    onSuccess: ({ opts }) => {
      clearLocalDraft();
      queryClient.invalidateQueries({ queryKey: ["release-notes"] });
      queryClient.invalidateQueries({ queryKey: ["clients-with-counts"] });
      toast(
        opts.copyAfter
          ? "Saved & copied GC release note to clipboard"
          : opts.status === "draft"
            ? "Saved as draft"
            : "Release note published"
      );
      router.push(clientId ? `/?client=${clientId}` : "/");
    },
    onError: (err) => {
      toast(
        err instanceof Error ? err.message : "Failed to save release note",
        "error"
      );
    },
  });

  const handleSave = (status: NoteStatus, copyAfter = false) => {
    if (!validateForm()) return;
    saveMutation.mutate({ status, copyAfter });
  };

  const handleCopyPreviewOnly = async () => {
    if (!validateForm()) return;
    await navigator.clipboard.writeText(gcPreviewText);
    setCopiedRecently(true);
    toast(`Copied GC preview (${gcFormat})`);
    setTimeout(() => setCopiedRecently(false), 2000);
  };

  const updateCase = (index: number, patch: Partial<CaseFormState>) => {
    setHasEdited(true);
    setCases((prev) =>
      prev.map((item, i) => (i === index ? { ...item, ...patch } : item))
    );
  };

  const applyParsedCaseHeader = (
    index: number,
    raw: string,
    source: "case_number" | "title"
  ): boolean => {
    const parsed = parseCaseHeaderInput(raw);
    if (!parsed) return false;

    if (source === "title") {
      const currentCase = cases[index];
      const canAutoSplitFromTitle =
        !currentCase?.case_number.trim() || /^CASE/i.test(parsed.caseNumber);
      if (!canAutoSplitFromTitle) return false;
    }

    updateCase(index, {
      case_number: parsed.caseNumber,
      title: parsed.title,
    });
    setValidationErrors((prev) => {
      const caseKey = `case_${index}_case_number`;
      const titleKey = `case_${index}_title`;
      if (!prev[caseKey] && !prev[titleKey]) return prev;
      const next = { ...prev };
      delete next[caseKey];
      delete next[titleKey];
      return next;
    });
    toast(`Auto-split ${parsed.caseNumber} and title`, "info");
    return true;
  };

  const moveCase = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= cases.length) return;
    setCases((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleLookupBeforeVersion = async (custIndex: number) => {
    const cust = customizations[custIndex];
    if (!clientId || !cust?.customization_name.trim()) return;
    try {
      const latest = await fetchLatestCustomizationVersion(
        userId,
        clientId,
        cust.customization_name
      );
      if (latest) {
        setCustomizations((prev) =>
          prev.map((item, idx) =>
            idx === custIndex && !item.version_before.trim()
              ? { ...item, version_before: latest }
              : item
          )
        );
        toast(`Auto-filled previous version: ${latest}`, "info");
      }
    } catch {
      // Non-blocking helper
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (hasUnsavedWork && !saveMutation.isPending) {
                setPendingRemove({ kind: "leave-editor" });
              } else {
                router.push(backHref);
              }
            }}
            className="pressable inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <p className="micro-label">
              {noteId ? "Edit Release Note" : duplicateId ? "Duplicate / Promote" : "New Release Note"}
            </p>
            <h1 className="text-xl font-semibold tracking-tight">
              {noteId
                ? `Editing ${selectedClient?.name ?? "Note"}`
                : duplicateId
                  ? `Promote / Duplicate ${selectedClient?.name ?? "Note"}`
                  : "Compose Release Note"}
            </h1>
          </div>
        </div>

        {/* Mobile Form / Preview Toggle */}
        <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--surface)] p-0.5 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileTab("form")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              mobileTab === "form"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--fg-muted)]"
            }`}
          >
            Editor
          </button>
          <button
            type="button"
            onClick={() => setMobileTab("preview")}
            className={`rounded-md px-3 py-1.5 text-xs font-medium ${
              mobileTab === "preview"
                ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                : "text-[var(--fg-muted)]"
            }`}
          >
            Live GC Preview
          </button>
        </div>
      </div>

      {/* Banners */}
      {duplicateId && (
        <div className="animate-fade-up flex items-center gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-xs text-[var(--fg)]">
          <Sparkles className="h-4 w-4 shrink-0" />
          <span>
            {promoteMode === "prod" ? (
              <>
                Promoting Sandbox deployment to <strong>Prod</strong> — Prod instance pre-selected (if configured) and release date set to today. Review before publishing.
              </>
            ) : (
              <>
                Duplicated cases from previous deployment. Select the target Instance (e.g.{" "}
                <strong>Prod</strong>) and review the date before publishing.
              </>
            )}
          </span>
        </div>
      )}

      {savedLocalDraft && !noteId && !duplicateId && (
        <div className="animate-fade-up flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-2.5 text-xs">
          <span>You have an unsaved local draft from an earlier session.</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={restoreLocalDraft}
              className="rounded-md bg-[var(--accent)] px-2.5 py-1 font-medium text-[var(--accent-fg)]"
            >
              Restore Draft
            </button>
            <button
              type="button"
              onClick={() => setPendingRemove({ kind: "discard-draft" })}
              className="rounded-md border border-[var(--border)] px-2.5 py-1 text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Split Screen Layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Pane: Form */}
        <div
          className={`space-y-5 lg:col-span-7 ${
            mobileTab === "preview" ? "hidden lg:block" : "block"
          }`}
        >
          {/* Header Metadata Card */}
          <section className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
            <p className="micro-label">01 — Deployment Header</p>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Client <span className="text-red-500">*</span>
                </label>
                <select
                  value={clientId}
                  onChange={(e) => handleClientChange(e.target.value)}
                  className={`h-9 w-full rounded-lg border bg-[var(--surface)] px-3 text-xs focus:outline-none ${
                    validationErrors.clientId
                      ? "border-red-500"
                      : "border-[var(--border)] focus:border-[var(--border-strong)]"
                  }`}
                >
                  <option value="">Select client...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                {validationErrors.clientId && (
                  <p className="mt-1 text-[11px] text-red-500">
                    {validationErrors.clientId}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Acumatica Version <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  list="acu-version-options"
                  value={acuVersion}
                  onChange={(e) => setAcuVersion(e.target.value)}
                  placeholder="e.g. 2026R1 26.101.0225"
                  className={`h-9 w-full rounded-lg border bg-[var(--surface)] px-3 font-mono text-xs focus:outline-none ${
                    validationErrors.acuVersion
                      ? "border-red-500"
                      : "border-[var(--border)] focus:border-[var(--border-strong)]"
                  }`}
                />
                <datalist id="acu-version-options">
                  {versions.map((v) => (
                    <option key={v.id} value={v.version} />
                  ))}
                </datalist>
                {validationErrors.acuVersion && (
                  <p className="mt-1 text-[11px] text-red-500">
                    {validationErrors.acuVersion}
                  </p>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Release Date <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={releaseDate}
                  onChange={(e) => setReleaseDate(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs focus:border-[var(--border-strong)] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Developer <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  list="dev-options"
                  value={devName}
                  onChange={(e) => setDevName(e.target.value)}
                  placeholder="JP"
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs focus:border-[var(--border-strong)] focus:outline-none"
                />
                <datalist id="dev-options">
                  {developers.map((d) => (
                    <option key={d.id} value={d.name} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Optional Combine Additional Client (multi-tenant instances like OFC + Parkmall) */}
            {selectedClient && (
              <div className="animate-fade-up rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-[var(--fg-muted)]">
                    Shared multi-tenant instance? Optionally combine another client:
                  </span>
                  <select
                    value=""
                    aria-label="Combine additional client"
                    onChange={(e) => {
                      const addId = e.target.value;
                      if (addId && !additionalClientIds.includes(addId)) {
                        setAdditionalClientIds((prev) => [...prev, addId]);
                      }
                    }}
                    className="h-7 rounded-md border border-[var(--border)] bg-[var(--card)] px-2 text-[11px] text-[var(--fg)] focus:outline-none"
                  >
                    <option value="">+ Combine client...</option>
                    {clients
                      .filter(
                        (c) =>
                          c.id !== clientId &&
                          !additionalClientIds.includes(c.id)
                      )
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          + {c.name}
                        </option>
                      ))}
                  </select>
                </div>

                {additionalClientIds.length > 0 && (
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[10px] uppercase text-[var(--fg-subtle)]">
                      Combined:
                    </span>
                    <span className="rounded-md bg-[var(--accent)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-fg)]">
                      {selectedClient.name}
                    </span>
                    {additionalClientIds.map((addId) => {
                      const extra = clients.find((c) => c.id === addId);
                      if (!extra) return null;
                      return (
                        <button
                          key={addId}
                          type="button"
                          onClick={() =>
                            setAdditionalClientIds((prev) =>
                              prev.filter((id) => id !== addId)
                            )
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--card)] px-2 py-0.5 text-[11px] font-medium text-[var(--fg)] hover:border-red-500/50"
                          title={`Remove ${extra.name}`}
                        >
                          <span>{extra.name}</span>
                          <span className="text-[var(--fg-subtle)]">×</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Multi-select Instances */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-medium">
                  Target Instance(s)
                </label>
                {selectedClient && (
                  <Link
                    href="/admin"
                    className="text-[11px] text-[var(--fg-subtle)] underline-offset-2 hover:underline"
                  >
                    Manage instances
                  </Link>
                )}
              </div>

              {!selectedClient ? (
                <p className="rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-xs text-[var(--fg-subtle)]">
                  Select a client to pick its Sandbox / Prod / On Prem instances.
                </p>
              ) : availableInstances.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[var(--border)] px-3 py-2 text-xs text-[var(--fg-subtle)]">
                  No instances configured for {selectedClient.name}. Add them in Admin.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {availableInstances.map((inst) => {
                    const selected = instanceIds.includes(inst.id);
                    return (
                      <button
                        key={inst.id}
                        type="button"
                        onClick={() => toggleInstance(inst.id)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs transition-colors ${
                          selected
                            ? "border-[var(--accent)] bg-[var(--accent)] font-medium text-[var(--accent-fg)]"
                            : "border-[var(--border)] bg-[var(--surface)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                        }`}
                      >
                        {selected && <Check className="h-3 w-3" />}
                        <span>{inst.label}</span>
                        <span className="max-w-[160px] truncate font-mono text-[10px] opacity-70">
                          {inst.url.replace(/^https?:\/\//, "")}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* Dynamic Multi-Case Section */}
          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <p className="micro-label">02 — Cases ({cases.length})</p>
              <button
                type="button"
                onClick={() => setShowSimilarKB((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-[11px] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
              >
                <BookOpen className="h-3 w-3" />
                {showSimilarKB ? "Hide Similar Issues" : "Check Similar Past Issues"}
              </button>
            </div>

            {showSimilarKB && (
              <div className="animate-fade-up rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-xs">
                <p className="micro-label mb-2">Knowledge Base Suggestions</p>
                {kbQuery.length < 3 ? (
                  <p className="text-[var(--fg-subtle)]">
                    Type at least 3 characters in Case Title or Root Cause to look up past fixes.
                  </p>
                ) : similarCases.length === 0 ? (
                  <p className="text-[var(--fg-subtle)]">
                    No similar past cases found yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {similarCases.map((sc) => (
                      <div
                        key={sc.id}
                        className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-2.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="break-words [overflow-wrap:anywhere] font-mono font-semibold">
                            {sc.case_number} — {sc.title}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-[var(--fg-subtle)]">
                            {sc.client_name} · {sc.release_date}
                          </span>
                        </div>
                        <p className="mt-1 break-words [overflow-wrap:anywhere] text-[var(--fg-muted)]">
                          <strong>{fixesLabelOf(sc)}:</strong> {sc.fixes}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {cases.map((c, idx) => (
              <div
                key={idx}
                className="animate-fade-up space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 transition-colors hover:border-[var(--border-strong)]"
              >
                <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
                  <span className="font-mono text-xs font-semibold">
                    Case #{idx + 1}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveCase(idx, -1)}
                      disabled={idx === 0}
                      className="rounded border border-[var(--border)] p-1 text-[var(--fg-muted)] disabled:opacity-30"
                      aria-label="Move case up"
                    >
                      <ArrowUp className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveCase(idx, 1)}
                      disabled={idx === cases.length - 1}
                      className="rounded border border-[var(--border)] p-1 text-[var(--fg-muted)] disabled:opacity-30"
                      aria-label="Move case down"
                    >
                      <ArrowDown className="h-3 w-3" />
                    </button>
                    {cases.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const hasContent = Boolean(
                            c.case_number.trim() ||
                              c.title.trim() ||
                              c.root_cause.trim() ||
                              c.fixes.trim() ||
                              c.report_id?.trim() ||
                              c.notes?.trim()
                          );
                          if (!hasContent) {
                            setCases((prev) => prev.filter((_, i) => i !== idx));
                            return;
                          }
                          setPendingRemove({
                            kind: "case",
                            index: idx,
                            label: c.case_number.trim() || `Case #${idx + 1}`,
                          });
                        }}
                        className="ml-1 rounded border border-[var(--border)] p-1 text-[var(--fg-subtle)] hover:border-red-500/40 hover:text-red-500"
                        aria-label="Remove case"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium">
                      Case Number <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={c.case_number}
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData("text");
                        if (applyParsedCaseHeader(idx, pasted, "case_number")) {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) => {
                        if (
                          !applyParsedCaseHeader(idx, e.target.value, "case_number")
                        ) {
                          updateCase(idx, { case_number: e.target.value });
                        }
                      }}
                      placeholder="CASE008231 (or paste CASE - Title)"
                      className={`h-9 w-full rounded-lg border bg-[var(--surface)] px-3 font-mono text-xs focus:outline-none ${
                        validationErrors[`case_${idx}_case_number`]
                          ? "border-red-500"
                          : "border-[var(--border)] focus:border-[var(--border-strong)]"
                      }`}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1.5 block text-xs font-medium">
                      Title <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={c.title}
                      onPaste={(e) => {
                        const pasted = e.clipboardData.getData("text");
                        if (applyParsedCaseHeader(idx, pasted, "title")) {
                          e.preventDefault();
                        }
                      }}
                      onChange={(e) => updateCase(idx, { title: e.target.value })}
                      placeholder="PROD 26R1: ALPHALIST OF W/HOLDING TAX"
                      className={`h-9 w-full rounded-lg border bg-[var(--surface)] px-3 text-xs focus:outline-none ${
                        validationErrors[`case_${idx}_title`]
                          ? "border-red-500"
                          : "border-[var(--border)] focus:border-[var(--border-strong)]"
                      }`}
                    />
                  </div>
                </div>
                <p className="-mt-2 text-[11px] text-[var(--fg-subtle)]">
                  Tip: Paste a full header like{" "}
                  <span className="font-mono">CASE008236 - Title...</span> into either
                  field to auto-split.
                </p>

                <CaseDuplicateBanner
                  userId={userId}
                  caseNumber={c.case_number}
                  excludeNoteId={noteId}
                  onApplyFix={(match) => {
                    updateCase(idx, {
                      root_cause: match.rootCause,
                      fixes: match.fixes,
                      root_cause_label: rootCauseLabelOf({
                        root_cause_label: match.rootCauseLabel,
                      }),
                      fixes_label: fixesLabelOf({ fixes_label: match.fixesLabel }),
                    });
                    toast("Applied past case details");
                  }}
                />

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <label
                      htmlFor={`case-${idx}-root-cause`}
                      className="block text-xs font-medium"
                    >
                      {rootCauseLabelOf(c)} <span className="text-red-500">*</span>
                    </label>
                    <FieldLabelPicker
                      value={rootCauseLabelOf(c)}
                      options={ROOT_CAUSE_LABEL_OPTIONS}
                      onChange={(next) => updateCase(idx, { root_cause_label: next })}
                      ariaLabel={`Label for the first section of case ${idx + 1}`}
                    />
                  </div>
                  <textarea
                    id={`case-${idx}-root-cause`}
                    rows={2}
                    value={c.root_cause}
                    onChange={(e) =>
                      updateCase(idx, { root_cause: e.target.value })
                    }
                    placeholder={
                      rootCauseLabelOf(c) === "Task Description"
                        ? "Describe the requested task or change..."
                        : rootCauseLabelOf(c) === "Root Cause"
                          ? "Describe why the issue happened..."
                          : "Describe the cause or the requested task..."
                    }
                    className={`w-full rounded-lg border bg-[var(--surface)] p-3 text-xs focus:outline-none ${
                      validationErrors[`case_${idx}_root_cause`]
                        ? "border-red-500"
                        : "border-[var(--border)] focus:border-[var(--border-strong)]"
                    }`}
                  />
                  {validationErrors[`case_${idx}_root_cause`] && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-red-500">
                      <AlertTriangle className="h-3 w-3" />
                      {validationErrors[`case_${idx}_root_cause`]}
                    </p>
                  )}
                </div>

                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                    <label
                      htmlFor={`case-${idx}-fixes`}
                      className="block text-xs font-medium"
                    >
                      {fixesLabelOf(c)} <span className="text-red-500">*</span>
                    </label>
                    <FieldLabelPicker
                      value={fixesLabelOf(c)}
                      options={FIXES_LABEL_OPTIONS}
                      onChange={(next) => updateCase(idx, { fixes_label: next })}
                      ariaLabel={`Label for the second section of case ${idx + 1}`}
                    />
                  </div>
                  <textarea
                    id={`case-${idx}-fixes`}
                    rows={2}
                    value={c.fixes}
                    onChange={(e) => updateCase(idx, { fixes: e.target.value })}
                    placeholder={
                      fixesLabelOf(c) === "Solution"
                        ? "Describe the solution delivered..."
                        : "Describe the exact fix deployed..."
                    }
                    className={`w-full rounded-lg border bg-[var(--surface)] p-3 text-xs focus:outline-none ${
                      validationErrors[`case_${idx}_fixes`]
                        ? "border-red-500"
                        : "border-[var(--border)] focus:border-[var(--border-strong)]"
                    }`}
                  />
                  {validationErrors[`case_${idx}_fixes`] && (
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-red-500">
                      <AlertTriangle className="h-3 w-3" />
                      {validationErrors[`case_${idx}_fixes`]}
                    </p>
                  )}
                </div>

                {/* Optional Field Toggles & Snippets */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        updateCase(idx, { _showReport: !c._showReport })
                      }
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        c._showReport
                          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                      }`}
                    >
                      {c._showReport ? "− Report ID / Name" : "+ Add Report ID / Name"}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateCase(idx, { _showNotes: !c._showNotes })}
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        c._showNotes
                          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                      }`}
                    >
                      {c._showNotes ? "− Notes" : "+ Add Notes"}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateCase(idx, { _showJoMeta: !c._showJoMeta })
                      }
                      className={`rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                        c._showJoMeta
                          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                          : "border-[var(--border)] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                      }`}
                    >
                      {c._showJoMeta ? "− JO Service Meta" : "+ JO Service Meta"}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {noteSnippets.length > 0 && (
                      <select
                        value=""
                        aria-label="Insert Root Cause / Fixes snippet"
                        onChange={(e) => {
                          const found = noteSnippets.find(
                            (sn) => sn.id === e.target.value
                          );
                          if (!found) return;
                          updateCase(idx, {
                            root_cause: found.root_cause || c.root_cause,
                            fixes: found.fixes || c.fixes,
                          });
                          toast(`Inserted snippet "${found.label}"`, "info");
                        }}
                        className="h-7 rounded-md border border-[var(--border)] bg-[var(--surface)] px-2 text-[11px] text-[var(--fg-muted)] focus:outline-none"
                      >
                        <option value="">Insert snippet...</option>
                        {noteSnippets.map((sn) => (
                          <option key={sn.id} value={sn.id}>
                            {sn.label}
                          </option>
                        ))}
                      </select>
                    )}

                    {(c.root_cause.trim() || c.fixes.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (savingSnippetIdx === idx) {
                            setSavingSnippetIdx(null);
                            setSnippetLabelDraft("");
                          } else {
                            setSavingSnippetIdx(idx);
                            setSnippetLabelDraft(
                              c.title.trim().slice(0, 40) || ""
                            );
                          }
                        }}
                        className="pressable inline-flex items-center gap-1 rounded-md border border-[var(--border)] px-2 py-1 text-[11px] font-medium text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
                      >
                        <BookmarkPlus className="h-3 w-3" />
                        Save Snippet
                      </button>
                    )}
                  </div>
                </div>

                {savingSnippetIdx === idx && (
                  <div className="animate-fade-up flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
                    <input
                      type="text"
                      value={snippetLabelDraft}
                      onChange={(e) => setSnippetLabelDraft(e.target.value)}
                      placeholder="Snippet name (e.g. Reload Table)..."
                      className="h-8 min-w-[180px] flex-1 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={saveSnippetMutation.isPending}
                      onClick={() => {
                        const label = snippetLabelDraft.trim();
                        if (!label) {
                          toast("Enter a snippet label", "error");
                          return;
                        }
                        saveSnippetMutation.mutate({
                          label,
                          root_cause: c.root_cause,
                          fixes: c.fixes,
                        });
                      }}
                      className="pressable rounded-lg bg-[var(--accent)] px-3 py-1.5 text-[11px] font-medium text-[var(--accent-fg)]"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSavingSnippetIdx(null);
                        setSnippetLabelDraft("");
                      }}
                      className="rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-[11px] text-[var(--fg-muted)]"
                    >
                      Cancel
                    </button>
                  </div>
                )}

                {c._showReport && (
                  <div className="animate-fade-up grid grid-cols-1 gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--fg-muted)]">
                        Report ID
                      </label>
                      <input
                        type="text"
                        value={c.report_id ?? ""}
                        onChange={(e) =>
                          updateCase(idx, { report_id: e.target.value })
                        }
                        placeholder="BR1601EY and BR1601ES"
                        className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 font-mono text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--fg-muted)]">
                        Report Name
                      </label>
                      <input
                        type="text"
                        value={c.report_name ?? ""}
                        onChange={(e) =>
                          updateCase(idx, { report_name: e.target.value })
                        }
                        placeholder="Sales Order Service"
                        className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs"
                      />
                    </div>
                  </div>
                )}

                {c._showNotes && (
                  <div className="animate-fade-up rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3">
                    <label className="mb-1 block text-[11px] font-medium text-[var(--fg-muted)]">
                      Extra Notes / Remarks
                    </label>
                    <textarea
                      rows={2}
                      value={c.notes ?? ""}
                      onChange={(e) => updateCase(idx, { notes: e.target.value })}
                      placeholder="Optional extra context for the GC..."
                      className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] p-2.5 text-xs"
                    />
                  </div>
                )}

                {c._showJoMeta && (
                  <div className="animate-fade-up grid grid-cols-1 gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--fg-muted)]">
                        JO Service Nature
                      </label>
                      <select
                        value={c.service_nature ?? "Support"}
                        onChange={(e) =>
                          updateCase(idx, { service_nature: e.target.value })
                        }
                        className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs"
                      >
                        {SERVICE_NATURE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[var(--fg-muted)]">
                        JO Service Type
                      </label>
                      <select
                        value={c.service_type ?? "Development"}
                        onChange={(e) =>
                          updateCase(idx, { service_type: e.target.value })
                        }
                        className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs"
                      >
                        {SERVICE_TYPE_OPTIONS.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                )}
              </div>
            ))}

            <button
              type="button"
              onClick={() =>
                setCases((prev) => [
                  ...prev,
                  createEmptyCase(prev.length, prev[prev.length - 1]),
                ])
              }
              className="pressable flex w-full items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border-strong)] py-2.5 text-xs font-medium text-[var(--fg-muted)] hover:bg-[var(--surface)] hover:text-[var(--fg)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Another Case
            </button>
          </section>

          {/* Optional Customization Version Tracker */}
          <section className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="micro-label">03 — Customization Package (Optional)</p>
                <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                  Track version transitions and auto-fill the previous deployed version.
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  setCustomizations((prev) => [
                    ...prev,
                    {
                      customization_name: "",
                      version_before: "",
                      version_deployed: "",
                      changelog: [{ version: "", changesText: "" }],
                    },
                  ])
                }
                className="pressable inline-flex items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-medium hover:border-[var(--border-strong)]"
              >
                <Layers className="h-3.5 w-3.5" />
                Add Customization Version
              </button>
            </div>

            {customizations.map((cust, custIdx) => (
              <div
                key={custIdx}
                className="animate-fade-up space-y-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4"
              >
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold">
                    Package #{custIdx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const hasContent = Boolean(
                        cust.customization_name.trim() ||
                          cust.version_before.trim() ||
                          cust.version_deployed.trim() ||
                          cust.changelog.some(
                            (cl) => cl.version.trim() || cl.changesText.trim()
                          )
                      );
                      if (!hasContent) {
                        setCustomizations((prev) =>
                          prev.filter((_, i) => i !== custIdx)
                        );
                        return;
                      }
                      setPendingRemove({
                        kind: "customization",
                        index: custIdx,
                        label:
                          cust.customization_name.trim() ||
                          `Package #${custIdx + 1}`,
                      });
                    }}
                    className="text-xs text-[var(--fg-subtle)] hover:text-red-500"
                  >
                    Remove
                  </button>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-3">
                    <div className="mb-1 flex items-center justify-between">
                      <label className="text-[11px] font-medium">
                        Customization Name
                      </label>
                      <button
                        type="button"
                        onClick={() => handleLookupBeforeVersion(custIdx)}
                        className="text-[11px] text-[var(--fg-muted)] underline-offset-2 hover:underline"
                      >
                        Auto-fill previous version
                      </button>
                    </div>
                    <input
                      type="text"
                      value={cust.customization_name}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomizations((prev) =>
                          prev.map((item, idx) =>
                            idx === custIdx
                              ? { ...item, customization_name: val }
                              : item
                          )
                        );
                      }}
                      onBlur={() => handleLookupBeforeVersion(custIdx)}
                      placeholder="e.g. Apptech Customization, BIR Customization"
                      className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium">
                      Version Before
                    </label>
                    <input
                      type="text"
                      value={cust.version_before}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomizations((prev) =>
                          prev.map((item, idx) =>
                            idx === custIdx ? { ...item, version_before: val } : item
                          )
                        );
                      }}
                      placeholder="26.01.100.001.002"
                      className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 font-mono text-xs"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium">
                      Version Deployed
                    </label>
                    <input
                      type="text"
                      value={cust.version_deployed}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomizations((prev) =>
                          prev.map((item, idx) =>
                            idx === custIdx
                              ? { ...item, version_deployed: val }
                              : item
                          )
                        );
                      }}
                      placeholder="26.01.100.001.005"
                      className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 font-mono text-xs"
                    />
                  </div>
                </div>

                <div className="space-y-2 border-t border-[var(--border)] pt-2.5">
                  <div className="flex items-center justify-between">
                    <span className="micro-label">Changelog</span>
                    <button
                      type="button"
                      onClick={() =>
                        setCustomizations((prev) =>
                          prev.map((item, idx) =>
                            idx === custIdx
                              ? {
                                  ...item,
                                  changelog: [
                                    ...item.changelog,
                                    { version: "", changesText: "" },
                                  ],
                                }
                              : item
                          )
                        )
                      }
                      className="text-[11px] font-medium text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    >
                      + Add Version Log
                    </button>
                  </div>

                  {cust.changelog.map((entry, logIdx) => (
                    <div key={logIdx} className="space-y-1.5">
                      <input
                        type="text"
                        value={entry.version}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomizations((prev) =>
                            prev.map((item, idx) =>
                              idx === custIdx
                                ? {
                                    ...item,
                                    changelog: item.changelog.map((cl, j) =>
                                      j === logIdx ? { ...cl, version: val } : cl
                                    ),
                                  }
                                : item
                            )
                          );
                        }}
                        placeholder="Version e.g. 26.01.100.001.005"
                        className="h-8 w-full rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 font-mono text-xs"
                      />
                      <textarea
                        rows={2}
                        value={entry.changesText}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomizations((prev) =>
                            prev.map((item, idx) =>
                              idx === custIdx
                                ? {
                                    ...item,
                                    changelog: item.changelog.map((cl, j) =>
                                      j === logIdx
                                        ? { ...cl, changesText: val }
                                        : cl
                                    ),
                                  }
                                : item
                            )
                          );
                        }}
                        placeholder="One change per line..."
                        className="w-full rounded-lg border border-[var(--border)] bg-[var(--card)] p-2.5 text-xs"
                      />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </section>

          {/* Save Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[var(--border)] pt-4">
            <button
              type="button"
              onClick={() => handleSave("draft", false)}
              disabled={saveMutation.isPending}
              className="pressable inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)] disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" />
              Save as Draft
            </button>
            <button
              type="button"
              onClick={() => handleSave("published", false)}
              disabled={saveMutation.isPending}
              className="pressable inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-2 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)] disabled:opacity-50"
            >
              Publish
            </button>
            <button
              type="button"
              onClick={() => handleSave("published", true)}
              disabled={saveMutation.isPending}
              className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90 disabled:opacity-50"
            >
              <Copy className="h-3.5 w-3.5" />
              {saveMutation.isPending ? "Saving..." : "Publish & Copy for GC"}
            </button>
          </div>
        </div>

        {/* Right Pane: Sticky Live GC Preview */}
        <aside
          className={`lg:col-span-5 ${
            mobileTab === "form" ? "hidden lg:block" : "block"
          }`}
        >
          <div className="sticky top-20 space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="micro-label">Live GC Preview</p>
                <p className="mt-0.5 text-xs text-[var(--fg-muted)]">
                  Ready to paste into Viber, WhatsApp, or Teams.
                </p>
              </div>
              <div className="inline-flex rounded-lg border border-[var(--border)] bg-[var(--card)] p-0.5">
                {(
                  [
                    { id: "viber", label: "Viber" },
                    { id: "markdown", label: "TG / Teams" },
                    { id: "plain", label: "Plain" },
                  ] as const
                ).map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setGcFormat(fmt.id)}
                    className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                      gcFormat === fmt.id
                        ? "bg-[var(--accent)] text-[var(--accent-fg)]"
                        : "text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>
            </div>

            <pre className="max-h-[60vh] overflow-auto rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 font-mono text-xs leading-relaxed whitespace-pre-wrap break-words [overflow-wrap:anywhere] text-[var(--fg)]">
              {gcPreviewText}
            </pre>

            <button
              type="button"
              onClick={handleCopyPreviewOnly}
              className="pressable flex w-full items-center justify-center gap-1.5 rounded-lg bg-[var(--accent)] py-2.5 text-xs font-medium text-[var(--accent-fg)] hover:opacity-90"
            >
              {copiedRecently ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Copied to Clipboard
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy for GC
                </>
              )}
            </button>
          </div>
        </aside>
      </div>

      <ConfirmDialog
        open={pendingRemove !== null}
        title={
          pendingRemove?.kind === "case"
            ? `Remove ${pendingRemove.label}?`
            : pendingRemove?.kind === "customization"
              ? `Remove ${pendingRemove.label}?`
              : pendingRemove?.kind === "discard-draft"
                ? "Discard saved local draft?"
                : pendingRemove?.kind === "leave-editor"
                  ? "Leave editor without saving?"
                  : "Confirm action"
        }
        description={
          pendingRemove?.kind === "case"
            ? "This case entry has unsaved details that will be removed from this release note."
            : pendingRemove?.kind === "customization"
              ? "This customization package and its changelog entries will be removed from this release note."
              : pendingRemove?.kind === "discard-draft"
                ? "This deletes your locally recovered draft from this browser."
                : pendingRemove?.kind === "leave-editor"
                  ? "You have unsaved work in the editor. Leaving now will discard unsaved changes."
                  : ""
        }
        details={
          pendingRemove && "label" in pendingRemove
            ? pendingRemove.label
            : undefined
        }
        confirmLabel={
          pendingRemove?.kind === "discard-draft"
            ? "Discard Draft"
            : pendingRemove?.kind === "leave-editor"
              ? "Leave Editor"
              : "Remove"
        }
        destructive
        onCancel={() => setPendingRemove(null)}
        onConfirm={() => {
          if (!pendingRemove) return;
          if (pendingRemove.kind === "case") {
            setCases((prev) =>
              prev.filter((_, i) => i !== pendingRemove.index)
            );
          } else if (pendingRemove.kind === "customization") {
            setCustomizations((prev) =>
              prev.filter((_, i) => i !== pendingRemove.index)
            );
          } else if (pendingRemove.kind === "discard-draft") {
            clearLocalDraft();
            toast("Local draft discarded", "info");
          } else if (pendingRemove.kind === "leave-editor") {
            setPendingRemove(null);
            router.push(backHref);
            return;
          }
          setPendingRemove(null);
        }}
      />
    </div>
  );
}
