import { getSupabaseServer } from "@/lib/supabase-server";
import {
  normalizeFixesLabel,
  normalizeRootCauseLabel,
} from "@/lib/case-labels";
import type { Json } from "@/types/database";
import type {
  AcumaticaVersionRow,
  AppSettingsRow,
  ChangelogEntry,
  ClientInstanceRow,
  ClientRow,
  ClientWithInstances,
  CustomizationUpdateItem,
  DeveloperRow,
  DuplicateCaseMatch,
  GCFormat,
  JODailyLogData,
  JORow,
  NoteSnippetRow,
  NoteStatus,
  ReleaseNoteCaseItem,
  ReleaseNoteFilters,
  ReleaseNoteFull,
  SaveReleaseNotePayload,
  WorkspaceBackupPayload,
} from "@/types/app";

interface RawReleaseNoteQueryRow {
  id: string;
  client_id: string;
  acu_version: string;
  release_date: string;
  dev_name: string;
  status: string;
  created_at: string;
  updated_at: string;
  client: ClientRow | null;
  release_note_clients: Array<{
    sort_order: number;
    client: ClientRow | null;
  }> | null;
  release_note_instances: Array<{
    sort_order: number;
    client_instance: ClientInstanceRow | null;
  }> | null;
  release_note_cases: Array<{
    id: string;
    case_number: string;
    title: string;
    root_cause: string;
    fixes: string;
    root_cause_label: string | null;
    fixes_label: string | null;
    report_id: string | null;
    report_name: string | null;
    notes: string | null;
    service_nature: string | null;
    service_type: string | null;
    sort_order: number;
  }> | null;
  customization_updates: Array<{
    id: string;
    customization_name: string;
    version_before: string | null;
    version_deployed: string;
    changelog: unknown;
    sort_order: number;
  }> | null;
}

