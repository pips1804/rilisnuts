import { formatGCDate } from "@/lib/gc-formatter";
import type {
  JORow,
  ReleaseNoteFull,
  ServiceNature,
  ServiceType,
} from "@/types/app";

const VALID_NATURES: ServiceNature[] = ["Support", "Consulting", "Internal"];
const VALID_TYPES: ServiceType[] = ["Development", "Internal"];

function normalizeNature(value?: string | null): ServiceNature {
  if (value && VALID_NATURES.includes(value as ServiceNature)) {
    return value as ServiceNature;
  }
  return "Support";
}

function normalizeType(value?: string | null): ServiceType {
  if (value && VALID_TYPES.includes(value as ServiceType)) {
    return value as ServiceType;
  }
  return "Development";
}

/**
 * Calculates decimal hours between HH:MM start and end times.
 * Returns 0 if inputs are incomplete or invalid.
 */
export function calculateHours(startTime: string, endTime: string): number {
  const startMatch = /^(\d{2}):(\d{2})$/.exec(startTime.trim());
  const endMatch = /^(\d{2}):(\d{2})$/.exec(endTime.trim());
  if (!startMatch || !endMatch) return 0;

  const startMins = Number(startMatch[1]) * 60 + Number(startMatch[2]);
  const endMins = Number(endMatch[1]) * 60 + Number(endMatch[2]);
  if (endMins <= startMins) return 0;

  return Math.round(((endMins - startMins) / 60) * 100) / 100;
}

function cleanFixSentence(fixes: string): string {
  const trimmed = fixes.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  return trimmed.endsWith(".") ? trimmed.slice(0, -1) : trimmed;
}

function deriveShortWorkSummary(
  notes: ReleaseNoteFull[]
): { summary: string; caseNumbers: string[]; nature: ServiceNature; type: ServiceType } {
  const allCases = notes.flatMap((n) =>
    [...n.cases].sort((a, b) => a.sort_order - b.sort_order)
  );
  const caseNumbers = allCases.map((c) => c.case_number.trim()).filter(Boolean);

  const firstCase = allCases[0];
  const nature = normalizeNature(firstCase?.service_nature);
  const type = normalizeType(firstCase?.service_type);

  if (allCases.length === 0) {
    return {
      summary: "Acumatica deployment / maintenance",
      caseNumbers,
      nature,
      type,
    };
  }

  if (allCases.length === 1) {
    const fixText = cleanFixSentence(firstCase.fixes);
    const titleText = firstCase.title.trim();
    const base = fixText.length > 0 && fixText.length <= 72 ? fixText : titleText;
    const summary = caseNumbers[0] ? `${base}: ${caseNumbers[0]}` : base;
    return { summary, caseNumbers, nature, type };
  }

  const custNames = notes
    .flatMap((n) => n.customizations || [])
    .map((cu) => cu.customization_name.trim())
    .filter(Boolean);

  const caseList = caseNumbers.join(", ");
  if (custNames.length > 0) {
    return {
      summary: `Customization & fixes (${custNames[0]}): ${caseList}`,
      caseNumbers,
      nature,
      type,
    };
  }

  const shortTitles = allCases
    .slice(0, 2)
    .map((c) => c.title.trim())
    .filter(Boolean)
    .join(" / ");
  const suffix = allCases.length > 2 ? ` (+${allCases.length - 2} more)` : "";
  return {
    summary: `${shortTitles}${suffix}: ${caseList}`,
    caseNumbers,
    nature,
    type,
  };
}

/**
 * Groups release notes by Client (or combined client group) and generates editable JO rows.
 */
