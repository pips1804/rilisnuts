import type { Database } from "./database";

export type ClientRow = Database["public"]["Tables"]["clients"]["Row"];
export type ClientInstanceRow = Database["public"]["Tables"]["client_instances"]["Row"];
export type AcumaticaVersionRow = Database["public"]["Tables"]["acumatica_versions"]["Row"];
export type DeveloperRow = Database["public"]["Tables"]["developers"]["Row"];
export type AppSettingsRow = Database["public"]["Tables"]["app_settings"]["Row"];
export type ReleaseNoteRow = Database["public"]["Tables"]["release_notes"]["Row"];
export type ReleaseNoteCaseRow = Database["public"]["Tables"]["release_note_cases"]["Row"];
export type CustomizationUpdateRow = Database["public"]["Tables"]["customization_updates"]["Row"];
export type NoteSnippetRow = Database["public"]["Tables"]["note_snippets"]["Row"];

export type GCFormat = "viber" | "markdown" | "plain";
export type NoteStatus = "draft" | "published";
export const SERVICE_NATURE_OPTIONS = [
  "Consulting",
  "Education",
  "Support",
  "Internal",
  "Sales",
] as const;

export const SERVICE_TYPE_OPTIONS = [
  "Installation",
  "Training",
  "Implementation",
  "Development",
  "On Site Support",
  "Remote Support",
  "Internal",
  "Meeting",
] as const;

export type ServiceNature = (typeof SERVICE_NATURE_OPTIONS)[number];
export type ServiceType = (typeof SERVICE_TYPE_OPTIONS)[number];

export interface ChangelogEntry {
  version: string;
  changes: string[];
}

export interface ClientWithInstances extends ClientRow {
  instances: ClientInstanceRow[];
  noteCount: number;
}

export interface ReleaseNoteCaseItem {
  id?: string;
  case_number: string;
  title: string;
  root_cause: string;
  fixes: string;
  /** "Root Cause" | "Task Description" | "Root Cause / Task Description" */
  root_cause_label?: string | null;
  /** "Fixes" | "Solution" | "Fixes / Solution" */
  fixes_label?: string | null;
  report_id?: string | null;
  report_name?: string | null;
  notes?: string | null;
  service_nature?: string | null;
  service_type?: string | null;
  sort_order: number;
}

export interface CustomizationUpdateItem {
  id?: string;
  customization_name: string;
  version_before?: string | null;
  version_deployed: string;
  changelog: ChangelogEntry[];
  sort_order: number;
}

export interface ReleaseNoteFull {
  id: string;
  client_id: string;
  acu_version: string;
  release_date: string;
  dev_name: string;
  status: NoteStatus;
  created_at: string;
  updated_at: string;
  client: ClientRow;
  clients: ClientRow[];
  instances: ClientInstanceRow[];
  cases: ReleaseNoteCaseItem[];
  customizations: CustomizationUpdateItem[];
}

export interface SaveReleaseNotePayload {
  id?: string;
  client_id: string;
  additional_client_ids?: string[];
  acu_version: string;
  release_date: string;
  dev_name: string;
  status: NoteStatus;
  instance_ids: string[];
  cases: ReleaseNoteCaseItem[];
  customizations: CustomizationUpdateItem[];
}

export interface ReleaseNoteFilters {
  clientId?: string;
  status?: "all" | NoteStatus;
  environment?: string;
  devName?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

export interface JORow {
  id: string;
  included: boolean;
  clientId: string | null;
  clientName: string;
  serviceNature: ServiceNature;
  serviceType: ServiceType;
  workDescription: string;
  startTime: string;
  endTime: string;
  hours: number;
  noteIds: string[];
  caseNumbers: string[];
  isFixed?: boolean;
  isLunchSplitContinuation?: boolean;
  splitParentId?: string;
}

export interface ParsedLegacyCase {
  case_number: string;
  title: string;
  root_cause: string;
  fixes: string;
  root_cause_label?: string;
  fixes_label?: string;
  report_id?: string;
  report_name?: string;
  notes?: string;
}

export interface ParsedLegacyNote {
  rawHeader: string;
  clientName: string;
  acuVersion: string;
  instanceText: string;
  releaseDate: string; // YYYY-MM-DD
  devName: string;
  cases: ParsedLegacyCase[];
  customizations: CustomizationUpdateItem[];
  warnings: string[];
}

export interface JODailyLogData {
  log_date: string;
  rows: JORow[];
  description: string;
  updated_at: string;
}

export interface DuplicateCaseMatch {
  releaseNoteId: string;
  caseNumber: string;
  title: string;
  rootCause: string;
  fixes: string;
  rootCauseLabel?: string | null;
  fixesLabel?: string | null;
  releaseDate: string;
  clientNames: string[];
  instanceLabels: string[];
}

export interface WorkspaceBackupPayload {
  exportedAt: string;
  clients: ClientWithInstances[];
  versions: AcumaticaVersionRow[];
  developers: DeveloperRow[];
  settings: AppSettingsRow;
  snippets: NoteSnippetRow[];
  notes: ReleaseNoteFull[];
}
