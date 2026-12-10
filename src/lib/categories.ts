import { z } from "zod";

/** Closed list of need categories. The AI may only pick from these. */
export const NEED_CATEGORIES = [
  "financial_shortfall",
  "caregiving_or_family",
  "attendance_risk",
  "academic_deadline",
  "physical_health",
  "mental_wellbeing",
  "housing",
  "food_insecurity",
  "disability_access",
  "documents_or_visa",
  "safety_concern",
  "other",
] as const;

export const NeedCategory = z.enum(NEED_CATEGORIES);
export type NeedCategory = z.infer<typeof NeedCategory>;

export const CATEGORY_LABELS: Record<NeedCategory, string> = {
  financial_shortfall: "Money shortfall",
  caregiving_or_family: "Caregiving or family situation",
  attendance_risk: "Attendance at risk",
  academic_deadline: "Academic deadline",
  physical_health: "Physical health",
  mental_wellbeing: "Stress and wellbeing",
  housing: "Housing",
  food_insecurity: "Food",
  disability_access: "Disability access",
  documents_or_visa: "Documents or visa",
  safety_concern: "Safety",
  other: "Other support",
};

export const REFERRER_ROLES = [
  "Professor",
  "Teaching assistant",
  "Hostel warden",
  "Club or sports mentor",
  "Peer mentor",
  "Staff member",
] as const;
export type ReferrerRole = (typeof REFERRER_ROLES)[number];

/**
 * A worried friend. They get words to say and a link to pass on. They never
 * file a report: nothing reaches an office unless the student approves.
 */
export const FRIEND_ROLE = "Friend" as const;
/** A student who came to Baton directly, with no trusted adult in between. */
export const SELF_ROLE = "Self-referral" as const;
export const ALL_ROLES = [...REFERRER_ROLES, FRIEND_ROLE, SELF_ROLE] as const;
/** Anyone who starts a Baton on someone else's behalf. */
export type IntakeRole = ReferrerRole | typeof FRIEND_ROLE;
export type AnyRole = (typeof ALL_ROLES)[number];