export function buildJORowsFromNotes(notes: ReleaseNoteFull[]): JORow[] {
  const groups = new Map<string, ReleaseNoteFull[]>();

  for (const note of notes) {
    const noteClients = note.clients?.length ? note.clients : [note.client];
    const key = [...noteClients]
      .map((c) => c.id)
      .sort()
      .join("+");
    const existing = groups.get(key) ?? [];
    existing.push(note);
    groups.set(key, existing);
  }

  const rows: JORow[] = [];

  for (const clientNotes of groups.values()) {
    const firstNote = clientNotes[0];
    const noteClients = firstNote.clients?.length
      ? firstNote.clients
      : [firstNote.client];
    const clientName = noteClients
      .map((c) => (c.jo_client_name || c.name).trim())
      .filter(Boolean)
      .join(" / ");
    const { summary, caseNumbers, nature, type } = deriveShortWorkSummary(clientNotes);

    rows.push({
      id: `client-${noteClients.map((c) => c.id).join("-")}`,
      included: true,
      clientId: firstNote.client_id,
      clientName,
      serviceNature: nature,
      serviceType: type,
      workDescription: summary,
      startTime: "",
      endTime: "",
      hours: 0,
      noteIds: clientNotes.map((n) => n.id),
      caseNumbers,
    });
  }

  return rows;
}

/**
 * Generates the multi-line detailed Job Order Description block ready for pasting.
 */
export function buildJODescriptionBlock(
  rows: JORow[],
  notes: ReleaseNoteFull[]
): string {
  const includedRows = rows.filter((r) => r.included);
  if (includedRows.length === 0) return "";

  const notesById = new Map(notes.map((n) => [n.id, n]));
  const sections: string[] = [];

  for (const row of includedRows) {
    const rowNotes = row.noteIds
      .map((id) => notesById.get(id))
      .filter((n): n is ReleaseNoteFull => Boolean(n));

    if (rowNotes.length === 0) {
      // Custom / meeting row
      if (row.workDescription.trim()) {
        const prefix =
          row.clientName && row.clientName !== "Internal"
            ? `${row.clientName}: `
            : "";
        sections.push(`${prefix}${row.workDescription.trim()}`);
      }
      continue;
    }

    const lines: string[] = [];
    if (includedRows.length > 1) {
      lines.push(`[${row.clientName}]`);
    }
    if (row.workDescription.trim()) {
      lines.push(row.workDescription.trim());
    }

    const cases = rowNotes.flatMap((n) =>
      [...n.cases].sort((a, b) => a.sort_order - b.sort_order)
    );

    for (const c of cases) {
      const header = [c.case_number.trim(), c.title.trim()]
        .filter(Boolean)
        .join(" – ");
      if (header) lines.push(header);

      const fixSentence = cleanFixSentence(c.fixes);
      const reportParts: string[] = [];
      if (c.report_id && c.report_id.trim()) {
        reportParts.push(`Report ID: ${c.report_id.trim()}`);
      }
      if (c.report_name && c.report_name.trim()) {
        reportParts.push(`Report Name: ${c.report_name.trim()}`);
      }

      const detailLine =
        reportParts.length > 0
          ? `${fixSentence} (${reportParts.join(", ")}).`
          : `${fixSentence}.`;
      lines.push(detailLine);
    }

    const customizations = rowNotes.flatMap((n) => n.customizations || []);
    for (const cust of customizations) {
      if (cust.customization_name.trim() && cust.version_deployed.trim()) {
        const verTransition = cust.version_before?.trim()
          ? `${cust.version_before.trim()} -> ${cust.version_deployed.trim()}`
          : cust.version_deployed.trim();
        lines.push(`Customization Deployed: ${cust.customization_name.trim()} (${verTransition})`);
      }
    }

    sections.push(lines.join("\n"));
  }

  return sections.join("\n\n");
}

/**
 * Formats included JO rows as Tab-Separated Values for quick spreadsheet/portal pasting.
 */
export function formatJORowsAsTSV(rows: JORow[]): string {
  const header = [
    "Service Nature",
    "Service Type",
    "Client Name",
    "Work Description",
    "Start Time",
    "End Time",
    "Hours",
  ].join("\t");

  const body = rows
    .filter((r) => r.included)
    .map((r) =>
      [
        r.serviceNature,
        r.serviceType,
        r.clientName,
        r.workDescription.replace(/[\r\n\t]+/g, " "),
        r.startTime,
        r.endTime,
        r.hours > 0 ? String(r.hours) : "",
      ].join("\t")
    );

  return [header, ...body].join("\n");
}

