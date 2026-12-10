import { z } from "zod";
import { NeedCategory } from "./categories";
import servicesJson from "@/data/services.json";
import deadlinesJson from "@/data/deadlines.json";

export const BriefField = z.enum([
  "need_summary",
  "need_summary_generic",
  "urgency",
  "deadline",
  "dates_affected",
  "student_note",
  "staff_text",
  "referred_by_role",
]);
export type BriefField = z.infer<typeof BriefField>;

export const Shield = z.enum(["confidential", "limited_sharing", "academic_record"]);
export type Shield = z.infer<typeof Shield>;

export const Service = z.object({
  id: z.string(),
  name: z.string(),
  office: z.string(),
  categories: z.array(NeedCategory).min(1),
  shield: Shield,
  academic_record: z.boolean(),
  reporting_duty: z.boolean(),
  deadline_id: z.string().nullable(),
  typical_wait_hours: z.number(),
  backup_service_id: z.string().nullable(),
  brief_fields: z.array(BriefField),
  optional_fields: z.array(BriefField),
  what_to_bring: z.array(z.string()),
  blurb: z.string(),
});
export type Service = z.infer<typeof Service>;

export const Deadline = z.object({
  id: z.string(),
  label: z.string(),
  date: z.string(),
  offset_days: z.number(),
  consequence: z.string(),
});
export type Deadline = z.infer<typeof Deadline>;

// Parsed once at import, so a typo in the JSON fails loudly instead of mid-demo.
export const SERVICES: Service[] = z.array(Service).parse(servicesJson);
export const DEADLINES: Deadline[] = z.array(Deadline).parse(deadlinesJson);

const serviceById = new Map(SERVICES.map((s) => [s.id, s]));
const deadlineById = new Map(DEADLINES.map((d) => [d.id, d]));

for (const s of SERVICES) {
  if (s.deadline_id && !deadlineById.has(s.deadline_id)) {
    throw new Error(`services.json: ${s.id} points at unknown deadline ${s.deadline_id}`);
  }
  if (s.backup_service_id && !serviceById.has(s.backup_service_id)) {
    throw new Error(`services.json: ${s.id} points at unknown backup ${s.backup_service_id}`);
  }
}

export function getService(id: string): Service {
  const s = serviceById.get(id);
  if (!s) throw new Error(`Unknown service ${id}`);
  return s;
}

export function getDeadline(id: string | null): Deadline | null {
  return id ? (deadlineById.get(id) ?? null) : null;
}

/** Demo mode is on unless DEMO_MODE=0. It keeps "closes in 2 days" true on stage. */
export function isDemoMode(): boolean {
  return process.env.DEMO_MODE !== "0";
}

const DAY_MS = 24 * 60 * 60 * 1000;

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** The date a deadline closes, relative to today in demo mode. */
export function deadlineDate(d: Deadline, now = new Date()): Date {
  if (isDemoMode()) return new Date(startOfDay(now).getTime() + d.offset_days * DAY_MS);
  const [y, m, day] = d.date.split("-").map(Number);
  return new Date(y, m - 1, day);
}

export const NO_DEADLINE_DAYS = 30;

export function daysLeft(deadlineId: string | null, now = new Date()): number {
  const d = getDeadline(deadlineId);
  if (!d) return NO_DEADLINE_DAYS;
  return Math.round((deadlineDate(d, now).getTime() - startOfDay(now).getTime()) / DAY_MS);
}

export const SHIELD_INFO: Record<Shield, { label: string; detail: string }> = {
  confidential: {
    label: "Confidential",
    detail: "Stays with this service. Nothing goes on your record or to other offices.",
  },
  limited_sharing: {
    label: "Limited sharing",
    detail: "This office keeps a case note. It isn't shared with your department.",
  },
  academic_record: {
    label: "Academic record",
    detail: "The outcome (for example a new date) is written to your academic file.",
  },
};
