"use client";

import React, { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Archive,
  Check,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  KeyRound,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Server,
  Settings,
  Star,
  Trash2,
  User,
  Users,
} from "lucide-react";
import {
  createAcumaticaVersion,
  createDeveloper,
  createNoteSnippet,
  deleteAcumaticaVersion,
  deleteClientInstance,
  deleteDeveloper,
  deleteNoteSnippet,
  exportAllWorkspaceData,
  fetchAcumaticaVersions,
  fetchAppSettings,
  fetchClientsWithCounts,
  fetchDevelopers,
  fetchNoteSnippets,
  saveReleaseNote,
  setDefaultAcumaticaVersion,
  updateAppSettings,
  upsertClient,
  upsertClientInstance,
} from "@/lib/queries";
import { parseLegacyReleaseNotes } from "@/lib/legacy-parser";
import { formatGCDate, formatReleaseNoteForGC } from "@/lib/gc-formatter";
import { useAuth, useToast } from "@/components/Providers";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { LoadingBadge } from "@/components/ui/LoadingState";
import type { SessionUser } from "@/lib/auth";
import type {
  AcumaticaVersionRow,
  ClientInstanceRow,
  ClientRow,
  ClientWithInstances,
  DeveloperRow,
  GCFormat,
  NoteSnippetRow,
  ParsedLegacyNote,
} from "@/types/app";

type AdminTab = "clients" | "instances" | "versions" | "defaults" | "importer";

type PendingConfirmAction =
  | { kind: "archive-client"; client: ClientWithInstances }
  | { kind: "delete-instance"; instance: ClientInstanceRow; clientName: string }
  | { kind: "delete-version"; version: AcumaticaVersionRow }
  | { kind: "delete-dev"; dev: DeveloperRow }
  | { kind: "delete-snippet"; snippet: NoteSnippetRow }
  | { kind: "import-legacy"; noteCount: number; caseCount: number };

