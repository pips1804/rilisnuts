import type {
  AcumaticaVersionRow,
  AppSettingsRow,
  ClientInstanceRow,
  ClientRow,
  ClientWithInstances,
  DeveloperRow,
  DuplicateCaseMatch,
  GCFormat,
  JODailyLogData,
  JORow,
  NoteSnippetRow,
  ReleaseNoteFilters,
  ReleaseNoteFull,
  SaveReleaseNotePayload,
  WorkspaceBackupPayload,
} from "@/types/app";

async function callDataApi<T>(
  action: string,
  payload: Record<string, unknown> = {}
): Promise<T> {
  const res = await fetch("/api/data", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({ action, payload }),
  });

  const json = (await res.json().catch(() => ({}))) as {
    data?: T;
    error?: string;
  };

  if (!res.ok) {
    throw new Error(json.error || `Request failed (${res.status})`);
  }

  return json.data as T;
}

export async function fetchClientsWithCounts(
  _userId: string,
  includeArchived = false
): Promise<ClientWithInstances[]> {
  return callDataApi("fetchClientsWithCounts", { includeArchived });
}

export async function fetchReleaseNotes(
  _userId: string,
  filters: ReleaseNoteFilters = {}
): Promise<ReleaseNoteFull[]> {
  return callDataApi("fetchReleaseNotes", { filters });
}

export async function fetchReleaseNoteById(
  _userId: string,
  id: string
): Promise<ReleaseNoteFull | null> {
  return callDataApi("fetchReleaseNoteById", { id });
}

export async function saveReleaseNote(
  _userId: string,
  payload: SaveReleaseNotePayload
): Promise<string> {
  return callDataApi("saveReleaseNote", { data: payload });
}

export async function deleteReleaseNote(
  _userId: string,
  id: string
): Promise<void> {
  await callDataApi<null>("deleteReleaseNote", { id });
}

export async function fetchLatestCustomizationVersion(
  _userId: string,
  clientId: string,
  customizationName: string
): Promise<string | null> {
  return callDataApi("fetchLatestCustomizationVersion", {
    clientId,
    customizationName,
  });
}

export async function searchSimilarCases(
  _userId: string,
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
  return callDataApi("searchSimilarCases", { query, excludeNoteId });
}

export async function findDuplicateCases(
  _userId: string,
  caseNumber: string,
  excludeNoteId?: string
): Promise<DuplicateCaseMatch[]> {
  return callDataApi("findDuplicateCases", { caseNumber, excludeNoteId });
}

export async function fetchAcumaticaVersions(
  _userId: string
): Promise<AcumaticaVersionRow[]> {
  void _userId;
  return callDataApi("fetchAcumaticaVersions");
}

export async function createAcumaticaVersion(
  _userId: string,
  version: string,
  isDefault = false
): Promise<AcumaticaVersionRow> {
  return callDataApi("createAcumaticaVersion", { version, isDefault });
}

export async function setDefaultAcumaticaVersion(
  _userId: string,
  id: string
): Promise<void> {
  await callDataApi<null>("setDefaultAcumaticaVersion", { id });
}

export async function deleteAcumaticaVersion(
  _userId: string,
  id: string
): Promise<void> {
  await callDataApi<null>("deleteAcumaticaVersion", { id });
}

export async function fetchDevelopers(_userId: string): Promise<DeveloperRow[]> {
  void _userId;
  return callDataApi("fetchDevelopers");
}

export async function createDeveloper(
  _userId: string,
  name: string
): Promise<DeveloperRow> {
  return callDataApi("createDeveloper", { name });
}

export async function deleteDeveloper(
  _userId: string,
  id: string
): Promise<void> {
  await callDataApi<null>("deleteDeveloper", { id });
}

export async function fetchAppSettings(_userId: string): Promise<AppSettingsRow> {
  void _userId;
  return callDataApi("fetchAppSettings");
}

export async function updateAppSettings(
  _userId: string,
  patch: {
    default_dev_name: string;
    default_gc_format: GCFormat;
  }
): Promise<AppSettingsRow> {
  return callDataApi("updateAppSettings", { patch });
}

export async function upsertClient(
  _userId: string,
  payload: {
    id?: string;
    name: string;
    jo_client_name?: string | null;
    default_acu_version?: string | null;
    is_active?: boolean;
  }
): Promise<ClientRow> {
  return callDataApi("upsertClient", { data: payload });
}

export async function upsertClientInstance(payload: {
  id?: string;
  client_id: string;
  label: string;
  url: string;
}): Promise<ClientInstanceRow> {
  return callDataApi("upsertClientInstance", { data: payload });
}

export async function deleteClientInstance(id: string): Promise<void> {
  await callDataApi<null>("deleteClientInstance", { id });
}

export async function fetchJODailyLog(
  _userId: string,
  logDate: string
): Promise<JODailyLogData | null> {
  return callDataApi("fetchJODailyLog", { logDate });
}

export async function saveJODailyLog(
  _userId: string,
  logDate: string,
  rows: JORow[],
  description: string
): Promise<JODailyLogData> {
  return callDataApi("saveJODailyLog", { logDate, rows, description });
}

export async function fetchNoteSnippets(
  _userId: string
): Promise<NoteSnippetRow[]> {
  void _userId;
  return callDataApi("fetchNoteSnippets");
}

export async function createNoteSnippet(
  _userId: string,
  data: { label: string; root_cause: string; fixes: string }
): Promise<NoteSnippetRow> {
  return callDataApi("createNoteSnippet", { data });
}

export async function deleteNoteSnippet(
  _userId: string,
  id: string
): Promise<void> {
  await callDataApi<null>("deleteNoteSnippet", { id });
}

export async function exportAllWorkspaceData(
  _userId: string
): Promise<WorkspaceBackupPayload> {
  void _userId;
  return callDataApi("exportAllWorkspaceData");
}
