/**
 * Selectable section labels for each release note case.
 *
 * The first text block can be called "Root Cause" or "Task Description"
 * (or both), and the second "Fixes" or "Solution" (or both). The chosen
 * label is stored per case and used everywhere the case is displayed or
 * copied (GC message, search, dashboard).
 *
 * Keep these lists in sync with the CHECK constraints on
 * public.release_note_cases (root_cause_label / fixes_label).
 */

export const ROOT_CAUSE_LABELS = [
  "Root Cause",
  "Task Description",
  "Root Cause / Task Description",
] as const;

export const FIXES_LABELS = ["Fixes", "Solution", "Fixes / Solution"] as const;

export type RootCauseLabel = (typeof ROOT_CAUSE_LABELS)[number];
export type FixesLabel = (typeof FIXES_LABELS)[number];

export const DEFAULT_ROOT_CAUSE_LABEL: RootCauseLabel = "Root Cause";
export const DEFAULT_FIXES_LABEL: FixesLabel = "Fixes";

export function normalizeRootCauseLabel(value?: string | null): RootCauseLabel {
  return (ROOT_CAUSE_LABELS as readonly string[]).includes(value ?? "")
    ? (value as RootCauseLabel)
    : DEFAULT_ROOT_CAUSE_LABEL;
}

export function normalizeFixesLabel(value?: string | null): FixesLabel {
  return (FIXES_LABELS as readonly string[]).includes(value ?? "")
    ? (value as FixesLabel)
    : DEFAULT_FIXES_LABEL;
}

interface LabeledCase {
  root_cause_label?: string | null;
  fixes_label?: string | null;
}

export function rootCauseLabelOf(c: LabeledCase): RootCauseLabel {
  return normalizeRootCauseLabel(c.root_cause_label);
}

export function fixesLabelOf(c: LabeledCase): FixesLabel {
  return normalizeFixesLabel(c.fixes_label);
}
