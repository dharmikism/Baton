import { CATEGORY_LABELS, FRIEND_ROLE, SELF_ROLE, type NeedCategory } from "./categories";
import type { BriefField, Service } from "./catalog";
import type { StopChoice, TriageOutput } from "./schemas";

/**
 * Deterministic brief builder. Each office gets only the fields in its catalog
 * entry, filled from templates. No AI text ever reaches an office.
 * Pure, so the student page uses the same function for its redaction preview.
 */

export interface DeadlineInfo {
  id?: string;
  label: string;
  dateISO: string;
  consequence: string;
  daysLeft: number;
}

export interface BriefInput {
  service: Service;
  needCategories: NeedCategory[];
  tone: TriageOutput["tone"];
  deadline: DeadlineInfo | null;
  referrerRole: string;
  scrubbedText: string;
  choice: StopChoice;
  /** Empty before approval. Identity is attached only when the student approves. */
  studentName: string;
}

export interface BriefRow {
  field: BriefField | "student";
  label: string;
  value: string;
}

export function formatDate(iso: string, locale = "en-IN"): string {
  return new Date(iso).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" });
}

function urgencyText(tone: BriefInput["tone"], deadline: DeadlineInfo | null): string {
  if (tone === "urgent") return "High";
  if (deadline && deadline.daysLeft <= 3) return `High: deadline in ${deadline.daysLeft} day${deadline.daysLeft === 1 ? "" : "s"}`;
  if (deadline && deadline.daysLeft <= 7) return "Medium";
  return tone === "concerned" ? "Medium" : "Routine";
}

/** Which optional fields the student has switched on for this stop. */
function enabledOptional(input: BriefInput): Set<BriefField> {
  const on = new Set<BriefField>();
  const { choice, service } = input;
  if (service.optional_fields.includes("student_note") && choice.studentNote?.trim()) on.add("student_note");
  if (service.optional_fields.includes("staff_text") && choice.includeStaffText) on.add("staff_text");
  if (service.optional_fields.includes("dates_affected") && choice.datesAffected?.trim()) on.add("dates_affected");
  return on;
}

export function buildBriefRows(input: BriefInput): BriefRow[] {
  const rows: BriefRow[] = [];
  const optional = enabledOptional(input);
  const fields = new Set<BriefField>([...input.service.brief_fields, ...optional]);

  rows.push({
    field: "student",
    label: "Student",
    value: input.studentName.trim() || "Shared only when you approve",
  });
  if (fields.has("need_summary")) {
    rows.push({
      field: "need_summary",
      label: "Need",
      value: input.needCategories.map((c) => CATEGORY_LABELS[c]).join(", "),
    });
  }
  if (fields.has("need_summary_generic")) {
    rows.push({ field: "need_summary_generic", label: "Need", value: "Verified temporary disruption" });
  }
  if (fields.has("urgency")) {
    rows.push({ field: "urgency", label: "Urgency", value: urgencyText(input.tone, input.deadline) });
  }
  if (fields.has("deadline") && input.deadline) {
    rows.push({
      field: "deadline",
      label: "Deadline",
      value: `${input.deadline.label}, ${formatDate(input.deadline.dateISO)}`,
    });
  }
  if (fields.has("dates_affected")) {
    rows.push({ field: "dates_affected", label: "Dates affected", value: input.choice.datesAffected!.trim() });
  }
  if (fields.has("student_note")) {
    rows.push({ field: "student_note", label: "Note from the student", value: input.choice.studentNote!.trim() });
  }
  if (fields.has("staff_text")) {
    rows.push({
      field: "staff_text",
      label:
        input.referrerRole === SELF_ROLE
          ? "The student's message (names removed)"
          : input.referrerRole === FRIEND_ROLE
            ? "Message the friend received (names removed)"
            : "Referrer's message (names removed)",
      value: input.scrubbedText,
    });
  }
  if (fields.has("referred_by_role")) {
    rows.push({
      field: "referred_by_role",
      label: "Referred by",
      value:
        input.referrerRole === SELF_ROLE
          ? "The student came directly (self-referral)"
          : input.referrerRole === FRIEND_ROLE
            ? "A friend passed on the link. Not a report: the student chose to come."
            : `A ${input.referrerRole.toLowerCase()} (role only)`,
    });
  }
  return rows;
}

export type WithheldKey =
  | "why_generic"
  | "why_unless_note"
  | "what_you_told"
  | "what_you_wrote"
  | "health_family"
  | "other_offices"
  | "nothing_back";

/** The "what they won't see" list for the redaction preview, as keys the page translates. */
export function withheldItems(input: BriefInput): WithheldKey[] {
  const rows = new Set(buildBriefRows(input).map((r) => r.field));
  const out: WithheldKey[] = [];
  if (rows.has("need_summary_generic")) out.push("why_generic");
  else if (!rows.has("need_summary") && !rows.has("student_note")) out.push("why_unless_note");
  if (!rows.has("staff_text")) out.push(input.referrerRole === SELF_ROLE ? "what_you_wrote" : "what_you_told");
  out.push("health_family", "other_offices");
  if (input.service.shield === "confidential") out.push("nothing_back");
  return out;
}

/** Demo appointment slots: the next three office-hour slots after the service's usual wait. */
export function demoSlots(service: Service, now = new Date()): string[] {
  const earliest = now.getTime() + Math.min(service.typical_wait_hours, 24) * 60 * 60 * 1000 * 0.5;
  const times: [number, number][] = [[10, 0], [12, 30], [15, 0], [16, 30]];
  const out: string[] = [];
  for (let day = 0; day < 7 && out.length < 3; day++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day);
    if (d.getDay() === 0) continue; // offices closed on Sunday
    for (const [h, m] of times) {
      const slot = new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
      if (slot.getTime() >= earliest && out.length < 3) out.push(slot.toISOString());
    }
  }
  return out;
}

export function formatSlot(iso: string, locale = "en-IN"): string {
  return new Date(iso).toLocaleString(locale, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}