function escapeCsvCell(value: string): string {
  const safe = value.replace(/\r\n/g, "\n");
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

/**
 * Formats a multi-day list of release notes into a structured Markdown accomplishment summary.
 */
export function formatDateRangeAsMarkdown(notes: ReleaseNoteFull[]): string {
  if (notes.length === 0) return "";
  const sorted = [...notes].sort((a, b) =>
    b.release_date.localeCompare(a.release_date)
  );
  const byDate = new Map<string, ReleaseNoteFull[]>();
  for (const n of sorted) {
    const existing = byDate.get(n.release_date) ?? [];
    existing.push(n);
    byDate.set(n.release_date, existing);
  }

  const blocks: string[] = [];
  for (const [isoDate, dateNotes] of byDate.entries()) {
    const lines: string[] = [`## ${formatGCDate(isoDate)}`];
    for (const note of dateNotes) {
      const clientLabel = (
        note.clients?.length ? note.clients : [note.client]
      )
        .map((c) => c.jo_client_name || c.name)
        .join(" / ");
      const envLabel =
        note.instances.length > 0
          ? ` (${note.instances.map((i) => i.label).join(", ")})`
          : "";
      lines.push(`- **${clientLabel}**${envLabel} — ${note.acu_version}`);
      for (const c of [...note.cases].sort((a, b) => a.sort_order - b.sort_order)) {
        const fixSummary = cleanFixSentence(c.fixes);
        lines.push(`  - \`${c.case_number}\` ${c.title}: ${fixSummary}.`);
      }
    }
    blocks.push(lines.join("\n"));
  }
  return blocks.join("\n\n");
}

/**
 * Formats a multi-day list of release notes into RFC-4180 CSV rows (one row per case).
 */
export function formatDateRangeAsCSV(notes: ReleaseNoteFull[]): string {
  const header = [
    "Release Date",
    "Client",
    "Environment",
    "Acu Version",
    "Developer",
    "Status",
    "Case Number",
    "Title",
    "Fixes",
    "Report ID",
  ]
    .map(escapeCsvCell)
    .join(",");

  const sorted = [...notes].sort((a, b) =>
    b.release_date.localeCompare(a.release_date)
  );

  const lines: string[] = [header];
  for (const note of sorted) {
    const clientLabel = (note.clients?.length ? note.clients : [note.client])
      .map((c) => c.jo_client_name || c.name)
      .join(" / ");
    const envLabel = note.instances.map((i) => i.label).join(", ");
    const sortedCases = [...note.cases].sort(
      (a, b) => a.sort_order - b.sort_order
    );
    if (sortedCases.length === 0) {
      lines.push(
        [
          formatGCDate(note.release_date),
          clientLabel,
          envLabel,
          note.acu_version,
          note.dev_name,
          note.status,
          "",
          "",
          "",
          "",
        ]
          .map(escapeCsvCell)
          .join(",")
      );
      continue;
    }

    for (const c of sortedCases) {
      lines.push(
        [
          formatGCDate(note.release_date),
          clientLabel,
          envLabel,
          note.acu_version,
          note.dev_name,
          note.status,
          c.case_number,
          c.title,
          c.fixes,
          c.report_id ?? "",
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }
  }

  return lines.join("\n");
}

/**
 * Formats a multi-day list of release notes into Tab-Separated Values for Excel/Google Sheets paste.
 */
export function formatDateRangeAsTSV(notes: ReleaseNoteFull[]): string {
  const header = [
    "Release Date",
    "Client",
    "Environment",
    "Case Number",
    "Title",
    "Fixes",
    "Developer",
  ].join("\t");

  const sorted = [...notes].sort((a, b) =>
    b.release_date.localeCompare(a.release_date)
  );

  const sanitize = (s: string) => s.replace(/[\r\n\t]+/g, " ").trim();
  const lines: string[] = [header];
  for (const note of sorted) {
    const clientLabel = (note.clients?.length ? note.clients : [note.client])
      .map((c) => c.jo_client_name || c.name)
      .join(" / ");
    const envLabel = note.instances.map((i) => i.label).join(", ");
    for (const c of [...note.cases].sort((a, b) => a.sort_order - b.sort_order)) {
      lines.push(
        [
          formatGCDate(note.release_date),
          sanitize(clientLabel),
          sanitize(envLabel),
          sanitize(c.case_number),
          sanitize(c.title),
          sanitize(c.fixes),
          sanitize(note.dev_name),
        ].join("\t")
      );
    }
  }
  return lines.join("\n");
}
