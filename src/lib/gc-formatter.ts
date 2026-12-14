import type {
  ChangelogEntry,
  ClientInstanceRow,
  CustomizationUpdateItem,
  GCFormat,
  ReleaseNoteCaseItem,
} from "@/types/app";
import { fixesLabelOf, rootCauseLabelOf } from "@/lib/case-labels";

export interface GCFormattableNote {
  clientName: string;
  clientNames?: string[];
  acuVersion: string;
  instances: Array<Pick<ClientInstanceRow, "label" | "url">>;
  releaseDate: string; // YYYY-MM-DD
  devName: string;
  cases: ReleaseNoteCaseItem[];
  customizations?: CustomizationUpdateItem[];
}

function wrapBold(text: string, format: GCFormat): string {
  const trimmed = text.trim();
  if (!trimmed) return "";
  if (format === "viber") return `*${trimmed}*`;
  if (format === "markdown") return `**${trimmed}**`;
  return trimmed;
}

/**
 * Formats YYYY-MM-DD to MM-DD-YYYY for GC output.
 */
export function formatGCDate(isoDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return isoDate;
  const [, year, month, day] = match;
  return `${month}-${day}-${year}`;
}

export function formatInstancesLine(
  instances: Array<Pick<ClientInstanceRow, "label" | "url">>
): string {
  if (!instances || instances.length === 0) return "";
  return instances
    .map((inst) => {
      const label = inst.label.trim();
      const url = inst.url.trim();
      if (label && url) return `${label} (${url})`;
      return label || url;
    })
    .filter(Boolean)
    .join(" and ");
}

function normalizeChangelog(raw: unknown): ChangelogEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is ChangelogEntry => Boolean(entry && typeof entry === "object"))
    .map((entry) => ({
      version: typeof entry.version === "string" ? entry.version : "",
      changes: Array.isArray(entry.changes)
        ? entry.changes.filter((c): c is string => typeof c === "string" && c.trim().length > 0)
        : [],
    }))
    .filter((entry) => entry.version.trim().length > 0 || entry.changes.length > 0);
}

/**
 * Generates Group Chat (GC) formatted text for a Release Note.
 * Supports Viber/WhatsApp (*Bold*), Markdown (**Bold**), and Plain Text.
 */
export function formatReleaseNoteForGC(
  note: GCFormattableNote,
  format: GCFormat = "viber"
): string {
  const lines: string[] = [];

  const clientDisplay =
    note.clientNames && note.clientNames.length > 0
      ? note.clientNames.map((n) => n.trim()).filter(Boolean).join(" / ")
      : note.clientName;

  lines.push(wrapBold("-Release Note-", format));
  lines.push(`Client Name: ${wrapBold(clientDisplay || "—", format)}`);
  lines.push(`Acu Version: ${note.acuVersion.trim() || "—"}`);

  const instanceLine = formatInstancesLine(note.instances);
  if (instanceLine) {
    lines.push(`Instance: ${instanceLine}`);
  }

  lines.push(`Release date: ${formatGCDate(note.releaseDate)}`);
  lines.push(`Dev: ${wrapBold(note.devName || "JP", format)}`);

  const sortedCases = [...(note.cases || [])].sort((a, b) => a.sort_order - b.sort_order);

  for (const c of sortedCases) {
    lines.push("");
    const caseHeader = [wrapBold(c.case_number, format), c.title.trim()]
      .filter(Boolean)
      .join(" - ");
    if (caseHeader) {
      lines.push(caseHeader);
    }
    lines.push(`${wrapBold(`${rootCauseLabelOf(c)}:`, format)} ${c.root_cause.trim()}`);
    lines.push(`${wrapBold(`${fixesLabelOf(c)}:`, format)} ${c.fixes.trim()}`);

    if (c.report_id && c.report_id.trim()) {
      lines.push(`${wrapBold("Report ID:", format)} ${c.report_id.trim()}`);
    }
    if (c.report_name && c.report_name.trim()) {
      lines.push(`${wrapBold("Report Name:", format)} ${c.report_name.trim()}`);
    }
    if (c.notes && c.notes.trim()) {
      lines.push(`${wrapBold("Notes:", format)} ${c.notes.trim()}`);
    }
  }

  const customizations = [...(note.customizations || [])].sort(
    (a, b) => a.sort_order - b.sort_order
  );

  if (customizations.length > 0) {
    for (const cust of customizations) {
      if (!cust.customization_name.trim() && !cust.version_deployed.trim()) continue;
      lines.push("");
      lines.push(`${wrapBold("Customization:", format)} ${cust.customization_name.trim()}`);
      if (cust.version_before && cust.version_before.trim()) {
        lines.push(`${wrapBold("Version Before:", format)} ${cust.version_before.trim()}`);
      }
      if (cust.version_deployed.trim()) {
        lines.push(`${wrapBold("Version Deployed:", format)} ${cust.version_deployed.trim()}`);
      }
      const entries = normalizeChangelog(cust.changelog);
      if (entries.length > 0) {
        lines.push(wrapBold("Changelog:", format));
        for (const entry of entries) {
          if (entry.version.trim()) {
            lines.push(`v${entry.version.trim()}`);
          }
          for (const change of entry.changes) {
            lines.push(`- ${change.trim()}`);
          }
        }
      }
    }
  }

  return lines.join("\n");
}