function normalizeReleaseNote(row: RawReleaseNoteQueryRow): ReleaseNoteFull | null {
  if (!row.client) return null;

  const joinedClients = [...(row.release_note_clients ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((item) => item.client)
    .filter((c): c is ClientRow => Boolean(c));

  const clients = joinedClients.length > 0 ? joinedClients : [row.client];

  const instances = [...(row.release_note_instances ?? [])]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((item) => item.client_instance)
    .filter((inst): inst is ClientInstanceRow => Boolean(inst));

  const cases: ReleaseNoteCaseItem[] = [...(row.release_note_cases ?? [])].sort(
    (a, b) => a.sort_order - b.sort_order
  );

  const customizations: CustomizationUpdateItem[] = [
    ...(row.customization_updates ?? []),
  ]
    .sort((a, b) => a.sort_order - b.sort_order)
    .map((cu) => ({
      id: cu.id,
      customization_name: cu.customization_name,
      version_before: cu.version_before,
      version_deployed: cu.version_deployed,
      changelog: Array.isArray(cu.changelog)
        ? (cu.changelog as ChangelogEntry[])
        : [],
      sort_order: cu.sort_order,
    }));

  return {
    id: row.id,
    client_id: row.client_id,
    acu_version: row.acu_version,
    release_date: row.release_date,
    dev_name: row.dev_name,
    status: (row.status === "draft" ? "draft" : "published") as NoteStatus,
    created_at: row.created_at,
    updated_at: row.updated_at,
    client: row.client,
    clients,
    instances,
    cases,
    customizations,
  };
}

const RELEASE_NOTE_SELECT = `
  id,
  client_id,
  acu_version,
  release_date,
  dev_name,
  status,
  created_at,
  updated_at,
  client:clients!release_notes_client_id_fkey(*),
  release_note_clients(
    sort_order,
    client:clients(*)
  ),
  release_note_instances(
    sort_order,
    client_instance:client_instances(*)
  ),
  release_note_cases(*),
  customization_updates(*)
`;

function validateHttpUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Instance URL must be a valid URL (e.g. https://client.acumatica.com/).");
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Instance URL must start with http:// or https://.");
  }
  return trimmed;
}

export async function fetchClientsWithCounts(
  userId: string,
  includeArchived = false
): Promise<ClientWithInstances[]> {
  if (!userId) return [];
  const supabase = getSupabaseServer();

  let clientsQuery = supabase
    .from("clients")
    .select("*, instances:client_instances(*)")
    .eq("user_id", userId)
    .order("name", { ascending: true });

  if (!includeArchived) {
    clientsQuery = clientsQuery.eq("is_active", true);
  }

  const { data: clients, error: clientsErr } = await clientsQuery;
  if (clientsErr) throw clientsErr;

  const clientList = clients ?? [];
  const clientIds = clientList.map((c) => c.id);

  const countMap = new Map<string, Set<string>>();
  if (clientIds.length > 0) {
    const { data: noteClients, error: notesErr } = await supabase
      .from("release_note_clients")
      .select("release_note_id, client_id")
      .in("client_id", clientIds);

    if (notesErr) throw notesErr;
    for (const row of noteClients ?? []) {
      const existing = countMap.get(row.client_id) ?? new Set<string>();
      existing.add(row.release_note_id);
      countMap.set(row.client_id, existing);
    }
  }

  return clientList.map((client) => {
    const rawInstances = Array.isArray(client.instances) ? client.instances : [];
    const instances = [...rawInstances].sort((a, b) =>
      a.label.localeCompare(b.label)
    );
    return {
      id: client.id,
      name: client.name,
      jo_client_name: client.jo_client_name,
      default_acu_version: client.default_acu_version,
      is_active: client.is_active,
      created_at: client.created_at,
      updated_at: client.updated_at,
      user_id: client.user_id,
      instances,
      noteCount: countMap.get(client.id)?.size ?? 0,
    };
  });
}

export async function fetchReleaseNotes(
  userId: string,
  filters: ReleaseNoteFilters = {}
): Promise<ReleaseNoteFull[]> {
  if (!userId) return [];
  const supabase = getSupabaseServer();

  let query = supabase
    .from("release_notes")
    .select(RELEASE_NOTE_SELECT)
    .eq("user_id", userId)
    .order("release_date", { ascending: false })
    .order("created_at", { ascending: false });

  if (filters.clientId) {
    const { data: matchedLinks, error: linkErr } = await supabase
      .from("release_note_clients")
      .select("release_note_id")
      .eq("client_id", filters.clientId);
    if (linkErr) throw linkErr;
    const noteIds = (matchedLinks ?? []).map((r) => r.release_note_id);
    if (noteIds.length === 0) return [];
    query = query.in("id", noteIds);
  }
  if (filters.status && filters.status !== "all") {
    query = query.eq("status", filters.status);
  }
  if (filters.devName && filters.devName !== "all") {
    query = query.eq("dev_name", filters.devName);
  }
  if (filters.dateFrom) {
    query = query.gte("release_date", filters.dateFrom);
  }
  if (filters.dateTo) {
    query = query.lte("release_date", filters.dateTo);
  }

  const { data, error } = await query;
  if (error) throw error;

  let notes = ((data ?? []) as unknown as RawReleaseNoteQueryRow[])
    .map(normalizeReleaseNote)
    .filter((n): n is ReleaseNoteFull => Boolean(n));

  if (filters.environment && filters.environment !== "all") {
    const targetEnv = filters.environment.toLowerCase();
    notes = notes.filter((n) =>
      n.instances.some((inst) => inst.label.toLowerCase() === targetEnv)
    );
  }

  if (filters.search && filters.search.trim()) {
    const q = filters.search.trim().toLowerCase();
    notes = notes.filter((n) => {
      if (
        n.clients.some(
          (cl) =>
            cl.name.toLowerCase().includes(q) ||
            (cl.jo_client_name ?? "").toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      if (n.acu_version.toLowerCase().includes(q)) return true;
      if (n.dev_name.toLowerCase().includes(q)) return true;
      if (
        n.instances.some(
          (inst) =>
            inst.label.toLowerCase().includes(q) ||
            inst.url.toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      if (
        n.cases.some(
          (c) =>
            c.case_number.toLowerCase().includes(q) ||
            c.title.toLowerCase().includes(q) ||
            c.root_cause.toLowerCase().includes(q) ||
            c.fixes.toLowerCase().includes(q) ||
            (c.report_id ?? "").toLowerCase().includes(q) ||
            (c.report_name ?? "").toLowerCase().includes(q) ||
            (c.notes ?? "").toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      if (
        n.customizations.some(
          (cu) =>
            cu.customization_name.toLowerCase().includes(q) ||
            cu.version_deployed.toLowerCase().includes(q)
        )
      ) {
        return true;
      }
      return false;
    });
  }

  return notes;
}

export async function fetchReleaseNoteById(
  userId: string,
  id: string
): Promise<ReleaseNoteFull | null> {
  if (!userId || !id) return null;
  const supabase = getSupabaseServer();

  const { data, error } = await supabase
    .from("release_notes")
    .select(RELEASE_NOTE_SELECT)
    .eq("user_id", userId)
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  if (!data) return null;
  return normalizeReleaseNote(data as unknown as RawReleaseNoteQueryRow);
}

export async function saveReleaseNote(
  userId: string,
  payload: SaveReleaseNotePayload
): Promise<string> {
  const supabase = getSupabaseServer();

  const cleanCases = payload.cases.map((c, index) => ({
    case_number: c.case_number.trim(),
    title: c.title.trim(),
    root_cause: c.root_cause.trim(),
    fixes: c.fixes.trim(),
    root_cause_label: normalizeRootCauseLabel(c.root_cause_label),
    fixes_label: normalizeFixesLabel(c.fixes_label),
    report_id: c.report_id?.trim() || null,
    report_name: c.report_name?.trim() || null,
    notes: c.notes?.trim() || null,
    service_nature: c.service_nature?.trim() || "Support",
    service_type: c.service_type?.trim() || "Development",
    sort_order: index,
  }));

  const validCustomizations = payload.customizations
    .filter((cu) => cu.customization_name.trim() && cu.version_deployed.trim())
    .map((cu, index) => ({
      customization_name: cu.customization_name.trim(),
      version_before: cu.version_before?.trim() || null,
      version_deployed: cu.version_deployed.trim(),
      changelog: cu.changelog,
      sort_order: index,
    }));

  const { data, error } = await supabase.rpc("save_release_note_atomic", {
    p_user_id: userId,
    p_note_id: payload.id ?? null,
    p_client_id: payload.client_id,
    p_additional_client_ids: payload.additional_client_ids ?? [],
    p_acu_version: payload.acu_version.trim(),
    p_release_date: payload.release_date,
    p_dev_name: payload.dev_name.trim(),
    p_status: payload.status,
    p_instance_ids: payload.instance_ids ?? [],
    p_cases: cleanCases as unknown as Json,
    p_customizations: validCustomizations as unknown as Json,
  });

  if (error) throw error;
  if (!data) throw new Error("Failed to save release note.");
  return data;
}

export async function deleteReleaseNote(
  userId: string,
  id: string
): Promise<void> {
  const supabase = getSupabaseServer();
  const { error } = await supabase
    .from("release_notes")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);
  if (error) throw error;
}

export async function fetchLatestCustomizationVersion(
  userId: string,
  clientId: string,
  customizationName: string
): Promise<string | null> {
  const trimmedName = customizationName.trim();
  if (!userId || !clientId || !trimmedName) return null;
  const supabase = getSupabaseServer();

  const { data, error } = await supabase
    .from("customization_updates")
    .select(
      "version_deployed, created_at, release_note:release_notes!inner(client_id, release_date, user_id)"
    )
    .eq("release_note.user_id", userId)
    .eq("release_note.client_id", clientId)
    .ilike("customization_name", trimmedName)
    .order("created_at", { ascending: false })
    .limit(1);

  if (error) throw error;
  if (!data || data.length === 0) return null;
  return data[0].version_deployed ?? null;
}

export async function searchSimilarCases(
  userId: string,
  query: string,
  excludeNoteId?: string
): Promise<
  Array<{
    id: string;
    release_note_id: string;
    case_number: string;
    title: string;
    root_cause: string;
    fixes: string;
    root_cause_label: string;
    fixes_label: string;
    report_id: string | null;
    client_name: string;
    release_date: string;
  }>
> {
  const trimmed = query.trim();
  if (!userId || trimmed.length < 2) return [];
  const supabase = getSupabaseServer();

  const tokens = trimmed
    .split(/\s+/)
    .map((t) => t.replace(/[,()%*"'\\]/g, "").trim())
    .filter((t) => t.length >= 3)
    .slice(0, 3);
  const rawKeyword = tokens[0] ?? trimmed.replace(/[,()%*"'\\]/g, "").trim();
  if (rawKeyword.length < 2) return [];

  const { data, error } = await supabase
    .from("release_note_cases")
    .select(
      "id, release_note_id, case_number, title, root_cause, fixes, root_cause_label, fixes_label, report_id, release_note:release_notes!inner(user_id, release_date, client:clients!release_notes_client_id_fkey!inner(name))"
    )
    .eq("release_note.user_id", userId)
    .or(
      `title.ilike.%${rawKeyword}%,root_cause.ilike.%${rawKeyword}%,fixes.ilike.%${rawKeyword}%,case_number.ilike.%${rawKeyword}%,report_id.ilike.%${rawKeyword}%`
    )
    .limit(8);

  if (error) throw error;

  interface SimilarJoinRow {
    id: string;
    release_note_id: string;
    case_number: string;
    title: string;
    root_cause: string;
    fixes: string;
    root_cause_label: string | null;
    fixes_label: string | null;
    report_id: string | null;
    release_note: {
      release_date: string;
      client: { name: string } | null;
    } | null;
  }

  return ((data ?? []) as unknown as SimilarJoinRow[])
    .filter((row) => !excludeNoteId || row.release_note_id !== excludeNoteId)
    .slice(0, 5)
    .map((row) => ({
      id: row.id,
      release_note_id: row.release_note_id,
      case_number: row.case_number,
      title: row.title,
      root_cause: row.root_cause,
      fixes: row.fixes,
      root_cause_label: normalizeRootCauseLabel(row.root_cause_label),
      fixes_label: normalizeFixesLabel(row.fixes_label),
      report_id: row.report_id,
      client_name: row.release_note?.client?.name ?? "Unknown",
      release_date: row.release_note?.release_date ?? "",
    }));
}

export async function findDuplicateCases(
  userId: string,
  caseNumber: string,
  excludeNoteId?: string
): Promise<DuplicateCaseMatch[]> {
  const cleaned = caseNumber.trim();
  if (!userId || cleaned.length < 4) return [];
  const supabase = getSupabaseServer();

  const { data, error } = await supabase
    .from("release_note_cases")
    .select(
      `
        case_number,
        title,
        root_cause,
        fixes,
        root_cause_label,
        fixes_label,
        release_note_id,
        release_note:release_notes!inner(
          id,
          user_id,
          release_date,
          client:clients!release_notes_client_id_fkey(name),
          release_note_clients(sort_order, client:clients(name)),
          release_note_instances(sort_order, client_instance:client_instances(label))
        )
      `
    )
    .eq("release_note.user_id", userId)
    .ilike("case_number", cleaned)
    .limit(10);

  if (error) throw error;

  interface DuplicateJoinRow {
    case_number: string;
    title: string;
    root_cause: string;
    fixes: string;
    root_cause_label: string | null;
    fixes_label: string | null;
    release_note_id: string;
    release_note: {
      id: string;
      release_date: string;
      client: { name: string } | null;
      release_note_clients: Array<{
        sort_order: number;
        client: { name: string } | null;
      }> | null;
      release_note_instances: Array<{
        sort_order: number;
        client_instance: { label: string } | null;
      }> | null;
    } | null;
  }

  return ((data ?? []) as unknown as DuplicateJoinRow[])
    .filter((row) => !excludeNoteId || row.release_note_id !== excludeNoteId)
    .sort((a, b) =>
      (b.release_note?.release_date ?? "").localeCompare(
        a.release_note?.release_date ?? ""
      )
    )
    .slice(0, 5)
    .map((row) => {
      const joinedClients = [...(row.release_note?.release_note_clients ?? [])]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((c) => c.client?.name)
        .filter((name): name is string => Boolean(name));
      const clientNames =
        joinedClients.length > 0
          ? joinedClients
          : row.release_note?.client?.name
            ? [row.release_note.client.name]
            : ["Unknown"];
      const instanceLabels = [
        ...(row.release_note?.release_note_instances ?? []),
      ]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((i) => i.client_instance?.label)
        .filter((lbl): lbl is string => Boolean(lbl));

      return {
        releaseNoteId: row.release_note_id,
        caseNumber: row.case_number,
        title: row.title,
        rootCause: row.root_cause,
        fixes: row.fixes,
        rootCauseLabel: normalizeRootCauseLabel(row.root_cause_label),
        fixesLabel: normalizeFixesLabel(row.fixes_label),
        releaseDate: row.release_note?.release_date ?? "",
        clientNames,
        instanceLabels,
      };
    });
}

/* ---------- Master Data, Snippets & JO Logs ---------- */

export async function fetchAcumaticaVersions(
  userId: string
): Promise<AcumaticaVersionRow[]> {
  if (!userId) return [];
  const supabase = getSupabaseServer();
  const { data, error } = await supabase
    .from("acumatica_versions")
    .select("*")
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("version", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createAcumaticaVersion(
  userId: string,
  version: string,
  isDefault = false
): Promise<AcumaticaVersionRow> {
  const trimmed = version.trim();
  if (!trimmed) throw new Error("Version string is required.");
  const supabase = getSupabaseServer();

  const { data: existing } = await supabase
    .from("acumatica_versions")
    .select("id")
    .eq("user_id", userId)
    .ilike("version", trimmed)
    .maybeSingle();
  if (existing) {
    throw new Error(`Version "${trimmed}" already exists.`);
  }

  if (isDefault) {
    await supabase
      .from("acumatica_versions")
      .update({ is_default: false })
      .eq("user_id", userId);
  }
  const { data, error } = await supabase
    .from("acumatica_versions")
    .insert({ user_id: userId, version: trimmed, is_default: isDefault })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function setDefaultAcumaticaVersion(
  userId: string,
  id: string
): Promise<void> {
  const supabase = getSupabaseServer();
  const { error: resetErr } = await supabase
    .from("acumatica_versions")
    .update({ is_default: false })
    .eq("user_id", userId)
    .neq("id", id);
  if (resetErr) throw resetErr;

  const { error } = await supabase
    .from("acumatica_versions")
    .update({ is_default: true })
    .eq("user_id", userId)
    .eq("id", id);
  if (error) throw error;
}

export async function deleteAcumaticaVersion(
  userId: string,
  id: string
): Promise<void> {
  const supabase = getSupabaseServer();
  const { error } = await supabase
    .from("acumatica_versions")
    .delete()
    .eq("user_id", userId)
    .eq("id", id);
  if (error) throw error;
}

export async function fetchDevelopers(userId: string): Promise<DeveloperRow[]> {
  if (!userId) return [];
  const supabase = getSupabaseServer();
  const { data, error } = await supabase
    .from("developers")
    .select("*")
    .eq("user_id", userId)
    .order("is_default", { ascending: false })
    .order("name", { ascending: true });
  if (error) throw error;
  return data ?? [];
}

export async function createDeveloper(
  userId: string,
  name: string
): Promise<DeveloperRow> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Developer name is required.");
  const supabase = getSupabaseServer();

  const { data: existing } = await supabase
    .from("developers")
    .select("id")
    .eq("user_id", userId)
    .ilike("name", trimmed)
    .maybeSingle();
  if (existing) {
    throw new Error(`Developer "${trimmed}" already exists.`);
  }

  const { data, error } = await supabase
    .from("developers")
    .insert({ user_id: userId, name: trimmed })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function deleteDeveloper(
  userId: string,
  id: string
): Promise<void> {
  const supabase = getSupabaseServer();
  const { error } = await supabase
    .from("developers")
    .delete()
    .eq("user_id", userId)
    .eq("id", id);
  if (error) throw error;
}

export async function fetchAppSettings(userId: string): Promise<AppSettingsRow> {
  const supabase = getSupabaseServer();
  const { data, error } = await supabase
    .from("app_settings")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  if (data) return data;

  const { data: created, error: createErr } = await supabase
    .from("app_settings")
    .insert({ user_id: userId, default_dev_name: "JP", default_gc_format: "viber" })
    .select("*")
    .single();
  if (createErr) throw createErr;
  return created;
}

export async function updateAppSettings(
  userId: string,
  patch: {
    default_dev_name: string;
    default_gc_format: GCFormat;
  }
): Promise<AppSettingsRow> {
  const supabase = getSupabaseServer();
  const { data: existing, error: fetchErr } = await supabase
    .from("app_settings")
    .select("id")
    .eq("user_id", userId)
    .maybeSingle();
  if (fetchErr) throw fetchErr;

  if (existing) {
    const { data, error } = await supabase
      .from("app_settings")
      .update({
        default_dev_name: patch.default_dev_name.trim() || "JP",
        default_gc_format: patch.default_gc_format,
      })
      .eq("id", existing.id)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error) throw error;
    return data;
  }

  const { data, error } = await supabase
    .from("app_settings")
    .insert({
      user_id: userId,
      default_dev_name: patch.default_dev_name.trim() || "JP",
      default_gc_format: patch.default_gc_format,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function upsertClient(
  userId: string,
  payload: {
    id?: string;
    name: string;
    jo_client_name?: string | null;
    default_acu_version?: string | null;
    is_active?: boolean;
  }
): Promise<ClientRow> {
  const trimmedName = payload.name.trim();
  if (!trimmedName) throw new Error("Client short name is required.");
  const supabase = getSupabaseServer();

  const { data: dupCheck } = await supabase
    .from("clients")
    .select("id")
    .eq("user_id", userId)
    .ilike("name", trimmedName)
    .maybeSingle();
  if (dupCheck && dupCheck.id !== payload.id) {
    throw new Error(`Client "${trimmedName}" already exists.`);
  }

  if (payload.id) {
    const { data, error } = await supabase
      .from("clients")
      .update({
        name: trimmedName,
        jo_client_name: payload.jo_client_name?.trim() || null,
        default_acu_version: payload.default_acu_version?.trim() || null,
        is_active: payload.is_active ?? true,
      })
      .eq("id", payload.id)
      .eq("user_id", userId)
      .select("*")
      .single();
    if (error) throw error;
    return data;
  }

  const { data, error } = await supabase
    .from("clients")
    .insert({
      user_id: userId,
      name: trimmedName,
      jo_client_name: payload.jo_client_name?.trim() || null,
      default_acu_version: payload.default_acu_version?.trim() || null,
      is_active: payload.is_active ?? true,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function upsertClientInstance(
  userId: string,
  payload: {
    id?: string;
    client_id: string;
    label: string;
    url: string;
  }
): Promise<ClientInstanceRow> {
  const supabase = getSupabaseServer();
  const label = payload.label.trim();
  if (!label) throw new Error("Environment label is required.");
  const validUrl = validateHttpUrl(payload.url);

  // Verify target client belongs to userId
  const { data: targetClient } = await supabase
    .from("clients")
    .select("id")
    .eq("id", payload.client_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (!targetClient) {
    throw new Error("Target client not found or access denied.");
  }

  if (payload.id) {
    // Verify existing instance belongs to userId
    const { data: existingInst } = await supabase
      .from("client_instances")
      .select("id, client:clients!inner(user_id)")
      .eq("id", payload.id)
      .eq("client.user_id", userId)
      .maybeSingle();
    if (!existingInst) {
      throw new Error("Instance not found or access denied.");
    }

    const { data, error } = await supabase
      .from("client_instances")
      .update({
        client_id: payload.client_id,
        label,
        url: validUrl,
      })
      .eq("id", payload.id)
      .select("*")
      .single();
    if (error) throw error;
    return data;
  }

  const { data, error } = await supabase
    .from("client_instances")
    .insert({
      client_id: payload.client_id,
      label,
      url: validUrl,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function deleteClientInstance(
  userId: string,
  id: string
): Promise<void> {
  const supabase = getSupabaseServer();

  const { data: owned } = await supabase
    .from("client_instances")
    .select("id, client:clients!inner(user_id)")
    .eq("id", id)
    .eq("client.user_id", userId)
    .maybeSingle();
  if (!owned) {
    throw new Error("Instance not found or access denied.");
  }

  const { error } = await supabase
    .from("client_instances")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export async function fetchJODailyLog(
  userId: string,
  logDate: string
): Promise<JODailyLogData | null> {
  if (!userId || !logDate) return null;
  const supabase = getSupabaseServer();
  const { data, error } = await supabase
    .from("jo_daily_logs")
    .select("log_date, rows, description, updated_at")
    .eq("user_id", userId)
    .eq("log_date", logDate)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return {
    log_date: data.log_date,
    rows: Array.isArray(data.rows) ? (data.rows as unknown as JORow[]) : [],
    description: data.description ?? "",
    updated_at: data.updated_at,
  };
}

export async function saveJODailyLog(
  userId: string,
  logDate: string,
  rows: JORow[],
  description: string
): Promise<JODailyLogData> {
  const supabase = getSupabaseServer();
  const { data, error } = await supabase
    .from("jo_daily_logs")
    .upsert(
      {
        user_id: userId,
        log_date: logDate,
        rows: rows as unknown as NonNullable<Json>,
        description,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,log_date" }
    )
    .select("log_date, rows, description, updated_at")
    .single();
  if (error) throw error;
  return {
    log_date: data.log_date,
    rows: Array.isArray(data.rows) ? (data.rows as unknown as JORow[]) : [],
    description: data.description ?? "",
    updated_at: data.updated_at,
  };
}

export async function fetchNoteSnippets(
  userId: string
): Promise<NoteSnippetRow[]> {
  if (!userId) return [];
  const supabase = getSupabaseServer();
  const { data, error } = await supabase
    .from("note_snippets")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function createNoteSnippet(
  userId: string,
  payload: { label: string; root_cause: string; fixes: string }
): Promise<NoteSnippetRow> {
  const label = payload.label.trim();
  if (!label) throw new Error("Snippet label is required.");
  if (!payload.root_cause.trim() && !payload.fixes.trim()) {
    throw new Error("Provide at least Root Cause or Fixes for the snippet.");
  }
  const supabase = getSupabaseServer();
  const { data, error } = await supabase
    .from("note_snippets")
    .insert({
      user_id: userId,
      label,
      root_cause: payload.root_cause.trim(),
      fixes: payload.fixes.trim(),
    })
    .select("*")
    .single();
  if (error) throw error;
  return data;
}

export async function deleteNoteSnippet(
  userId: string,
  id: string
): Promise<void> {
  const supabase = getSupabaseServer();
  const { error } = await supabase
    .from("note_snippets")
    .delete()
    .eq("id", id)
    .eq("user_id", userId);
  if (error) throw error;
}

export async function exportAllWorkspaceData(
  userId: string
): Promise<WorkspaceBackupPayload> {
  const [clients, versions, developers, settings, snippets, notes] =
    await Promise.all([
      fetchClientsWithCounts(userId, true),
      fetchAcumaticaVersions(userId),
      fetchDevelopers(userId),
      fetchAppSettings(userId),
      fetchNoteSnippets(userId),
      fetchReleaseNotes(userId, {}),
    ]);

  return {
    exportedAt: new Date().toISOString(),
    clients,
    versions,
    developers,
    settings,
    snippets,
    notes,
  };
}
