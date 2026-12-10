import "server-only";
import { FRIEND_WORDS } from "../fallback";
import { scrub } from "../scrub";
import { SEED_MESSAGES } from "../seeds";
import type { TriageOutput } from "../schemas";

/**
 * Pre-recorded AI responses for the seed messages, so the stage demo
 * works with no network. Keyed by the scrubbed text, which is deterministic.
 */
const RESPONSES: Record<string, TriageOutput> = {
  rahul: {
    needs: [
      { category: "financial_shortfall", confidence: 0.86, evidence: "night shifts at my uncle's shop" },
      { category: "attendance_risk", confidence: 0.82, evidence: "sorry I missed lab again" },
      { category: "mental_wellbeing", confidence: 0.55, evidence: "I'm behind on everything" },
    ],
    tone: "concerned",
    summary_for_student:
      "You mentioned extra work hours and missed labs, so these offices can help with money and with catching up, plus someone to talk to if you'd like.",
    reply_draft:
      "Thank you for telling me, and please don't apologise. Your lab record can wait while we sort this out. I'm sending you a few places that can help, starting with one whose deadline is this week, and you choose what each of them sees.",
  },
  arjun: {
    needs: [
      { category: "food_insecurity", confidence: 0.88, evidence: "I've been skipping dinner most days" },
      { category: "financial_shortfall", confidence: 0.84, evidence: "my scholarship hasn't come through yet" },
      { category: "housing", confidence: 0.7, evidence: "I can't sleep in the room" },
    ],
    tone: "concerned",
    summary_for_student:
      "You mentioned meals, money and your room, so these offices can help with each, and nothing is shared with your family.",
    reply_draft:
      "Thank you for trusting me with this. Nothing goes to your parents. I'm sending you a few places that can help this week, and you decide what each one gets to see.",
  },
  sana: {
    needs: [
      { category: "academic_deadline", confidence: 0.8, evidence: "the end-sem exam is coming up" },
      { category: "physical_health", confidence: 0.78, evidence: "I had a fever for most of last week and still feel weak" },
      { category: "mental_wellbeing", confidence: 0.6, evidence: "I'm really anxious" },
    ],
    tone: "concerned",
    summary_for_student:
      "You mentioned being unwell before the exam, so these can help you get checked and sit the exam when you're ready.",
    reply_draft:
      "Thanks for letting me know, and I'm glad you reached out before the exam rather than after. There are proper options for this, so I'm sending you a few, and you choose what each office sees.",
  },
  karan: {
    needs: [
      { category: "financial_shortfall", confidence: 0.88, evidence: "hostel fee is due friday" },
      { category: "food_insecurity", confidence: 0.84, evidence: "been skipping meals to save money" },
      { category: "mental_wellbeing", confidence: 0.6, evidence: "I can't focus in class at all" },
    ],
    tone: "concerned",
    summary_for_student:
      "You mentioned the fee, meals and not being able to focus, so these offices can help with each, and your family isn't contacted.",
    reply_draft: FRIEND_WORDS,
  },
};

const key = (s: string) => s.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, " ").trim();

const CACHE = new Map<string, TriageOutput>(
  SEED_MESSAGES.filter((m) => RESPONSES[m.id]).map((m) => [key(scrub(m.text).scrubbed), RESPONSES[m.id]]),
);

export function demoCacheLookup(scrubbedText: string): TriageOutput | null {
  return CACHE.get(key(scrubbedText)) ?? null;
}