export function AdminClient() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user, isLoading: authLoading, setUser } = useAuth();
  const userId = user?.id ?? "";
  const [activeTab, setActiveTab] = useState<AdminTab>("clients");
  const [confirmAction, setConfirmAction] = useState<PendingConfirmAction | null>(
    null
  );

  // Queries
  const { data: clients = [], isLoading: loadingClients } = useQuery({
    queryKey: ["clients-with-counts", userId, "include-archived"],
    queryFn: () => fetchClientsWithCounts(userId, true),
    enabled: Boolean(userId),
  });

  const { data: versions = [], isLoading: loadingVersions } = useQuery({
    queryKey: ["acumatica-versions", userId],
    queryFn: () => fetchAcumaticaVersions(userId),
    enabled: Boolean(userId),
  });

  const { data: developers = [], isLoading: loadingDevelopers } = useQuery({
    queryKey: ["developers", userId],
    queryFn: () => fetchDevelopers(userId),
    enabled: Boolean(userId),
  });

  const isBootstrappingAdmin =
    authLoading || loadingClients || loadingVersions || loadingDevelopers;

  const { data: settings } = useQuery({
    queryKey: ["app-settings", userId],
    queryFn: () => fetchAppSettings(userId),
    enabled: Boolean(userId),
  });

  const { data: snippets = [] } = useQuery({
    queryKey: ["note-snippets", userId],
    queryFn: () => fetchNoteSnippets(userId),
    enabled: Boolean(userId),
  });

  // Clients tab state
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [clientName, setClientName] = useState("");
  const [joClientName, setJoClientName] = useState("");
  const [defaultAcuVersion, setDefaultAcuVersion] = useState("");

  // Instances tab state
  const [editingInstanceId, setEditingInstanceId] = useState<string | null>(null);
  const [instanceClientFilter, setInstanceClientFilter] = useState("all");
  const [instanceClientId, setInstanceClientId] = useState("");
  const [instanceLabel, setInstanceLabel] = useState("Sandbox");
  const [instanceUrl, setInstanceUrl] = useState("");

  // Versions tab state
  const [newVersion, setNewVersion] = useState("");

  // Defaults tab state
  const [devNameDraft, setDevNameDraft] = useState<string | null>(null);
  const [gcFormatDraft, setGcFormatDraft] = useState<GCFormat | null>(null);
  const [newDevName, setNewDevName] = useState("");

  // Account Profile & Password state
  const [displayNameDraft, setDisplayNameDraft] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  // Reusable Snippets state
  const [snippetLabel, setSnippetLabel] = useState("");
  const [snippetRootCause, setSnippetRootCause] = useState("");
  const [snippetFixes, setSnippetFixes] = useState("");

  // Backup export state
  const [exportingFormat, setExportingFormat] = useState<"json" | "txt" | null>(
    null
  );

  const defaultDevName = devNameDraft ?? settings?.default_dev_name ?? "JP";
  const defaultGcFormat: GCFormat =
    gcFormatDraft ?? ((settings?.default_gc_format as GCFormat) || "viber");
  const effectiveDisplayName =
    displayNameDraft ?? user?.displayName ?? "";

  // Legacy Importer state
  const [legacyText, setLegacyText] = useState("");
  const [parsedEntries, setParsedEntries] = useState<ParsedLegacyNote[]>([]);
  const [selectedImportIndices, setSelectedImportIndices] = useState<number[]>([]);
  const [autoCreateClients, setAutoCreateClients] = useState(true);

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["clients-with-counts"] });
    queryClient.invalidateQueries({ queryKey: ["acumatica-versions"] });
    queryClient.invalidateQueries({ queryKey: ["developers"] });
    queryClient.invalidateQueries({ queryKey: ["app-settings"] });
    queryClient.invalidateQueries({ queryKey: ["release-notes"] });
    queryClient.invalidateQueries({ queryKey: ["note-snippets"] });
  };

  // Client Mutations
  const saveClientMutation = useMutation({
    mutationFn: (payload: Parameters<typeof upsertClient>[1]) =>
      upsertClient(userId, payload),
    onSuccess: (_data, variables) => {
      invalidateAll();
      setConfirmAction(null);
      setEditingClientId(null);
      setClientName("");
      setJoClientName("");
      setDefaultAcuVersion("");
      toast(variables.id ? "Client updated" : "Client created");
    },
    onError: (err) => {
      setConfirmAction(null);
      toast(err instanceof Error ? err.message : "Failed to save client", "error");
    },
  });

  const handleToggleArchiveClient = (client: ClientWithInstances) => {
    if (client.is_active) {
      setConfirmAction({ kind: "archive-client", client });
      return;
    }
    saveClientMutation.mutate({
      id: client.id,
      name: client.name,
      jo_client_name: client.jo_client_name,
      default_acu_version: client.default_acu_version,
      is_active: true,
    });
  };

  // Instance Mutations
  const saveInstanceMutation = useMutation({
    mutationFn: upsertClientInstance,
    onSuccess: () => {
      const wasEditing = Boolean(editingInstanceId);
      invalidateAll();
      setEditingInstanceId(null);
      setInstanceUrl("");
      if (wasEditing) {
        setInstanceClientId("");
        setInstanceLabel("Sandbox");
      }
      toast(wasEditing ? "Instance updated" : "Instance added");
    },
    onError: (err) =>
      toast(err instanceof Error ? err.message : "Failed to save instance", "error"),
  });

  const removeInstanceMutation = useMutation({
    mutationFn: deleteClientInstance,
    onSuccess: (_data, deletedId) => {
      setConfirmAction(null);
      if (editingInstanceId === deletedId) {
        setEditingInstanceId(null);
        setInstanceClientId("");
        setInstanceLabel("Sandbox");
        setInstanceUrl("");
      }
      invalidateAll();
      toast("Instance deleted");
    },
    onError: (err) => {
      setConfirmAction(null);
      toast(
        err instanceof Error ? err.message : "Failed to delete instance",
        "error"
      );
    },
  });

  // Version Mutations
  const addVersionMutation = useMutation({
    mutationFn: (version: string) =>
      createAcumaticaVersion(userId, version, false),
    onSuccess: () => {
      invalidateAll();
      setNewVersion("");
      toast("Acumatica version added");
    },
    onError: (err) =>
      toast(err instanceof Error ? err.message : "Failed to add version", "error"),
  });

  const setDefaultVersionMutation = useMutation({
    mutationFn: (id: string) => setDefaultAcumaticaVersion(userId, id),
    onSuccess: () => {
      invalidateAll();
      toast("Default Acumatica version updated");
    },
    onError: (err) =>
      toast(err instanceof Error ? err.message : "Failed to set default version", "error"),
  });

  const deleteVersionMutation = useMutation({
    mutationFn: (id: string) => deleteAcumaticaVersion(userId, id),
    onSuccess: () => {
      setConfirmAction(null);
      invalidateAll();
      toast("Version removed");
    },
    onError: (err) => {
      setConfirmAction(null);
      toast(err instanceof Error ? err.message : "Failed to delete version", "error");
    },
  });

  // Settings, Dev & Snippet Mutations
  const saveSettingsMutation = useMutation({
    mutationFn: (patch: Parameters<typeof updateAppSettings>[1]) =>
      updateAppSettings(userId, patch),
    onSuccess: () => {
      invalidateAll();
      toast("Default settings saved");
    },
    onError: (err) =>
      toast(err instanceof Error ? err.message : "Failed to save settings", "error"),
  });

  const addDevMutation = useMutation({
    mutationFn: (name: string) => createDeveloper(userId, name),
    onSuccess: () => {
      invalidateAll();
      setNewDevName("");
      toast("Developer added");
    },
    onError: (err) =>
      toast(err instanceof Error ? err.message : "Failed to add developer", "error"),
  });

  const deleteDevMutation = useMutation({
    mutationFn: (id: string) => deleteDeveloper(userId, id),
    onSuccess: () => {
      setConfirmAction(null);
      invalidateAll();
      toast("Developer removed");
    },
    onError: (err) => {
      setConfirmAction(null);
      toast(err instanceof Error ? err.message : "Failed to delete developer", "error");
    },
  });

  const createSnippetMutation = useMutation({
    mutationFn: (data: { label: string; root_cause: string; fixes: string }) =>
      createNoteSnippet(userId, data),
    onSuccess: () => {
      invalidateAll();
      setSnippetLabel("");
      setSnippetRootCause("");
      setSnippetFixes("");
      toast("Snippet template saved");
    },
    onError: (err) =>
      toast(err instanceof Error ? err.message : "Failed to save snippet", "error"),
  });

  const deleteSnippetMutation = useMutation({
    mutationFn: (id: string) => deleteNoteSnippet(userId, id),
    onSuccess: () => {
      setConfirmAction(null);
      invalidateAll();
      toast("Snippet deleted");
    },
    onError: (err) => {
      setConfirmAction(null);
      toast(err instanceof Error ? err.message : "Failed to delete snippet", "error");
    },
  });

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = effectiveDisplayName.trim();
    if (!cleaned) {
      toast("Display name is required", "error");
      return;
    }
    setSavingProfile(true);
    try {
      const res = await fetch("/api/auth/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: cleaned }),
      });
      const json = (await res.json()) as { user?: SessionUser; error?: string };
      if (!res.ok || !json.user) {
        throw new Error(json.error || "Failed to update display name");
      }
      setUser(json.user);
      setDisplayNameDraft(null);
      toast("Display name updated");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to update profile",
        "error"
      );
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPassword) {
      toast("Current password is required", "error");
      return;
    }
    if (newPassword.length < 6) {
      toast("New password must be at least 6 characters", "error");
      return;
    }
    if (newPassword !== confirmNewPassword) {
      toast("New passwords do not match", "error");
      return;
    }
    setSavingPassword(true);
    try {
      const res = await fetch("/api/auth/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        throw new Error(json.error || "Failed to change password");
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
      toast("Password changed successfully");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to change password",
        "error"
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDownloadBackup = async (format: "json" | "txt") => {
    setExportingFormat(format);
    try {
      const backup = await exportAllWorkspaceData(userId);
      const dateStamp = new Date().toISOString().slice(0, 10);
      let content = "";
      let filename = "";
      let mime = "";

      if (format === "json") {
        content = JSON.stringify(backup, null, 2);
        filename = `rilisnuts-backup-${dateStamp}.json`;
        mime = "application/json;charset=utf-8";
      } else {
        const gcFormat =
          (backup.settings.default_gc_format as GCFormat) || "viber";
        content = backup.notes
          .map((note) =>
            formatReleaseNoteForGC(
              {
                clientName: note.client.name,
                clientNames: (note.clients?.length
                  ? note.clients
                  : [note.client]
                ).map((c) => c.name),
                acuVersion: note.acu_version,
                instances: note.instances,
                releaseDate: note.release_date,
                devName: note.dev_name,
                cases: note.cases,
                customizations: note.customizations,
              },
              gcFormat
            )
          )
          .join("\n\n----------------------------------------\n\n");
        filename = `rilisnuts-notes-${dateStamp}.txt`;
        mime = "text/plain;charset=utf-8";
      }

      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast(`Exported ${backup.notes.length} notes (${format.toUpperCase()})`);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Failed to export workspace backup",
        "error"
      );
    } finally {
      setExportingFormat(null);
    }
  };

  // Legacy Importer
  const handleParseLegacy = () => {
    const parsed = parseLegacyReleaseNotes(legacyText);
    setParsedEntries(parsed);
    setSelectedImportIndices(parsed.map((_, i) => i));
    if (parsed.length === 0) {
      toast("No '-Release Note-' blocks detected", "error");
    } else {
      toast(`Parsed ${parsed.length} release note(s)`, "info");
    }
  };

  const importLegacyMutation = useMutation({
    mutationFn: async () => {
      let importedCount = 0;
      const clientMap = new Map(
        clients.map((c) => [c.name.trim().toLowerCase(), c])
      );

      for (const idx of selectedImportIndices) {
        const entry = parsedEntries[idx];
        if (!entry || !entry.clientName) continue;

        let matchedClient = clientMap.get(entry.clientName.trim().toLowerCase());
        if (!matchedClient) {
          if (!autoCreateClients) continue;
          const created = await upsertClient(userId, {
            name: entry.clientName.trim(),
            jo_client_name: entry.clientName.trim(),
            default_acu_version: entry.acuVersion || null,
          });
          matchedClient = { ...created, instances: [], noteCount: 0 };
          clientMap.set(created.name.toLowerCase(), matchedClient);
        }

        // Try matching instance labels mentioned in instanceText
        const matchedInstanceIds = matchedClient.instances
          .filter((inst) =>
            entry.instanceText.toLowerCase().includes(inst.label.toLowerCase())
          )
          .map((inst) => inst.id);

        await saveReleaseNote(userId, {
          client_id: matchedClient.id,
          acu_version:
            entry.acuVersion ||
            matchedClient.default_acu_version ||
            "2026R1",
          release_date: entry.releaseDate,
          dev_name: entry.devName || "JP",
          status: "published",
          instance_ids: matchedInstanceIds,
          cases: entry.cases.map((c, cIdx) => ({
            case_number: c.case_number,
            title: c.title,
            root_cause: c.root_cause || "Imported from legacy notepad",
            fixes: c.fixes || "See legacy note",
            root_cause_label: c.root_cause_label,
            fixes_label: c.fixes_label,
            report_id: c.report_id || null,
            report_name: c.report_name || null,
            notes: c.notes || null,
            service_nature: "Support",
            service_type: "Development",
            sort_order: cIdx,
          })),
          customizations: entry.customizations,
        });
        importedCount++;
      }

      return importedCount;
    },
    onSuccess: (count) => {
      setConfirmAction(null);
      invalidateAll();
      setParsedEntries([]);
      setSelectedImportIndices([]);
      setLegacyText("");
      toast(`Imported ${count} release note(s) to Supabase`);
    },
    onError: (err) => {
      setConfirmAction(null);
      toast(err instanceof Error ? err.message : "Import failed", "error");
    },
  });

  const filteredInstancesClients = useMemo(() => {
    if (instanceClientFilter === "all") return clients;
    return clients.filter((c) => c.id === instanceClientFilter);
  }, [clients, instanceClientFilter]);

  const startEditClient = (c: ClientRow) => {
    setEditingClientId(c.id);
    setClientName(c.name);
    setJoClientName(c.jo_client_name ?? "");
    setDefaultAcuVersion(c.default_acu_version ?? "");
  };

  const startEditInstance = (inst: ClientInstanceRow) => {
    setEditingInstanceId(inst.id);
    setInstanceClientId(inst.client_id);
    setInstanceLabel(inst.label);
    setInstanceUrl(inst.url);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const cancelEditInstance = () => {
    setEditingInstanceId(null);
    setInstanceClientId("");
    setInstanceLabel("Sandbox");
    setInstanceUrl("");
  };

  return (
    <div className="space-y-6">
      <section className="border-b border-[var(--border)] pb-5">
        <p className="micro-label">System Configuration // Master Data</p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">
          Admin & Management
        </h1>
        <p className="mt-1 text-xs text-[var(--fg-muted)]">
          Manage clients, formal JO names, Acumatica instances, versions, defaults, and legacy notepad imports.
        </p>
      </section>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-[var(--border)] pb-3">
        {(
          [
            { id: "clients", label: "Clients", icon: Users },
            { id: "instances", label: "Instances", icon: Server },
            { id: "versions", label: "Acu Versions", icon: Layers },
            { id: "defaults", label: "Profile & Defaults", icon: Settings },
            { id: "importer", label: "Legacy .txt Importer", icon: FileUp },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`pressable inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium ${
                activeTab === tab.id
                  ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-fg)]"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--fg-muted)] hover:border-[var(--border-strong)] hover:text-[var(--fg)]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 1. Clients Tab */}
      {isBootstrappingAdmin ? (
        <div className="space-y-4">
          <LoadingBadge label="Loading workspace data..." />
          <div className="skeleton-shimmer h-40 rounded-2xl border border-[var(--border)]" />
          <div className="skeleton-shimmer h-56 rounded-2xl border border-[var(--border)]" />
        </div>
      ) : (
        <>
      {activeTab === "clients" && (
        <div className="animate-fade-up space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmedName = clientName.trim();
              if (!trimmedName) {
                toast("Client short name is required", "error");
                return;
              }
              const dup = clients.find(
                (c) =>
                  c.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
                  c.id !== editingClientId
              );
              if (dup) {
                toast(`Client "${trimmedName}" already exists`, "error");
                return;
              }
              saveClientMutation.mutate({
                id: editingClientId ?? undefined,
                name: trimmedName,
                jo_client_name: joClientName,
                default_acu_version: defaultAcuVersion,
              });
            }}
            className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
          >
            <div className="flex items-center justify-between">
              <p className="micro-label">
                {editingClientId ? "Edit Client" : "Add New Client"}
              </p>
              {editingClientId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingClientId(null);
                    setClientName("");
                    setJoClientName("");
                    setDefaultAcuVersion("");
                  }}
                  className="text-xs text-[var(--fg-subtle)] hover:text-[var(--fg)]"
                >
                  Cancel edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium">
                  Short Name (GC) *
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="e.g. OFC"
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium">
                  Formal JO Client Name
                </label>
                <input
                  type="text"
                  value={joClientName}
                  onChange={(e) => setJoClientName(e.target.value)}
                  placeholder="e.g. Oversea Feeds Corporation"
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium">
                  Default Acu Version
                </label>
                <input
                  type="text"
                  list="admin-acu-versions"
                  value={defaultAcuVersion}
                  onChange={(e) => setDefaultAcuVersion(e.target.value)}
                  placeholder="e.g. 2026R1 26.101.0225"
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs"
                />
                <datalist id="admin-acu-versions">
                  {versions.map((v) => (
                    <option key={v.id} value={v.version} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saveClientMutation.isPending}
                className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-fg)]"
              >
                <Plus className="h-3.5 w-3.5" />
                {editingClientId ? "Update Client" : "Add Client"}
              </button>
            </div>
          </form>

          <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--card)]">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead className="border-b border-[var(--border)] bg-[var(--surface)]">
                <tr>
                  <th className="px-4 py-3 font-mono text-[10px] uppercase text-[var(--fg-subtle)]">
                    Short Name
                  </th>
                  <th className="px-4 py-3 font-mono text-[10px] uppercase text-[var(--fg-subtle)]">
                    Formal JO Name
                  </th>
                  <th className="px-4 py-3 font-mono text-[10px] uppercase text-[var(--fg-subtle)]">
                    Default Acu Version
                  </th>
                  <th className="px-4 py-3 font-mono text-[10px] uppercase text-[var(--fg-subtle)]">
                    Notes
                  </th>
                  <th className="px-4 py-3 font-mono text-[10px] uppercase text-[var(--fg-subtle)]">
                    Status
                  </th>
                  <th className="px-4 py-3 text-right font-mono text-[10px] uppercase text-[var(--fg-subtle)]">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {clients.map((client) => (
                  <tr key={client.id} className={!client.is_active ? "opacity-55" : undefined}>
                    <td className="px-4 py-3 font-semibold">{client.name}</td>
                    <td className="px-4 py-3 text-[var(--fg-muted)]">
                      {client.jo_client_name || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-[var(--fg-muted)]">
                      {client.default_acu_version || "—"}
                    </td>
                    <td className="px-4 py-3 font-mono">{client.noteCount}</td>
                    <td className="px-4 py-3">
                      <span className="rounded border border-[var(--border)] px-2 py-0.5 font-mono text-[10px] uppercase">
                        {client.is_active ? "Active" : "Archived"}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => startEditClient(client)}
                          className="rounded border border-[var(--border)] p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)]"
                          title="Edit client"
                        >
                          <Pencil className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleArchiveClient(client)}
                          className="rounded border border-[var(--border)] p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)]"
                          title={client.is_active ? "Archive client" : "Reactivate client"}
                        >
                          {client.is_active ? (
                            <Archive className="h-3 w-3" />
                          ) : (
                            <RotateCcw className="h-3 w-3" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 2. Instances Tab */}
      {activeTab === "instances" && (
        <div className="animate-fade-up space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmedLabel = instanceLabel.trim();
              const trimmedUrl = instanceUrl.trim();
              if (!instanceClientId || !trimmedLabel || !trimmedUrl) {
                toast("Client, environment label, and URL are required", "error");
                return;
              }
              try {
                const parsed = new URL(trimmedUrl);
                if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
                  throw new Error("Invalid protocol");
                }
              } catch {
                toast("Enter a valid URL starting with http:// or https://", "error");
                return;
              }
              const targetClient = clients.find((c) => c.id === instanceClientId);
              const normalizedUrl = trimmedUrl.replace(/\/+$/, "").toLowerCase();
              const dupInstance = targetClient?.instances.find(
                (inst) =>
                  inst.id !== editingInstanceId &&
                  (inst.url.trim().replace(/\/+$/, "").toLowerCase() ===
                    normalizedUrl ||
                    inst.label.trim().toLowerCase() ===
                      trimmedLabel.toLowerCase())
              );
              if (dupInstance) {
                toast(
                  `${targetClient?.name ?? "Client"} already has "${dupInstance.label}" with that label or URL`,
                  "error"
                );
                return;
              }
              saveInstanceMutation.mutate({
                id: editingInstanceId ?? undefined,
                client_id: instanceClientId,
                label: trimmedLabel,
                url: trimmedUrl,
              });
            }}
            className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
          >
            <div className="flex items-center justify-between">
              <p className="micro-label">
                {editingInstanceId ? "Edit Client Instance" : "Add Client Instance"}
              </p>
              {editingInstanceId && (
                <button
                  type="button"
                  onClick={cancelEditInstance}
                  className="text-xs text-[var(--fg-subtle)] hover:text-[var(--fg)]"
                >
                  Cancel edit
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-medium">Client *</label>
                <select
                  required
                  value={instanceClientId}
                  onChange={(e) => setInstanceClientId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                >
                  <option value="">Select client...</option>
                  {clients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium">
                  Environment Label *
                </label>
                <input
                  type="text"
                  required
                  list="instance-label-presets"
                  value={instanceLabel}
                  onChange={(e) => setInstanceLabel(e.target.value)}
                  placeholder="Prod, Sandbox, On Prem, Demo"
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                />
                <datalist id="instance-label-presets">
                  <option value="Prod" />
                  <option value="Sandbox" />
                  <option value="On Prem" />
                  <option value="Demo" />
                </datalist>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium">
                  Instance URL *
                </label>
                <input
                  type="url"
                  required
                  value={instanceUrl}
                  onChange={(e) => setInstanceUrl(e.target.value)}
                  placeholder="https://client-sandbox.acumatica.com/"
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saveInstanceMutation.isPending}
                className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-fg)]"
              >
                {editingInstanceId ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Update Instance
                  </>
                ) : (
                  <>
                    <Plus className="h-3.5 w-3.5" />
                    Add Instance
                  </>
                )}
              </button>
            </div>
          </form>

          <div className="flex items-center gap-2">
            <span className="micro-label">Filter Client:</span>
            <select
              value={instanceClientFilter}
              onChange={(e) => setInstanceClientFilter(e.target.value)}
              className="h-8 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs"
            >
              <option value="all">All Clients</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-3">
            {filteredInstancesClients.map((client) => (
              <div
                key={client.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
              >
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold">{client.name}</h2>
                  <span className="font-mono text-[11px] text-[var(--fg-subtle)]">
                    {client.instances.length} instance(s)
                  </span>
                </div>
                {client.instances.length === 0 ? (
                  <p className="text-xs text-[var(--fg-subtle)]">
                    No instances added yet.
                  </p>
                ) : (
                  <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                    {client.instances.map((inst) => (
                      <div
                        key={inst.id}
                        className={`flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs ${
                          editingInstanceId === inst.id
                            ? "bg-[var(--surface)]"
                            : ""
                        }`}
                      >
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="rounded border border-[var(--border)] bg-[var(--surface)] px-2 py-0.5 font-medium">
                            {inst.label}
                          </span>
                          <a
                            href={inst.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 break-all font-mono text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                          >
                            {inst.url}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => startEditInstance(inst)}
                            className="rounded border border-[var(--border)] p-1.5 text-[var(--fg-muted)] hover:text-[var(--fg)]"
                            title="Edit instance"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmAction({
                                kind: "delete-instance",
                                instance: inst,
                                clientName: client.name,
                              })
                            }
                            className="rounded border border-[var(--border)] p-1.5 text-[var(--fg-subtle)] hover:text-red-500"
                            title="Delete instance"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Acumatica Versions Tab */}
      {activeTab === "versions" && (
        <div className="animate-fade-up space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = newVersion.trim();
              if (!trimmed) {
                toast("Version string is required", "error");
                return;
              }
              if (
                versions.some(
                  (v) => v.version.trim().toLowerCase() === trimmed.toLowerCase()
                )
              ) {
                toast(`Version "${trimmed}" already exists`, "error");
                return;
              }
              addVersionMutation.mutate(trimmed);
            }}
            className="flex flex-wrap items-end gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
          >
            <div className="min-w-0 w-full sm:min-w-[240px] sm:flex-1">
              <label className="mb-1 block text-[11px] font-medium">
                New Acumatica Build / Version
              </label>
              <input
                type="text"
                required
                value={newVersion}
                onChange={(e) => setNewVersion(e.target.value)}
                placeholder="e.g. 2026R1 26.101.0225"
                className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={addVersionMutation.isPending}
              className="pressable inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--accent-fg)]"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Version
            </button>
          </form>

          <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--card)]">
            {versions.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between px-4 py-3 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="font-mono font-medium">{v.version}</span>
                  {v.is_default && (
                    <span className="rounded bg-[var(--accent)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--accent-fg)]">
                      DEFAULT
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  {!v.is_default && (
                    <button
                      type="button"
                      onClick={() => setDefaultVersionMutation.mutate(v.id)}
                      className="inline-flex items-center gap-1 rounded border border-[var(--border)] px-2 py-1 text-[11px] text-[var(--fg-muted)] hover:text-[var(--fg)]"
                    >
                      <Star className="h-3 w-3" />
                      Set Default
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setConfirmAction({ kind: "delete-version", version: v })
                    }
                    className="rounded border border-[var(--border)] p-1.5 text-[var(--fg-subtle)] hover:text-red-500"
                    title="Delete version"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. Profile & Defaults Tab */}
      {activeTab === "defaults" && (
        <div className="animate-fade-up space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                saveSettingsMutation.mutate({
                  default_dev_name: defaultDevName,
                  default_gc_format: defaultGcFormat,
                });
              }}
              className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
            >
              <p className="micro-label">Global Defaults</p>
              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Default Developer Name
                </label>
                <input
                  type="text"
                  value={defaultDevName}
                  onChange={(e) => setDevNameDraft(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Default GC Copy Format
                </label>
                <select
                  value={defaultGcFormat}
                  onChange={(e) => setGcFormatDraft(e.target.value as GCFormat)}
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                >
                  <option value="viber">Viber / WhatsApp (*Bold*)</option>
                  <option value="markdown">Telegram / Teams / Discord (**Bold**)</option>
                  <option value="plain">Plain Text (No markdown)</option>
                </select>
              </div>

              <button
                type="submit"
                disabled={saveSettingsMutation.isPending}
                className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-fg)]"
              >
                <Check className="h-3.5 w-3.5" />
                Save Defaults
              </button>
            </form>

            <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
              <p className="micro-label">Developers Quick-Pick List</p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const trimmed = newDevName.trim();
                  if (!trimmed) {
                    toast("Developer name is required", "error");
                    return;
                  }
                  if (
                    developers.some(
                      (d) => d.name.trim().toLowerCase() === trimmed.toLowerCase()
                    )
                  ) {
                    toast(`Developer "${trimmed}" already exists`, "error");
                    return;
                  }
                  addDevMutation.mutate(trimmed);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newDevName}
                  onChange={(e) => setNewDevName(e.target.value)}
                  placeholder="Add developer initials or name..."
                  className="h-9 flex-1 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                />
                <button
                  type="submit"
                  className="pressable inline-flex h-9 items-center gap-1 rounded-lg bg-[var(--accent)] px-3 text-xs font-medium text-[var(--accent-fg)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </form>

              <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {developers.map((dev) => (
                  <div
                    key={dev.id}
                    className="flex items-center justify-between px-3.5 py-2.5 text-xs"
                  >
                    <span className="font-medium">{dev.name}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setConfirmAction({ kind: "delete-dev", dev })
                      }
                      className="rounded border border-[var(--border)] p-1 text-[var(--fg-subtle)] hover:text-red-500"
                      title="Delete developer"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Account Profile & Change Password */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <form
              onSubmit={handleSaveProfile}
              className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
            >
              <div className="flex items-center gap-2">
                <User className="h-3.5 w-3.5 text-[var(--fg-subtle)]" />
                <p className="micro-label">Account Profile</p>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Username
                </label>
                <input
                  type="text"
                  disabled
                  value={user ? `@${user.username}` : ""}
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 font-mono text-xs text-[var(--fg-subtle)]"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  value={effectiveDisplayName}
                  onChange={(e) => setDisplayNameDraft(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={savingProfile}
                className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-fg)] disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {savingProfile ? "Saving..." : "Update Profile"}
              </button>
            </form>

            <form
              onSubmit={handleChangePassword}
              className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5"
            >
              <div className="flex items-center gap-2">
                <KeyRound className="h-3.5 w-3.5 text-[var(--fg-subtle)]" />
                <p className="micro-label">Change Password</p>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={savingPassword}
                className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-fg)] disabled:opacity-50"
              >
                <KeyRound className="h-3.5 w-3.5" />
                {savingPassword ? "Updating..." : "Update Password"}
              </button>
            </form>
          </div>

          {/* Reusable Snippets & Workspace Backup */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
              <div>
                <p className="micro-label">Reusable Root Cause / Fix Snippets</p>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  Quick-insert recurring Acumatica fixes inside the Release Note Editor.
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!snippetLabel.trim()) {
                    toast("Snippet label is required", "error");
                    return;
                  }
                  if (!snippetRootCause.trim() && !snippetFixes.trim()) {
                    toast("Enter Root Cause or Fixes for the snippet", "error");
                    return;
                  }
                  createSnippetMutation.mutate({
                    label: snippetLabel,
                    root_cause: snippetRootCause,
                    fixes: snippetFixes,
                  });
                }}
                className="space-y-2.5"
              >
                <input
                  type="text"
                  required
                  value={snippetLabel}
                  onChange={(e) => setSnippetLabel(e.target.value)}
                  placeholder="Snippet label (e.g. Reload Table, BIR Report Fix)"
                  className="h-9 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-xs"
                />
                <textarea
                  rows={2}
                  value={snippetRootCause}
                  onChange={(e) => setSnippetRootCause(e.target.value)}
                  placeholder="Template Root Cause (optional)..."
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 text-xs"
                />
                <textarea
                  rows={2}
                  value={snippetFixes}
                  onChange={(e) => setSnippetFixes(e.target.value)}
                  placeholder="Template Fixes (optional)..."
                  className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] p-2.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={createSnippetMutation.isPending}
                  className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-fg)]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Save Snippet
                </button>
              </form>

              {snippets.length > 0 && (
                <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                  {snippets.map((sn) => (
                    <div
                      key={sn.id}
                      className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--fg)]">{sn.label}</p>
                        {sn.root_cause && (
                          <p className="mt-0.5 line-clamp-1 text-[11px] text-[var(--fg-muted)]">
                            RC: {sn.root_cause}
                          </p>
                        )}
                        {sn.fixes && (
                          <p className="line-clamp-1 text-[11px] text-[var(--fg-subtle)]">
                            Fixes: {sn.fixes}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setConfirmAction({ kind: "delete-snippet", snippet: sn })
                        }
                        className="shrink-0 rounded border border-[var(--border)] p-1 text-[var(--fg-subtle)] hover:text-red-500"
                        title="Delete snippet"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
              <div>
                <p className="micro-label">Workspace Backup & Export</p>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  Download an offline copy of your entire release notes workspace at any time.
                </p>
              </div>
              <div className="space-y-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs text-[var(--fg-muted)]">
                <p>
                  <strong className="text-[var(--fg)]">Full Backup (.json):</strong>{" "}
                  Includes all clients, instances, Acu versions, developers, settings, snippets, and release notes.
                </p>
                <p>
                  <strong className="text-[var(--fg)]">All Release Notes (.txt):</strong>{" "}
                  Readable plain text archive formatted with your default Group Chat template ({defaultGcFormat}).
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleDownloadBackup("json")}
                  className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-fg)] disabled:opacity-50"
                >
                  <Download className="h-3.5 w-3.5" />
                  {exportingFormat === "json"
                    ? "Exporting JSON..."
                    : "Export Full Backup (.json)"}
                </button>
                <button
                  type="button"
                  disabled={exportingFormat !== null}
                  onClick={() => handleDownloadBackup("txt")}
                  className="pressable inline-flex items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-xs font-medium text-[var(--fg)] hover:border-[var(--border-strong)] disabled:opacity-50"
                >
                  <FileText className="h-3.5 w-3.5" />
                  {exportingFormat === "txt"
                    ? "Exporting TXT..."
                    : "Export All Notes (.txt)"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 5. Legacy .txt Importer Tab */}
      {activeTab === "importer" && (
        <div className="animate-fade-up space-y-5">
          <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
            <div>
              <p className="micro-label">Historical Knowledge Base Import</p>
              <p className="mt-1 text-xs text-[var(--fg-muted)]">
                Paste entries from your old <code className="font-mono">Release Notesss.txt</code> file below. Entries starting with <code className="font-mono">*-Release Note-*</code> or <code className="font-mono">-Release Note-</code> will be parsed automatically.
              </p>
            </div>

            <textarea
              rows={10}
              value={legacyText}
              onChange={(e) => setLegacyText(e.target.value)}
              placeholder={`*-Release Note-*\nClient Name: *OFC*\nAcu Version: 2026R1 26.101.0225\nInstance: Sandbox (https://ofc-sandbox-26-1.acumatica.com/)\nRelease date: 12-11-2026\nDev: *JP*\n\nCASE008231 - PROD 26R1: ALPHALIST OF W/HOLDING TAX\n*Root Cause:* Outdated table...\n*Fixes:* Reload table...`}
              className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3.5 font-mono text-xs leading-relaxed"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--fg-muted)]">
                <input
                  type="checkbox"
                  checked={autoCreateClients}
                  onChange={(e) => setAutoCreateClients(e.target.checked)}
                />
                Auto-create missing clients if not found in master list
              </label>

              <button
                type="button"
                onClick={handleParseLegacy}
                className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-fg)]"
              >
                <FileUp className="h-3.5 w-3.5" />
                Parse Entries
              </button>
            </div>
          </div>

          {parsedEntries.length > 0 && (
            <div className="space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="micro-label">
                  Parsed Preview ({selectedImportIndices.length}/{parsedEntries.length} selected)
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const totalCases = selectedImportIndices.reduce(
                      (acc, idx) =>
                        acc + (parsedEntries[idx]?.cases.length ?? 0),
                      0
                    );
                    setConfirmAction({
                      kind: "import-legacy",
                      noteCount: selectedImportIndices.length,
                      caseCount: totalCases,
                    });
                  }}
                  disabled={
                    importLegacyMutation.isPending ||
                    selectedImportIndices.length === 0
                  }
                  className="pressable inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-fg)] disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" />
                  {importLegacyMutation.isPending
                    ? "Importing..."
                    : "Import Selected to Supabase"}
                </button>
              </div>

              <div className="divide-y divide-[var(--border)] rounded-xl border border-[var(--border)]">
                {parsedEntries.map((entry, idx) => {
                  const selected = selectedImportIndices.includes(idx);
                  const existingClient = clients.find(
                    (c) =>
                      c.name.trim().toLowerCase() ===
                      entry.clientName.trim().toLowerCase()
                  );
                  return (
                    <div key={idx} className="flex items-start gap-3 p-3.5 text-xs">
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedImportIndices((prev) => [...prev, idx]);
                          } else {
                            setSelectedImportIndices((prev) =>
                              prev.filter((item) => item !== idx)
                            );
                          }
                        }}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold">
                            {entry.clientName || "(No Client)"}
                          </span>
                          <span className="rounded border border-[var(--border)] px-1.5 py-0.5 font-mono text-[10px]">
                            {existingClient
                              ? "Matched Client"
                              : autoCreateClients
                                ? "Will Create Client"
                                : "Unknown Client"}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--fg-muted)]">
                            {formatGCDate(entry.releaseDate)}
                          </span>
                          <span className="font-mono text-[11px] text-[var(--fg-subtle)]">
                            {entry.acuVersion || "No version"}
                          </span>
                          <span className="font-mono text-[11px]">
                            {entry.cases.length} case(s)
                          </span>
                        </div>

                        {entry.cases.map((c, cIdx) => (
                          <p
                            key={cIdx}
                            className="truncate font-mono text-[11px] text-[var(--fg-muted)]"
                          >
                            {c.case_number} — {c.title}
                          </p>
                        ))}

                        {entry.warnings.length > 0 && (
                          <p className="text-[11px] text-amber-600 dark:text-amber-400">
                            Warnings: {entry.warnings.join("; ")}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
        </>
      )}
      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction?.kind === "archive-client"
            ? `Archive "${confirmAction.client.name}"?`
            : confirmAction?.kind === "delete-instance"
              ? `Delete ${confirmAction.instance.label} instance?`
              : confirmAction?.kind === "delete-version"
                ? `Delete Acumatica version?`
                : confirmAction?.kind === "delete-dev"
                  ? `Remove developer "${confirmAction.dev.name}"?`
                  : confirmAction?.kind === "delete-snippet"
                    ? `Delete snippet "${confirmAction.snippet.label}"?`
                    : confirmAction?.kind === "import-legacy"
                      ? `Import ${confirmAction.noteCount} release note(s)?`
                      : "Confirm action"
        }
        description={
          confirmAction?.kind === "archive-client"
            ? "Archiving hides this client from the Clients Dashboard, Sidebar, and New Note picker. Existing release notes are preserved and you can reactivate the client anytime."
            : confirmAction?.kind === "delete-instance"
              ? `Permanently delete this environment instance from ${confirmAction.clientName}.`
              : confirmAction?.kind === "delete-version"
                ? "Remove this build string from the Acumatica Version quick-pick list."
                : confirmAction?.kind === "delete-dev"
                  ? "Remove this developer from the quick-pick list."
                  : confirmAction?.kind === "delete-snippet"
                    ? "Permanently delete this reusable Root Cause / Fixes template."
                    : confirmAction?.kind === "import-legacy"
                      ? "Publish the selected parsed legacy entries directly into your workspace database."
                      : ""
        }
        details={
          confirmAction?.kind === "archive-client"
            ? `${confirmAction.client.name} (${confirmAction.client.noteCount} release notes)`
            : confirmAction?.kind === "delete-instance"
              ? `${confirmAction.clientName} — ${confirmAction.instance.label}\n${confirmAction.instance.url}`
              : confirmAction?.kind === "delete-version"
                ? confirmAction.version.version
                : confirmAction?.kind === "delete-dev"
                  ? confirmAction.dev.name
                  : confirmAction?.kind === "delete-snippet"
                    ? confirmAction.snippet.label
                    : confirmAction?.kind === "import-legacy"
                      ? `${confirmAction.noteCount} release notes · ${confirmAction.caseCount} cases`
                      : undefined
        }
        warning={
          confirmAction?.kind === "delete-instance"
            ? "Release notes that previously linked to this instance URL will lose that instance badge."
            : confirmAction?.kind === "delete-version" && confirmAction.version.is_default
              ? "This is currently your DEFAULT Acumatica version."
              : confirmAction?.kind === "delete-dev" &&
                  confirmAction.dev.name.toLowerCase() ===
                    defaultDevName.trim().toLowerCase()
                ? "This matches your current Default Developer Name."
                : undefined
        }
        confirmLabel={
          confirmAction?.kind === "archive-client"
            ? "Archive Client"
            : confirmAction?.kind === "import-legacy"
              ? "Import Now"
              : "Delete"
        }
        destructive={
          confirmAction?.kind !== "archive-client" &&
          confirmAction?.kind !== "import-legacy"
        }
        pending={
          saveClientMutation.isPending ||
          removeInstanceMutation.isPending ||
          deleteVersionMutation.isPending ||
          deleteDevMutation.isPending ||
          deleteSnippetMutation.isPending ||
          importLegacyMutation.isPending
        }
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (!confirmAction) return;
          if (confirmAction.kind === "archive-client") {
            saveClientMutation.mutate({
              id: confirmAction.client.id,
              name: confirmAction.client.name,
              jo_client_name: confirmAction.client.jo_client_name,
              default_acu_version: confirmAction.client.default_acu_version,
              is_active: false,
            });
          } else if (confirmAction.kind === "delete-instance") {
            removeInstanceMutation.mutate(confirmAction.instance.id);
          } else if (confirmAction.kind === "delete-version") {
            deleteVersionMutation.mutate(confirmAction.version.id);
          } else if (confirmAction.kind === "delete-dev") {
            deleteDevMutation.mutate(confirmAction.dev.id);
          } else if (confirmAction.kind === "delete-snippet") {
            deleteSnippetMutation.mutate(confirmAction.snippet.id);
          } else if (confirmAction.kind === "import-legacy") {
            importLegacyMutation.mutate();
          }
        }}
      />
    </div>
  );
}
