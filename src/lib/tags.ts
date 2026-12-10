import type { NeedCategory } from "./categories";
import type { TriageOutput } from "./schemas";

/**
 * Tag mode: the trusted adult taps up to three observations instead of pasting
 * anything. No free text leaves the browser, and no AI is involved: tags map to
 * need categories in code, so the output has the same shape as AI triage.
 */
export const TAG_IDS = [
  "missing_classes",
  "deadline_soon",
  "mentioned_money",
  "family_situation",
  "seems_unwell",
  "seems_exhausted",
  "not_eating",
  "housing_trouble",
  "access_needs",
  "documents_visa",
  "seems_unsafe",
] as const;
export type TagId = (typeof TAG_IDS)[number];

export const MAX_TAGS = 3;

export const TAGS: Record<TagId, { label: string; category: NeedCategory }> = {
  missing_classes: { label: "Missing classes", category: "attendance_risk" },
  deadline_soon: { label: "Worried about a deadline or exam", category: "academic_deadline" },
  mentioned_money: { label: "Mentioned money", category: "financial_shortfall" },
  family_situation: { label: "Family situation", category: "caregiving_or_family" },
  seems_unwell: { label: "Seems unwell", category: "physical_health" },
  seems_exhausted: { label: "Seems exhausted or stressed", category: "mental_wellbeing" },
  not_eating: { label: "Not eating properly", category: "food_insecurity" },
  housing_trouble: { label: "Hostel or room trouble", category: "housing" },
  access_needs: { label: "Needs access support", category: "disability_access" },
  documents_visa: { label: "Visa or documents", category: "documents_or_visa" },
  seems_unsafe: { label: "Seems unsafe", category: "safety_concern" },
};

/** What gets stored in place of a message: the observations, in words, and nothing else. */
export function tagsAsText(tags: TagId[], role: string): string {
  return `Observations from a ${role.toLowerCase()}: ${tags.map((t) => TAGS[t].label.toLowerCase()).join("; ")}.`;
}

export function tagTriage(tags: TagId[]): TriageOutput {
  const unique = [...new Set(tags)].slice(0, MAX_TAGS);
  const needs = unique.map((t, i) => ({
    category: TAGS[t].category,
    // Tap order is the referrer's own priority.
    confidence: Math.max(0.5, 0.8 - i * 0.1),
    evidence: TAGS[t].label,
  }));
  const tone: TriageOutput["tone"] = unique.includes("seems_unsafe")
    ? "urgent"
    : unique.length >= 2
      ? "concerned"
      : "routine";
  return {
    needs,
    tone,
    summary_for_student:
      "Someone you trust noticed you might be having a hard time, so these are offices that can help. Nothing was written down about you.",
    reply_draft:
      "Thanks for talking to me today. I've found a few places that can help, starting with the one whose deadline is soonest. You choose what each of them sees, and you can say no to any of them.",
  };
}
